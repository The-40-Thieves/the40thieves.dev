# Real-user performance on the40thieves.dev

The hub uses the [standard web-vitals build](https://github.com/GoogleChrome/web-vitals)
and the existing shared PostHog project. On eligible pages the anonymous page-view
script loads the observers. When the document becomes hidden, a
`$web_vitals` event carries only the measurements that became available or changed.
Late observers can send an additional update while hidden. If the browser restores
the page from cache before observers load, measurement stops for that document
to avoid attributing the previous visit's buffered entries to a new visit.
INP, LCP and FCP are milliseconds. CLS is unitless. No interaction means no INP sample.

The event contains a canonical path, host, library name, a per-view random ID,
timestamp and numeric values. It omits query strings, fragments, referrers, DOM
entries and interaction targets. There is no persisted identifier or replay.
IP capture and person profiles are disabled. PostHog requests for these metrics
omit browser credentials. No metrics are queued for offline retry.

Do Not Track, Global Privacy Control, nonproduction origins, unknown paths and
pages with analytics disabled are excluded. That includes the Tool Atlas and the
Alexandria and CodeCalc playgrounds. The browser tests intercept delivery.

## Optional Google Analytics

The footer's **Analytics preferences** dialog controls Google Analytics separately
from the anonymous counters. On eligible production pages the Google tag loads
only when this browser has saved an explicit opt-in. Closing the dialog does
nothing. Do Not Track and Global Privacy Control override the stored choice.
Withdrawing clears the preference and the two GA cookies, disables the measurement
ID and reloads active pages. A storage change also updates other open tabs.

Keep the Cloudflare configuration rule that disables Google tag gateway for
`the40thieves.dev`. The gateway can inject a first-party script before the
site checks consent, including on excluded pages. When verifying production
in a fresh browser, check for the absence of `/czgv/` requests as well as
requests to Google before opting in.

The site uses the container from the .dev setup wizard, `GTM-KMX8H9GK`. It already
initializes `G-CT1Q29QSHG`, so keep page view configuration in one place. The site
queues a canonical page URL without query or fragment, a blank referrer and
denied advertising consent before the Google script loads. Recheck the destination,
cookie names and events before publishing changes to the container. The Playwright
tests in `apps/hub/e2e/google-analytics.spec.ts` intercept the tag locally.

## Statsig visual gates

Only the browser client key belongs in `PUBLIC_STATSIG_CLIENT_KEY`. The production
build reads it from the GitHub Actions production environment. For a local build,
use the ignored `apps/hub/.env.local`. Leave the variable unset to omit the key
and the extra connection permission. Keep Console API credentials in Siggy.

After page load, eligible production views request flag values from
`https://featureassets.org/v1/initialize`. As with any direct request the provider
can see the connection's IP address. The client uses a separate random ID per
view, omits credentials and referrers, disables storage and event logging, then
shuts down. No session replay, automatic capture or experiment exposures are
collected. Percentage rollouts can assign a returning visitor differently.

Both gates were enabled for all eligible views on 2026-12-30. The fallback
remains off. `hub_stronger_focus_rings` increases the keyboard outline width
to 3px, including the search field. `hub_search_selection_marker` marks both
edges of the selected search result. Disable either gate in Statsig to return new page loads to the
original styling. Missing keys, blocked requests and unknown gates retain the
original styling. Removing the production variable and rebuilding stops requests.

Check configuration with `siggy config` and the two gates with `siggy gates list`.
The browser tests in `apps/hub/e2e/vitals.spec.ts` exercise an enabled response
locally and intercept all outgoing requests. CI uses a placeholder client key.

## Check the seven-day interaction target

Use the following query in the shared PostHog SQL editor. Keep the host filter.
The ID is unique to a page view and changes after a back-forward cache restore.
Take the latest **non-null** INP per view so repeatedly hiding a tab does not
inflate its weight. A later update can be lower than an earlier estimate.

```sql
SELECT count() AS views_with_inp, round(quantile(0.75)(inp_ms), 0) AS p75_inp_ms
FROM (
  SELECT distinct_id, argMax(toFloat(properties.$web_vitals_INP_value), timestamp) AS inp_ms
  FROM events
  WHERE event = '$web_vitals'
    AND properties.$host = 'the40thieves.dev'
    AND properties.$lib = 'the40thieves-hub'
    AND properties.$web_vitals_INP_value IS NOT NULL
    AND timestamp >= now() - INTERVAL 7 DAY AND timestamp <= now()
  GROUP BY distinct_id
)
```

The target is p75 INP at or below 200 ms. Report the time window and count with
the percentile. A null result indicates missing data. A few visits can confirm
delivery but cannot establish representative field performance. To investigate
one page, add a `properties.$pathname` filter inside the inner query.

Keep synthetic Lighthouse results separate. The production hostname guard
prevents the local Lighthouse build from sending analytics.
