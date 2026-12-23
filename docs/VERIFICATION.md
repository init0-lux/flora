# Explorer verification

The first sections cover the [public snapshot](https://flora.init0.eu.org/). [Live explorer](#live-explorer) covers the separate self-hosted build. The [release requirements](prd/release.md) describe the wider acceptance targets.

## Reproduce

Use the [frontend commands](../apps/frontend/README.md#verify-and-preview) for lint, type checking, unit tests, export and Chromium. The [workflow](../.github/workflows/explorer.yml) defines root and subpath jobs. Run the [Docker demo](DEPLOYMENT.md) for the compressed serving configuration and performance measurements.

| Area | Evidence |
| --- | --- |
| Data | [Unit checks](../apps/frontend/tests) cover ordered membership, exact outpoints and balances, incomplete records, ambiguous search, Trace branches, text handling and the approved source. Stress fixtures exercise 1,000 transactions, 250 outputs and encoding 10,000 CSV rows. |
| Export | [The verifier](../apps/frontend/scripts/check-export.ts) checks 318 pinned destinations plus root and 404. The clean-archive Docker rehearsal also fetched all 318 route entries over HTTP. Both manifest inventories matched file sizes and SHA-256 digests. |
| Browser | [Playwright journeys](../apps/frontend/e2e) exercise search, navigation, charts, filters, CSV, QR, local storage, original messages and Trace. The Trace regression holds the account request open while clicking Compare on the outgoing card. A network guard covers a separate tour and a full minute of idle observation. |
| Layout | Reflow checks use widths of 320, 390, 768, 1024 and 1440 CSS pixels. Automated axe checks flag serious and critical issues on selected phone and desktop pages. |
| Hosting | The production build was exercised at the origin root and mounted at `/flora/`. The one-service Docker demo started from a Git archive without a FLO node or database. |

## Mobile measurements

Five cold Chromium runs per page against the local Nginx demo. The [measurement script](../apps/frontend/scripts/measure.mjs) uses a 390 × 844 viewport, 4× CPU throttling, 150 ms latency, 1.6 Mbps down and 0.75 Mbps up. These are lab results. The click metric samples one action per page and includes the next frame after its result appears.

| Mainnet page | Median largest contentful paint | Median layout shift | Estimated gzip JS | Median transfer including fonts | Sampled p95 interaction |
| --- | ---: | ---: | ---: | ---: | ---: |
| Overview | 584 ms | 0.002 | 168.5 KiB | 379.6 KiB | 75 ms |
| Busiest block | 568 ms | 0.073 | 178.0 KiB | 387.8 KiB | 39 ms |
| Reviewed transaction | 612 ms | 0.001 | 180.7 KiB | 389.8 KiB | 45 ms |

## Review notes

- Resolved a small-screen headline overlap, missing keyboard focus after closing menus and incorrect focus on return to a funding output.
- Fixed a server and browser date formatting difference that caused a second homepage render. Enabled text compression and adjusted mobile rows to reduce layout shifts during font loading.
- Kept the reviewed mainnet interval small. The synthetic edition demonstrates larger collections and branching application history. Earlier context in Trace never changes the totals.
- The GitHub Pages workflow checks the homepage and a direct block link after deployment. Source licensing, data permissions and a usability study remain open. Independent screen-reader testing and physical Safari and Firefox checks remain open. The live build has separate checks below.

## Desktop and mobile review

Compared 41 page and interaction states at 1360 and 390 CSS pixels in Playwright Chromium. These cover each page type, both editions, dialogs, filters, exports, missing links, address tabs and both Trace scopes. A separate browser sweep checked every pinned URL at 320, 390 and 1360 pixels for page-level horizontal overflow. The [browser tests](../apps/frontend/e2e) retain checks for the main regressions.

| Surface | What to check |
| --- | --- |
| Search and navigation | Open a missing ID, inspect coverage, try an included record and return with Back. Compare the green snapshot label with the amber synthetic label. |
| Lists and details | Reveal a full ID, copy it, page through a busy block, follow the selected output and return. The table must never constrain a modal. |
| Addresses and charts | Keep long transaction links separate in Overview. Confirm a synthetic QR is labelled and chart links have accessible names matching displayed values. |
| FLO Data and Trace | Toggle readable messages, open a supported history, select a branch and inspect its earlier context. Different cards and opaque payloads must never produce inferred field changes. |
| Recovery | Check an unavailable edition, out-of-range record, empty collection and historical mempool link. Each should explain the limit and offer a useful next action. |

## Live explorer

The [self-hosted installation](LIVE.md) was tested with PostgreSQL 17 and an isolated FLO Core regtest node from [RanchiMall’s release](https://github.com/ranchimall/FLO-wallet-core/releases/tag/v0.15.2.1.1-beta). The final test chain contained 128 blocks including genesis and 130 transactions. All transfers used disposable test funds.

| Check | Local result |
| --- | --- |
| Initial index and restart | The two-service Compose project started from a fresh volume, matched the node hash at height 126 and resumed after recreating the explorer. |
| Accounting | A message transfer spent index zero. The recipient gained 32,109 base units and the fee was 4,320. A second transaction appeared in the mempool and confirmed at height 127. |
| Backup and fork | Restored a PostgreSQL custom dump into a second database, ran a separate explorer against it and compared both tips. Invalidating the last block removed the second credit and returned its transaction to the mempool. Header height stayed ahead, so readiness correctly stayed false. Reconsidering the block restored the credit exactly once on both installations. |
| Dependency failures | Disconnected RPC until the worker reported unavailable. Readiness and unversioned reads returned 503. Committed versioned history stayed readable. With PostgreSQL stopped, health returned 200 and both readiness and address history returned 503. Recovery resumed without resetting state. |
| Browser | [Chromium smoke check](../apps/frontend/scripts/check-live.ts) passed at 360 and 1280 pixels against the packaged service, including search, cold input and output anchors, paging, address tabs, unspent outputs, messages, network, a missing record and a pending transaction. |
| Automated regression | [Database checks](../packages/live/index_test.go) cover same-height, shorter and multi-block forks, restart and atomic rollback on bad blocks. [Read checks](../packages/live/http_test.go) exercise pinned pages, clipped coverage, missing data, storage failure and the limited adapter. [CI configuration](../.github/workflows/live.yml) supplies PostgreSQL for these tests. |

A regtest restore checks mechanics. It cannot establish mainnet storage, catch-up time, public throughput or partner acceptance. The original JetStream services use a different schema and have their own failure modes.

## Read-only integration assessment

For a RanchiMall evaluation, start with one link from staging to a known transaction and keep the existing service as a fallback.

| Decision | Evidence still needed |
| --- | --- |
| Open real records | Compare block hash, ID, output index and cold links against the partner’s reference service on the same mainnet tip. |
| Use application reads | Replay approved samples through [address pagination](https://github.com/ranchimall/standard-operations/blob/master/floBlockchainAPI.js#L771-L805) and [message extraction](https://github.com/ranchimall/standard-operations/blob/master/floBlockchainAPI.js#L891-L911). Check the [adapter limits](API.md#compatibility-boundary) including confirmed-only history. |
| Rely on balances | Complete a mainnet backfill, compare active and fully spent addresses, and measure lag, restore time and request latency under representative load. |
| Use real FloCard history | Agree on identity, revision and privacy rules with the application owner. Test controlled examples with two cards, a missing reference and competing successors. Keep verification and revocation decisions with the issuer. |
