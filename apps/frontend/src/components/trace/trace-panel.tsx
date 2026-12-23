"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, GitBranch } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useId,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import styles from "./trace.module.css";
import type { TraceData, TraceLink, TraceRecord } from "./types";

interface TracePanelProps {
  scope: "account" | "record";
  id: string;
  load: (scope: "account" | "record", id: string) => Promise<TraceData>;
  transactionHref: (id: string) => string;
  accountHref?: string;
  coverageHref?: string;
  cacheKey?: string;
}

const views = ["Timeline", "Graph", "Compare"] as const;

function updateTrace(values: Record<string, string | undefined>) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(values)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== window.location.href)
    window.history.pushState(null, "", url);
}

function shortId(id: string) {
  return id.length > 18 ? `${id.slice(0, 8)}…${id.slice(-8)}` : id;
}

function RecordTime({ record }: { record: TraceRecord }) {
  return (
    <time dateTime={record.time}>
      {record.time.replace("T", " ").replace(/(?:\.0+)?Z$/, " UTC")}
    </time>
  );
}

function relationshipText(link: TraceLink) {
  if (link.boundary === "outside") return "Earlier record outside coverage";
  if (link.boundary === "unresolved") return "Unresolved link";
  return "Application reference";
}

function TraceCompare({
  records,
  chosen,
  other,
  links,
}: {
  records: TraceRecord[];
  chosen: TraceRecord;
  other?: TraceRecord;
  links: TraceLink[];
}) {
  const differentCards = Boolean(
    chosen.card && other?.card && chosen.card !== other.card,
  );
  const compatible =
    !differentCards &&
    chosen.payload.kind === "readable" &&
    other?.payload.kind === "readable" &&
    Boolean(chosen.payload.schema) &&
    chosen.payload.schema === other.payload.schema &&
    chosen.payload.fields &&
    other.payload.fields;
  const fields =
    compatible && other
      ? [
          ...new Set([
            ...Object.keys(chosen.payload.fields ?? {}),
            ...Object.keys(other.payload.fields ?? {}),
          ]),
        ]
      : [];
  const renderFacts = (item: TraceRecord) => (
    <>
      <p>
        {item.card ?? "Unassigned"}
        {item.earlierContext && " · Earlier context"}
      </p>
      <p className={styles.hash}>{item.id}</p>
      <dl className={styles.facts}>
        <div>
          <dt>Block</dt>
          <dd>{item.height}</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>
            <RecordTime record={item} />
          </dd>
        </div>
        <div>
          <dt>Operation</dt>
          <dd>{item.operation}</dd>
        </div>
        <div>
          <dt>Payload</dt>
          <dd>
            {item.payload.kind}
            {item.payload.length !== undefined &&
              ` · ${item.payload.length} bytes`}
          </dd>
        </div>
        <div>
          <dt>References</dt>
          <dd className={styles.hash}>
            {links
              .filter((link) => link.to === item.id)
              .map((link) => link.from)
              .join(", ") || "None listed"}
          </dd>
        </div>
      </dl>
    </>
  );

  return (
    <>
      <div className={styles.split}>
        <section className={styles.card}>
          <label className={styles.field}>
            First record
            <select
              value={chosen.id}
              onChange={(event) =>
                updateTrace({
                  selected: event.target.value,
                  compare:
                    event.target.value === other?.id ? undefined : other?.id,
                })
              }
            >
              {records.map((record) => (
                <option key={record.id} value={record.id}>
                  {record.operation} · Block {record.height} ·{" "}
                  {shortId(record.id)}
                </option>
              ))}
            </select>
          </label>
          {renderFacts(chosen)}
        </section>
        <section className={styles.card}>
          <label className={styles.field}>
            Second record
            <select
              value={other?.id ?? ""}
              onChange={(event) => updateTrace({ compare: event.target.value })}
            >
              <option value="">Choose a record</option>
              {records
                .filter((record) => record.id !== chosen.id)
                .map((record) => (
                  <option key={record.id} value={record.id}>
                    {record.operation} · Block {record.height} ·{" "}
                    {shortId(record.id)}
                  </option>
                ))}
            </select>
          </label>
          {other ? (
            renderFacts(other)
          ) : (
            <p className="muted">
              Choose another event from the same card to compare readable
              fields.
            </p>
          )}
        </section>
      </div>
      {other && (
        <section className={styles.card}>
          <h3>Payload comparison</h3>
          {differentCards ? (
            <p>
              These events belong to different cards. No revision can be
              inferred.
            </p>
          ) : compatible ? (
            fields.length ? (
              <ul className={styles.list}>
                {fields.map((field) => {
                  const first = chosen.payload.fields?.[field];
                  const second = other.payload.fields?.[field];
                  return (
                    <li key={field}>
                      <div className={styles.diffLabel}>
                        <strong>{field}</strong>
                        <span data-changed={first !== second}>
                          {first === second ? "Unchanged" : "Changed"}
                        </span>
                      </div>
                      <div className={styles.split}>
                        <div>
                          <small>First record</small>
                          <p>{first ?? "Absent"}</p>
                        </div>
                        <div>
                          <small>Second record</small>
                          <p>{second ?? "Absent"}</p>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p>No approved fields to compare.</p>
            )
          ) : (
            <p>
              Field changes are unknown.{" "}
              {chosen.payload.fingerprint &&
              other.payload.fingerprint &&
              !["withheld", "unavailable"].includes(chosen.payload.kind) &&
              !["withheld", "unavailable"].includes(other.payload.kind)
                ? chosen.payload.fingerprint === other.payload.fingerprint
                  ? "Recorded bytes match."
                  : "Recorded bytes differ."
                : "Byte equality is unknown."}
            </p>
          )}
        </section>
      )}
    </>
  );
}

export function TracePanel(props: TracePanelProps) {
  const { scope, id, load, cacheKey, coverageHref, accountHref } = props;
  const router = useRouter();
  const [openingAccount, startOpeningAccount] = useTransition();
  const titleId = useId();
  const query = useQuery({
    queryKey: ["trace", cacheKey, scope, id],
    queryFn: () => load(scope, id),
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  return (
    <section className={styles.trace} aria-labelledby={titleId}>
      <header className={styles.heading}>
        <GitBranch aria-hidden="true" size={20} />
        <h2 id={titleId}>
          {scope === "account"
            ? query.data?.identityKnown === false
              ? "Address activity"
              : "Account history"
            : query.data?.identityKnown === false
              ? "Linked records"
              : "Card history"}
        </h2>
        {query.data?.identityKnown && (
          <p className={styles.explainer}>
            Synthetic FloCard history follows references between messages. Use
            the transaction view to trace funds.
          </p>
        )}
      </header>
      {query.isPending && <p role="status">Loading Trace history…</p>}
      {query.isError && (
        <div role="alert" className={styles.card}>
          <p>Trace history could not be loaded.</p>
          <button type="button" onClick={() => void query.refetch()}>
            Retry Trace
          </button>
        </div>
      )}
      {query.data &&
        accountHref &&
        (openingAccount ? (
          <p role="status">Opening account history…</p>
        ) : (
          <Link
            prefetch={false}
            href={accountHref}
            onNavigate={(event) => {
              event.preventDefault();
              startOpeningAccount(() => router.push(accountHref));
            }}
          >
            Open account history <ArrowUpRight aria-hidden="true" size={13} />
          </Link>
        ))}
      {query.data && (
        // A pushState from the outgoing view can cancel the pending route.
        <div className={styles.trace} inert={openingAccount}>
          <TraceHistory {...props} data={query.data} />
        </div>
      )}
      {query.data && (
        <footer className={styles.coverage}>
          <p>
            {query.data.coverage} · Parser {query.data.parserVersion}
          </p>
          {coverageHref && (
            <Link prefetch={false} href={coverageHref}>
              Snapshot coverage <ArrowUpRight aria-hidden="true" size={13} />
            </Link>
          )}
        </footer>
      )}
    </section>
  );
}

function TraceGraph({
  records,
  links,
  selected,
  activeBranch,
  inspect,
}: {
  records: TraceRecord[];
  links: TraceLink[];
  selected?: string;
  activeBranch: string | null;
  inspect: (id: string, branch?: string) => void;
}) {
  const positions = new Map(records.map((record, index) => [record.id, index]));
  const parent = new Map<string, TraceLink>();
  const children = new Map<string, string[]>();

  // Place each record under its first visible earlier reference. Other
  // references remain available in the record inspector.
  for (const link of links) {
    const from = positions.get(link.from);
    const to = positions.get(link.to);
    if (
      from === undefined ||
      to === undefined ||
      from >= to ||
      parent.has(link.to)
    )
      continue;
    parent.set(link.to, link);
  }
  for (const { id } of records) {
    const link = parent.get(id);
    if (!link) continue;
    const siblings = children.get(link.from) ?? [];
    siblings.push(id);
    children.set(link.from, siblings);
  }

  const nodes = new Map<string, ReactNode>();
  const roots: ReactNode[] = [];
  for (const record of [...records].reverse()) {
    const link = parent.get(record.id);
    const siblings = link ? (children.get(link.from) ?? []) : [];
    const fork = siblings.length > 1;
    const expanded = fork && activeBranch === record.id;
    const descendants = children.get(record.id);
    const node = (
      <li key={record.id} className={styles.graphNode}>
        <button
          type="button"
          className={styles.nodeButton}
          aria-current={selected === record.id ? "true" : undefined}
          aria-expanded={fork ? expanded : undefined}
          onClick={() =>
            expanded
              ? updateTrace({ branch: undefined })
              : inspect(record.id, fork ? record.id : undefined)
          }
        >
          <span className={styles.nodeTitle}>
            {fork && (
              <span className={styles.branchLabel}>
                Branch {siblings.indexOf(record.id) + 1}
              </span>
            )}
            <strong>{record.operation}</strong>
            <span className={styles.nodeMeta}>{record.card}</span>
            {record.earlierContext && (
              <span className={styles.branchLabel}>Earlier context</span>
            )}
          </span>
          <span className={styles.nodeMeta}>
            <span>Block {record.height}</span>
            <code>{shortId(record.id)}</code>
          </span>
        </button>
        {link && (!fork || expanded) && (
          <p className={styles.edgeEvidence}>{link.evidence}</p>
        )}
        {descendants && (
          <ol className={styles.branches} role="list">
            {descendants.map((id) => nodes.get(id))}
          </ol>
        )}
      </li>
    );
    nodes.set(record.id, node);
    if (!link) roots.push(node);
  }

  return (
    <div className={styles.graph}>
      <h3>Application references</h3>
      <p className={styles.graphCaption}>Earlier to later records</p>
      <ol className={styles.roots} role="list">
        {roots.reverse()}
      </ol>
    </div>
  );
}

function TraceHistory({
  data,
  scope,
  id,
  transactionHref,
}: TracePanelProps & { data: TraceData }) {
  const params = useSearchParams();
  const inspector = useRef<HTMLElement>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const mode = params.get("view");
  const view = views.find((name) => name.toLowerCase() === mode) ?? "Timeline";
  const card = params.get("card") ?? "";
  const operation = params.get("operation") ?? "";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const records = [...data.records].sort(
    (a, b) =>
      a.height - b.height ||
      a.position - b.position ||
      a.id.localeCompare(b.id),
  );
  const byId = new Map(records.map((record) => [record.id, record]));
  const cards = [
    ...new Set(records.flatMap((record) => (record.card ? [record.card] : []))),
  ].sort();
  const operations = [
    ...new Set(records.map((record) => record.operation)),
  ].sort();
  const visible = records.filter((record) => {
    const date = record.time.slice(0, 10);
    return (
      (!card ||
        (card === "~unassigned" ? !record.card : card === record.card)) &&
      (!operation || operation === record.operation) &&
      (!from || date >= from) &&
      (!to || date <= to)
    );
  });
  const selected = params.get("selected");
  const chosen =
    byId.get(selected ?? "") ??
    (scope === "record" ? byId.get(id) : undefined) ??
    visible[0];
  const other = byId.get(params.get("compare") ?? "");
  const activeBranch = params.get("branch");
  const chosenHidden = chosen && !visible.includes(chosen);
  const previous = data.links.filter((link) => link.to === chosen?.id);
  const next = data.links.filter((link) => link.from === chosen?.id);
  const traceHref = (record: TraceRecord) =>
    `${transactionHref(record.id)}?tab=trace&selected=${encodeURIComponent(record.id)}`;

  function inspect(id: string, branch = activeBranch ?? undefined) {
    setCopyStatus("");
    updateTrace({
      selected: id,
      branch,
      compare: id === other?.id ? undefined : other?.id,
    });
  }

  function navigateViews(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
    const current = buttons.findIndex((button) => button === event.target);
    if (current === -1) return;
    let nextIndex: number;
    switch (event.key) {
      case "ArrowRight":
        nextIndex = (current + 1) % buttons.length;
        break;
      case "ArrowLeft":
        nextIndex = (current + buttons.length - 1) % buttons.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = buttons.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    buttons[nextIndex]?.focus();
  }

  function reference(link: TraceLink, endpoint: string) {
    const target = byId.get(endpoint);
    return (
      <li key={`${link.from}/${link.to}`}>
        {target ? (
          <button
            type="button"
            onClick={() =>
              inspect(
                endpoint,
                link.from === chosen?.id && next.length > 1
                  ? endpoint
                  : undefined,
              )
            }
          >
            {target.operation} · {shortId(endpoint)}
          </button>
        ) : (
          <span className={styles.hash}>{endpoint}</span>
        )}
        <p>
          {relationshipText(link)} · {link.evidence}
        </p>
        {target && !visible.includes(target) && <p>Hidden by filters.</p>}
      </li>
    );
  }

  return (
    <>
      {scope === "account" && records.length > 0 && (
        <fieldset className={styles.filters}>
          <legend>Filter account events</legend>
          <label className={styles.field}>
            Card
            <select
              value={card}
              onChange={(event) => updateTrace({ card: event.target.value })}
            >
              <option value="">All cards</option>
              {cards.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
              {records.some((record) => !record.card) && (
                <option value="~unassigned">Unassigned</option>
              )}
            </select>
          </label>
          <label className={styles.field}>
            Operation
            <select
              value={operation}
              onChange={(event) =>
                updateTrace({ operation: event.target.value })
              }
            >
              <option value="">All operations</option>
              {operations.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            From (UTC)
            <input
              type="date"
              value={from}
              onChange={(event) => updateTrace({ from: event.target.value })}
            />
          </label>
          <label className={styles.field}>
            Through (UTC)
            <input
              type="date"
              value={to}
              onChange={(event) => updateTrace({ to: event.target.value })}
            />
          </label>
          {(card || operation || from || to) && (
            <button
              type="button"
              onClick={() =>
                updateTrace({ card: "", operation: "", from: "", to: "" })
              }
            >
              Clear filters
            </button>
          )}
        </fieldset>
      )}
      <div className={styles.toolbar}>
        <div
          role="group"
          aria-label="Trace view"
          className={styles.controls}
          onKeyDown={navigateViews}
        >
          {views.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={view === name}
              onClick={() => {
                setCopyStatus("");
                updateTrace({
                  view: name === "Timeline" ? undefined : name.toLowerCase(),
                });
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(window.location.href);
              setCopyStatus("Trace link copied.");
            } catch {
              setCopyStatus(
                "Copy the Trace link from your browser’s address bar.",
              );
            }
          }}
        >
          Copy Trace link
        </button>
      </div>
      <p role="status" className={styles.status}>
        {copyStatus ||
          `${visible.length} of ${records.length} ${records.length === 1 ? "event" : "events"}`}
      </p>
      {selected && !byId.has(selected) && (
        <p>The selected record is unavailable in this scope.</p>
      )}
      {from && to && from > to ? (
        <p role="alert">Choose an end date on or after the start date.</p>
      ) : (
        visible.length === 0 && (
          <p>
            {records.length
              ? "No events match these filters."
              : "No Trace events in this dataset."}
          </p>
        )
      )}
      {chosenHidden && (
        <p>
          The selected record is hidden by filters. Its details remain
          available.
        </p>
      )}
      {view === "Compare" &&
        chosen &&
        (records.length < 2 ? (
          <section className={styles.card}>
            <h3>Only one event in this history</h3>
            <p>
              Comparison needs two records. This snapshot includes one event for{" "}
              {chosen.card ?? "this record"}.
            </p>
            <div className={styles.eventLinks}>
              <button
                type="button"
                onClick={() => updateTrace({ view: undefined })}
              >
                Return to timeline
              </button>
            </div>
          </section>
        ) : (
          <TraceCompare
            records={records}
            chosen={chosen}
            other={other?.id === chosen.id ? undefined : other}
            links={data.links}
          />
        ))}
      {view !== "Compare" && (
        <div className={styles.split}>
          <div className={styles.card}>
            {view === "Timeline" ? (
              <ol
                className={styles.timeline}
                aria-label="Events ordered by block height and transaction position"
              >
                {visible.map((record) => {
                  const incoming = data.links.filter(
                    (link) => link.to === record.id,
                  );
                  return (
                    <li key={record.id}>
                      <button
                        type="button"
                        className={styles.event}
                        aria-current={
                          chosen?.id === record.id ? "true" : undefined
                        }
                        onClick={() => inspect(record.id)}
                      >
                        <strong>{record.operation}</strong>
                        <span>
                          {record.card ?? "Unassigned"}
                          {record.earlierContext && " · Earlier context"}
                        </span>
                        <span>
                          Block {record.height} · <RecordTime record={record} />
                        </span>
                        <span className={styles.hash} title={record.id}>
                          {shortId(record.id)}
                        </span>
                      </button>
                      {incoming.map((link) => (
                        <p key={link.from}>
                          {relationshipText(link)} · {shortId(link.from)}
                          {byId.has(link.from) &&
                            !visible.some((item) => item.id === link.from) &&
                            " · Hidden by filters"}
                        </p>
                      ))}
                      <div className={styles.eventLinks}>
                        {chosen?.id === record.id && (
                          <button
                            type="button"
                            className={styles.inspect}
                            onClick={() => {
                              inspector.current?.focus({ preventScroll: true });
                              inspector.current?.scrollIntoView({
                                block: "start",
                              });
                            }}
                          >
                            View details ↓
                          </button>
                        )}
                        {scope === "account" && !record.earlierContext && (
                          <Link prefetch={false} href={traceHref(record)}>
                            Follow record{" "}
                            <ArrowUpRight aria-hidden="true" size={13} />
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <TraceGraph
                records={visible}
                links={data.links}
                selected={chosen?.id}
                activeBranch={activeBranch}
                inspect={inspect}
              />
            )}
          </div>
          {chosen && (
            <aside
              ref={inspector}
              tabIndex={-1}
              className={styles.card}
              aria-label="Selected record"
              aria-live="polite"
            >
              <h3>{chosen.operation}</h3>
              <p>
                {chosen.application ?? "Application unknown"} ·{" "}
                {chosen.card ?? "Unassigned"} · Payload {chosen.payload.kind}
              </p>
              {chosen.earlierContext && <p>Earlier context</p>}
              <p>
                Block {chosen.height} · <RecordTime record={chosen} />
              </p>
              <p className={styles.hash}>{chosen.id}</p>
              <div className={styles.controls}>
                {!chosen.earlierContext && (
                  <Link prefetch={false} href={transactionHref(chosen.id)}>
                    Source transaction{" "}
                    <ArrowUpRight aria-hidden="true" size={13} />
                  </Link>
                )}
                {scope === "account" && !chosen.earlierContext && (
                  <Link prefetch={false} href={traceHref(chosen)}>
                    Follow record <ArrowUpRight aria-hidden="true" size={13} />
                  </Link>
                )}
                {visible[0] && visible[0].id !== chosen.id && (
                  <button type="button" onClick={() => inspect(visible[0].id)}>
                    Earliest available event
                  </button>
                )}
              </div>
              <h4>Predecessors</h4>
              {previous.length > 0 ? (
                <ul className={styles.list}>
                  {previous.map((link) => reference(link, link.from))}
                </ul>
              ) : (
                <p>
                  {chosen.start
                    ? "Explicit start."
                    : "No earlier reference recorded."}
                </p>
              )}
              <h4>Successors</h4>
              {next.length > 0 ? (
                <ul className={styles.list}>
                  {next.map((link) => reference(link, link.to))}
                </ul>
              ) : (
                <p>No later record in this dataset.</p>
              )}
            </aside>
          )}
        </div>
      )}
    </>
  );
}
