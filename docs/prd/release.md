# Live service and release tests

[Product requirements](../PRD.md) · [Frontend](frontend.md) · [Snapshot](snapshot.md)

## Provider contract

Pages consume one typed, read-only provider. A build selects `snapshot` or `live`. Invalid or missing production configuration fails the build with an actionable message. The local demo selects snapshot explicitly. There is no automatic fallback between modes. Only public configuration enters the browser bundle.

| Operation group | Expected semantics |
| --- | --- |
| Describe | Network, source mode, version, reference time, coverage bounds, tip height and hash, supported operations, availability of history, messages, raw fields, mempool and export |
| Resolve | Typed exact match, ambiguity, malformed input, outside coverage, absent record or service error. Suggestions are a separate optional local operation |
| Collections | Blocks, transactions, block transactions, address activity, UTXOs, messages and optional mempool. Apply filters and stable sort before pagination. Summary fields must suffice for a row |
| Detail | Block by height or hash, transaction by txid with previous-output and spend links, address with field-level completeness. Pending rows may have fewer fields |
| Trace | Page account events and load a record’s predecessors and successors with evidence, parser version and coverage. Support both scopes independently of balance history |
| Series | Time or height buckets with coverage, units and sample counts, plus address balance or net-change series |
| Network | Separate observed node facts, indexed state and service availability. Snapshot returns historical observations and scope only |

Every collection returns items, one-based page, requested limit, actual page length, next-page availability and an exact filtered total where supported. Distinguish unknown totals from zero. Preserve source ordering independently of user sort. A partial summary must not masquerade as a complete transaction. Use explicit nullability and reason codes for unknown, omitted, withheld, outside coverage and inapplicable values.

Return a stable error category and safe explanation. In live HTTP, distinguish malformed requests (400), absent records (404), throttling (429), unexpected failures (500) and unavailable dependencies (503). Provider-only states such as outside snapshot and incompatible schema do not require HTTP equivalents. Never convert a storage error to a zero balance, unknown address or empty list.

### Existing HTTP surface and gaps

