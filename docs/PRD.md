# Flora product requirements

**Design brief · Source baseline `5c7f578`**

Flora is a read-only FLO explorer. The public site runs from a frozen dataset on a static host. Developers can run the demo locally or deploy the open-source backend against their own node. Both modes share one interface.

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

## Existing implementation

Trace and Field Guide are planned. The [RPC model](../packages/flo/types.go) and [transaction response](../apps/api/transactions.go) still omit `floData`.

The current [Next.js application](../apps/frontend/src/app) uses React, TanStack Query, Tailwind, Base UI and next-themes. Preserve the established singular entity URLs and useful components. The Go pipeline already separates [scanning](../packages/indexer/scanner.go), [events](../packages/models/event_types.go), [state writing](../packages/writer/writer.go) and [serving](../apps/api/main.go). No snapshot provider or frontend test script was found. The [repository README](../README.md) states production readiness and Blockbook compatibility. These claims remain unverified.

| Source at baseline | Observed behavior | Product disposition |
| --- | --- | --- |
| [Layout](../apps/frontend/src/app/layout.tsx), [header](../apps/frontend/src/components/header.tsx), [footer](../apps/frontend/src/components/footer.tsx), [styles](../apps/frontend/src/app/globals.css) | Desktop search, duplicate shortcut handling on home, placeholder links, disconnected settings and moon buttons, fixed light surfaces | One responsive shell, one search controller, functional preferences, real destinations, coherent themes |
| [Home](../apps/frontend/src/app/page.tsx) | Polls for four blocks and four transactions. Static graphs, fallback heights, duplicate difficulty, TPS in requests per second. Some address URLs contain shortened text or an input transaction ID | Retain quick entry and recent lists. Use real aggregates, full target IDs and curated examples |
| [Blocks](../apps/frontend/src/app/block/page.tsx) | Local page state, 25 rows and a loopback fetch | Keep table, add stable URLs, timeline and coverage-aware filters |
| [Block](../apps/frontend/src/app/block/%5Bid%5D/page.tsx) | Accepts height and hash. Fixed reward, change, capacity, proof claim and activity bars. Transaction filter, export and paging controls lack handlers | Use exact metadata, working pagination and export. Remove unsupported claims |
| [Transactions](../apps/frontend/src/app/tx/page.tsx) | Next changes the query key, sends only a limit and never reaches a last page | Implement actual page boundaries and source ordering |
| [Transaction](../apps/frontend/src/app/tx/%5Bid%5D/page.tsx) | Inputs use zero values and link previous txids as addresses. Raw view reconstructs fields. Confirmation label is unconditional | Resolve outpoints, preserve unknowns, distinguish recorded fields from derived values, surface FLO data |
| [Address entry](../apps/frontend/src/app/address/page.tsx) | Redirects home | Provide address lookup and example entry points |
| [Address](../apps/frontend/src/app/address/%5Bid%5D/page.tsx) | Four tabs. Direction fixed to OUT, amount zero, inactive QR and range controls, hard-coded USD, verification, timeline, charts and reputation | Retain tabs. Require defensible accounting and clearly scoped history |
| [Network](../apps/frontend/src/app/network/page.tsx) | Polls two queries hitting network. Simulated validators, health, sync, supply, charts and half-second activity | Derive historical charts. Separate node, index and application status in live mode |
| [API client](../apps/frontend/src/lib/flo-api.ts), [formatters](../apps/frontend/src/lib/utils.ts) | Mixed origins across app, errors swallowed in search, page length used as total, wall clock and floating-point formatting | Typed provider, explicit errors, exact arithmetic and a shared reference clock |

## Decisions still open

Choose the reviewed mainnet interval and safe Trace examples, static host and licences for code, data and assets before publication. Validate FloCard’s account and card identifiers against documented rules or controlled examples before claiming a complete history. Publish any Blockbook compatibility by tested endpoint and field.
