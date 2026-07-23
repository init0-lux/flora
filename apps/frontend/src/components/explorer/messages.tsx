"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { fmtDate, quantity, utcTime, type Tx } from "@/lib/snapshot";
import { messageSearch } from "@/lib/search";
import { Collection, rangeFilters, type Filter } from "./collection";
import { changeQuery, useExplorer, useParams } from "./context";
import { IdLink } from "./shared";
import styles from "./messages.module.css";

const controlCharacters = /[^\S \n\t]|[\p{Cc}\p{Cf}]/gu;

function escapeControls(text: string) {
  return text.replace(controlCharacters, (character) => {
    if (character === "\n" || character === "\t") return character;
    const hex = character.codePointAt(0)!.toString(16).toUpperCase();
    return hex.length > 4 ? "\\u{" + hex + "}" : "\\u" + hex.padStart(4, "0");
  });
}

function original(tx: Tx) {
  return tx.data.state === "reviewed" ? tx.data.text : undefined;
}

function parsesJson(text: string) {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

// Validate the structure first, then reindent source tokens without rewriting their values.
function formatJson(text: string) {
  const tokens =
    text.match(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g) ?? [];
  let depth = 0;
  const line = () => "\n" + "  ".repeat(depth);
  return tokens
    .map((token, index) => {
      const previous = tokens[index - 1];
      if (token === "}" || token === "]") {
        depth--;
        return previous === "{" || previous === "[" ? token : line() + token;
      }
      const prefix =
        previous === "," || previous === "{" || previous === "[" ? line() : "";
      if (token === "{" || token === "[") depth++;
      return prefix + token + (token === ":" ? " " : "");
    })
    .join("");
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
  const [status, setStatus] = useState("");
  const text = original(tx);
  if (text === undefined) return <p className="muted">{unavailable(tx)}</p>;
  const bytes = byteCount ?? new TextEncoder().encode(text).length;
  const isJson = json ?? parsesJson(text);
  const display = formatted && isJson ? formatJson(text) : text;
  const escaped = escapeControls(display);

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Original message copied.");
    } catch {
      setStatus("Copy unavailable in this browser.");
    }
  }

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
      {status && (
        <p role="status" className="muted">
          {status}
        </p>
      )}
    </div>
  );
}

export function MessageViewer({ tx }: { tx: Tx }) {
  return (
    <section className="section" id="flo-data" aria-labelledby="flo-data-title">
      <div className="sectionTitle">
        <h2 id="flo-data-title">FLO data</h2>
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
      options: Object.entries(formats)
        .map(([value, label]) => ({ value, label }))
        .filter(({ value }) => rows.some((row) => row.format === value)),
      test: (row, value) => row.format === value,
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
          Explore {quantity(rows.length)} included messages. Anyone can write a
          FLO message. Flora displays its contents.
        </p>
        {db.manifest.examples.message && (
          <p>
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
          Search matches literal text regardless of case. Withheld and
          undecodable content are outside the search index.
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
                  <Link href={href("/block/" + tx.height)}>
                    Block {quantity(tx.height)}
                  </Link>
                  <time dateTime={new Date(tx.time * 1000).toISOString()}>
                    {fmtDate(tx.time)}, {utcTime(tx.time)} UTC
                  </time>
                </div>
                <p dir="ltr" className={styles.preview}>
                  {text === undefined
                    ? unavailable(tx)
                    : previewText(text, highlight)}
                </p>
                <div className={styles.actions}>
                  <IdLink type="tx" id={tx.txid} anchor="#flo-data" />
                  <Link href={href("/tx/" + tx.txid + "#flo-data")}>
                    Open transaction
                  </Link>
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
