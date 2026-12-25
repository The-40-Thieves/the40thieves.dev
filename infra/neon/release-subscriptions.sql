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
  confirmation bytea UNIQUE,
  confirmed timestamptz,
  stop_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  PRIMARY KEY (project,email),
  CHECK ((confirmation IS NULL) = (confirmed IS NOT NULL))
);
CREATE FUNCTION releases.request(p text, address text, proof uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  DELETE FROM releases.members WHERE confirmed IS NULL AND requested < now()-interval '24 hours';
  INSERT INTO releases.members(project,email,confirmation)
  VALUES(p,lower(address),sha256(uuid_send(proof)))
  ON CONFLICT (project,email) DO UPDATE
    SET requested=now(),confirmation=excluded.confirmation
    WHERE releases.members.confirmed IS NULL AND releases.members.requested < now()-interval '15 minutes';
  RETURN FOUND;
END;
$$;
CREATE FUNCTION releases.cancel_pending(proof uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  DELETE FROM releases.members WHERE confirmed IS NULL AND confirmation=sha256(uuid_send(proof));
$$;
CREATE FUNCTION releases.confirm(proof uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  UPDATE releases.members SET confirmed=now(),confirmation=NULL
  WHERE confirmation=sha256(uuid_send(proof)) AND requested>now()-interval '24 hours'
  RETURNING stop_id INTO proof;
  RETURN proof;
END;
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
  attempts integer NOT NULL DEFAULT 0,
  delivered_at timestamptz,
  UNIQUE(member, tag)
);
CREATE INDEX pending_release ON releases.deliveries(ready_at, job) WHERE delivered_at IS NULL;

CREATE FUNCTION releases.enqueue(p text, published_at timestamptz, version text, link text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  INSERT INTO releases.deliveries(member,published,tag,notes)
  SELECT stop_id,published_at,version,link FROM releases.members
  WHERE project=p AND confirmed<published_at AND published_at<=now()
  ON CONFLICT(member,tag) DO NOTHING;
$$;

-- Return only job IDs. Never hold a stale address while earlier deliveries are in flight.
CREATE FUNCTION releases.due(p text, cursor_id uuid)
RETURNS TABLE(id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT d.job FROM releases.deliveries d JOIN releases.members m ON m.stop_id=d.member
  WHERE m.project=p AND d.delivered_at IS NULL AND d.ready_at<=now()
    AND (cursor_id IS NULL OR d.job>cursor_id)
  ORDER BY d.job LIMIT 50;
$$;

-- Lease at the point of dispatch. A failed attempt becomes eligible again after the lease.
CREATE FUNCTION releases.claim(p text, job_id uuid)
RETURNS TABLE(recipient text, unsubscribe uuid, version text, link text)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE releases.deliveries d SET ready_at=now()+interval '15 minutes',attempts=attempts+1
  FROM releases.members m WHERE d.job=job_id AND m.stop_id=d.member AND m.project=p
    AND m.confirmed<d.published AND d.delivered_at IS NULL AND d.ready_at<=now()
  RETURNING m.email,m.stop_id,d.tag,d.notes;
$$;
CREATE FUNCTION releases.delivered(job_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE releases.deliveries SET delivered_at=now() WHERE job=job_id AND delivered_at IS NULL;
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA releases FROM PUBLIC;
GRANT EXECUTE ON FUNCTION releases.request(text,text,uuid), releases.cancel_pending(uuid), releases.confirm(uuid), releases.stop(uuid) TO release_signup;
GRANT EXECUTE ON FUNCTION releases.enqueue(text,timestamptz,text,text), releases.due(text,uuid), releases.claim(text,uuid), releases.delivered(uuid) TO release_sender;
COMMIT;
