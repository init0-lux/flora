# Flora

Flora is a read-only explorer for the FLO blockchain. Start with a block height, transaction ID or address. From there you can follow a payment down to the output index, read the transaction’s FLO data, or export the rows behind a search.

[Run the demo](#run-the-demo) · [Deploy static files](docs/DEPLOYMENT.md) · [Backend](#backend) · [Verification](docs/VERIFICATION.md)

![Flora showing the mainnet capture, search and recent transactions](docs/images/overview.png)

## Run the demo

From the repository root, with Docker Compose installed, run

```sh
docker compose -f docker-compose.demo.yml up --build
```

Open [localhost:8080](http://localhost:8080). The container serves prebuilt files on loopback. It needs no FLO node, database or API key. Set `FLORA_DEMO_PORT` if port 8080 is taken. Stop it with `docker compose -f docker-compose.demo.yml down`.

<img align="right" width="225" src="docs/images/mobile.png" alt="Flora on a phone in dark mode">

### Check a transaction

1. Press `/`, enter `8632197` and open the block. The transaction list preserves the order in the block, starting at position zero.
2. Return to the overview and choose **Trace a transfer**. Open the spending input, then go back. The selected output should still be in view. This link is the pair `(txid, output index)`. The address alone cannot tell you which output was spent.
3. Open **FLO Data** and select **Readable only**. The capture includes twelve message-bearing transactions. One message passed review. The other eleven payloads are absent from the published files.

A transaction’s total outputs can include change. An address’s net change during the capture tells you how much it received minus how much it spent. You need an opening balance to turn that into a balance at the cutoff.

<br clear="right">

### Follow a card revision

Choose **Explore Trace** to open a synthetic FloCard account. Filter to `HERBARIUM-01`, follow the first update and open **Graph**. Two later updates reference the same record. Both branches are visible. A payment input and a reference inside an application message answer different questions.

![A FloCard revision with two successors and an earlier reference](docs/images/trace.png)

## What the static site contains

| Edition | Coverage | What you can establish |
| --- | --- | --- |
| `mainnet-v1` | 31 blocks, 42 transactions, heights 8,632,169–8,632,199 | Historical activity within the interval. Opening balances are unknown. |
| `garden-v1` | 32 synthetic blocks, 95 transactions, heights 100–131 | Known balances, a busy block, a fully spent address and two fictional cards. |

Confirmations and spend status are relative to the last included block. Amounts are integers in units of 0.00000001 FLO. The header identifies the edition and record URLs include it, so a saved link retains its meaning across releases.

The [source notes](apps/frontend/snapshot/README.md) explain what was collected and withheld. The [build](apps/frontend/scripts/publish.ts) validates the input before Next.js exports the site. The [export check](apps/frontend/scripts/check-export.ts) walks record links and assets. For static hosting, publish the contents of `apps/frontend/out/` and preserve the nested paths and custom 404 page.

## Backend

The Go services are a development pipeline. The [scanner](packages/indexer/scanner.go) polls a separately managed FLO Core node over JSON-RPC. [JetStream](packages/eventbus) carries block and mempool events to the [writer](packages/writer/writer.go). The writer updates [PostgreSQL](sql/migrations), which serves the [HTTP API](apps/api/main.go).

The root Compose stack still serves the static frontend. Starting it against an empty database skips historical blocks because the scanner initializes at the node tip. A healthy HTTP process alone tells you nothing about whether the address history is complete. See the [integration assessment](docs/VERIFICATION.md#read-only-integration-assessment) for the outstanding checks.

## Development

Use Go 1.25 for the services and Node.js 22 or 24 with pnpm 10.28 for the frontend.

```sh
go test ./...
cd apps/frontend
pnpm install --frozen-lockfile
pnpm dev
```

The development site runs on [localhost:3000](http://localhost:3000). The [frontend guide](apps/frontend/README.md) covers production builds, Playwright, mobile measurements and screenshot generation.

[Contributing](CONTRIBUTING.md) · [Release notes](CHANGELOG.md) · [Product requirements](docs/PRD.md)

## Reuse

The repository has no project-wide licence grant. Review source licensing and historical data redistribution rights separately before publishing a fork. The frontend build includes third-party notices for dependencies and fonts.
