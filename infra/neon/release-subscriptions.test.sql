-- Exercise on an isolated database immediately after applying the migration.
BEGIN;
GRANT release_signup, release_sender TO CURRENT_USER;
SET LOCAL ROLE release_signup;
DO $$
DECLARE token uuid := gen_random_uuid(); member uuid;
BEGIN
 ASSERT releases.request('codecalc','TEST@example.invalid',token);
 ASSERT NOT releases.request('codecalc','test@example.invalid',gen_random_uuid());
 PERFORM releases.cancel_pending(token);
 ASSERT releases.request('codecalc','test@example.invalid',token);
 ASSERT releases.confirm(gen_random_uuid()) IS NULL;
 member:=releases.confirm(token);
 ASSERT member IS NOT NULL;
 ASSERT releases.confirm(token) IS NULL;
 PERFORM releases.cancel_pending(token);
 ASSERT NOT releases.request('codecalc','test@example.invalid',gen_random_uuid());
 PERFORM releases.stop(member);
END;
$$;
RESET ROLE;
INSERT INTO releases.members(project,email,confirmed)
SELECT 'codecalc','member'||i||'@example.invalid',now()-interval '2 days' FROM generate_series(1,52) i;
SET LOCAL ROLE release_sender;
DO $$
DECLARE j uuid; last_job uuid;
BEGIN
 PERFORM releases.enqueue('codecalc',now()-interval '3 days','old','old');
 ASSERT NOT EXISTS(SELECT FROM releases.due('codecalc',NULL));
 PERFORM releases.enqueue('codecalc',now()-interval '1 day','v1','notes1');
 PERFORM releases.enqueue('codecalc',now()-interval '1 day','v1','notes1');
 ASSERT (SELECT count(*) FROM releases.due('codecalc',NULL))=50;
 SELECT id INTO last_job FROM releases.due('codecalc',NULL) ORDER BY id DESC LIMIT 1;
 ASSERT (SELECT count(*) FROM releases.due('codecalc',last_job))=2;
 PERFORM releases.enqueue('codecalc',now(),'v2','notes2');
 SELECT id INTO j FROM releases.due('codecalc',NULL) LIMIT 1;
 ASSERT NOT EXISTS(SELECT FROM releases.claim('other',j));
 ASSERT EXISTS(SELECT FROM releases.claim('codecalc',j));
 ASSERT NOT EXISTS(SELECT FROM releases.claim('codecalc',j));
 PERFORM releases.delivered(j);
END;
$$;
RESET ROLE;
DO $$
DECLARE j uuid; member_id uuid;
BEGIN
 ASSERT (SELECT count(*) FROM releases.deliveries)=104;
 ASSERT (SELECT count(*) FROM releases.deliveries WHERE delivered_at IS NOT NULL)=1;
 SELECT id INTO j FROM releases.due('codecalc',NULL) LIMIT 1;
 SELECT member INTO member_id FROM releases.deliveries WHERE job=j;
 PERFORM releases.stop(member_id);
 ASSERT NOT EXISTS(SELECT FROM releases.claim('codecalc',j));
 ASSERT (SELECT count(*) FROM releases.deliveries)=102;
END;
$$;
ROLLBACK;
