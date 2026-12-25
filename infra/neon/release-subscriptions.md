# Per-project release updates

Email is off by default. RSS works independently. Deploying the website alone should neither collect addresses nor send messages.

## Preview

Use a fresh, isolated Neon branch. As its migration owner run `release-subscriptions.sql` once and then `release-subscriptions.test.sql`. The second script temporarily grants the two roles to its test operator and rolls its data and grants back. It assumes an empty schema. Drop the disposable branch when finished or run both bodies within one outer transaction that rolls back, omitting the individual transaction controls. Do not run the test against production.

## Activation

1. After approval, apply the migration once. Use two dedicated logins with inherited membership in just one role each. The site login receives `release_signup` and the delivery login receives `release_sender`. Keep the database owner and the existing publication and stack credentials separate.
2. Configure the production Worker with `NEON_RELEASE_SIGNUP_URL`, `RELEASE_TURNSTILE_SECRET`, `RELEASE_RESEND_KEY` and `RELEASE_SENDER`. Use a verified sender and a Turnstile widget scoped to the40thieves.dev. The rate binding limits requests per IP. Set the production environment variable `PUBLIC_RELEASE_SITEKEY` and enable `RELEASE_EMAIL_ENABLED` only when confirmation mail and delivery are ready. The production build requires both.
3. Run `node apps/hub/scripts/release-emails.ts` in a trusted post-deployment environment with `NEON_RELEASE_SENDER_URL`, `RELEASE_RESEND_KEY`, `RELEASE_SENDER`, `GITHUB_SHA` and `RELEASE_EMAIL_ENABLED=true`. The sender checks the deployed manifest against the expected production revision. Each run also reads published GitHub release history to recover missed tags. Jobs are unique by membership and tag. Pages contain at most 50 job IDs. The sender rechecks membership and leases each job immediately before delivery. Other jobs continue when a recipient fails. Retry failed jobs after 15 minutes. Keep the sender out of preview and PR jobs.
4. To pause, disable the sender and remove the public widget key on the next build. Keep the signup database binding so existing unsubscribe links continue working.

Requests are scoped to one listed project. Confirmation stores a digest, requires a POST, expires after 24 hours and is single-use. Pending requests can be retried after 15 minutes and expired rows are removed on the next request. A release must postdate confirmation. A failed confirmation cancels the exact pending proof so the user can immediately retry. Delivery uses a stable idempotency key and marks a job complete on provider acceptance. Private links put the token in the fragment. The page removes it from browser history and submits it in the POST body after a click. Unsubscribing deletes the membership and its jobs. The link is shown immediately after confirmation and in each release email. The browser flow requires JavaScript. This version omits automatic one-click email headers because a mail client would have to send a bearer token in the logged request URL. Keep addresses, query strings and provider responses out of logs.
