# Benchmark reports and release verification

The benchmark pages use published snapshots. They never contact a model or run a benchmark on a visitor’s device. To update a result, check the method, test corpus, exclusions and environment at a specific upstream commit. Update the report and source links together in `apps/hub/src/lib/benchmarks.ts`. Keep the date of the measurement distinct from the revision containing the published results.

- [Alexandria routing](https://github.com/The-40-Thieves/alexandria-mcp/blob/61d8d746e1e76ed71d3e7b93b8bababab97e4ab8/docs/routing-eval.md) uses the BM25 baseline. Of 81 queries, 66 had a visible expected source.
- [Reliquary-TC retrieval](https://github.com/The-40-Thieves/reliquary-tc/blob/7369c2c812eb9981f89456ddd376a893860fb1ca/packages/server/eval/perf/baseline.small.provenance.json) uses the five-sample median for a 100-note synthetic vault. The linked revision publishes aggregate data. To reproduce the run, check out the [measured commit](https://github.com/The-40-Thieves/reliquary-tc/tree/97b937482863c748db72ff34c163537e5c43d2a5) identified by `measuredAtSha` before installing dependencies.

The [earlier Reliquary run](https://github.com/The-40-Thieves/reliquary-tc/blob/4e97743970f16a311817e0b0d3de83e9295aa81c/packages/server/eval/perf/baseline.small.provenance.json)
used the same small retrieval harness, 100 notes, 200 chunks, five isolated samples and cutoff of ten.
On September 30 the 16:42 and 18:18 UTC runs both recorded recall of 0.96 and nDCG of
0.8414330514255118. The host calibration differed, so the comparison excludes indexing speed.
Review the measured revisions and harness again before changing the pinned pair in `previousScore`.

The site emits HTML and Markdown only for listed projects with a benchmark path in the manifest. Run the hub build before the browser tests in `apps/hub/e2e/benchmarks.spec.ts`.

## Verify the latest CodeCalc release

Run `pnpm verify:release` from the repository root with an authenticated GitHub CLI. The command resolves the latest stable tag once, downloads the checksum file to a temporary folder and uses [GitHub CLI](https://cli.github.com/manual/gh_attestation_verify) to check its build provenance against the CodeCalc repository, release workflow and tag. It compares the signed list with the complete release inventory and checks the SHA-256 digest of every listed file.

It also verifies the separate attestation for the CycloneDX JSON file and checks for a nonempty component list. This is a basic inventory check. It does not validate every CycloneDX schema rule or assess the listed dependencies. The script never installs or runs the downloads. It cleans up after success or a handled failure. Interrupting the process can leave a `codecalc-check-` folder in the system temporary directory.

The read-only `Verify CodeCalc release` workflow runs on changes to the verifier, on manual dispatch and on Wednesdays at 07:41 UTC. A failure leaves the current deployment in place. Inspect the failing tag and asset, then distinguish a download error from a missing attestation, inventory change or digest mismatch. Rerun transient failures. Investigate persistent mismatches in the publishing repository before recommending a download.

Other projects display the files they publish. Enabling another verifier requires checking the project’s published evidence and expected signing identity independently.
