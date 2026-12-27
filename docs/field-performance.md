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
