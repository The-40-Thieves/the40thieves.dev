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
  last_release timestamptz,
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
CREATE FUNCTION releases.confirm(proof uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  UPDATE releases.members SET confirmed=now(),confirmation=NULL
  WHERE confirmation=sha256(uuid_send(proof)) AND requested>now()-interval '24 hours';
  RETURN FOUND;
END;
$$;
CREATE FUNCTION releases.stop(proof uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  DELETE FROM releases.members WHERE stop_id=proof;
$$;
CREATE FUNCTION releases.due(p text, published timestamptz)
RETURNS TABLE(recipient text, id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT email,stop_id FROM releases.members WHERE project=p AND confirmed<published
    AND coalesce(last_release,confirmed)<published AND published<=now()
    ORDER BY stop_id LIMIT 50;
$$;
CREATE FUNCTION releases.delivered(proof uuid,published timestamptz) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE releases.members SET last_release=published
  WHERE stop_id=proof AND coalesce(last_release,confirmed)<published;
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA releases FROM PUBLIC;
GRANT EXECUTE ON FUNCTION releases.request(text,text,uuid), releases.confirm(uuid), releases.stop(uuid) TO release_signup;
GRANT EXECUTE ON FUNCTION releases.due(text,timestamptz),releases.delivered(uuid,timestamptz) TO release_sender;
COMMIT;