This table describes the legacy pipeline and the target requirements. The [self-hosted build](../LIVE.md) uses [direct PostgreSQL projection](../../packages/live/index.go) in place of the event stream. See its [supported reads](../API.md) and [verification](../VERIFICATION.md#live-explorer).

The 14 versioned reads and two operational routes are registered in [API main](../../apps/api/main.go). The table gives each path relative to `/api/v1`. Target behavior may require new fields, queries or a versioned successor. Preserve existing consumers or publish migration guidance.

| Path | Baseline and required work |
| --- | --- |
| `/status` | Node-backed metadata. Add real build identity, indexed state and a separate readiness result |
| `/block/:hash` | [Block detail](../../apps/api/blocks.go) converts with tip 0. Resolve indexed tip, canonical status and next hash |
| `/block-height/:height` | Same conversion issue. Validate nonnegative height including zero. Ensure parity with hash lookup |
| `/blocks` | Current page, limit and total pages. Add exact filtered count, supported sort, range and message summaries |
| `/tx/:txid` | [Transaction](../../apps/api/transactions.go) needs actual version, locktime, message, resolved prevouts, position and spend references. Preserve output index zero and propagate failed child reads |
| `/block/:hash/txs` | Returns a single page without full inputs and outputs. Implement source ordering, real pagination and per-row computed fields |
| `/address/:address` | [Address](../../apps/api/addresses.go) now separates storage errors from missing addresses. Distinguish no activity from failed projection and partial coverage |
| `/address/:address/txs` | Provide distinct total, stable order, attributable amounts and direction. Fix client mapping of itemsOnPage to totalCount |
| `/utxo/:address` | [UTXOs](../../apps/api/utxos.go) currently an array. Add bounded paging or a compatible paged successor plus coverage |
| `/mempool` | [Mempool](../../apps/api/mempool.go) currently one page. Add observation time, paging and explicit fee availability |
| `/mempool/:txid` | Distinguish disappearance, inclusion and database failure. Document available pending fields |
| `/search/:query` | [Search](../../apps/api/search.go) and frontend disagree. Unify supported types, ambiguity and validation. Encode exactly once and avoid logging raw lookups |
| `/txs` | [Recent list](../../apps/api/network.go) uses limit alone. Add a real page or cursor, totals, filters, stable order and summary amounts |
| `/network` | Current sync flag compares node blocks and headers. Add indexed height/hash, sample freshness and independent partial errors |
| `/health`, `/metrics` outside version prefix | Liveness is separate from readiness. Preserve metric labels and histogram buckets, limit high-cardinality labels and verify dashboards |

Keep a route inventory test in sync with the supported endpoint matrix whenever paths change.

Provide capability-gated reads for message lists, series, address history, dataset metadata and documented raw records. Do not require live installations to serve data they have never indexed. Publish a versioned machine-readable API description with examples from the test fixture.

## Live behavior

- Browser requests go through a same-origin gateway. No loopback or container-internal hostname in a production browser bundle. One query supplies shared network statistics. Default visible-tab refresh is 15 seconds for status and latest summaries, 10 seconds for a visible mempool. These are proposed intervals and must be measured under load.
- Pause background polling when hidden or offline. On return refresh stale views once. Keep a stable page while the visitor reads, filters or selects text. Offer “New blocks available” to refresh and reset the list. Pin multi-page queries to a consistent tip where possible. If a reorganisation invalidates it, offer a reset and explain why.
- Current requires a fresh sample, equal node and indexed tip hashes and heights, and node header catch-up. Catching up means a known gap. Reorganising indicates canonical reconciliation. Mark a sample stale after three missed refresh periods. Unavailable means no usable observation. Report last-success time and endpoint errors separately. The last block being old alone cannot indicate stale service.
- A pending transaction becomes confirmed only when included in the indexed chain. When a block is displaced, remove displaced Trace links in both directions, rebuild affected histories and recompute confirmations, balances and spends. Hash links retain identity. A height link can point to the new canonical block with an explanatory notice.
- Use bounded timeouts and retry transient reads once with backoff. Respect Retry-After. Stop retries for invalid input or a definitive absence. Avoid exposing backend errors, credentials, paths or private node details in the UI.

## Live readiness

| Component | Evidence needed before a production claim |
| --- | --- |
| [Scanner](../../packages/indexer/scanner.go) and [fork handling](../../packages/indexer/reorg.go) | Backfill from chosen start, restore durable height and hash, handle same-height replacement, shorter branch and multiblock fork against stored history. Never skip first replacement. Reject transaction decode failures |
| [Event stream](../../packages/eventbus/nats.go) | Process canonical changes in order, retry publish failures, tolerate duplicate delivery and recover after retention expires. Exercise large FLO messages against actual stream and server limits. Reassemble oversized blocks atomically or use a reliable reference |
| [Writer](../../packages/writer/writer.go) and [schema](../../sql/migrations/00002_serving_schema.sql) | Persist source position, version, locktime, message, exact value and input ordering. Resolve previous outputs, debit spends, deduplicate address participation and apply or reverse every derived row and checkpoint atomically |
| Mempool | Reconcile restart, failure to publish, disappearance and confirmed inclusion. Never treat missing fee as zero. Show the observation's age |
| Read API | Contract tests against indexed fixtures. No false successful empties. Bounded queries and exports. Stable pages under concurrent catch-up. Compare response counts to SQL |
| Cache and observability | Redis remains optional until justified. If enabled, invalidate affected state on reorg. Verify structured logs, request latency, lag, processing errors, throughput and restore time |
| [Gateway](../../deployments/docker/nginx.conf) and [containers](../../docker-compose.yml) | Test actual network paths between services, browser origin, parameterized search limits, health checks, private service ports, TLS termination, migrations and clean startup. Align [frontend image](../../apps/frontend/Dockerfile.demo) with [build output](../../apps/frontend/next.config.ts) |

### Open-source delivery

- **S1 demo.** Target one documented command such as `docker compose --profile demo up --build` from a clean clone with Docker installed. Only a static server and bundled demo data should run. The existing Compose file needs isolation before this command can be advertised. Include an alternative frontend-only build, output directory and generic static serving instructions.
- **S1 publishing.** Document dataset creation, review, validation, base path, custom 404, release pointer, headers, rollback and browser smoke tests. Include screenshots for desktop and mobile, architecture diagram, support matrix, contribution guide and data provenance.
- **L1 installation.** Provide example environment settings without secrets, compatible node prerequisites and required RPC access. Validate required settings up front. A documented startup sequence must create or migrate the database, connect the event stream, start the indexer and writer, serve the website and report readiness. Keep optional observability isolated.
- **L1 operation.** Document disk and memory measured on a named dataset, expected initial backfill, backup and restore, safe upgrades, rollback, reindexing, node changes, monitoring and diagnosis of stalled sync. Changes that remove persistent volumes must be explicit. Record actual test hardware, loads and results before giving sizing guidance.
- **Source release.** Choose a licence, include third-party notices and distinguish code from data permissions. No public demo should depend on private services, credentials or distribution of a node binary.

## Performance and quality budgets

These are proposed acceptance targets. Record release ID, browser, device, cache state, test connection and measurements in CI artifacts.

| Area | S1 target |
| --- | --- |
| First meaningful screen | Median of five cold mobile runs on a fixed 4G profile with 4× CPU throttling. LCP ≤ 2.5 s and CLS ≤ 0.1 on home and representative entity pages |
| Interaction | Measured click-to-paint ≤ 200 ms at p95 for loaded filters, tabs and toggles in the scripted test. A cold query shows progress promptly |
| Initial transfer | ≤ 300 KiB compressed JavaScript and ≤ 250 KiB compressed initial data on home. Defer detail shards, raw payloads, QR and secondary analytics. Report total bytes including fonts |
| Static integrity | No unexpected third-party or API requests, no polling for 60 seconds after idle, no broken generated references or hydration errors |
| Large data | Stress a block with 1,000 transactions, a transaction with 250 outputs, a 10,000-row export and a large address history. Paging and cancellation stay responsive |
| Accessibility | Keyboard tour, screen-reader spot checks, contrast and focus review, 200% zoom, 320 px reflow, reduced motion. No critical automated accessibility violations |
| Browser support | Current and previous stable desktop Chrome, Firefox and Safari plus current mobile Safari and Chrome. Test light and dark at 320, 390, 768, 1024 and 1440 px |

## Acceptance scenarios

Run core journeys against both providers using the same fixture wherever capabilities overlap. Assert visible values, route, interaction and resulting data. UI screenshots alone do not establish correctness.

| ID | Exercise | Expected result |
| --- | --- | --- |
| A01 | Home → example T → T:0 → U input 0 → B → UTXOs → Back | [Worked transfer](snapshot.md#worked-transfer) matches exactly. B has zero, two activity rows, no unspent outputs. Back restores the prior view |
| A02 | Open a copied hash URL in a fresh tab under a hosting subpath and reload | Same release, block hash, selected query and anchor. No runtime backend or missing assets |
| A03 | Search height 0, leading zeros, uppercase block hash, numeric-only 64-character hash, txid, case-sensitive address and collision fixture | Correct type or explicit choice. No address case folding or routing a block hash to transaction detail |
| A04 | Try a malformed ID, absent address, valid record outside coverage, missing shard, invalid manifest and timeout | Distinct messages. None appear as empty balances. Retry repairs a transient failure |
| A05 | Start on an address page with blocked clipboard and local storage. Copy, save, change theme, open QR and close with Escape | Manual copy, session-only notice, exact address QR, correct focus restoration and no unwanted navigation |
| A06 | Filter 61 rows, visit page 3 at 25 rows, change to 50, sort equal amounts, reload and reset | Last page has 11 rows before resizing. Page resets, tie order is stable, no duplicates or missing rows |
| A07 | Open a coinbase-only block, busy block, height at both boundaries and a block with child fetch failure | Real counts, working export, correct reasons for unavailable neighbors, retry without losing header |
| A08 | Resolve same-block spend, repeated address, multi-address script, previous index zero, unresolved input, zero fee and smallest nonzero output | Correct links and precise values. Unattributed output never double counted. Uncomputable fee remains unknown |
| A09 | Compare complete and partial address fixtures across all available tabs | Total, net change, UTXOs, history and scope agree. Distinct activity count survives multiple outputs and pagination |
| A10 | Inspect plain text, JSON with large integers, malformed JSON, empty data, unsafe markup, control characters and withheld data | Exact approved text only. No execution or remote requests. No omitted material in raw views, search, files or metadata |
| A11 | Move system clock a year forward and switch timezones across midnight. Try one point, missing bucket, long interval and timestamp reversal | Snapshot identities, UTC membership, ages and confirmations stable. Charts label coverage and anomalies |
| A12 | Open a chart bucket by keyboard, follow records, then return | Table count matches the metric definition. Selection and scroll restore. Equivalent flow available by touch |
| A13 | Export filtered records with punctuation, line breaks and formula-like fields. Cancel a large export | Safe parseable output in exact order, full IDs and amount units. Cancel leaves no misleading file |
| A14 | With a release open, publish a second one, revisit a saved link, retire a test release and roll back | No mixed assets or silent redirection. Retained links resolve, retired ones explain removal |
| A15 | Navigate by keyboard on phone-width view. Test slash in text input, IME, Escape, long hashes and nested actions | No stolen keystrokes, focus loss, clipped controls or accidental row navigation |
| A16 | Load home and all example paths with network allowlisted to static assets. Inspect developer examples and idle for 60 seconds | All paths work. No live request, wall-clock update, fake network health or mock API success |
| A17 | L1 only. Stop RPC, stop database, lag writer, advance node slowly and simulate a branch change | Stale, unavailable, catching up and reorganisation states follow actual evidence. No invented balance or false health |
| A18 | L1 only. Replay duplicates, interrupt import, restart after retention, replace same-height tip and roll back a spend | Rebuilt state matches clean replay including history, unspent outputs, spent links, fees and messages |
| A19 | L1 only. Observe pending → confirmed, pending → disappeared, and a throttled lookup | Correct labels. No invented rejection. Retry waits. Confirmed and pending lists reconcile |
| A20 | Start documented demo on a clean machine, then test live installation on an isolated stack | Demo needs no node or database. Live installation applies migrations, reports progress, successfully restores and serves the same fixture |
| A21 | Open the [Trace fixture](snapshot.md#trace-fixture) by account, filter to one card and open R2 | Both cards appear in account history. R2 shows both successors, no unrelated card or funding input. Back restores filters |
| A22 | Switch timeline → graph → compare, share and reload on mobile | Same branch and records. Keyboard users can inspect both branches. Opaque data yields no inferred field changes |
| A23 | Test earlier context, unresolved IDs, missing shards, cycles and ambiguous ownership | Totals stay fixed. Expansion terminates. Retry appears only for failures. Unproven identities remain unassigned |
| A24 | Repeat exact lookup and copy in both themes and densities with Trace and artwork disabled or failing | Same data, controls and links. No history requests before opening Trace. No layout shift. Fingerprint geometry stays stable across themes when enabled |

## Definition of done

**S0** proves A01–A04 for the core path and a cold static build. Include only controls that work in this slice.

**S1** requires A01–A16, A21–A24, the demo half of A20, publication checks, a reviewed manifest, passing quality budgets and an issue log for the usability pass. Inspect all generated destinations automatically and exercise representative paths in browsers. Review screenshots for both themes, empty, partial, failed, populated and narrow states.

**L1** requires A17–A24 and applicable shared scenarios, a documented supported endpoint matrix, test evidence for each live readiness row and a backup restoration drill. Keep availability and compatibility claims within the demonstrated scope.

**S2** features require separate tests for replay time consistency, missing intervals, keyboard controls, exit and sharing, comparison boundaries and preview cancellation. Their absence does not block S1 or L1.
