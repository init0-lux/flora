"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import { traceIDs } from "@/lib/garden";
import { quantity, type Outpoint, type Tx } from "@/lib/snapshot";
import { useExplorer, useParams } from "./context";
import { IdLink, Identity, Tabs, Trace } from "./shared";
import { MessagePreview, MessageViewer } from "./messages";
import styles from "./transaction.module.css";

const pageSize = 10;

function Amount({ value }: { value: bigint | null }) {
  const { money, unit } = useExplorer();
  return value === null ? (
    <>Unknown</>
  ) : (
    <span className="mono" title={quantity(value) + " base units"}>
      {money(value, true)} {unit}
    </span>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Attribution({ point }: { point: Outpoint }) {
  const addresses = Array.from(
    new Set([
      ...(point.address ? [point.address] : []),
      ...(point.addresses ?? []),
    ]),
  );
  return (
    <div className={styles.addresses}>
      {addresses.map((address) => (
        <IdLink key={address} type="address" id={address} />
      ))}
      {addresses.length === 0 && (
        <span className="muted">No attributed address</span>
      )}
      <span className={styles.scriptType}>{point.scriptType}</span>
    </div>
  );
}

function Field({ label, value }: { label: string; value?: string | string[] }) {
  return (
    <details className={styles.field}>
      <summary>{label}</summary>
      {value !== undefined ? (
        <pre>
          {Array.isArray(value) ? JSON.stringify(value, null, 2) : value}
        </pre>
      ) : (
        <p>Unavailable in this snapshot.</p>
      )}
    </details>
  );
}

function InputRow({ tx, index }: { tx: Tx; index: number }) {
  const { db, copy } = useExplorer();
  const input = tx.inputs[index] as Tx["inputs"][number] & {
    scriptHex?: string;
    witness?: string[];
  };
  const previous = tx.debits[index];
  const { txid, index: outputIndex } = input;
  return (
    <>
      <div className={styles.rowHeader}>
        <h3>Input {index}</h3>
        {previous && <Amount value={BigInt(previous.value)} />}
      </div>
      {input.coinbase ? (
        <p>Coinbase creation input</p>
      ) : (
        <>
          {txid && outputIndex != null ? (
            <div className={styles.outpoint}>
              <span>From output {outputIndex}</span>
              {db.transactions.has(txid) ? (
                <IdLink type="tx" id={txid} anchor={"#output-" + outputIndex} />
              ) : (
                <>
                  <code>{txid}</code>
                  <button
                    type="button"
                    className="button"
                    onClick={() => copy(txid)}
                  >
                    Copy txid
                  </button>
                </>
              )}
            </div>
          ) : (
            <p>Funding outpoint unavailable</p>
          )}
          {previous ? (
            <>
              {previous.external && (
                <p className="muted">Created before snapshot</p>
              )}
              <Attribution point={previous} />
            </>
          ) : (
            <p className="muted">Previous output unresolved · Amount unknown</p>
          )}
        </>
      )}
      {input.sequence !== undefined && (
        <p className="muted">
          Sequence <code>{input.sequence}</code>
        </p>
      )}
      <Field
        label={input.coinbase ? "Coinbase script" : "Unlocking script"}
        value={input.scriptHex}
      />
      {input.witness !== undefined && (
        <Field label="Witness" value={input.witness} />
      )}
    </>
  );
}

function OutputRow({ point }: { point: Outpoint }) {
  const { db } = useExplorer();
  return (
    <>
      <div className={styles.rowHeader}>
        <h3>Output {point.index}</h3>
        <Amount value={BigInt(point.value)} />
      </div>
      <Attribution point={point} />
      {point.spentBy ? (
        <div className={styles.outpoint}>
          <span>Spent by input {point.spentBy.input}</span>{" "}
          <IdLink
            type="tx"
            id={point.spentBy.txid}
            anchor={"#input-" + point.spentBy.input}
          />
        </div>
      ) : (
        <p className={styles.unspent}>
          {point.scriptType === "nulldata"
            ? "Data output · unspendable"
            : "Unspent at block " + quantity(db.manifest.cutoffHeight)}
        </p>
      )}
      <Field label="Locking script" value={point.scriptHex} />
    </>
  );
}

function Ledger({ tx, side }: { tx: Tx; side: "input" | "output" }) {
  const inputs = side === "input";
  const count = inputs ? tx.inputs.length : tx.credits.length;
  const [limit, setLimit] = useState(pageSize);
  const [page, setPage] = useState(0);
  const paged = count > 100;
  const start = paged ? page * pageSize : 0;
  const end = Math.min(count, paged ? start + pageSize : limit);

  function reveal(index: number) {
    if (paged) setPage(Math.floor(index / pageSize));
    else
      setLimit((current) =>
        Math.max(current, (Math.floor(index / pageSize) + 1) * pageSize),
      );
  }

  useEffect(() => {
    const sync = () => {
      const match = location.hash.match(new RegExp("^#" + side + "-(\\d+)$"));
      if (!match || Number(match[1]) >= count) return;
      const index = Number(match[1]);
      if (paged) setPage(Math.floor(index / pageSize));
      else
        setLimit((current) =>
          Math.max(current, (Math.floor(index / pageSize) + 1) * pageSize),
        );
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, [count, paged, side, tx.txid]);

  useEffect(() => {
    const focusRow = () => {
      const id = location.hash.slice(1);
      if (!id.startsWith(side + "-")) return;
      const row = document.getElementById(id);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "start" });
    };
    const frame = requestAnimationFrame(focusRow);
    window.addEventListener("hashchange", focusRow);
    window.addEventListener("popstate", focusRow);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", focusRow);
      window.removeEventListener("popstate", focusRow);
    };
  }, [side, start, end, tx.txid]);

  function jump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const index = Number(new FormData(event.currentTarget).get("index"));
    if (!Number.isInteger(index) || index < 0 || index >= count) return;
    reveal(index);
    location.hash = side + "-" + index;
  }

  return (
    <section className={styles.ledger} aria-labelledby={side + "s-heading"}>
      <h2 id={side + "s-heading"}>
        {inputs ? "Inputs" : "Outputs"} <span>{quantity(count)}</span>
      </h2>
      {paged && (
        <form className={styles.jump} onSubmit={jump}>
          <label htmlFor={side + "-jump"}>Jump to {side}</label>
          <input
            id={side + "-jump"}
            name="index"
            type="number"
            min={0}
            max={count - 1}
            placeholder="Index"
            required
          />
          <button className="button">Go</button>
        </form>
      )}
      <ol className={styles.rows} start={start + 1} role="list">
        {Array.from({ length: end - start }, (_, offset) => {
          const index = start + offset;
          return (
            <li id={side + "-" + index} tabIndex={-1} key={index}>
              {inputs ? (
                <InputRow tx={tx} index={index} />
              ) : (
                <OutputRow point={tx.credits[index]} />
              )}
            </li>
          );
        })}
      </ol>
      {paged ? (
        <div className={styles.controls}>
          <button
            type="button"
            className="button"
            onClick={() => setPage(page - 1)}
            disabled={!page}
          >
            Previous
          </button>
          <span>
            {start}–{end - 1} of {quantity(count)}
          </span>
          <button
            type="button"
            className="button"
            onClick={() => setPage(page + 1)}
            disabled={end === count}
          >
            Next
          </button>
        </div>
      ) : (
        end < count && (
          <div className={styles.controls}>
            <button
              type="button"
              className="button"
              onClick={() => setLimit(limit + pageSize)}
            >
              Show {Math.min(pageSize, count - end)} more
            </button>
            <button
              type="button"
              className="button"
              onClick={() => setLimit(count)}
            >
              Show all
            </button>
          </div>
        )
      )}
    </section>
  );
}

