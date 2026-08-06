# Flora product requirements

**Product brief · [Implementation and verification](VERIFICATION.md)**

Flora is a read-only FLO explorer. The portfolio site runs from a frozen dataset on a static host. Developers can run the same site locally. A future live mode will connect the interface to a self-hosted backend.

## Product and scope

| Task | Visitor outcome |
| --- | --- |
| **Explore** | Find a block, transaction or address in one submission. See exact values, coverage and a shareable link. Follow an output to its spend |
| **Trace** | Browse FloCard events for an account or follow one card’s history from a transaction. See which records link, branch or fall outside coverage |
| **Inspect** | Read FLO data, compare supported records and inspect source fields or API examples |

**[Field Guide](prd/frontend.md#field-guide) is the chosen direction.** Keep search and data prominent. Botanical details are optional. [Trace](prd/frontend.md#trace) opens on request and keeps application references separate from payment inputs. Neither feature may delay or obstruct a normal lookup.

| Release | Scope |
| --- | --- |
| S0 · First slice | Static build, shared shell, deterministic [transfer](prd/snapshot.md#worked-transfer) and [Trace](prd/snapshot.md#trace-fixture) fixtures, core navigation and reloadable links |
| S1 · Public snapshot | Reviewed history, both Trace workflows, filtering, export, saved items, charts, compact layout, responsive themes, local demo and publishing guide |
| L1 · Self-hosted live | Same core screens with live indexing, Trace, mempool, status, documented API and tested deployment and recovery. S1 can ship independently |
| S2 · Later | Historical replay, adjacent block comparison, richer previews and optional historical mempool capture |

Release sequencing, URLs and test targets are proposed. Unmarked requirements apply to S1 and L1 where supported. Omit unavailable controls and explain coverage. No Flora sign-in, wallet, keys, broadcasting, token accounting, credential verification, reputation scores, fiat pricing, operator console, multi-chain or hosted service commitment.

### Release measures

- A visitor without an ID can open a readable message in one action. A researcher can distinguish a spend from an update, follow each and share the same record on mobile. Aim for four of five usability participants to do this and explain the cutoff unprompted.
- Every published link survives a cold visit. The static tour makes zero API, RPC or third-party requests. The local demo starts from a clean clone with one documented command.
- [Frontend](prd/frontend.md) defines screens and interactions. [Snapshot rules](prd/snapshot.md) define coverage, privacy and accounting. [Release tests](prd/release.md#acceptance-scenarios) define acceptance and separate live readiness gates.

## Implementation status

The [static frontend](../apps/frontend/README.md) renders these routes from two independently labelled editions. [Mainnet](../apps/frontend/snapshot/README.md) is a short reviewed capture with one linked spend. The [garden fixture](../apps/frontend/src/lib/garden.ts) covers pagination, known opening balances, a zero balance and both Trace journeys. The cutoff is the historical reference for confirmations. Relative times use the end of the observed window.

The [Go pipeline](../apps/chain-indexer/main.go) includes [projections](../packages/writer/writer.go) and an [HTTP API](../apps/api/main.go). The [RPC model](../packages/flo/types.go) and [transaction response](../apps/api/transactions.go) still need FLO message parity. The static site consumes no live endpoints.

## Publication decisions

Choose the public host and project licence, and review data redistribution terms before publishing. Validate FloCard account and card identifiers against documented rules or controlled examples before claiming real application history. Publish any Blockbook compatibility by tested endpoint and field.
