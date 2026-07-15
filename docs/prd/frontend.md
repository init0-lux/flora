# Frontend specification

[Product requirements](../PRD.md) · [Snapshot rules](snapshot.md) · [Release tests](release.md)

## Navigation map

| Route or surface | Page | Main action | Release |
| --- | --- | --- | --- |
| All routes | [Shell](#shell) and [search](#search) | Find an entity, inspect dataset, change preferences | S0 core, S1 complete |
| `/` | [Overview](#overview) | Open a guided example or recent record | S0 |
| `/block` | [Blocks](#blocks) | Explore by height, activity or time | S0 list, S1 timeline |
| `/block/{height}`, `/block/{hash}` | [Block detail](#block-detail) | Inspect metadata and browse its transactions | S0 |
| `/tx` | [Transactions](#transactions) | Filter confirmed records | S1 |
| `/tx/{txid}` | [Transaction detail](#transaction-detail) | Read the message, trace inputs and outputs | S0 |
| `/address` | [Address lookup](#address-lookup) | Find an address or choose an example | S1 |
| `/address/{address}` | [Address detail](#address-detail) | Reconcile activity and unspent outputs | S0 activity, S1 all tabs |
| `/address/{address}?tab=trace`, `/tx/{txid}?tab=trace` | [Trace](#trace) | Browse account events or follow one record across revisions | S1 |
| `/data` | [FLO Data](#flo-data) | Search and inspect message-bearing transactions | S1 |
| `/network` | [Network](#network) | Explore activity and understand data freshness | S1 |
| `/snapshot` | [Dataset details](#dataset-details) | Understand origin, coverage, omissions and examples | S1 snapshot |
| `/saved` | [Saved and recent](#saved-and-recent) | Revisit records on this device | S1 |
| `/developers` | [Developers](#developers) | Inspect examples, read API docs and run Flora | S1 |
| `/mempool` | [Mempool](#mempool) | Inspect transactions awaiting inclusion | L1 |
| Unknown URL or missing record | [Recovery](#recovery) | Correct input or return to a known record | S0 |
| `/replay`, `/block/compare` | [Extensions](#extensions) | Explore a sequence or compare two blocks | S2 |

Routes are logical paths. Snapshot builds add a [version prefix](snapshot.md#static-routing-and-release-lifecycle). Settings, QR, search, filters and previews are overlays. Transaction output anchors, raw data, address tabs and chart ranges support direct links.

## Reference walkthrough

Use the [worked transfer](snapshot.md#worked-transfer) to review the following screens together. T, U, A, B and C stand in for full fixture identifiers. The sketches set reading order and actions. Apply [Field Guide](#field-guide) throughout.

**Desktop transaction T**

```text
Flora     Blocks   Transactions   FLO Data   Network      Search  ⌘K     Synthetic demo

Transactions / Block 100 / Transaction T                              Save   Copy link
T…full transaction ID                                                    Copy ID
3 confirmations at block 102                            Included in block 100  ↗

Total inputs        Total outputs       Network fee
5.00000000 FLO      4.99980000 FLO      0.00020000 FLO

FLO data                              Original   Formatted JSON               Copy
{"record":"demo","event":"issued"}

Inputs (1)                           Transaction T                    Outputs (2)
0   A   5.00000000 FLO        →      Fee 0.00020000 FLO      →      0   B   3.00000000 FLO
    Before snapshot                                                    Spent by U · input 0  ↗
                                                                    1   A   1.99980000 FLO
                                                                        Unspent at block 102

▸ Technical details                                      ▸ Transaction JSON
```

**Phone after following the spend to U**

```text
Flora      Synthetic demo     Search    Menu
‹ Back to transaction T

Transaction U                     Copy
2 confirmations at block 102
Block 101  ↗

Input 0                         Selected
B                     3.00000000 FLO
From T · output 0  ↗

Fee                   0.00010000 FLO

Output 0
C                     2.99990000 FLO
Unspent at block 102
```

On phone the anchor scrolls directly to the selected input below the sticky header. Keep the summary above it available by scrolling. Back restores output 0 in T. Opening the same U link in a new tab retains the selection but uses the normal breadcrumb instead of a fabricated visit history.

### Deep-link examples

| Logical URL | Restored state |
| --- | --- |
| `/block/100?type=transfer#transactions` | Block 100 with the transfer filter and transaction table in view |
| `/tx/{T}#output-0` | Highlight the output to B and show its link to U |
| `/tx/{U}#input-0` | Reveal the input funded by T, even inside a collapsed group |
| `/address/{B}?tab=analytics&range=all` | Full covered balance series with a peak of 3 FLO and closing balance of zero |
| `/tx?hasData=true&limit=50&page=2` | Second page of message-bearing transactions if available. Otherwise clamp and explain |

Use the page title pattern “Block 100 · Flora · Snapshot” or “Transaction {short ID} · Flora · Live”. Populate share metadata from approved summaries. Do not include raw messages, private search terms, saved items or local navigation history. Keep the pinned dataset, filter values and anchor when copying a deep link. Supply descriptive HTML headings and scope before hydration.

## Shell

**Desktop.** Sticky header, linked Flora wordmark, Overview, Blocks, Transactions, FLO Data and Network. Search and saved items stay reachable from every route. A concise mode control reads “Snapshot · Mainnet” for an illustrative capture, or “Live · Mainnet” with actual network and sync status. It opens dataset details or live status. A settings button opens preferences. Put Address lookup and Developers in the navigation overflow if space is tight.

**Phone.** Keep wordmark, mode, search and menu visible at 320 CSS px. The menu contains every desktop destination plus preferences. Close it on selection, Escape or outside tap. Restore focus to the opener on dismissal. Search takes the full available width with the keyboard open. Controls must remain reachable above device insets.

**Context.** One main landmark, one page heading, skip link and visible current section. Detail pages have breadcrumbs to their list and a parent block where applicable. “Back to results” restores an internal origin including query, page and scroll position. On direct entry it goes to the relevant collection. Never depend on an arbitrary previous browser origin.

**Footer.** Provide real links to Developers, repository, self-hosting instructions, dataset or network status and release information. Show build version and dataset ID separately. Hide unconfigured optional destinations. Replace the old copyright and placeholder anchors. External links indicate the destination and any new tab behavior.

### Field Guide

| Element | Rule |
| --- | --- |
| Identity | Flora wordmark and small rosette. Home pairs left-aligned search and snapshot dates with a fine botanical illustration. Shrink or omit the illustration before it crowds the search field |
| Palette | Warm ivory, forest-green ink, pale sage panels and restrained lime highlights. Dark mode uses deep forest surfaces and soft ivory text. Pair state colors with text or icons |
| Type | Editorial serif for the wordmark and major headings, Inter for controls and body, JetBrains Mono for hashes and tabular numbers. Right-align amounts and keep units visible |
| Layout | Use spacing and fine rules to separate sections. Keep tables, charts, Trace and API docs free of decorative backgrounds. Reserve motion for short focus and selection transitions |
| Density | Default to Comfortable. Compact tightens rows and gutters and hides decorative art. Preserve labels, keyboard access, touch targets and all data actions. Persist locally |

**Botanical fingerprints.** On block and transaction details, offer a small optional flower beside the full ID. Generate it locally from the full canonical block hash or txid. The same ID always yields the same geometry. Open a larger view on demand. Never use the flower for verification, navigation in place of a text link or identification by color alone. Reserve its space, render after the data and skip generation in Compact. Failure must leave search, copy, share and record views intact.

| Viewport | Content behavior |
| --- | --- |
| 1200 px and up | Center content within 1440 px, use a twelve-column grid, pair comparable lists and show input/output columns side by side |
| 768–1199 px | Collapse navigation before labels collide. Stack dense panels. Keep primary ID, value and time visible |
| 320–767 px | Single column, 16 px gutters, wrapped identifiers in details, compact summary rows with labelled expansion. Use a sheet for filters and vertical transaction flow |
| Zoom and long content | Reflow as available width changes. Only bounded raw code or a genuinely two-dimensional table may scroll horizontally. Never clip copy, focus or pagination controls |

Use 44 px touch targets for primary controls, visible focus in both themes, text labels alongside status color, and legible body text at default zoom. Design for WCAG 2.2 AA. Respect reduced motion and forced colors. Reserve space for data before it arrives. No continuous pulse, counter animation or live dot on a frozen dataset.

### Preferences and keyboard

- Theme offers System, Light and Dark. Default to System, follow OS changes only under System, apply before paint and cover menus, tooltips, charts and code. Retain the user's choice across reloads.
- Amount display offers FLO or base units. Time offers Relative or Absolute and UTC or Local. Default snapshot to Absolute UTC, live to Relative. Show a preview and a reset action. Settings changes apply immediately without clearing the current view.
- `/` and `Cmd/Ctrl + K` open search. Escape closes only the top overlay, then restores focus. Ignore composition, text entry, contenteditable, repeated keys and conflicting shortcuts. A slash inside an input must type normally. Show shortcuts in Help within settings.
- Dialogs have names, focus containment, inert background and a close button. Keyboard users can reach every hover action. Tabs support arrow keys, Home, End and Enter or Space. Announce committed result changes and copy feedback without reading the full page on refresh.
- Store only preferences, opted-in recents and explicit saved IDs in versioned local storage. A blocked, full or malformed store falls back to memory and says “Available for this session only.” Settings includes separate clear actions for history, saved items and preferences.

## Search

Header, home and address lookup share one resolver. The home field can accept text inline. Opening the palette preserves that text. No duplicate listeners or queries.

1. On open, show included examples with labels such as “A transaction with a message”, recent records if enabled, and shortcuts to pages. Snapshot search states its height range before typing.
2. Trim outside whitespace. Keep address case. Reject empty submission, control characters, embedded spaces in identifiers, pasted URLs and oversized input with a useful example. Limit the field to 256 characters and report oversized pastes without searching a truncated identifier.
3. For snapshot suggestions, use local indexes. Show at most five prefix matches after eight hexadecimal characters or six address characters. Highlight the matching portion. Keep suggestions separate from exact matches. Live sends only a submitted, supported identifier to the configured service. Do not put arbitrary pasted content into navigation, storage or logs.
4. Up and Down move selection. Enter follows an explicitly selected row, or resolves the query. Pointer selection and keyboard selection agree. Keep the original input available after an error. Cancel pending work on close and ignore responses for superseded queries.

| Input | Result |
| --- | --- |
| Exactly 64 hex characters, including all digits | Look up both block hash and txid, normalize hex to lowercase. Open a single match. Offer a typed choice if both match. Never assume transaction solely from length |
| Decimal height, including 0 | Normalize leading zeros, reject signs, decimals, exponents and overflow before numeric conversion. Resolve the included height or report the captured range |
| Supported FLO address | Match exact case and configured network formats. Consult indexed addresses before rejecting by prefix. Explain malformed or known wrong-network input separately |
| Partial hash or address | Display suggestions where supported. Require selection. Never redirect to the first prefix match automatically |
| Free text | Offer an explicit “Search FLO Data” action for supported text queries. No automatic external request or claim that it is an address |
| Valid ID missing from snapshot | “This record isn't included in this snapshot.” Offer coverage, another search and a working example. Do not infer that it never existed |
| Lookup failed or index unavailable | Preserve query, show retry and distinguish failure from a successful miss. One failed branch of an ambiguous lookup must not be reported as a definitive miss |

Address lookup constrains results to addresses and offers global search for other types. After navigation, close the overlay and focus the destination heading or requested anchor. Returning with Back restores the preceding page without re-submitting the search.

## Shared record interactions

### Identifiers and links

- All links and list keys use full, typed IDs. Show the first and last eight characters where space allows, shorten on phone, expand enough to disambiguate collisions. Detail IDs wrap in full. A keyboard-accessible reveal action exposes the full value in compressed rows.
- Copy ID and Copy link are distinct actions. Copy the exact unformatted value or canonical versioned URL including public filters, selected tab and anchor. Exclude transient return state and private preferences. Announce “Copied” for two seconds only on success. On denial, offer selectable text and manual copy. Rapid clicks reset the timer. Copying must never navigate.
- Use native links so open-in-new-tab, context menu and modifier clicks work. A row may highlight as a unit. Independent controls remain separate, including nested entity links, selection, save and disclosure. Do not nest buttons inside links.
- Maintain a short hover/focus transition for linked hashes. No layout movement. For an excluded reference, display the identifier, copy and a short boundary reason instead of a broken link.
- Repeated visits restore the exact list scroll and focused row. A missing anchor leaves the detail page usable and explains why the requested item could not be highlighted.

### Collections, filters and exports

| Contract | Behavior |
| --- | --- |
| URLs | `page=1`, `limit=25`, `sort`, `order`, `from`, `to`, `type`, `hasData`, `tab`, `range` as relevant. Omit defaults. Treat dates as UTC calendar dates, end inclusive. Never change date membership when display timezone changes |
| Changes | Filtering and sorting operate across the full covered collection before slicing. Reset to page one. On phone, Apply commits draft filters and Cancel discards them. Show removable chips and Clear all with result count |
| Sorting | Sort numeric columns numerically. Label the current direction. Unknown values stay last. Use stable tie-breakers from the snapshot contract. Disable unsupported sorts. Preserve selected filters across Back, Forward and reload |
| Pagination | First, Previous, numbered or jump, Next, Last with sizes 25, 50, 100. Exact “26–50 of 61” when known. For unknown totals use Previous and Next with an honest “More available” indication. No phantom page for zero results |
| Bad links | Normalize invalid sizes, enums and nonpositive pages with URL replacement. Clamp past-last pages after counting. Explain a reversed or invalid date range and let users correct it. Indicate clipped coverage. Do not broaden invalid filters silently |
| Empty results | Retain filters and query. Offer Clear filters and a populated example. An empty source, missing coverage and failed fetch have distinct messages |
| CSV | Export filtered rows in their shown sort order across pages, with full IDs, raw exact units, UTC dates and dataset ID. Show scope and count before download. Offer current page explicitly. Above 10,000 rows require narrowing or page export. Avoid exporting raw message text by default |
| File behavior | UTF-8, header row, quoted fields, escaped delimiters and line breaks. Neutralize spreadsheet formulas in untrusted text. Include collection and snapshot ID in filename. Provide progress, cancel and retry. Never download a partial file as a success |

Use form labels and meaningful validation. A pending request retains the last successful view with an updating indicator if still valid for this dataset. Rapid changes must never overwrite the newest selection. Browser history records committed changes, not typing or hover.

### Charts

Show title, unit, range, scale, timezone and accessible table or list alternative. Hover, keyboard focus and tap reveal exact values and covered intervals. Left and Right move between points, Escape dismisses, and tap pins a point. Use a separate “View records” link from the selected bucket. Highlight the same interval in the related table where present.

Use bars for counts and steps for balances. No decorative random bars, smoothing across outages or animation suggesting live activity. Show real zeroes on complete buckets, a gap for missing observations and an explicit partial marker at an incomplete edge. For one point show a labelled value. For an empty series explain the required data. Avoid color-only legends and provide a way to inspect outliers without dropping quieter intervals.

## Overview

The first screen should answer “What can I explore?” before presenting statistics.

| Order | Desktop | Phone |
| --- | --- | --- |
| 1 | Title, capture date, height range, dataset link and search | Compact scope line, full-width search |
| 2 | Three example links drawn from the manifest | Prominent message example, then two compact links |
| 3 | Ending height, included blocks, non-coinbase transactions and message count | Two-by-two values with short definitions |
| 4 | Recent transactions and blocks, four per list | Stacked lists with links to both collections |
| 5 | Activity over the selected range and a block timeline | One chart at a time with a selector |

**Example selection.** A readable message, a linked spend and a busy block must all exist. Give each a short factual caption. No randomly rotating examples. A visitor returning to the same release should be able to repeat a tour.

**Navigation.** Ending height opens its block. Counts open matching collections with appropriate filters. The activity chart switches between non-coinbase transactions and blocks. A selected UTC day opens that day's results. Recent blocks show height, age or date, transaction count and size. Recent transactions show txid, containing block, output total and a message indicator. If resolved, show the first input and output addresses with “+N more”. Coinbase and unresolved inputs use descriptive text.

**Modes.** Label historical lists “Last blocks in snapshot” and “Last transactions in snapshot”. Live may add indexed height, current mempool and freshness. Keep network-wide supply, peer count and instantaneous rates off this screen without defined measurements. Each section can fail independently. If the manifest fails, retain the shell and recovery controls.

## Blocks

- Default to descending height. Above the table, display a strip of up to 24 consecutive included blocks ending at the highest visible matching height. The strip shows chain order even when table filters skip heights. Dim excluded matches and explain the distinction. A selected block shows height, timestamp, size and count, with an explicit link to open it.
- Previous and Next window advance the strip by its visible width, preserve filters and stop at boundaries. On narrow screens show fewer blocks with labelled buttons, keyboard navigation and optional swipe. Never rely on dragging. Provide a height jump field using the shared resolver.
- Columns are height, hash, timestamp, transaction count, size, difficulty and count of messages if supported. Sort by height, timestamp, size or transaction count. Filter by height interval, UTC dates, coinbase-only blocks and presence of messages. Validate integer bounds. Show the current coverage interval.
- Clicking a height or hash opens the same block identity. The transaction count opens its transaction section. Copy actions do not change the active window. CSV follows collection rules. Keep a one-block dataset fully usable with both window controls disabled.

## Block detail

1. **Identity.** Breadcrumbs, height, full hash, copy, share, save and confirmations at the stated tip. Previous and Next traverse canonical adjacency. At genesis say “Genesis block”. At a snapshot boundary say “Start of snapshot” or “End of snapshot”. The first captured block may have a real parent outside coverage. A live tip waits for another block.
2. **Summary.** Full timestamp, elapsed interval from the previous known block, byte size, transaction count, difficulty, total fees when complete and coinbase output total. Explain that this output may include fees. Never substitute a fixed subsidy. Mark timestamp reversals explicitly.
3. **Technical details.** Expand version, weight when supplied, bits, nonce with decimal and hex, Merkle root, chainwork, previous and next hashes. Allow copying original strings. Unsupported fields use an explanation. Omit capacity percentages and proof-verification claims without validated sources.
4. **Transactions.** Preserve source order with a position column. Show linked txid, coinbase or transfer, output sum, fee, size, message indicator and confirmations. Filter by type and message presence, search txid within this block, change page size and export. Keep the unfiltered block count visible alongside match count. A one-transaction block still shows its coinbase.
5. **Failures.** A missing transaction page shows retry under intact metadata. A mismatch against declared count is an integrity error. A live hash displaced by a reorganisation must never quietly display a different block. Link the replacement height explicitly if known.

## Transactions

Default order is descending block height, then ascending source position. Show transaction ID, block, date, type, output sum, fee, size and message indicator. Filters include UTC dates, block interval, coinbase or transfer, message presence and minimum output sum. Validate amounts to eight fractional digits. Sort by inclusion order, size or output total. Use the shared pagination and export contract.

Label output value “Total outputs” because it can contain change. Do not claim the first output is the payment. Mempool records are separate from this confirmed list. Avoid fetching a detail object per row to populate summaries.

## Transaction detail

The key task is following value and data through a transaction. Keep the explanation, source record and navigation together.

| Region | Requirements |
| --- | --- |
| Identity | Full txid, status, confirmations with reference height, copy, share, save, parent block and position. Display a separate transaction hash when it differs |
| Summary | Block time or first observed time with label, serialized size, virtual size if known, input total, output total, fee and rate. Show exact values on demand |
| FLO data | When present, show a readable preview immediately after the summary and a link to the complete message. Preserve newlines. No data, unavailable, withheld and undecodable have distinct states |
| Flow | Inputs → transaction → outputs, with fee as a separate amount. On phone use a top-to-bottom sequence. Use a shared center, since arbitrary one-to-one fund paths cannot be inferred |
| Inputs | Index, exact previous txid and output number, resolved amount and addresses, sequence, actual unlocking script and witness when supplied. A previous txid opens its output anchor, never an address route |
| Outputs | Output index, amount, all attributable addresses or script type, locking script, spent state and link to the spending input when included. Show an explicit as-of label for unspent outputs |
| Technical view | Version, locktime, actual fields, copyable normalized JSON and optional source JSON or serialized bytes if supplied. Label each representation. Never synthesize raw script text or a raw transaction |

**Follow a spend.** Selecting input N opens its funding transaction at `#output-M`, where M is the previous output index. For example, input 2 can spend output 0. The highlighted output's “Spent by” returns to the exact `#input-N`. Preserve index zero. Reveal hidden rows before scrolling and focus the target. Highlighting a row emphasizes its connection to the center only. Screen readers receive equivalent numbered lists and links.

**Large transactions.** Show the first ten entries per side, counts and “Show 10 more” plus “Show all” for reasonable sizes. For more than 100 entries use paged groups and an index jump. Load long scripts and raw fields on demand. Preserve row numbers and totals when collapsed.

**Exceptions.** A coinbase has a special creation input and no conventional fee. A missing previous output leaves input total and fee unknown. A script with multiple addresses lists each without assigning the full value to each. An addressless output remains visible. A known zero fee displays zero. An unresolved spending state stays unknown.

**Message viewer.** Plain text is the default, with byte length, copy and a dedicated `#flo-data` anchor. Offer formatted JSON only after successful parsing. Retain original text and precision when switching views. Malformed JSON remains readable. Escaped code, markup, URLs and bidi controls must not execute, auto-fetch or impersonate UI. Provide an escaped representation where needed. No token balance, credential authenticity or issuer authority follows from text alone.

## Address lookup

Replace the redirect with an address-specific form, supported network hint, example of an active address and an example whose captured balance is zero. Include saved addresses on this device when present. Avoid a ranked list of richest addresses. Paste and Enter must work on mobile. A valid address beyond the capture leads to the snapshot miss state.

## Address detail

Show the full address, copy, share, save, network and coverage first. The QR action generates the exact address locally without a payment amount. Its dialog shows the address as text, a high-contrast scannable code and Copy. Label historical addresses clearly. Never encourage sending to an example. If generation fails retain text and copy.

**Summary.** Show confirmed balance at the cutoff only with adequate opening state. With partial coverage lead with “Net change in this snapshot”. Show received, spent, distinct transaction count, known unspent count and first and last observed activity with explicit scope. Distinguish pending live amounts from confirmed totals. Do not display identity checks, reputation scores, ownership conclusions or fiat conversion.

| Tab and URL | Content | Interaction and exceptions |
| --- | --- | --- |
| Transactions, default `tab=transactions` | Txid, block, time, signed net change, activity type, whole transaction fee and confirmations | Filter receipts, spends, both and unresolved. Expand received and spent breakdown. Zero net and multiple outputs to the same address remain one row. Link to transaction. Export all matches |
| Trace, `tab=trace` | [FloCard account activity](#trace) when supported | Open one record’s history and return to the same filtered event |
| Analytics, `tab=analytics` | Balance after each activity if known, otherwise cumulative net change from window start. Activity counts by UTC date and actual in-range peak of the named series | Use only covered ranges. Switch 24h, 7d, 30d, 90d, 1y or All where meaningful. Choose a day to open filtered activity. Do not equate total receipts with peak balance |
| UTXOs, `tab=utxos` | Outpoint, value, origin height, confirmations and coinbase flag at the cutoff | Sort by amount or height. Link to exact output. Distinguish no unspent outputs, incomplete set and load failure. An unspent output does not imply it is spendable |
| Overview, `tab=overview` | Coverage explanation, first and last included transaction, counts by type, related messages and definitions | Link each statistic to the underlying filtered list. No invented narrative about behavior or risk |

The selected tab, filters and page survive reload. Tab changes clear incompatible filters and page. Back restores the previous tab's query. Fetch heavy tab data only when needed. A UTXO failure cannot blank transaction history. Opening another address clears the prior address's results immediately.

## Trace

Trace opens from a supported address, the transaction’s FLO data section or a FLO Data result. Keep ordinary lookups on the default views. Show the application, operation, payload availability and linked record count beside “Trace history” when known. Fetch history only when opened.

| Start | Scope | Action |
| --- | --- | --- |
| **Account history** · Address → Trace | Included events for a supported FloCard account. One account may have several cards | Filter by operation, date and known card. Keep unassigned events separate. Choose an event to follow its record |
| **Card history** · Transaction → Trace history | The selected record, its referenced predecessors and all known successors | Step backward or forward, jump to the earliest available event, inspect a branch or open the source transaction |

Use **Address activity** when only address involvement is known and **Linked records** when card identity is uncertain. A shared address, common funding source or nearby timestamp cannot establish a revision. Do not assume every edit is on-chain. Show what established each link and [where the history stops](snapshot.md#trace-coverage).

- **Timeline** is the default. Highlight the selected event. Show operation, block, time, txid and reference. Order by height and position. Preserve context across filters. Mark hidden steps instead of connecting unrelated neighbors.
- **Graph** shows earlier → later records with labelled branches. Expand one branch at a time. Selecting a node opens an inspector alongside the graph on desktop or below it on mobile. Keep all actions available in the keyboard-accessible timeline. Never choose a winning branch.
- **Compare** accepts two records. Show block, time, operation, references and available payload lengths. Highlight changed fields only for readable, compatible, approved data. For opaque records show observable metadata and whether bytes differ when known. Withheld or unavailable content stays unknown.

Pin the scope, filters, view and selected IDs in the share URL. For example, `/tx/{txid}?tab=trace&view=graph&selected={relatedTxid}` restores the selected node. Back restores focus and scroll. Distinguish an explicit start, an earlier record outside coverage, an unresolved link and a failed request. Retry failures locally. A missing successor means only “No later record in this dataset.”

## FLO Data

This is Flora's dedicated way to discover transaction messages. Start with reviewed examples, a search field, available format filters and the count of included messages. Explain that arbitrary people can write messages and that the explorer displays their content.

- Each row gives a safe text preview, format, original byte count if known, block, UTC time and linked txid. Expand inline without losing list position. “Open transaction” goes to `#flo-data`. Use the same viewer and copy behavior as transaction details.
- Filter by date, height, address involvement and representation (text, JSON, binary when available). Prefix-like commands may be tagged “Possible instruction” only under a documented rule. Never mark them executed. Sort by inclusion or byte count.
- In S1, search the reviewed local text index with a literal, trimmed, case-insensitive substring of 2–128 characters. Preserve original display and copy. Treat punctuation literally. Highlight escaped matches. Explain unavailable binary or withheld content. Do not include hidden text in indexes or result counts for searchable messages.
- Keep typed message searches in session memory. Provide an explicit “Share search” action that explains the term will enter the URL, then encodes it as `q`. Standard sharing omits private text and resets dependent pagination. Clear search returns to the filtered collection. Preserve session search when returning from an opened result.
- On small screens show two preview lines, format and date, then expansion and source. Labels and copy remain accessible without hover. If the index cannot load, allow direct transaction lookup. If live full-text search is unavailable, offer supported filters only.

## Network

**Snapshot view.** Use “Network during this snapshot” and the exact observation window. Show first and last included heights, blocks, total and non-coinbase transactions, median block interval and message share. Display the denominator with each percentage. Link counts to the corresponding filtered records. Never imply current node health.

**Charts.** Offer block production, non-coinbase transaction count or rate, difficulty by height and the distribution of observed block intervals. Default to All in snapshot. Offer 1h, 24h and 7d if covered. Tooltips expose bucket boundaries, observations and units. A selected bucket opens the underlying block or transaction list. Include a table of the largest gaps linking both blocks and a latest-in-range activity table linking hashes and “View all blocks”. A gap in block timestamps alone says nothing about explorer availability.

**Live additions.** Show node height, headers, indexed height, tip hashes, last successful read time, last block time, peer connections observed by this node and mempool count and bytes. Display “Catching up”, “Current”, “Reorganising”, “Stale” or “Unavailable” according to [service rules](release.md#live-behavior). Historical database reads can still work during node unavailability. Distinguish peers from a count of all nodes. Avoid static validator names, network load, uptime, total supply, difficulty forecast or consensus percentage.

## Dataset details

Make this page reachable in one interaction from every snapshot page. Explain the meaning of a frozen view in two sentences. Include network, snapshot ID, capture time, highest included height and hash, coverage dates, block count, transaction counts, number of reviewed messages and content exclusions. Give both height and timestamp bounds.

List what is complete, what starts mid-history and what was withheld. Explain confirmation counts, address limitations, source method, data terms and how to report an issue. Link the public manifest, first and last blocks, named examples, the self-hosting guide and other retained releases where available. Choosing another dataset goes to its landing page with a visible version change. Never silently move a visitor to a newer release.

## Saved and recent

A star with an accessible pressed state toggles a block by hash, a transaction by txid or an address by exact string. Save immediately, announce success and offer Undo after removal. Provide type filters, newest-first order and a clear action with confirmation. Use a separate opt-in history of the last 20 distinct successful detail visits. Reopening an item moves it to the top. Never store failed searches, amounts or message bodies.

Scope by network, mode and snapshot release. For a retained older release, offer “Open original snapshot”. Mark retired records unavailable with removal and copy actions. Never resolve a saved block hash to a different block at the same height. In an empty state link to examples. Explain that nothing syncs across devices.

## Developers

1. Start with “Run the demo” and “Connect a FLO node” as distinct paths. Give tested prerequisites, copyable commands, expected local URL and verification step. Distinguish a static host from a full service.
2. Publish supported operations, parameter formats, limits, units, errors and example responses. Link to source, versioned schema, deployment guide and a compatibility table. A record's “View data” link preselects its type and ID.
3. In snapshot mode use “Inspect example”. Resolve allowed examples through the same provider, identify the local source and label any HTTP request snippet as an example for a live installation. A static host does not provide a general API.
4. In live mode support read-only calls to the configured same-origin routes. Validate parameters, allow cancel, show status, duration and formatted JSON, and provide copy actions. Report throttling, timeouts and errors. Do not accept arbitrary target hosts, headers, credentials or write methods.

## Mempool

L1 only unless an explicitly timed capture is available. Show the observation time, count, size, first-seen time, txid, fee and rate when known. Offer newest-first and fee-rate sorting, pagination and a paused refresh while inspecting. Link a row to the pending state of transaction detail. A pending record has zero confirmations and no containing block.

On inclusion, link the confirmed transaction and its block without losing focus. On disappearance check confirmed status once, then show “No longer observed” with the last observation time. Do not infer rejection. A functioning empty mempool, data failure and disabled support have different messages. Snapshot navigation omits this link by default. A direct visit explains the absence and offers Network.

## Recovery

| State | Required presentation and action |
| --- | --- |
| First load | Stable heading and reserved skeletons for known layout. Accessible loading status. Keep navigation usable. No placeholder metrics |
| Slow or stalled load | After 3 seconds show a progress message. After a bounded timeout offer Retry. Never show an indefinite detail spinner after a terminal result |
| Bad URL or invalid ID | Explain the expected type with a working example. No provider call for malformed paths. Preserve safe input for editing |
| Valid omitted ID | State range and snapshot ID. Offer included examples and the search field. A bookmarked removed release gets its own explanation |
| Empty collection | Distinguish “No records in this interval” from “No matches for these filters”. Offer reset only when it changes the result |
| Partial data | Preserve complete regions. Mark each missing value with a reason available to keyboard and touch. Retry the affected section only |
| Missing file, corrupt JSON or schema mismatch | State that data could not be loaded. Offer retry, then a link to dataset details or the latest compatible release. Never count missing records as zero |
| Offline after loading | Keep available records readable. Explain that new records may require reconnecting. No promise of complete offline use |
| Live rate limit, server failure or expired request | Show retry timing if known. Preserve last successful matching data with timestamp. No repeated immediate retries |
| Unexpected frontend error | Route-level fallback with reload, copyable non-sensitive diagnostic code, Home and problem-report link. Do not expose a stack trace or transaction payload |
| Unknown path | Branded 404 with navigation, search, example links and return to the correct dataset. No automatic redirect to home |

## Extensions

**S2 historical replay.** Start from a selected block, initially paused. Display “Historical replay”, simulated time, height, progress, play/pause, previous/next, 1×/10×/60×, restart and exit. Scrub by height. Use recorded intervals and offer an explicit skip across long gaps. Pause when the tab is hidden or a file fails. Stop at the cutoff. A shared frame reopens paused. Never expose future spends, confirmations or balances as of an earlier frame. If consistent state cannot be reconstructed, limit replay to block appearance and counts. Honor reduced motion.

**S2 comparison.** Select two included blocks by height or hash, default to the preceding included block when possible. Show timestamps, sizes, counts, fees where complete, difficulty and signed differences. Allow swap, link to originals and URL sharing. Suppress percent changes with missing or zero baseline. Handle identical selections and boundaries.

**S2 previews.** After deliberate hover or keyboard focus, offer a compact summary without replacing the target link. Cancel stale loads on departure. Provide a tap-accessible alternative. Avoid bulk prefetch on tables. A failed preview leaves navigation intact.