function Technical({ tx }: { tx: Tx }) {
  const [open, setOpen] = useState(false);
  const { copy } = useExplorer();
  const {
    txid,
    hash,
    height,
    position,
    version,
    locktime,
    size,
    vsize,
    inputs,
    outputs,
    data,
  } = tx;
  const json = open
    ? JSON.stringify(
        {
          txid,
          hash,
          height,
          position,
          version,
          locktime,
          size,
          vsize,
          inputs,
          outputs,
          data,
        },
        null,
        2,
      ).replace(
        /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
        (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"),
      )
    : "";
  return (
    <section className="section" aria-labelledby="technical-heading">
      <h2 id="technical-heading">Technical details</h2>
      <dl className={"stats " + styles.technical}>
        <Stat label="Version">{version}</Stat>
        <Stat label="Locktime">{quantity(locktime)}</Stat>
        {hash && hash !== txid && (
          <Stat label="Transaction hash">
            <code className={styles.hash}>{hash}</code>
          </Stat>
        )}
      </dl>
      <details
        className={styles.field}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary>Normalized transaction JSON</summary>
        {open && (
          <>
            <p>
              Snapshot fields. Output values are decimal strings in base units.
            </p>
            <button className="button" type="button" onClick={() => copy(json)}>
              Copy JSON
            </button>
            <pre>{json}</pre>
          </>
        )}
      </details>
    </section>
  );
}

function subscribeAnchor(refresh: () => void) {
  window.addEventListener("hashchange", refresh);
  window.addEventListener("popstate", refresh);
  return () => {
    window.removeEventListener("hashchange", refresh);
    window.removeEventListener("popstate", refresh);
  };
}

function AnchorNotice({ tx }: { tx: Tx }) {
  const anchor = useSyncExternalStore(
    subscribeAnchor,
    () => location.hash,
    () => "",
  );
  const match = anchor.match(/^#(input|output)-(.+)$/);
  if (!match) return null;
  const count = match[1] === "input" ? tx.inputs.length : tx.outputs.length;
  if (/^(0|[1-9]\d*)$/.test(match[2]) && Number(match[2]) < count) return null;
  return (
    <p role="status">
      This transaction has no matching {match[1]}.{" "}
      <a href="#flow-heading">See transaction flow</a>
    </p>
  );
}

export function TransactionDetail({ tx }: { tx: Tx }) {
  const { db, href, stamp, zone } = useExplorer();
  const params = useParams();
  const cutoff = quantity(db.manifest.cutoffHeight);
  const trace = db.demo && traceIDs.includes(tx.txid);
  const rate =
    tx.fee !== null && tx.vsize > 0
      ? (tx.fee * 100n + BigInt(tx.vsize) / 2n) / BigInt(tx.vsize)
      : null;
  return (
    <>
      <Identity
        type="tx"
        id={tx.txid}
        title="Transaction"
        extra={
          <div className={styles.meta}>
            <span className={styles.confirmed}>Confirmed</span>
            {tx.coinbase && <span>Coinbase</span>}
            <Link prefetch={false} href={href("/block/" + tx.height)}>
              Block {quantity(tx.height)}
            </Link>
            <span>Position {quantity(tx.position)}</span>
          </div>
        }
      />
      {trace && <Tabs items={["transaction", "trace"]} />}
      {trace && params.get("tab") === "trace" ? (
        <Trace scope="record" id={tx.txid} />
      ) : (
        <>
          <AnchorNotice tx={tx} />
          <section className="section" aria-labelledby="tx-summary">
            <div className="sectionTitle">
              <h2 id="tx-summary">Transaction summary</h2>
            </div>
            <dl className="stats">
              <Stat label="Block time">
                {stamp(tx.time)}
                {zone !== "before cutoff" && " " + zone}
              </Stat>
              <Stat label="Confirmations">
                {quantity(db.confirmations(tx.height))}
                <small className={styles.reference}>At block {cutoff}</small>
              </Stat>
              <Stat label="Serialized size">{quantity(tx.size)} B</Stat>
              <Stat label="Virtual size">
                {tx.vsize > 0 ? quantity(tx.vsize) + " vB" : "Unknown"}
              </Stat>
              <Stat label="Total inputs">
                {tx.coinbase ? "Coinbase" : <Amount value={tx.inputTotal} />}
              </Stat>
              <Stat label="Total outputs">
                <Amount value={tx.total} />
              </Stat>
              <Stat label="Network fee">
                {tx.coinbase ? "Not applicable" : <Amount value={tx.fee} />}
              </Stat>
              <Stat label="Fee rate">
                {rate !== null
                  ? quantity(rate / 100n) +
                    "." +
                    String(rate % 100n).padStart(2, "0") +
                    " base units/vB"
                  : tx.coinbase
                    ? "Not applicable"
                    : "Unknown"}
              </Stat>
            </dl>
          </section>
          <section className="section" aria-labelledby="tx-data-preview">
            <h2 id="tx-data-preview">FLO data preview</h2>
            <MessagePreview tx={tx} />
          </section>
          <section className="section" aria-labelledby="flow-heading">
            <h2 id="flow-heading">Transaction flow</h2>
            <div className={styles.flow} key={tx.txid}>
              <Ledger tx={tx} side="input" />
              <div className={styles.center}>
                <ArrowRight aria-hidden="true" size={18} />
                <div>
                  <strong>Transaction</strong>
                  <p>Network fee</p>
                  {tx.coinbase ? "Not applicable" : <Amount value={tx.fee} />}
                </div>
                <ArrowRight aria-hidden="true" size={18} />
              </div>
              <Ledger tx={tx} side="output" />
            </div>
          </section>
          <MessageViewer tx={tx} />
          <Technical tx={tx} />
        </>
      )}
    </>
  );
}
