# Per-project release updates

Email is off by default. RSS works independently. Deploying the website alone should neither collect addresses nor send messages.

## Preview

Use a fresh, isolated Neon branch. As its migration owner run `release-subscriptions.sql` once and then `release-subscriptions.test.sql`. The second script temporarily grants the two roles to its test operator and rolls its data and grants back. It assumes an empty schema. Drop the disposable branch when finished or run both bodies within one outer transaction that rolls back, omitting the individual transaction controls. Do not run the test against production.

## Activation

1. After approval, apply the migration once. Use two dedicated logins with inherited membership in just one role each. The site login receives `release_signup` and the delivery login receives `release_sender`. Keep the database owner and the existing publication and stack credentials separate.
2. Configure the production Worker with `NEON_RELEASE_SIGNUP_URL`, `RELEASE_TURNSTILE_SECRET`, `RELEASE_RESEND_KEY` and `RELEASE_SENDER`. Use a verified sender and a Turnstile widget scoped to the40thieves.dev. The rate binding limits requests per IP. Only publish the build variable `PUBLIC_RELEASE_SITEKEY` when confirmation mail and delivery are ready.
3. Run `node apps/hub/scripts/release-emails.ts` in a trusted post-deployment environment with `NEON_RELEASE_SENDER_URL`, `RELEASE_RESEND_KEY`, `RELEASE_SENDER`, `GITHUB_SHA` and `RELEASE_EMAIL_ENABLED=true`. The sender checks the deployed manifest against the expected production revision. Each run processes at most 50 eligible addresses per project for its latest release. Repeat for additional batches. Keep the sender out of preview and PR jobs.
4. To pause, disable the sender and remove the public widget key on the next build. Keep the signup database binding so existing unsubscribe links continue working.

Requests are scoped to one listed project. Confirmation stores a digest, requires a POST, expires after 24 hours and is single-use. Pending requests can be retried after 15 minutes and expired rows are removed on the next request. A release must postdate confirmation. Delivery records the published timestamp after provider acceptance and uses a stable idempotency key on retry. A one-click unsubscribe POST deletes that membership. Keep addresses, query strings and provider responses out of logs.
