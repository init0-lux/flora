# Flora

**A field guide to the FLO blockchain.** Look up a block, follow a transfer to the input that spent it, or read the data a transaction carries. Flora serves a frozen edition from ordinary static files. No wallet, account or running node is required.

[Run locally](#run-locally) · [Deploy](docs/DEPLOYMENT.md) · [Explore the frontend](apps/frontend/README.md) · [Data provenance](apps/frontend/snapshot/README.md) · [Product requirements](docs/PRD.md)

![Flora’s desktop overview with block search, a botanical illustration and recent transactions](docs/images/overview.png)

## Run locally

With Docker and the Compose plugin, run this from the repository root.

```sh
docker compose -f docker-compose.demo.yml up --build
```

Open [Flora on localhost](http://localhost:8080). To stop the demo, press Ctrl+C and run `docker compose -f docker-compose.demo.yml down`. For development without Docker, use the [pnpm setup](apps/frontend/README.md#development).

## Try three paths

<img align="right" width="246" src="docs/images/mobile.png" alt="Flora on a phone in dark mode">

**Follow a payment.** Choose **Trace a transfer**. The selected output links to its spending input by transaction ID and index. Back returns to that output. The fee and total outputs are distinct, since a transfer can include change.

**Read the ledger.** Press `/` and enter `8632197`. Inspect the block, filter its transactions and export the matching rows. Open **FLO Data** to inspect the reviewed message. Private text searches stay in memory until you choose to share one.

**Inspect a revision.** Choose **Explore Trace** to switch to a fictional FloCard account. Filter the account to one card, open a revision and switch between Timeline, Graph and Compare. Two later records reference the same update. The graph follows explicit application references, independently of how each transaction was funded.

The header identifies the edition. Settings include system, light and dark themes, compact rows, local or UTC time and exact base units. Saved records stay in the browser. Recent history is opt-in.

<br clear="right">

![An earlier FloCard record and branching updates in the synthetic Trace inspector](docs/images/trace.png)

## What the numbers mean

| Edition | Included records | Scope |
| --- | --- | --- |
| `mainnet-v1` | 31 blocks, 42 transactions, heights 8,632,169–8,632,199 | Reviewed historical interval. One public message is readable and 11 payloads are withheld. Address pages show changes within the interval because opening balances are unavailable. |
| `garden-v1` | 32 blocks, 95 transactions, heights 100–131 | Deterministic synthetic examples with known balances, a 55-transaction block, a zero-balance address and two cards. |

All confirmations and unspent states refer to the edition’s last block. One FLO equals 100,000,000 base units. The explorer keeps amounts as integers and records unknown values separately from zero. Botanical fingerprints are decorative illustrations derived from a hash. Use the full ID for verification.

## How it fits together

```mermaid
flowchart LR
    A[Reviewed FLO export] --> C[Validate and index]
    B[Synthetic fixture] --> C
    C --> D[Next.js static build]
    D --> E[HTML, local assets and manifests]
    E --> F[Static host]
    F --> G[Browser search, charts and Trace]
```

Each record has its own HTML entry under `/s/{edition}/`. The [build check](apps/frontend/scripts/check-export.ts) walks generated links and verifies the local assets. GitHub Actions checks the root and subpath builds, unit tests and Playwright journeys. Deployment is a separate step.

### Backend development

The repository also contains a Go pipeline for operators working with a FLO node. The [indexer](apps/chain-indexer) sends events over NATS JetStream to the [state writer](apps/state-writer), which projects them into [PostgreSQL](sql). The [HTTP API](apps/api) reads the projections. The published frontend uses the bundled editions even alongside those services.

Live backfill, reorg recovery, FLO data parity and API compatibility still need validation. See the [live readiness checklist](docs/prd/release.md#live-behavior) before operating those services.

[Contributing](CONTRIBUTING.md) · [Release notes](CHANGELOG.md) · [Verification](docs/VERIFICATION.md)

The repository has no project-wide licence grant. Code licensing and redistribution terms for historical data require separate decisions before a public source release. The build includes third-party notices for the bundled frontend and fonts.
