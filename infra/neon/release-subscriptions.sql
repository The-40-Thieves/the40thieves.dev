-- Apply once to the site's Neon database. Grant these roles only to dedicated logins.
BEGIN;
CREATE ROLE release_signup NOLOGIN;
CREATE ROLE release_sender NOLOGIN;
CREATE SCHEMA releases;
REVOKE ALL ON SCHEMA releases FROM PUBLIC;
GRANT USAGE ON SCHEMA releases TO release_signup, release_sender;
CREATE TABLE releases.members (
  project text NOT NULL CHECK(project ~ '^[a-z0-9][a-z0-9-]{0,99}$'),
  email text NOT NULL CHECK(length(email) BETWEEN 3 AND 254),
  requested timestamptz NOT NULL DEFAULT now(),
  confirmed timestamptz,
  stop_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  PRIMARY KEY (project,email)
);
CREATE TABLE releases.proofs (
  digest bytea PRIMARY KEY,
  member uuid NOT NULL REFERENCES releases.members(stop_id) ON DELETE CASCADE,
  issued timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX proof_member ON releases.proofs(member);
CREATE FUNCTION releases.request(p text, address text, proof uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE target uuid;
BEGIN
  DELETE FROM releases.proofs WHERE issued<=now()-interval '24 hours';
  DELETE FROM releases.members WHERE confirmed IS NULL AND requested<=now()-interval '24 hours';
  INSERT INTO releases.members(project,email)
  VALUES(p,lower(address))
  ON CONFLICT (project,email) DO UPDATE SET requested=now()
    WHERE releases.members.confirmed IS NULL AND releases.members.requested<=now()-interval '15 minutes'
  RETURNING stop_id INTO target;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO releases.proofs(digest,member) VALUES(sha256(uuid_send(proof)),target);
  RETURN true;
END;
$$;
CREATE FUNCTION releases.cancel_pending(proof uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE target uuid; previous timestamptz;
BEGIN
  SELECT m.stop_id INTO target FROM releases.members m JOIN releases.proofs t ON m.stop_id=t.member
    WHERE m.confirmed IS NULL AND t.digest=sha256(uuid_send(proof)) FOR UPDATE OF m;
  IF NOT FOUND THEN RETURN; END IF;
  DELETE FROM releases.proofs WHERE digest=sha256(uuid_send(proof));
  SELECT max(issued) INTO previous FROM releases.proofs WHERE member=target;
  IF previous IS NULL THEN
    DELETE FROM releases.members WHERE stop_id=target;
  ELSE
    UPDATE releases.members SET requested=previous WHERE stop_id=target;
  END IF;
END;
$$;
CREATE FUNCTION releases.confirm(proof uuid) RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE releases.members m SET confirmed=coalesce(m.confirmed,now())
  FROM releases.proofs t WHERE t.member=m.stop_id AND t.digest=sha256(uuid_send(proof))
    AND t.issued>now()-interval '24 hours'
  RETURNING m.stop_id;
$$;
CREATE FUNCTION releases.stop(proof uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  DELETE FROM releases.members WHERE stop_id=proof;
$$;
CREATE TABLE releases.deliveries (
  job uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member uuid NOT NULL REFERENCES releases.members(stop_id) ON DELETE CASCADE,
  published timestamptz NOT NULL,
  tag text NOT NULL,
  notes text NOT NULL,
  ready_at timestamptz NOT NULL DEFAULT now(),
  active boolean NOT NULL DEFAULT true,
  first_attempt timestamptz,
  lease_id uuid,
  prior_uncertain boolean NOT NULL DEFAULT false,
  last_refusal integer,
  invalid_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  delivered_at timestamptz,
  UNIQUE(member, tag)
);
CREATE INDEX pending_release ON releases.deliveries(ready_at, job) WHERE delivered_at IS NULL;

-- Replace eligibility only after a complete GitHub scan. Preserve job IDs across withdrawals.
CREATE FUNCTION releases.reconcile(p text, history jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p));
  UPDATE releases.deliveries d SET active=false FROM releases.members m
    WHERE d.member=m.stop_id AND m.project=p AND d.delivered_at IS NULL AND d.active;
  INSERT INTO releases.deliveries AS d(member,published,tag,notes)
  SELECT m.stop_id,r.published_at,r.tag,r.url FROM releases.members m
    CROSS JOIN jsonb_to_recordset(history) AS r(published_at timestamptz,tag text,url text)
    WHERE m.project=p AND m.confirmed<r.published_at AND r.published_at<=now()
  ON CONFLICT(member,tag) DO UPDATE SET active=true, published=excluded.published,notes=excluded.notes
    WHERE d.delivered_at IS NULL AND (d.first_attempt IS NULL OR d.notes=excluded.notes);
END;
$$;

-- Return only job IDs. Never hold a stale address while earlier deliveries are in flight.
CREATE FUNCTION releases.due(p text, cursor_id uuid)
RETURNS TABLE(id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT d.job FROM releases.deliveries d JOIN releases.members m ON m.stop_id=d.member
  WHERE m.project=p AND d.active AND d.invalid_at IS NULL AND d.delivered_at IS NULL AND d.ready_at<=now()
    AND (d.first_attempt IS NULL OR d.first_attempt>now()-interval '23 hours')
    AND (cursor_id IS NULL OR d.job>cursor_id)
  ORDER BY d.job LIMIT 50;
$$;

-- Pass NULL to include unlisted or removed projects in the aggregate health check.
-- Stop automatic retries before the provider forgets the idempotency key.
CREATE FUNCTION releases.needs_review(p text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT EXISTS(SELECT FROM releases.deliveries d JOIN releases.members m ON m.stop_id=d.member
    WHERE (p IS NULL OR m.project=p) AND d.delivered_at IS NULL AND d.first_attempt<=now()-interval '23 hours');
$$;

CREATE FUNCTION releases.invalid_jobs(p text) RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT count(*) FROM releases.deliveries d JOIN releases.members m ON m.stop_id=d.member
    WHERE (p IS NULL OR m.project=p) AND d.active AND d.delivered_at IS NULL AND d.invalid_at IS NOT NULL;
$$;
-- Lease at the point of dispatch. The very first claim starts the retry clock.
CREATE FUNCTION releases.claim(p text, job_id uuid, lease uuid)
RETURNS TABLE(recipient text, unsubscribe uuid, version text, link text, attempt integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF lease IS NULL THEN RETURN; END IF;
  RETURN QUERY
  UPDATE releases.deliveries d SET lease_id=lease, prior_uncertain=d.first_attempt IS NOT NULL,
    first_attempt=coalesce(d.first_attempt,now()),ready_at=now()+interval '15 minutes',attempts=attempts+1
  FROM releases.members m WHERE d.job=job_id AND m.stop_id=d.member AND m.project=p
    AND d.active AND d.invalid_at IS NULL AND (d.first_attempt IS NULL OR d.first_attempt>now()-interval '23 hours')
    AND m.confirmed<d.published AND d.delivered_at IS NULL AND d.ready_at<=now()
    AND d.lease_id IS DISTINCT FROM lease
  RETURNING m.email,m.stop_id,d.tag,d.notes,d.attempts;
  IF FOUND THEN RETURN; END IF;
  -- A lost response can be recovered only by the original, still-active caller.
  RETURN QUERY SELECT m.email,m.stop_id,d.tag,d.notes,d.attempts
    FROM releases.deliveries d JOIN releases.members m ON m.stop_id=d.member
    WHERE d.job=job_id AND d.lease_id=lease AND m.project=p AND d.ready_at>now()
      AND d.active AND d.delivered_at IS NULL AND d.invalid_at IS NULL
      AND d.last_refusal IS DISTINCT FROM d.attempts AND m.confirmed<d.published
      AND d.first_attempt>now()-interval '23 hours';
END;
$$;
-- A definitive refusal only clears the clock if no earlier attempt remains uncertain.
CREATE FUNCTION releases.refused(job_id uuid, attempt_no integer, invalid boolean) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE releases.deliveries SET last_refusal=attempt_no, invalid_at=CASE WHEN invalid THEN now() ELSE invalid_at END,
    first_attempt=CASE WHEN prior_uncertain THEN first_attempt ELSE NULL END
  WHERE job=job_id AND attempts=attempt_no AND delivered_at IS NULL;
$$;
CREATE FUNCTION releases.delivered(job_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE releases.deliveries SET delivered_at=now() WHERE job=job_id AND delivered_at IS NULL;
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA releases FROM PUBLIC;
GRANT EXECUTE ON FUNCTION releases.request(text,text,uuid), releases.cancel_pending(uuid), releases.confirm(uuid), releases.stop(uuid) TO release_signup;
GRANT EXECUTE ON FUNCTION releases.reconcile(text,jsonb), releases.needs_review(text), releases.invalid_jobs(text), releases.due(text,uuid), releases.claim(text,uuid,uuid), releases.refused(uuid,integer,boolean), releases.delivered(uuid) TO release_sender;
COMMIT;
