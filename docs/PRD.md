# Flora product requirements

**Product brief · [Implementation and verification](VERIFICATION.md)**

Flora is a read-only FLO explorer. The [public site](https://flora.init0.eu.org/) serves a frozen dataset from GitHub Pages. Developers can run the same site locally. A separate live build reads the self-hosted index.

## Product and scope

| Task | Visitor outcome |
| --- | --- |
| **Explore** | Find a block, transaction or address in one submission. See exact values, coverage and a shareable link. Follow an output to its spend |
| **Trace** | Browse FloCard events for an account or follow one card’s history from a transaction. See which records link, branch or fall outside coverage |
| **Inspect** | Read FLO data, compare supported records and inspect source fields or API examples |

**[Field Guide](prd/frontend.md#field-guide) is the chosen direction.** Keep search and data prominent. Botanical details are optional. [Trace](prd/frontend.md#trace) opens on request and keeps application references separate from payment inputs. Neither feature may delay or obstruct a normal lookup.

| Milestone | Target scope |
| --- | --- |
| S0 · First slice | Static build, shared shell, deterministic [transfer](prd/snapshot.md#worked-transfer) and [Trace](prd/snapshot.md#trace-fixture) fixtures, core navigation and reloadable links |
| S1 · Public snapshot | Reviewed history, both Trace workflows, filtering, export, saved items, charts, compact layout, responsive themes, local demo and publishing guide |
| L1 · Self-hosted live | Same core screens with live indexing, Trace, mempool, status, documented API and tested deployment and recovery. S1 can ship independently |
| S2 · Later | Historical replay, adjacent block comparison, richer previews and optional historical mempool capture |

These milestones describe intended behavior. See [implementation status](#implementation-status) for current coverage. Unmarked requirements apply to S1 and L1 where supported. Omit unavailable controls and explain coverage. No Flora sign-in, wallet, keys, broadcasting, token accounting, credential verification, reputation scores, fiat pricing, operator console, multi-chain or hosted service commitment.

### Release measures

- A visitor without an ID can open a readable message in one action. A researcher can distinguish a spend from an update, follow each and share the same record on mobile. Aim for four of five usability participants to do this and explain the cutoff unprompted.
- Every published link survives a cold visit. The static tour makes zero API, RPC or third-party requests. The local demo starts from a clean clone with one documented command.
- [Frontend](prd/frontend.md) defines screens and interactions. [Snapshot rules](prd/snapshot.md) define coverage, privacy and accounting. [Release tests](prd/release.md#acceptance-scenarios) define acceptance and separate live readiness gates.

## Implementation status

The [static frontend](../apps/frontend/README.md) renders these routes from two independently labelled editions. [Mainnet](../apps/frontend/snapshot/README.md) is a short reviewed capture with one linked spend. The [garden fixture](../apps/frontend/src/lib/garden.ts) covers pagination, known opening balances, a zero balance and both Trace journeys. The cutoff is the historical reference for confirmations. Relative times use the end of the observed window.

The [live explorer](LIVE.md) connects the [web interface](../apps/frontend/live/app) to an ordered Go indexer and PostgreSQL. The [API](API.md) includes FLO messages, address history, outpoints and node mempool reads. Application Trace is available only in the synthetic edition. The static site consumes no live endpoints. The [verification record](VERIFICATION.md#live-explorer) distinguishes local evidence from outstanding L1 gates.

## Publication decisions

Choose a project licence and review historical data redistribution terms separately. Validate FloCard account and card identifiers against documented rules or controlled examples before claiming real application history. Publish any Blockbook compatibility by tested endpoint and field.
