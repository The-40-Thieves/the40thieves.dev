# CodeCalc sandbox

[CodeCalc on the hub](https://the40thieves.dev/codecalc/try/) embeds the [standalone playground](https://sandbox.the40thieves.dev/codecalc/). Python, R and WebAssembly execute locally after Run. The 16-bit register needs no runtime download. There is no execution or session API.

## Running and saving

The editor starts in Python on standard and high-memory devices. Devices reporting less than 2 GB start in WebAssembly and discard the interpreter after each run. Other devices keep the active interpreter warm. Switching languages, restoring a script, resetting the example, pressing Stop or reaching the 15-second execution limit ends the session. WebAssembly input uses WAT with a zero-argument export named `run`. Python and R use the packaged standard libraries. Network package installation is unavailable.

Open the standalone app online and run each desired language once before disconnecting. The service worker stores the shell in Cache Storage and the verified runtime archives in the origin private file system. A browser without writable private storage can run from memory. Browser eviction, private windows and storage partitioning can affect availability. Remove offline runtimes deletes the archives. Forget saved script removes the selected language’s localStorage copy.

Share encodes the language and current source in the standalone URL fragment. Anyone with the link can read it. Variables, saved scripts and output stay out of the link. Review unfamiliar code before running it and keep secrets out of the editor. Code can access the sandbox origin’s worker APIs and storage.

## Browser boundary

The Worker serves static assets via the ASSETS binding. It forwards the path and read method only. The sandbox rules in [the header policy](../../security/headers.policy.json) apply to success, redirect and error responses. The hub alone may embed a sandbox document. The hub keeps its normal headers. The iframe does not require shared memory.

The [v1 contract](public/contract/v1.schema.json) allows three strings. The frame announces readiness after rendering. The hub sends the current theme and subsequent changes. Each listener checks the exact origin, window, direction and value. Rejections log a fixed warning. Inputs, results and credentials stay outside this channel.

Only the service worker may download the three exact npm archives. It verifies the length and SHA-512 digest before unpacking fresh or stored bytes. The runner uses WebAssembly compilation. Only the nested webR worker gets JavaScript evaluation for its numerical libraries, with scripts and connections restricted to its local runtime directory. Its communication channel uses postMessage.

For upstream source and license details see [Pyodide](https://github.com/pyodide/pyodide), [webR](https://github.com/r-wasm/webr) and [WABT](https://github.com/WebAssembly/wabt). When updating a runtime, check the npm tarball, size, integrity, entry paths and license, then update the package table in `sw.js`, the header policy, displayed download size and browser test together.

## Local project workspaces

The two paths under `public/local` use the existing theme contract. Only the Audio Forge engine worker needs WebAssembly compilation. No audio or search terms go to the hub.

- Reliquary-TC uses the browser entry under `packages/server/src/browser`. Run the build in its README, copy `search.mjs` to `public/local/reliquary-tc/` and format with this repository's Prettier. The worker builds a memory-only index over 200 generated notes. It has no vault permissions, model weights or network search.
- Audio Forge uses the upstream `browser` crate. Run its locked build, native comparison and notices generator. Copy the resulting module as `public/local/audio-forge/forge-0.1.0.wasm` and include the generated `THIRD-PARTY.txt`. The host decodes to 48 kHz. Mid and side use WebGPU when available with a CPU fallback. The Rust limiter runs offline in a worker. An AudioWorklet attenuates playback to one quarter of the sample amplitude.
- Include each repository's license and notice alongside the build. Compare digests with the upstream outputs before refreshing `tests/browser-artifacts.test.ts`. Run the hub's `browser-builds.spec.ts` and `instruments.spec.ts` against both local Workers before deploying the sandbox first.

## Checks and release

After editing shell assets, run `node scripts/codecalc-shell.ts` to refresh the cache version and integrity manifest. Run `pnpm build`, then `pnpm --filter hub exec playwright test sandbox.spec.ts codecalc.spec.ts`. Playwright serves both Workers locally. It maps the two production origins to local assets for theme, message and register checks. Runtime tests use a fresh localhost context with access to the npm registry, then go offline. Ordinary PR previews offer the standalone link because they are outside the allowed parent origin.

Deploy publishes and audits the sandbox before updating the hub. If that audit fails, check the custom domain, the asset paths and the response headers before rerunning the job. Keep existing message versions working until all parent pages have moved off them. After provisioning a new custom domain, verify the Cloudflare DNS snapshot against the account.
