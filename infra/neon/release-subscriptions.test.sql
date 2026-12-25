-- Exercise on an isolated database immediately after applying the migration.
BEGIN;
-- Neon role creators do not automatically inherit SET ROLE.
GRANT release_signup, release_sender TO CURRENT_USER;
SET LOCAL ROLE release_signup;
DO $$
DECLARE token uuid := gen_random_uuid();
BEGIN
 ASSERT releases.request('audio-forge','TEST@example.invalid',token);
 ASSERT NOT releases.request('audio-forge','test@example.invalid',gen_random_uuid());
 ASSERT NOT releases.confirm(gen_random_uuid());
 ASSERT releases.confirm(token);
 ASSERT NOT releases.confirm(token);
 ASSERT NOT releases.request('audio-forge','test@example.invalid',gen_random_uuid());
 ASSERT releases.request('reliquary-tc','test@example.invalid',gen_random_uuid());
END;
$$;
RESET ROLE;
UPDATE releases.members SET confirmed=now()-interval '1 day' WHERE confirmed IS NOT NULL;
SET LOCAL ROLE release_sender;
DO $$
DECLARE member uuid;
BEGIN
 ASSERT NOT EXISTS(SELECT 1 FROM releases.due('reliquary-tc',now()));
 ASSERT NOT EXISTS(SELECT 1 FROM releases.due('audio-forge',now()-interval '2 days'));
 SELECT id INTO STRICT member FROM releases.due('audio-forge',now());
 PERFORM releases.delivered(member,now());
 ASSERT NOT EXISTS(SELECT 1 FROM releases.due('audio-forge',now()));
END;
$$;
RESET ROLE;
SELECT releases.stop(stop_id) FROM releases.members WHERE project='audio-forge';
DO $$ BEGIN
 ASSERT NOT EXISTS(SELECT 1 FROM releases.members WHERE project='audio-forge');
 ASSERT (SELECT count(*) FROM releases.members)=1;
END; $$;
ROLLBACK;
