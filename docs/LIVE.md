# Run a live FLO explorer

Run Flora against your own node to look up records outside the [public snapshot](DEPLOYMENT.md). The [regtest rehearsal](VERIFICATION.md#live-explorer) covers indexing, fork recovery and restore. Measure storage, sync time and request latency on your own chain before routing traffic.

```text
browser ─── same origin ──► Flora (Go) ──► PostgreSQL 17
                               │             live schema
                               └─────────► your FLO Core node
                                           private JSON-RPC
```

The [Compose project](../docker-compose.live.yml) builds one image containing the web interface, read API and indexer. PostgreSQL stores the canonical history in a named volume. FLO Core stays under your control. The image contains no node binary, wallet or sample chain.

## Before first start

Use an archival FLO Core node with RPC enabled, block verbosity 2 and `txindex=1`. Allow the explorer to call `getblockchaininfo`, `getblockhash`, `getblock`, `getrawtransaction` and `getrawmempool`. Keep RPC private. Use a dedicated node without a funded wallet. For a remote node, use a private encrypted connection.

The test node came from [RanchiMall’s FLO Core release](https://github.com/ranchimall/FLO-wallet-core/releases/tag/v0.15.2.1.1-beta). Check your build’s [block decoder](https://github.com/ranchimall/FLO-wallet-core/blob/flo-master/src/rpc/blockchain.cpp#L643-L679) and [FLO data field](https://github.com/ranchimall/FLO-wallet-core/blob/flo-master/src/core_write.cpp#L195) before a long backfill. Compare a known transaction in your own node and in Flora.

From the repository root, copy the settings once.

```sh
cp deployments/live.env.example .env.live
chmod 600 .env.live
```

Edit `.env.live`. Compose interpolates dollar signs in unquoted values. Single-quote literal credentials.

| Setting | Meaning |
| --- | --- |
| `FLO_RPC_URL` | Full RPC origin reachable **from the container**, e.g. `http://core.internal:7313`. Use the port configured on your node. Credentials go in separate fields. |
| `FLO_RPC_USER`, `FLO_RPC_PASS` | Credentials for Core. Recreate the explorer after a credential rotation. |
| `POSTGRES_PASSWORD` | A new password for the private database. The image uses it when creating the volume. Changing the file alone cannot rotate an existing database role. |
| `FLO_NETWORK` | Exact `chain` from `getblockchaininfo`. Defaults to `main`. Use `regtest` for a local test chain. |
| `FLO_START_HEIGHT` | Defaults to zero. Use a positive height only for a deliberately partial index. This choice persists with the database. |
| `FLORA_LIVE_PORT` | Loopback port for HTTP. Defaults to 8080. |

For a host node, `host.docker.internal` resolves to the Docker host gateway. The node must accept that private interface and the explorer's source address. If RPC listens only on the host’s loopback interface, run the Go process on that host using the [native instructions](#native-process). Avoid exposing a wallet RPC port to the public network.

## Start and check

```sh
docker compose --env-file .env.live -f docker-compose.live.yml up -d --build
curl -fsS http://127.0.0.1:8080/api/v1/status
curl -i http://127.0.0.1:8080/ready
```

Compose can return before the HTTP listener starts. If the first request gets a connection error, check the [service logs](#if-sync-stalls) and retry. Open [Network](http://127.0.0.1:8080/network). The first start creates the [schema](../packages/live/schema.sql) and indexes in ascending block order. Check that `height` increases, then compare `hash` with your node at that height. The explorer serves committed history during catch-up. Use `/ready` for traffic routing.

| Probe | How to interpret it |
| --- | --- |
| `/health` | The HTTP process responds. No upstream checks. |
| `/api/v1/status` | Last successful node sample, indexed height and hash, header height, coverage and state. The empty index has height -1. A database outage returns 503. |
| `/ready` | 200 when the most recent successful check matched height, hash and header height. 503 during startup, backfill, fork recovery, failed sync or a sample older than 45 seconds. A partial installation can catch up. Check `fullHistory` separately. |

Readiness is relative to one node. A disconnected node can agree with its own headers. Monitor its peers and compare a recent block against an independent source before switching traffic. A failure can take one polling interval plus the in-flight request timeout to register.

### How accounting works

- The last committed block is the checkpoint. A worker holds a transaction-scoped advisory lock, verifies network, genesis and start height, and writes up to 64 blocks per batch. It polls every five seconds at the tip.
- On a hash mismatch, Flora finds the last common height, removes the disconnected suffix in one transaction and replays the replacement. Deleting a spending transaction makes its earlier output unspent again. Each API read sees a consistent database snapshot.
- Balances cover confirmed outputs attributable to one address. Genesis, multisignature and unattributed scripts do not credit an individual address. A balance can include immature rewards. Wallet spendability and unconfirmed deltas require other information.
- With a positive start height, Core resolves older prevouts for debits. Address totals cover the interval, `balance` is null and unspent output lists are incomplete. An earlier funding link may return 404. Start from zero in a fresh volume for complete history.

### If sync stalls

```sh
docker compose --env-file .env.live -f docker-compose.live.yml logs --tail 60 explorer
docker compose --env-file .env.live -f docker-compose.live.yml ps
```

Check the node’s height, RPC access from Docker, archive availability and free space. A repeated decode error identifies a height to inspect with `getblock` verbosity 2. Missing transactions, unresolved spends and conflicting outpoints stop the batch. Fix the cause and let the worker retry. Never advance a database checkpoint by hand.

A different network, genesis or start height requires a fresh database. Use a separate Compose project name with `-p` and a free host port to rebuild while keeping the old volume. Run one explorer per database. Plain `down` leaves the named volume in place. Adding `-v` deletes it.

## Backup, restore and upgrade

Take a logical backup before changing versions. Keep it outside the checkout. The dump includes unreviewed messages and address activity. Run the backup and restore examples in the same shell so `$backup` refers to the same file.

```sh
umask 077
backup=$(mktemp "$HOME/flora.XXXXXXXX")
docker compose --env-file .env.live -f docker-compose.live.yml exec -T postgres \
  pg_dump -U flora -d flora -Fc > "$backup" &&
  printf 'Backup file %s\n' "$backup"
```

Restore into an **empty, separate project**. Choose an unused project name and host port. Use the original network and starting height. Start only the database until the restore has finished.

```sh
(
  set -e
  export FLORA_LIVE_PORT=8081
  docker compose -p flora-restore --env-file .env.live -f docker-compose.live.yml up -d --wait postgres
  docker compose -p flora-restore --env-file .env.live -f docker-compose.live.yml exec -T postgres \
    pg_restore -U flora -d flora --exit-on-error --no-owner < "$backup"
  docker compose -p flora-restore --env-file .env.live -f docker-compose.live.yml up -d --build
  curl -i http://127.0.0.1:8081/ready
)
```

Compare a saved transaction, its output index and the receiving address on both installations. Check the same block hash before comparing confirmations. Switch the reverse proxy only after the restored copy catches up. For rollback, point the proxy back at the original project. Keep the old checkout, settings and volume together until the new build passes the same checks.

## Browser and API

Serve the live application at the origin root. Forward all paths to the explorer, including `/_next/`, API requests and direct record URLs. Terminate TLS and enforce request limits at the proxy. Avoid shared API caching and logging raw searches. Protect internal access while evaluating the deployment. Any website open in a browser that can reach the explorer can read `/api/`, because the API allows every origin. This includes explorers on a loopback or private address without an authenticating proxy.

**Live content differs from the reviewed snapshot.** Anyone with access can retrieve raw FLO messages, including personal or application data. The UI renders payloads as text. Review access, retention and redistribution before exposing the service. A transaction’s inputs describe funding. They do not establish who owns a FloCard or which application record it revises.

See the [read contract](API.md) for units, paths, paging and integration limits.

## Native process

Use Go 1.25, PostgreSQL 17, Node.js 22 or 24 and pnpm 10.28.0. Build the UI from the repository root before loading any credentials.

```sh
(cd apps/frontend && pnpm install --frozen-lockfile && pnpm build:live)
```

The [Go process](../apps/live/main.go) reads exported environment variables directly. It does not load `.env.live`. Set `FLO_RPC_URL`, `FLO_RPC_USER`, `FLO_RPC_PASS` and `DATABASE_URL`. The database role must be able to create the `live` schema. Override `FLO_NETWORK` and `FLO_START_HEIGHT` if needed. Then start the service.

```sh
FLORA_WEB="$PWD/apps/frontend/live/out" go run ./apps/live
```

The default listener is [127.0.0.1:3099](http://127.0.0.1:3099). Override it with `FLORA_LISTEN`. Omit `FLORA_WEB` to run just the API and worker.

## Test locally

Use an empty, disposable database for the PostgreSQL tests. They refuse an existing `live` schema and drop the test schema on exit. Set `FLORA_TEST_DATABASE_URL` before running them. For the RPC checks, export the three RPC settings in the shell. The browser check requires a 200 response from `/ready` and an indexed, confirmed non-coinbase transaction with a message, an attributable output and a resolvable first input.

```sh
go test -race -count=1 ./packages/live ./packages/flo
go test -tags integration -count=1 ./packages/flo
cd apps/frontend
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
FLORA_TEST_ORIGIN=http://127.0.0.1:8080 FLORA_TEST_TX='replace-with-txid' pnpm exec tsx scripts/check-live.ts
```

Set `FLORA_TEST_PENDING` to also exercise a pending detail page. The checks are read-only. Test chain changes on a private regtest node. See [verification notes](VERIFICATION.md#live-explorer) for the scope exercised locally.
