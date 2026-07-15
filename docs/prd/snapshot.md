# Snapshot specification

[Product requirements](../PRD.md) · [Frontend](frontend.md) · [Release tests](release.md)

## Contract with the visitor

The site is a frozen, labelled edition of the explorer. “Snapshot” answers three questions everywhere. Which network, where does coverage end, and what is missing? No explorer interaction should require a server process beyond ordinary static file delivery.

Use a compact label on all pages, a scope sentence on home and explicit qualifiers beside balances and confirmations. Example copy for a fictional dataset follows.

> **Snapshot · Demo network**
> Blocks 100–102. Explore these records as they appeared at block 102.
>
> **Outside this snapshot**
> Block 99 comes before the first captured block. [Explore the first block](#worked-transfer) or search another height.

Avoid repeating a modal disclaimer. The label remains visible when a visitor lands on a detail URL. A fixture build always says “Synthetic demo”. A historical capture dated in the past never describes a balance as “current”.

## Two datasets for two purposes

| | Engineering fixture | Public edition |
| --- | --- | --- |
| Origin | Seeded fictional records generated in the repository | A reviewed, contiguous FLO mainnet interval sourced from a consistent node or validated export |
| Use | Local demo, deterministic UI and provider tests, screenshots of edge states | Public website and shareable records |
| Scope | Small, reproducible in CI. Include exact worked example and separate stress cases | Choose the smallest interval that meets the exploration goals and transfer budgets |
| Integrity | Internally consistent, clearly fictional IDs. Invalid states live in separate negative test cases | Real identifiers, ordering, timestamps and amounts. Never insert simulated records into a real interval |
| Publication | No network required. No personal records | Publish only after review. A synthetic preview may ship earlier under its own label |

### Editorial selection

Choose an interval by its usefulness for exploration. Start by evaluating a window of about a week. Adjust duration if block production is sparse, concentrated, unsafe to publish or too heavy. The previous research window is not an approved dataset.

| Manifest example | Required path or condition | What it demonstrates |
| --- | --- | --- |
| `message` | Reviewed readable FLO message → transaction → block | What makes FLO distinct |
| `spend` | Funding output → spending input → recipient → known unspent output | Outpoint navigation and accounting |
| `busyBlock` | More than 25 transactions with more than one type | Filtering and a real second page |
| `coinbase` | Block containing only a mining reward | Legitimate low activity |
| `activeAddress` | Multiple receipts and spends, complete opening state | Reconciliation and analytics |
| `zeroBalance` | Known funded address fully spent at cutoff | Real zero versus unavailable |
| `boundary` | First block or an input funded before the range | How the dataset ends |

Validate each named link at build time. Desired additional cases include structured JSON, multiple inputs and outputs, repeated recipient, change, a gap between blocks, near-limit message and a large block. If an optional case is absent, omit that example and exercise it in the engineering fixture. Prefer a different interval to quietly altering source data.

### Content review

Treat everything shipped to a browser as downloadable, including indexes, source maps, metadata, previews, exports and cached files. Start with a deny-by-default review of payloads. Do not redistribute personal letters, contact details, secrets, credentials or unreviewed attachments. Do not create a name search for individuals.

Retain public transaction structure only when appropriate. Mark omitted payloads as withheld. Remove recoverable copies from raw hex, original JSON, HTML, snippets, search files and social previews. Where the surrounding identifiers or records would still expose sensitive material, choose another interval. Do not rewrite a transaction and present the result as original. Review redistribution terms and record sources before release.

## Coverage model

Use one immutable reference height **H**, the final included canonical block. Include all canonical blocks and confirmed transaction identities between the first height **B** and H inclusive. Preserve the parent hash before B when known. Include original ordering within blocks and each transaction's input and output order.

| Reference | Representation |
| --- | --- |
| Included entity | Normal internal link with a generated destination. Both block height and hash resolve to the same identity |
| Input spends an output created before B | Include a compact previous-output record with txid, index, value, script classification and attribution when available. Show “Created before snapshot”. An exposed external ID can be copied |
| Output not spent by H | Mark unspent at H only if spending coverage from creation or verified opening state is complete |
| Address appearing in an included transaction | Generate a detail page and reverse index, including addresses acting only as input owners. State whether balances and history are complete independently |
| Unresolved script, prevout or ambiguous ownership | Preserve the outpoint and script facts. State what cannot be attributed. Suppress affected aggregates |
| Event after H | Exclude it from state, suggestions, links, totals, metadata and examples. No knowledge from a later tip may leak into the historical view |
| Missing declared entity or failed shard | Build failure before publication, data error at runtime. Never convert to an intentional boundary |

Support records outside B…H are context only. They do not increase included block counts, transaction counts, search results or chart totals. An address can have a known balance at H and only partial history.

### Trace coverage

A release may include reviewed predecessors from before B. Label them **Earlier context** inside Trace. Declare the included range, gaps, parser version and cutoff in the manifest. Load these records only through Trace. Exclude them from regular search, balances, lists, exports and statistics. Never follow a reference to a live service. If safe real examples are unavailable, link a separate, clearly labelled synthetic edition.

Start with a versioned FloCard parser. The [FloCard FAQ](https://flocard.app/FAQ) describes multiple cards per account. [Block 8,632,168](https://blockbook.ranchimall.net/api/blockheight/8632168) illustrates the observed message format. Treat tags such as `NEW`, `UPDT`, `XCHG`, `CNTC` and `ASSET` as clues. Validate the operation’s format and reference target before assigning meaning. A trailing txid alone does not prove a card revision.

Index explicit references in both directions, separately from spend links. Retain source txid, operation, target, evidence and resolution state. Group by account or card only with validated identifiers. Unknown formats stay inspectable under the content policy. Stop cycles, deduplicate repeated links, bound expansion and mark missing or withheld targets. Review link metadata for privacy as well as payloads.

### Trace fixture

One fictional account has two cards. R1 precedes the window. R2 references R1 but spends an unrelated output. R3 and R4 each reference R2. R5 belongs to the second card. Account history shows both cards. Starting at R2 shows R1 and both branches, excludes R5 and keeps the funding input in the spend view. Removing R1 produces an explicit boundary. R1 never changes the window totals.

### Clock and metrics

- Record capture time, first height, cutoff height and hash, block timestamps and observed time bounds separately. Store UTC instants. Block order follows height even if clocks move backward.
- Snapshot relative labels use the immutable capture instant. Say “12 min before capture” and provide the absolute timestamp. A later timestamp displays its absolute value with a clock discrepancy note. A page must look consistent a year later. Never call the device clock for historical ranking, confirmations or range membership.
- Main-chain confirmations at H equal `H − blockHeight + 1`. The last block has one. For absent, pending or noncanonical records use the appropriate status. Do not clamp a wrongly computed negative count to a convincing zero.
- Latest records use height descending and source position ascending, then full ID as deterministic tie-breaker. A block's transactions use source position ascending. Within an address, compute each block in actual execution order even if the list is sorted differently.
- Use UTC half-open buckets `[start, end)`. For calendar-day filters include the entire selected last day. Presets end at the reference instant and intersect the declared time coverage. All includes the entire selected height interval. Mark clipped buckets partial. Have a defined result for a one-block range.
- Report total transaction count including coinbase and activity count excluding coinbase separately. The latter divided by covered seconds gives non-coinbase transactions per second. Never use HTTP requests, count of chart points or an assumed block interval. If coverage duration is unknown or zero, omit the rate.
- Compute block intervals from adjacent heights. Retain anomalies in a separately labelled count. Use only positive intervals for the displayed median, show sample count and define the even case as the mean of the two middle observations. A timestamp gap is an observation, not evidence of downtime.
- Define message share as transactions with a known nonempty data field divided by transactions with known field presence, including coinbase in both counts. Show unknown count separately. Searchable count excludes withheld or undecodable text. Link to filtered records with coverage explanation. A zero denominator has no ratio.

### Money and address accounting

Use exact integer base units end to end, including ingestion, aggregation, rendering and export. One FLO equals 100,000,000 base units. Serialize integer amounts as decimal strings, with nullable fields for unknowns. A live adapter may parse existing eight-place decimal FLO strings exactly. Do not sum through JavaScript Number or truncate binary floats during ingestion.

- Default to eight fractional places in details. Compact rows may trim trailing zeroes. A nonzero amount may never round to apparent zero. Show the full exact amount on focus, tap or disclosure. CSV always includes exact base units. Indicate the minus sign as well as color.
- Total outputs sum every output once. Transfer fee equals resolved inputs minus outputs. If any amount is missing, omit dependent totals and fee. A negative fee triggers validation failure. Fee rate uses base units per virtual byte, rounded only for display with a stated precision. Zero or unknown virtual size gives no rate. Coinbase has no ordinary input total or fee.
- A UTXO is identified by `(txid, outputIndex)`. A normal input consumes exactly one previous output. Output index zero is valid. A repeated recipient may own multiple outputs. A shared script does not assign a whole output to each address.
- For address A, received equals the sum of uniquely attributable outputs to A, spent equals the value of previous outputs attributed to A consumed here, and net equals received minus spent. Classify by participation as Received, Spent, Both or Unresolved. Both includes change and self-transfers. Count each transaction once. A whole transaction fee is never deducted twice or presented as an individual participant's fee.
- A verified opening balance at B−1 plus net deltas through H gives closing balance. Validate against the sum of the complete attributable UTXO set at H. An opening balance alone does not prove which outputs existed. Label a partial UTXO set as partial. Without sufficient opening state show period changes only. Without adequate attribution show known legs and unknown net.
- For balance history, apply deltas in chain order. Include the opening value in peak calculations. A net-change chart starts at zero and is explicitly labelled as a change. Never imply an address was created at its first included transaction.

### Worked transfer

This is a numerical acceptance fixture. Letters are aliases for deterministic test IDs. The generated fixture also includes each block's coinbase, with separate recipients and appropriate source data.

| Height | Event | Expected effect |
| --- | --- | --- |
| Before 100 | A has one known opening output of 5 FLO. B and C start at zero | A opening balance 500000000 base units |
| 100 | T spends A's 5. Output 0 sends 3 to B. Output 1 returns 1.9998 to A. T contains a fictional JSON message | Outputs 4.9998, fee 0.0002, A net −3.0002 and Both, B net +3 |
| 101 | U consumes T:0. Output 0 sends 2.9999 to C | Fee 0.0001, B net −3. T:0 links to U input 0 |
| 102 | Only coinbase | T has 3 confirmations, U has 2. A holds 1.9998, B holds exactly 0, C holds 2.9999 |

At H = 102, T:1 and U:0 remain unspent. B's history has two distinct records and a peak of 3. In a separate partial-coverage fixture, remove A's opening balance but retain the resolved consumed output. T's fee remains calculable while A's closing balance is unknown. Remove the previous-output value as well and the fee becomes unknown.

## Public files and provider

A static export contains HTML entry points, local assets, a manifest and small indexed collections. Files below illustrate responsibilities. The exact encoding can evolve under a schema version. Keep generated paths clear of the repository's ignored `data/` directory and the frontend's `/data` page.

| Artifact | Required fields or behavior |
| --- | --- |
| Release manifest | Schema version, immutable release ID, network, real or synthetic origin, capture instant, B, H, cutoff hash, time bounds, counts, coverage flags, feature capabilities, source description, examples, content policy, integrity inventory reference |
| Block directory | Maps normalized heights and hashes to one block, its parent, optional next block and ordered transaction summaries |
| Transaction directory | Maps full txid to summary and detail shard. Preserve position, sizes, version, locktime, typed inputs and outputs, FLO data state, spend links and optional approved source fields |
| Address directory | Exact-case index, opening and closing coverage, activity rows, balance deltas, UTXO coverage and outpoints. Avoid filename collisions on case-insensitive filesystems |
| Search and filters | Partitioned ID indexes and compact sortable summaries. Message index contains only reviewed text. No requirement to fetch the full transaction corpus for one search |
| Trace | Separate account and record indexes, incoming and outgoing references, coverage and approved context records. Load graph data on demand |
| Series | Bucket bounds, dimensions, metric, units, provenance, sample counts, completeness and links or filter parameters for underlying records |
| Integrity inventory | Each included shard's relative path, schema, byte size, record count and checksum. One logical ID maps to one location per entity type |

**Reading.** Select one provider at build time. Scope query keys by mode, network, release ID, operation, complete ID and normalized query. Cache immutable data for the session, de-duplicate requests and cancel superseded work. Disable interval, focus and reconnect refetches for successful snapshot reads. Only explicit retry repeats a failed read. Handle stale tabs and storage eviction. Resolve the first screen without preloading every route or every row's detail.

**Partitioning.** Load manifest and above-fold summaries first. Defer chart series, message indexes, address history, scripts and JSON until needed. Fetch by trusted directory mapping, never by concatenating arbitrary user input into a filesystem path. Bound concurrent preloads. A search result order must be independent of shard response order.

## Static routing and release lifecycle

1. Publish the edition under `/s/{release}/`, optionally beneath a configurable hosting base path. The root landing page opens the selected current edition and makes the pinned URL available. Live uses unprefixed paths. Navigation, links, asset URLs and the search resolver share one base-path policy.
2. Generate a real directory entry for every included page and entity, including a hash alias for every block height. An alias may use a thin entry referencing the same data. Use the hash form as the canonical block share link. Resolve filters and fragments on load. A host must be able to serve a copied link without a Node server, wildcard rewrite or query-specific HTML.
3. Budget for filesystem and hosting limits. Measure generated file count, cold build time and compressed size. If the chosen interval exceeds host limits, narrow the edition or use a documented prebuilt lookup page with a query ID for secondary deep links. Do not change published links without retaining aliases.
4. Give unknown paths a static 404 page with usable fallback links even before JavaScript loads. On supported hosts inspect the requested path for a precise boundary explanation. In-app search catches misses before navigation. Verify deployment under both root and subpath.
5. Cache versioned files immutably. Revalidate the release pointer. Stage all files, validate the deployed copy, then update the pointer atomically. Retain previous versions for shared links. An old tab continues using its own manifest. Never substitute files from another release.
6. If a release must be withdrawn, retire its pointer and files, purge caches under operator control and supply a neutral notice without content. Provide rollback to the last reviewed release. Never reuse a retired ID.

### Export and publication checks

**Acquire → freeze → derive → review → validate → publish.** Read one consistent database snapshot or validated source export with the final hash pinned. Abort or restart on a conflicting branch. Require source positions, exact values and complete declared coverage. Build reverse links and derive summaries from the same records. Keep raw intake private.

Validate contiguous heights, parent hashes, unique IDs, block counts, ordered transaction membership, one coinbase per normal included block, nonnegative values, inputs resolving once or explicitly external, no duplicate spends, exact arithmetic, address counts, coverage, example paths and searchable text policy. Verify chart totals against source rows. Fail on a broken included reference or accidental unreviewed payload.

Run the exporter twice against identical inputs and pinned metadata. Expect identical public data checksums. Produce a review report containing counts and exclusions without raw messages. Test the final directory on a generic static server with the live API blocked. A failed build leaves the previously published edition intact.
