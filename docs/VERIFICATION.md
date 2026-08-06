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
