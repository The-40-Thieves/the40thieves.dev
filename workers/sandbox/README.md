# CodeCalc sandbox

[CodeCalc on the hub](https://the40thieves.dev/codecalc/try/) embeds the [16-bit register](https://sandbox.the40thieves.dev/codecalc/). Visitors can also use the register directly. The calculator runs locally and has no server API. It does not execute user code.

## Browser boundary

The Worker serves static assets via the ASSETS binding. It forwards the path and read method only. The sandbox rules in [the header policy](../../security/headers.policy.json) apply to success, redirect and error responses. The hub alone may embed a sandbox document. The hub keeps its normal headers. The iframe does not require shared memory.

The [v1 contract](public/contract/v1.schema.json) allows three strings. The frame announces readiness after rendering. The hub sends the current theme and subsequent changes. Each listener checks the exact origin, window, direction and value. Rejections log a fixed warning. Inputs, results and credentials stay outside this channel.

## Checks and release

Run `pnpm build`, then `pnpm --filter hub exec playwright test sandbox.spec.ts`. Playwright serves both Workers locally and maps them to their production origins inside the test browser. The test covers both themes, invalid messages and calculator operations. Ordinary PR previews offer the standalone link because they are outside the allowed parent origin.

Deploy publishes and audits the sandbox before updating the hub. If that audit fails, check the custom domain, the asset paths and the response headers before rerunning the job. Keep existing message versions working until all parent pages have moved off them. After provisioning a new custom domain, verify the Cloudflare DNS snapshot against the account.
