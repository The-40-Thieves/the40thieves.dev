-- Apply once as the database owner. The deploy roles never own tables.
BEGIN;
CREATE SCHEMA publication;
REVOKE ALL ON SCHEMA publication FROM PUBLIC;

-- The production recorder is trusted to check the three-feed build receipt.
-- Repeated deployments of identical guides share one copy of their metadata.
CREATE TABLE publication.guides (
  revision text PRIMARY KEY CHECK (revision ~ '^[0-9a-f]{64}$'),
  pages jsonb NOT NULL CHECK (jsonb_array_length(pages) > 0)
);

CREATE TABLE publication.deployments (
  deployment text PRIMARY KEY,
  deployed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  site_sha text NOT NULL CHECK (site_sha ~ '^[0-9a-f]{40}$'),
  repositories text NOT NULL CHECK (repositories ~ '^[0-9a-f]{64}$'),
  heads jsonb NOT NULL CHECK (jsonb_typeof(heads) = 'object' AND heads <> '{}'::jsonb),
  guide_revision text NOT NULL CHECK (guide_revision ~ '^[0-9a-f]{64}$'),
  verified_at timestamptz NOT NULL,
  -- A recovery build can withdraw pages but cannot certify a new guide set.
  verified_revision text REFERENCES publication.guides,
  retained_ids jsonb,
  CHECK ((verified_revision IS NOT NULL AND verified_revision = guide_revision AND retained_ids IS NULL)
      OR (verified_revision IS NULL AND retained_ids IS NOT NULL AND jsonb_typeof(retained_ids) = 'array'))
);
CREATE INDEX deployments_latest ON publication.deployments (deployed_at DESC);

-- Preserve withdrawals even if the public fallback is itself unavailable.
CREATE OR REPLACE VIEW publication.recovery AS
WITH latest AS (
  SELECT * FROM publication.deployments ORDER BY deployed_at DESC LIMIT 1
), verified AS (
  SELECT * FROM publication.deployments WHERE verified_revision IS NOT NULL
  ORDER BY deployed_at DESC LIMIT 1
)
SELECT g.revision, g.pages, v.verified_at, l.retained_ids, l.guide_revision AS deployed_revision
FROM verified v JOIN publication.guides g ON g.revision = v.verified_revision
JOIN latest l ON l.verified_at = v.verified_at;

CREATE ROLE publication_reader NOLOGIN;
CREATE ROLE publication_recorder NOLOGIN;
GRANT USAGE ON SCHEMA publication TO publication_reader, publication_recorder;
GRANT SELECT ON publication.recovery TO publication_reader;
GRANT INSERT ON publication.guides, publication.deployments TO publication_recorder;
COMMIT;
