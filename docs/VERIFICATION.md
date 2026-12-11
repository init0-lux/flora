# Static explorer verification

The checks here cover the local static portfolio build. [Release requirements](prd/release.md) also describe later live-service work and broader manual testing.

## Reproduce

Use the [frontend commands](../apps/frontend/README.md#verify-and-preview) for lint, type checking, unit tests, export and Chromium. The [workflow](../.github/workflows/explorer.yml) defines root and subpath jobs. Run the [Docker demo](DEPLOYMENT.md) for the compressed serving configuration and performance measurements.

| Area | Evidence |
| --- | --- |
| Data | [Unit checks](../apps/frontend/tests) cover ordered membership, exact outpoints and balances, incomplete records, ambiguous search, Trace branches, text handling and the approved source. Stress fixtures exercise 1,000 transactions, 250 outputs and encoding 10,000 CSV rows. |
| Export | [The verifier](../apps/frontend/scripts/check-export.ts) checks 318 pinned destinations plus root and 404. The clean-archive Docker rehearsal also fetched all 318 route entries over HTTP. Both manifest inventories matched file sizes and SHA-256 digests. |
| Browser | [Playwright journeys](../apps/frontend/e2e) exercise search, navigation, charts, filters, CSV, QR, local storage, original messages and Trace. A network guard covers a separate tour and a full minute of idle observation. |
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
- Before public release, review source and data permissions, test the chosen host and collect usability feedback. Independent screen-reader testing and physical Safari and Firefox checks remain open. Live ingestion, reorg recovery and real FloCard identity mapping require their own validation.

## Desktop and mobile review

Compared 41 page and interaction states at 1360 and 390 CSS pixels in Playwright Chromium. These cover each page type, both editions, dialogs, filters, exports, missing links, address tabs and both Trace scopes. A separate browser sweep checked every pinned URL at 320, 390 and 1360 pixels for page-level horizontal overflow. The [browser tests](../apps/frontend/e2e) retain checks for the main regressions.

| Surface | What to check |
| --- | --- |
| Search and navigation | Open a missing ID, inspect coverage, try an included record and return with Back. Compare the green snapshot label with the amber synthetic label. |
| Lists and details | Reveal a full ID, copy it, page through a busy block, follow the selected output and return. The table must never constrain a modal. |
| Addresses and charts | Keep long transaction links separate in Overview. Confirm a synthetic QR is labelled and chart links have accessible names matching displayed values. |
| FLO Data and Trace | Toggle readable messages, open a supported history, select a branch and inspect its earlier context. Different cards and opaque payloads must never produce inferred field changes. |
| Recovery | Check an unavailable edition, out-of-range record, empty collection and historical mempool link. Each should explain the limit and offer a useful next action. |

## Read-only integration assessment

A partner can evaluate pinned links to included examples. A live rollout needs separate evidence. The following assessment uses RanchiMall’s public client as an example, without assuming a private integration agreement.

| Decision | Evidence needed before routing traffic |
| --- | --- |
| Open a real transaction from a partner app | Serve arbitrary in-scope transaction IDs and preserve input or output anchors on cold visits. Verify the same block hash and index on the partner’s reference service. The [bundled interval](../apps/frontend/snapshot/README.md) only covers 31 mainnet blocks. |
| Use Flora for application reads | Test [address pagination](https://github.com/ranchimall/standard-operations/blob/master/floBlockchainAPI.js#L771-L805) and [FLO message extraction](https://github.com/ranchimall/standard-operations/blob/master/floBlockchainAPI.js#L891-L911) against captured, approved fixtures. The [Go routes](../apps/api/main.go) differ. The [RPC model](../packages/flo/types.go) and [transaction response](../apps/api/transactions.go) omit `floData`. Input and output address shapes also differ. |
| Trust balances and history | A database error can produce a zero balance in the [address handler](../apps/api/addresses.go). Separate failure from zero and prove backfill, restart, fork recovery and lag detection against a known chain. Follow the [live release checks](prd/release.md). |
| Use real FloCard history | Agree on identity, revision and privacy rules with the application owner. Test controlled examples with two cards, a missing reference and competing successors. Keep verification and revocation decisions with the issuer. |

Start with a read-only link from one staging workflow to a known transaction. Compare the history with the existing service and keep the original link available as a fallback. Leave broadcasts and application-specific token or credential logic with their existing services.
