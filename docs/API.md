# Flora live read API

Start with [a running live explorer](LIVE.md). The public snapshot has no API. Browser apps on any origin can read `/api/` with plain GET requests. The API sends `Access-Control-Allow-Origin: *`, exposes `X-Flora-Tip` and accepts no credentials. All routes below accept GET and return JSON.

```sh
base=http://127.0.0.1:8080
curl -fsS "$base/api/v1/status"
curl -fsS "$base/api/v1/blocks?limit=5"
```

If status reports `height: -1`, wait for the first committed block. Until then the block list returns 503. After indexing starts, copy a hash from `items` into `/api/v1/block/{hash}`. Check `startHeight` before requesting an older block. A partial index can be current and still lack earlier history.

For a transaction, open `/tx/{txid}#output-0` in a browser or fetch `/api/v1/tx/{txid}` as JSON. A spend points to exactly one pair of transaction ID and output index. To go forward, follow `vout[n].spentBy` to `/tx/{txid}#input-{input}`. To go back, read `vin[input].txid` and `vin[input].vout`. Both indexes start at zero.

## Version 1

Download the [OpenAPI 3.1 description](api-v1.json). Paths are relative to `/api/v1`. Hashes are full lowercase hex. Address lookups are case sensitive. The [implementation](../packages/live/http.go) and [contract checks](../packages/live/http_test.go) cover the supported reads.

| Path | Result |
| --- | --- |
| `/status`, `/network` | Network, node sample, indexed tip, coverage and state. See [probes](LIVE.md#start-and-check). |
| `/search/{id}` | A browser `path` for a height, hash, transaction ID or indexed address. Checks confirmed transactions before the mempool. |
| `/blocks` | Blocks in descending height order with timestamp, byte size, difficulty and transaction count. |
| `/block/{hash-or-height}`, `/block-height/{height}` | Header fields, confirmations, neighbouring hashes and one page of transactions in block order. A height can resolve to another hash after a fork. |
| `/block/{hash}/txs` | One page of transaction summaries in source order. |
| `/txs`, `/data` | Newest first by height and position. The second endpoint includes nonempty `floData` as text. Both use lookahead in place of a chain-wide count. |
| `/tx/{txid}` | Confirmed transaction, position, version, lock time, fees, decoded data, prevouts and spending references. A missing `spentBy` means no indexed spend. Check `spendableScript` separately. |
| `/address/{address}`, `/address/{address}/txs` | Received, spent, net, balance, distinct transaction count and paged activity. Several inputs and change in one transfer produce one row. |
| `/utxo/{address}` | Paged confirmed unspent outpoints with `complete` indicating whether coverage begins at genesis. |
| `/mempool`, `/mempool/{txid}` | The node’s observation, newest first, or one decoded pending transaction. Entries can disappear between calls. Try the confirmed route after a 404 or 409. |

**Units.** Confirmed `units`, `fee`, transaction `total`, `net`, `received`, `spent` and `balance` are decimal strings in units of 0.00000001 FLO. Use an integer parser. For example, `"32109"` is 0.00032109 FLO. A coinbase fee is null. The transaction total sums outputs including change. RPC-shaped `value` fields and pending fees are decimal FLO numbers. Unknown fees and absent payloads can be null. Block and transaction times are Unix seconds. Node and mempool observations use RFC 3339.

**Paging.** Lists use `page` starting at 1 and `limit` from 1 to 100, default 25. Read `items`, `itemsOnPage`, `hasNext` and, when provided, `total` and `totalPages`. Supply the first response’s `tip` as `?page=2&tip={hash}` to detect changes. A 409 means restart at page one. This detects changes to the indexed tip only. Mempool membership can change without a block. Successful indexed reads carry `X-Flora-Tip`.

**Errors.** Read the HTTP status before parsing records. Errors contain an `error` string. Expect 400 for invalid identifiers or paging, 404 for an absent record in coverage, 409 for an invalidated read and 503 for unavailable data. An unknown address returns 404. A known fully spent address has zero balance and an empty unspent list. For full-chain decisions, check readiness, coverage and the tip alongside the record.

## Compatibility boundary

The unversioned routes support a limited confirmed-history adapter for the [RanchiMall client’s address reader](https://github.com/ranchimall/standard-operations/blob/master/floBlockchainAPI.js#L771-L805) and [message extraction](https://github.com/ranchimall/standard-operations/blob/master/floBlockchainAPI.js#L891-L911). These reads require a current index starting at genesis.

- `/api/address/{address}?details=txs&page=1&pageSize=25` returns `txs`, `txApperances`, `page` and `totalPages`. The spelling of `txApperances` is intentional. Balance and aggregate credit and debit fields use decimal FLO.
- `/api/tx/{txid}` includes `vin[].addresses`, `vout[].scriptPubKey.addresses` and `floData`.
- `/api/utxo/{address}` returns an array with `amount` in decimal FLO. Without `pageSize` it holds every confirmed unspent output, up to 10,000. A longer list, or one exceeding an explicit `pageSize`, returns 422 instead of a truncated result. Use the versioned endpoint to page.

The adapter omits unconfirmed history, arbitrary query filters, broadcasting and wallet operations. Validate representative payloads, pagination and error behavior with the consuming application before routing traffic. No partner acceptance or general Blockbook compatibility is implied.

The older [Fiber service](../apps/api/main.go) runs separately. Clients moving to the live service should consume the page envelope, use `path` for search, handle null coverage fields and distinguish a missing address from an unavailable database.
