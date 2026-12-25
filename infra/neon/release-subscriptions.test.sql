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
 ASSERT releases.confirm(token)=member;
 PERFORM releases.cancel_pending(token);
 ASSERT NOT releases.request('codecalc','test@example.invalid',gen_random_uuid());
 PERFORM releases.stop(member);
 ASSERT releases.confirm(token) IS NULL;
END;
$$;
RESET ROLE;
DO $$
DECLARE original uuid:=gen_random_uuid(); replacement uuid:=gen_random_uuid(); recovered uuid;
BEGIN
 ASSERT releases.request('codecalc','retry@example.invalid',original);
 UPDATE releases.members SET requested=now()-interval '16 minutes';
 UPDATE releases.proofs SET issued=now()-interval '16 minutes';
 ASSERT releases.request('codecalc','retry@example.invalid',replacement);
 PERFORM releases.cancel_pending(replacement);
 ASSERT releases.confirm(replacement) IS NULL;
 recovered:=releases.confirm(original);
 ASSERT recovered IS NOT NULL;
 UPDATE releases.members SET confirmed=now()-interval '5 minutes';
 ASSERT releases.confirm(original)=recovered;
 ASSERT (SELECT confirmed FROM releases.members WHERE stop_id=recovered)=now()-interval '5 minutes';
 UPDATE releases.proofs SET issued=now()-interval '25 hours';
 ASSERT releases.confirm(original) IS NULL;
 PERFORM releases.stop(recovered);
END;
$$;
INSERT INTO releases.members(project,email,confirmed)
SELECT 'codecalc','member'||i||'@example.invalid',now()-interval '2 days' FROM generate_series(1,52) i;
SET LOCAL ROLE release_sender;
DO $$
DECLARE j uuid; last_job uuid;
 v1 jsonb := jsonb_build_object('published_at',now()-interval '1 day','tag','v1','url','notes1');
 v2 jsonb := jsonb_build_object('published_at',now(),'tag','v2','url','notes2');
BEGIN
 PERFORM releases.reconcile('codecalc',jsonb_build_array(jsonb_build_object('published_at',now()-interval '3 days','tag','old','url','old')));
 ASSERT NOT EXISTS(SELECT FROM releases.due('codecalc',NULL));
 PERFORM releases.reconcile('codecalc',jsonb_build_array(v1));
 PERFORM releases.reconcile('codecalc',jsonb_build_array(v1));
 ASSERT (SELECT count(*) FROM releases.due('codecalc',NULL))=50;
 SELECT id INTO last_job FROM releases.due('codecalc',NULL) ORDER BY id DESC LIMIT 1;
 ASSERT (SELECT count(*) FROM releases.due('codecalc',last_job))=2;
 SELECT id INTO j FROM releases.due('codecalc',NULL) LIMIT 1;
 PERFORM releases.reconcile('codecalc','[]');
 ASSERT NOT EXISTS(SELECT FROM releases.due('codecalc',NULL));
 ASSERT NOT EXISTS(SELECT FROM releases.claim('codecalc',j));
 PERFORM releases.reconcile('codecalc',jsonb_build_array(v1,v2));
 ASSERT NOT releases.needs_review('codecalc');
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
 SELECT id INTO j FROM releases.due('codecalc',NULL) LIMIT 1;
 ASSERT EXISTS(SELECT FROM releases.claim('codecalc',j));
 PERFORM releases.refused(j,1,false);
 ASSERT (SELECT first_attempt IS NULL AND last_refusal=1 FROM releases.deliveries WHERE job=j);
 UPDATE releases.deliveries SET ready_at=now() WHERE job=j;
 ASSERT EXISTS(SELECT FROM releases.claim('codecalc',j));
 PERFORM releases.refused(j,1,false);
 ASSERT (SELECT first_attempt IS NOT NULL FROM releases.deliveries WHERE job=j);
 UPDATE releases.deliveries SET ready_at=now(),first_attempt=now()-interval '22 hours' WHERE job=j;
 ASSERT EXISTS(SELECT FROM releases.claim('codecalc',j));
 PERFORM releases.refused(j,3,false);
 ASSERT (SELECT first_attempt=now()-interval '22 hours' AND last_refusal=3 FROM releases.deliveries WHERE job=j);
 UPDATE releases.deliveries SET ready_at=now(),first_attempt=now()-interval '24 hours' WHERE job=j;
 ASSERT releases.needs_review('codecalc');
 ASSERT NOT EXISTS(SELECT FROM releases.due('codecalc',NULL) WHERE id=j);
 ASSERT NOT EXISTS(SELECT FROM releases.claim('codecalc',j));
 PERFORM releases.delivered(j);
 ASSERT NOT releases.needs_review('codecalc');
 SELECT id INTO j FROM releases.due('codecalc',NULL) LIMIT 1;
 ASSERT EXISTS(SELECT FROM releases.claim('codecalc',j));
 PERFORM releases.refused(j,1,true);
 UPDATE releases.deliveries SET ready_at=now() WHERE job=j;
 ASSERT (SELECT invalid_at IS NOT NULL AND first_attempt IS NULL FROM releases.deliveries WHERE job=j);
 ASSERT NOT EXISTS(SELECT FROM releases.due('codecalc',NULL) WHERE id=j);
 ASSERT NOT EXISTS(SELECT FROM releases.claim('codecalc',j));
END;
$$;
ROLLBACK;
