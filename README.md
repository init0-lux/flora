# Flora

Flora is a read-only explorer for the FLO blockchain. Start with a block height, transaction ID or address. From there you can follow a payment down to the output index, read the transaction’s FLO data, or export the rows behind a search.

[Open Flora](https://flora.init0.eu.org/) · [Run locally](#run-the-demo) · [Deploy static files](docs/DEPLOYMENT.md) · [Self-host live](#self-host-live) · [Verification](docs/VERIFICATION.md)

The public site is a snapshot. Try [block 8,632,197](https://flora.init0.eu.org/s/mainnet-v1/block/8632197/) for an actual spend or [the synthetic edition](https://flora.init0.eu.org/s/garden-v1/) for branching card histories.

| What you need | Where to start | Coverage |
| --- | --- | --- |
| Explore the sample or change the UI | [Static demo](#run-the-demo) or [frontend setup](apps/frontend/README.md) | Two fixed editions. No node, database or runtime API. |
| Index your own node | [Live installation](docs/LIVE.md) | Confirmed history from the configured height and the node’s mempool. Tested on [regtest](docs/VERIFICATION.md#live-explorer). Mainnet sizing and throughput remain unmeasured. |
| Integrate an application | [Read API](docs/API.md) and [OpenAPI schema](docs/api-v1.json) | Self-hosted only. The compatibility routes cover a subset of confirmed reads. |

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

## Self-host live

Bring an archival FLO Core node with RPC and `txindex=1`. Flora runs as one Go process alongside PostgreSQL 17. The process serves the browser and API on the same port and indexes blocks in order.

Copy the [settings](deployments/live.env.example) once. Fill in the private RPC endpoint, node credentials and a separate database password. The endpoint must be reachable from Docker. See the [operator guide](docs/LIVE.md) if your node listens on loopback.

```sh
cp deployments/live.env.example .env.live
chmod 600 .env.live
# Edit .env.live before starting Compose.
docker compose --env-file .env.live -f docker-compose.live.yml up -d --build
curl -fsS http://127.0.0.1:8080/api/v1/status
```

Open [Network](http://127.0.0.1:8080/network). On a new volume the index starts at genesis. Compare the indexed height and hash with Core before relying on the result. A restart resumes at the last committed block. A fork removes the displaced transactions and spends before replay.

For integration, start with a known transaction. Open `/tx/{txid}#output-0`, follow its spending input and compare both with your existing service. The [API guide](docs/API.md) covers exact units, pagination and the limited compatibility routes.

**Live messages are unreviewed.** The interface and API expose the node’s FLO data. Keep access private until you have reviewed what you intend to serve. FloCard Trace uses synthetic records in the static edition. The live explorer follows payment inputs and outputs without inferring application identities.

Use [the live Compose file](docker-compose.live.yml) for this installation. The [original stack](docker-compose.yml) keeps the older JetStream scanner, writer and Fiber API for development. The two pipelines use different schemas.

## Development

For the static frontend, use Node.js 22 or 24 and pnpm 10.28.0. From the repository root, run

```sh
cd apps/frontend
pnpm install --frozen-lockfile
pnpm dev
```

The development site runs on [localhost:3000](http://localhost:3000). The [frontend guide](apps/frontend/README.md) covers production builds, Playwright, mobile measurements and screenshots. For the Go services, start with the [contributor checks](CONTRIBUTING.md#live-explorer) and [native setup](docs/LIVE.md#native-process).

[Contributing](CONTRIBUTING.md) · [Reporting sensitive issues](SECURITY.md) · [Release notes](CHANGELOG.md) · [Product requirements](docs/PRD.md)

## Reuse

The repository has no project-wide licence grant. Review source licensing and historical data redistribution rights separately before publishing a fork. The frontend build includes third-party notices for dependencies and fonts.
