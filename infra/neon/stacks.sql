-- Anonymous links are immutable. Only a bounded set of client/server choices
-- is representable. No arbitrary configuration, paths, names or user data.
BEGIN;
CREATE SCHEMA atlas;
REVOKE ALL ON SCHEMA atlas FROM PUBLIC;
CREATE TABLE atlas.stacks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client text NOT NULL CHECK (client IN ('claude-code','cursor','vscode')),
  servers text[] NOT NULL CHECK (cardinality(servers) BETWEEN 1 AND 8),
  UNIQUE (client,servers)
);
CREATE ROLE atlas_links NOLOGIN;
GRANT USAGE ON SCHEMA atlas TO atlas_links;

CREATE FUNCTION atlas.share(target text, selection text[]) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  canonical text[];
  link uuid;
BEGIN
  SELECT array_agg(DISTINCT s ORDER BY s) INTO canonical
  FROM unnest(selection) s WHERE s IN ('agent-graph','alexandria-mcp','audio-forge',
    'caravanserai','codecalc','deepmind-math-ds','reliquary-tc','the40thieves-dev');
  IF canonical IS NULL OR cardinality(canonical) <> cardinality(selection) THEN
    RAISE EXCEPTION 'Invalid server selection';
  END IF;
  INSERT INTO atlas.stacks(client,servers) VALUES(target,canonical)
  ON CONFLICT DO NOTHING RETURNING id INTO link;
  IF link IS NULL THEN
    SELECT id INTO STRICT link FROM atlas.stacks WHERE client=target AND servers=canonical;
  END IF;
  RETURN link;
END;
$$;
CREATE FUNCTION atlas.open_stack(link uuid) RETURNS TABLE(client text, servers text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT s.client,s.servers FROM atlas.stacks s WHERE s.id=link
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA atlas FROM PUBLIC;
GRANT EXECUTE ON FUNCTION atlas.share(text,text[]), atlas.open_stack(uuid) TO atlas_links;
COMMIT;
