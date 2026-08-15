"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { fmtDate, quantity, utcTime, type Tx } from "@/lib/snapshot";
import { escapeControls, formatJson, parsesJson } from "@/lib/format";
import { traceIDs } from "@/lib/garden";
import { messageSearch } from "@/lib/search";
import { Collection, rangeFilters, type Filter } from "./collection";
import { changeQuery, useExplorer, useParams } from "./context";
import { IdLink } from "./shared";
import styles from "./messages.module.css";

function original(tx: Tx) {
  return tx.data.state === "reviewed" ? tx.data.text : undefined;
}

function unavailable(tx: Tx) {
  switch (tx.data.state) {
    case "empty":
      return "No FLO data in this transaction.";
    case "withheld":
      return "Message content was withheld from this snapshot.";
    case "unknown":
      return "FLO data availability is unknown.";
    default:
      return "The message is unavailable as decoded text.";
  }
}

function previewText(text: string, query?: RegExp): ReactNode {
  const first = query ? text.search(query) : -1;
  const start = Math.max(0, first - 24);
  const excerpt = text.slice(start, start + 260);
  const parts: ReactNode[] = start ? ["…"] : [];
  let offset = 0;
  for (const match of query ? excerpt.matchAll(query) : []) {
    const index = match.index;
    parts.push(
      escapeControls(excerpt.slice(offset, index)),
      <mark key={index}>{escapeControls(match[0])}</mark>,
    );
    offset = index + match[0].length;
  }
  parts.push(
    escapeControls(excerpt.slice(offset)),
    text.length > start + excerpt.length ? "…" : "",
  );
  return parts;
}

export function MessagePreview({ tx }: { tx: Tx }) {
  const text = original(tx);
  if (text === undefined) return <p className="muted">{unavailable(tx)}</p>;
  return (
    <>
      <p dir="ltr" className={styles.preview}>
        {previewText(text)}
      </p>
      <a href="#flo-data">View full FLO data</a>
    </>
  );
}

function MessageBody({
  tx,
  byteCount,
  json,
}: {
  tx: Tx;
  byteCount?: number;
  json?: boolean;
}) {
  const [formatted, setFormatted] = useState(false);
  const { copy } = useExplorer();
  const text = original(tx);
  if (text === undefined) return <p className="muted">{unavailable(tx)}</p>;
  const bytes = byteCount ?? new TextEncoder().encode(text).length;
  const isJson = json ?? parsesJson(text);
  const display = formatted && isJson ? formatJson(text) : text;
  const escaped = escapeControls(display);

  return (
    <div className={styles.viewer}>
      <div className={styles.actions}>
        <span className="muted">
          {quantity(bytes)} {bytes === 1 ? "byte" : "bytes"}
        </span>
        {isJson && (
          <div
            className={styles.actions}
            aria-label="Message representation"
            role="group"
          >
            <button
              type="button"
              className="button"
              aria-pressed={!formatted}
              onClick={() => setFormatted(false)}
            >
              Original
            </button>
            <button
              type="button"
              className="button"
              aria-pressed={formatted}
              onClick={() => setFormatted(true)}
            >
              Formatted JSON
            </button>
          </div>
        )}
        <button
          type="button"
          className="button"
          onClick={() => void copy(text)}
        >
          Copy original
        </button>
      </div>
      {escaped !== display && (
        <p className="muted">
          Control characters are shown as Unicode escapes. Copy original
          preserves them.
        </p>
      )}
      <pre className={styles.payload} dir="ltr">
        {escaped}
      </pre>
    </div>
  );
}

export function MessageViewer({ tx }: { tx: Tx }) {
  const { db, href } = useExplorer();
  return (
    <section className="section" id="flo-data" aria-labelledby="flo-data-title">
      <div className="sectionTitle">
        <h2 id="flo-data-title">FLO data</h2>
        {db.demo && traceIDs.includes(tx.txid) && (
          <Link
            prefetch={false}
            href={href("tx/" + tx.txid + "?tab=trace")}
            onNavigate={(event) => {
              event.preventDefault();
              changeQuery({ tab: "trace" }, true);
              requestAnimationFrame(() => {
                const tab = document.querySelector<HTMLElement>(
                  'main [role="tab"][aria-selected="true"]',
                );
                tab?.focus({ preventScroll: true });
                tab?.scrollIntoView({ block: "start" });
              });
            }}
          >
            Trace history →
          </Link>
        )}
      </div>
      <MessageBody key={tx.txid} tx={tx} />
    </section>
  );
}

type Row = {
  tx: Tx;
  height: number;
  time: number;
  text?: string;
  bytes?: number;
  format: string;
};
const formats = {
  text: "Text",
  json: "JSON",
  withheld: "Withheld",
  unavailable: "Unavailable",
};

function validQuery(text: string) {
  return text.length >= 2 && text.length <= 128;
}

function literalMatch(text: string) {
  return new RegExp(text.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"), "iu");
}

export function DataPage() {
  const { db, href } = useExplorer();
  const params = useParams();
  const id = db.manifest.id;
  const shared = params.get("q");
  const [sessionQuery, setSessionQuery] = useState(() => messageSearch.get(id));
  const active = (shared ?? sessionQuery).trim();
  const [input, setInput] = useState<string>();
  const [error, setError] = useState("");
  const [share, setShare] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const read = () => {
      setSessionQuery(messageSearch.get(id));
      setInput(undefined);
      setError("");
      setStatus("");
      setShare(false);
      const current = new URLSearchParams(location.search);
      if (current.has("q") || current.has("page"))
        changeQuery({ q: "", page: "" });
    };
    window.addEventListener("flora-message-search", read);
    return () => window.removeEventListener("flora-message-search", read);
  }, [id]);
  const rows = useMemo(
    () =>
      db.messages.map((tx): Row => {
        const text = original(tx);
        if (text === undefined)
          return {
            tx,
            height: tx.height,
            time: tx.time,
            format: tx.data.state === "withheld" ? "withheld" : "unavailable",
          };
        return {
          tx,
          height: tx.height,
          time: tx.time,
          text,
          bytes: new TextEncoder().encode(text).length,
          format: parsesJson(text) ? "json" : "text",
        };
      }),
    [db],
  );

  const readable = rows.filter((row) => row.text !== undefined).length;
  const matcher = validQuery(active) ? literalMatch(active) : undefined;
  const visible = active
    ? matcher
      ? rows.filter(({ text }) => text !== undefined && matcher.test(text))
      : []
    : rows;
  const highlight = matcher ? new RegExp(matcher.source, "giu") : undefined;
  const filters: Filter<Row>[] = [
    ...rangeFilters<Row>(),
    {
      key: "address",
      label: "Address involvement",
      type: "text",
      validate: (value) =>
        db.accounts.has(value.trim())
          ? undefined
          : "Enter a complete included address.",
      test: ({ tx }, value) =>
        db.accounts
          .get(value.trim())
          ?.history.some(({ tx: record }) => tx.txid === record.txid) ?? false,
    },
    {
      key: "format",
      label: "Representation",
      type: "select",
      options: [
        { value: "readable", label: "Readable messages" },
        ...Object.entries(formats)
          .map(([value, label]) => ({ value, label }))
          .filter(({ value }) => rows.some((row) => row.format === value)),
      ],
      test: (row, value) =>
        value === "readable" ? row.text !== undefined : row.format === value,
    },
  ];

  function search(value: string) {
    messageSearch.set(id, value);
    setSessionQuery(value);
    setInput(undefined);
    setError("");
    setStatus("");
    setShare(false);
    changeQuery({ q: "", page: "" });
  }

  async function shareSearch() {
    changeQuery({ q: active, page: "" });
    setShare(false);
    try {
      await navigator.clipboard.writeText(location.href);
      setStatus("Search link copied.");
    } catch {
      setStatus("Search is in the address bar. Copy the URL to share it.");
    }
  }

  return (
    <div className={styles.page}>
      <header>
        <h1>FLO Data</h1>
        <p className="muted">
          {quantity(readable)} of {quantity(rows.length)} messages{" "}
          {readable === 1 ? "is" : "are"} readable in this snapshot. Anyone can
          publish a message. Flora does not verify its claims.
        </p>
        {db.manifest.examples.message && (
          <p className={styles.actions}>
            {readable < rows.length && (
              <button
                type="button"
                className="button"
                aria-pressed={params.get("format") === "readable"}
                onClick={() =>
                  changeQuery({
                    format:
                      params.get("format") === "readable" ? "" : "readable",
                    page: "",
                  })
                }
              >
                Readable only
              </button>
            )}
            <Link
              href={href("/tx/" + db.manifest.examples.message + "#flo-data")}
            >
              Read a reviewed example
            </Link>
          </p>
        )}
      </header>
      <section
        className={styles.search}
        aria-label="Search transaction messages"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const value = (input ?? active).trim();
            if (value && !validQuery(value)) {
              setError("Enter 2 to 128 characters.");
              return;
            }
            search(value);
          }}
        >
          <label htmlFor="message-search">Search reviewed messages</label>
          <div className={styles.actions}>
            <input
              id="message-search"
              type="search"
              maxLength={128}
              value={input ?? active}
              onChange={(event) => {
                setInput(event.target.value);
                setError("");
              }}
            />
            <button type="submit" className="button">
              Search
            </button>
            {(active || input) && (
              <button
                type="button"
                className="button"
                onClick={() => search("")}
              >
                Clear search
              </button>
            )}
            {matcher && (
              <button
                type="button"
                className="button"
                aria-expanded={share}
                onClick={() => setShare(!share)}
              >
                Share search
              </button>
            )}
          </div>
        </form>
        <p className="muted">
          Searches readable text only, ignoring case. Withheld messages appear
          as transaction details only.
        </p>
        {(error || (active && !matcher)) && (
          <p role="alert">{error || "Enter 2 to 128 characters."}</p>
        )}
        {share && (
          <div className={styles.actions}>
            <span>Sharing adds your search term to the URL.</span>
            <button
              type="button"
              className="button"
              onClick={() => void shareSearch()}
            >
              Add term and copy link
            </button>
          </div>
        )}
        {status && <p role="status">{status}</p>}
      </section>
      <Collection
        rows={visible}
        name="FLO data"
        filters={filters}
        sorts={[
          {
            key: "inclusion",
            label: "Inclusion",
            compare: (a, b) =>
              a.height - b.height || a.tx.position - b.tx.position,
          },
          {
            key: "bytes",
            label: "Byte count",
            compare: (a, b) => (a.bytes ?? -1) - (b.bytes ?? -1),
          },
        ]}
        csv={({ tx, bytes, format }) => ({
          txid: tx.txid,
          block_height: tx.height,
          time_utc: new Date(tx.time * 1000).toISOString(),
          format,
          bytes: bytes ?? "",
        })}
      >
        {(page) => (
          <ul className={styles.results}>
            {page.map(({ tx, text, bytes, format }) => (
              <li key={tx.txid} className={styles.row}>
                <div className={styles.metadata}>
                  <span className={styles.format}>
                    {formats[format as keyof typeof formats]}
                  </span>
                  {bytes !== undefined && (
                    <span>
                      {quantity(bytes)} {bytes === 1 ? "byte" : "bytes"}
                    </span>
                  )}
                  <Link prefetch={false} href={href("/block/" + tx.height)}>
                    Block {quantity(tx.height)}
                  </Link>
                  <time dateTime={new Date(tx.time * 1000).toISOString()}>
                    {fmtDate(tx.time)}, {utcTime(tx.time)} UTC
                  </time>
                </div>
                {text !== undefined && (
                  <p dir="ltr" className={styles.preview}>
                    {previewText(text, highlight)}
                  </p>
                )}
                <div className={styles.actions}>
                  <IdLink type="tx" id={tx.txid} anchor="#flo-data" />
                  <Link
                    prefetch={false}
                    href={href("/tx/" + tx.txid + "#flo-data")}
                  >
                    Open transaction
                  </Link>
                  {db.demo && traceIDs.includes(tx.txid) && (
                    <Link
                      prefetch={false}
                      href={href("tx/" + tx.txid + "?tab=trace")}
                    >
                      Trace history →
                    </Link>
                  )}
                </div>
                {text !== undefined && (
                  <details className={styles.details}>
                    <summary>Read full message</summary>
                    <MessageBody
                      tx={tx}
                      byteCount={bytes}
                      json={format === "json"}
                    />
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </Collection>
    </div>
  );
}
