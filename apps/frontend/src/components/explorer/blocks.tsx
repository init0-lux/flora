"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import {
  amount,
  fmtDate,
  isMessage,
  parseFlo,
  quantity,
  utcTime,
  type Block,
  type Tx,
} from "@/lib/snapshot";
import { Timeline } from "./activity";
import { Collection, rangeFilters, type Filter } from "./collection";
import { useExplorer } from "./context";
import { Identity, IdLink } from "./shared";
import styles from "./blocks.module.css";

const timestamp = (seconds: number) => new Date(seconds * 1000).toISOString();
const bytes = (size: number) => quantity(size) + " B";
const difficulty = (value: Block["difficulty"]) =>
  typeof value === "number"
    ? value.toLocaleString("en-US", { maximumSignificantDigits: 21 })
    : value;
const types = [
  { value: "coinbase", label: "Coinbase" },
  { value: "transfer", label: "Transfer" },
];
const presence = [
  { value: "true", label: "Present" },
  { value: "false", label: "Absent" },
  { value: "unknown", label: "Unknown" },
];
const messageLabel: Record<Tx["data"]["state"], string> = {
  reviewed: "Present",
  withheld: "Withheld",
  empty: "None",
  unknown: "Unknown",
};

function Coverage() {
  const { db, range } = useExplorer();
  const { timeStart, timeEnd } = db.manifest;
  return (
    <p className="muted">
      Heights {range} · {fmtDate(timeStart)} – {fmtDate(timeEnd)} UTC
    </p>
  );
}

function Table({
  label,
  columns,
  children,
}: {
  label: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div
      className={styles.tableOverflow}
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table className={styles.table + " records"}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                data-numeric={/^(Total outputs|Fee) /.test(column) || undefined}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

type BlockRow = {
  block: Block;
  height: number;
  time: number;
  messages: number;
  unknown: number;
};

export function Blocks() {
  const { db, href, stamp, zone } = useExplorer();
  const rows = useMemo(
    () =>
      db.blocks.map((block) => {
        const txs = block.txids.map((id) => db.transactions.get(id));
        return {
          block,
          height: block.height,
          time: block.time,
          messages: txs.filter((tx) => tx && isMessage(tx)).length,
          unknown: txs.filter((tx) => !tx || tx.data.state === "unknown")
            .length,
        };
      }),
    [db],
  );
  const filters: Filter<BlockRow>[] = [
    ...rangeFilters<BlockRow>(),
    {
      key: "type",
      label: "Block activity",
      type: "select",
      options: [
        { value: "coinbase", label: "Coinbase only" },
        { value: "transfer", label: "Includes transfers" },
      ],
      test: ({ block }, value) =>
        value === "coinbase"
          ? block.txids.length === 1
          : block.txids.length > 1,
    },
    {
      key: "hasData",
      label: "FLO data",
      type: "select",
      options: presence,
      test: (row, value) =>
        value === "true"
          ? row.messages > 0
          : value === "unknown"
            ? row.unknown > 0
            : !row.messages && !row.unknown,
    },
  ];
  return (
    <>
      <h1>Blocks</h1>
      <Coverage />
      <Collection
        rows={rows}
        name="Blocks"
        filters={filters}
        sorts={[
          {
            key: "height",
            label: "Height",
            compare: (a, b) => a.height - b.height,
          },
          {
            key: "time",
            label: "Timestamp",
            compare: (a, b) => a.time - b.time || a.height - b.height,
          },
          {
            key: "size",
            label: "Size",
            compare: (a, b) =>
              a.block.size - b.block.size || a.height - b.height,
          },
          {
            key: "transactions",
            label: "Transaction count",
            compare: (a, b) =>
              a.block.txids.length - b.block.txids.length ||
              a.height - b.height,
          },
        ]}
        csv={({ block, messages, unknown }) => ({
          height: block.height,
          hash: block.hash,
          timestamp_utc: timestamp(block.time),
          transactions: block.txids.length,
          size_bytes: block.size,
          difficulty: block.difficulty,
          known_messages: messages,
          unknown_message_presence: unknown,
        })}
        before={(all, page) => (
          <Timeline
            key={
              all.map((row) => row.height).join(",") +
              "|" +
              page.map((row) => row.height).join(",")
            }
            matches={all.map((row) => row.block)}
            page={page.map((row) => row.block)}
          />
        )}
      >
        {(page) => (
          <Table
            label="Block results"
            columns={[
              "Height",
              "Block hash",
              "Timestamp (" + zone + ")",
              "Transactions",
              "Size",
              "Difficulty",
              "Messages",
            ]}
          >
            {page.map(({ block, messages, unknown }) => {
              const path = "/block/" + block.hash;
              return (
                <tr key={block.hash}>
                  <th scope="row">
                    <Link prefetch={false} href={href(path)}>
                      {quantity(block.height)}
                    </Link>
                  </th>
                  <td data-label="Block hash">
                    <IdLink type="block" id={block.hash} n={8} />
                  </td>
                  <td data-label="Time">
                    <time dateTime={timestamp(block.time)}>
                      {stamp(block.time, true)}
                    </time>
                  </td>
                  <td data-label="Transactions">
                    <Link prefetch={false} href={href(path + "#transactions")}>
                      {quantity(block.txids.length)}
                    </Link>
                  </td>
                  <td data-label="Size">{bytes(block.size)}</td>
                  <td data-label="Difficulty">
                    {difficulty(block.difficulty)}
                  </td>
                  <td data-label="Messages">
                    {unknown ? (
                      <span
                        title={
                          quantity(unknown) +
                          " transactions with unknown message presence"
                        }
                      >
                        {quantity(messages)} known
                      </span>
                    ) : (
                      quantity(messages)
                    )}
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Collection>
    </>
  );
}

const txFilters: Filter<Tx>[] = [
  {
    key: "type",
    label: "Transaction type",
    type: "select",
    options: types,
    test: (tx, value) => tx.coinbase === (value === "coinbase"),
  },
  {
    key: "hasData",
    label: "FLO data",
    type: "select",
    options: presence,
    test: (tx, value) =>
      value === "true"
        ? isMessage(tx)
        : tx.data.state === (value === "unknown" ? "unknown" : "empty"),
  },
];

function TransactionCollection({ rows, block }: { rows: Tx[]; block?: Block }) {
  const { db, href, money, unit, stamp, zone } = useExplorer();
  const filters: Filter<Tx>[] = block
    ? [
        ...txFilters,
        {
          key: "q",
          label: "Transaction ID",
          type: "text",
          validate: (value) =>
            !/^[a-f0-9]{1,64}$/i.test(value)
              ? "Enter up to 64 hexadecimal characters."
              : undefined,
          test: (tx, value) => tx.txid.startsWith(value.toLowerCase()),
        },
      ]
    : [
        ...rangeFilters<Tx>(),
        ...txFilters,
        {
          key: "minOutput",
          label: "Minimum total outputs (FLO)",
          type: "text",
          validate: (value) =>
            parseFlo(value) === null
              ? "Enter a nonnegative FLO amount with up to 8 decimal places."
              : undefined,
          test: (tx, value) => tx.total >= parseFlo(value)!,
        },
      ];
  const inclusion = (a: Tx, b: Tx) =>
    a.height - b.height ||
    b.position - a.position ||
    b.txid.localeCompare(a.txid);
  const confirmations = (tx: Tx) => db.manifest.cutoffHeight - tx.height + 1;
  return (
    <Collection
      rows={rows}
      name="Transactions"
      filters={filters}
      defaultOrder={block ? "asc" : "desc"}
      sorts={
        block
          ? []
          : [
              {
                key: "inclusion",
                label: "Inclusion order",
                compare: inclusion,
              },
              {
                key: "size",
                label: "Size",
                compare: (a, b) => a.size - b.size || inclusion(a, b),
              },
              {
                key: "outputs",
                label: "Total outputs",
                compare: (a, b) =>
                  a.total === b.total
                    ? inclusion(a, b)
                    : a.total < b.total
                      ? -1
                      : 1,
              },
            ]
      }
      csv={(tx) => ({
        txid: tx.txid,
        height: tx.height,
        position: tx.position,
        timestamp_utc: timestamp(tx.time),
        type: tx.coinbase ? "coinbase" : "transfer",
        total_outputs_base_units: tx.total.toString(),
        fee_base_units: tx.fee?.toString() ?? "",
        fee_status: tx.coinbase
          ? "not_applicable"
          : tx.fee === null
            ? "unknown"
            : "known",
        size_bytes: tx.size,
        flo_data: tx.data.state,
        confirmations_at_cutoff: confirmations(tx),
      })}
    >
      {(page) => (
        <Table
          label="Transaction results"
          columns={[
            ...(block
              ? ["Position", "Transaction ID"]
              : ["Transaction ID", "Block", "Timestamp (" + zone + ")"]),
            "Type",
            "Total outputs (" + unit + ")",
            "Fee (" + unit + ")",
            "Size",
            "FLO data",
            ...(block ? ["Confirmations"] : []),
          ]}
        >
          {page.map((tx) => (
            <tr key={tx.txid}>
              {block ? (
                <>
                  <th scope="row" data-label="Position">
                    {quantity(tx.position)}
                  </th>
                  <td data-label="Transaction ID">
                    <IdLink type="tx" id={tx.txid} n={8} />
                  </td>
                </>
              ) : (
                <>
                  <th scope="row">
                    <IdLink type="tx" id={tx.txid} n={8} />
                  </th>
                  <td data-label="Block">
                    <Link prefetch={false} href={href("/block/" + tx.height)}>
                      {quantity(tx.height)}
                    </Link>
                  </td>
                  <td data-label="Time">
                    <time dateTime={timestamp(tx.time)}>
                      {stamp(tx.time, true)}
                    </time>
                  </td>
                </>
              )}
              <td data-label="Type">{tx.coinbase ? "Coinbase" : "Transfer"}</td>
              <td
                data-label={"Total outputs · " + unit}
                className="mono"
                title={amount(tx.total, false, true) + " FLO"}
              >
                {money(tx.total)}
              </td>
              <td
                data-label={"Fee · " + unit}
                className={tx.fee === null ? "muted" : "mono"}
              >
                {tx.coinbase ? "N/A" : money(tx.fee)}
              </td>
              <td data-label="Size">{bytes(tx.size)}</td>
              <td data-label="FLO data">
                {isMessage(tx) ? (
                  <Link
                    prefetch={false}
                    href={href("/tx/" + tx.txid + "#flo-data")}
                  >
                    {messageLabel[tx.data.state]}
                  </Link>
                ) : (
                  <span className="muted">{messageLabel[tx.data.state]}</span>
                )}
              </td>
              {block && (
                <td data-label="Confirmations">
                  {quantity(confirmations(tx))}
                </td>
              )}
            </tr>
          ))}
        </Table>
      )}
    </Collection>
  );
}

export function Transactions() {
  const { db } = useExplorer();
  return (
    <>
      <h1>Transactions</h1>
      <Coverage />
      <p className="muted">
        Confirmed records within the snapshot. Total outputs can include change.
      </p>
      <TransactionCollection rows={db.txs} />
    </>
  );
}

function TechnicalValue({ value }: { value: string | number | undefined }) {
  const { copy } = useExplorer();
  if (value === undefined || value === "")
    return <span className="muted">Unavailable in this snapshot</span>;
  return (
    <span className={styles.technicalValue}>
      <code>{value}</code>
      <button type="button" onClick={() => copy(String(value))}>
        Copy
      </button>
    </span>
  );
}

export function BlockDetail({ block }: { block: Block }) {
  const { db, href, money, unit, stamp, zone, prefs } = useExplorer();
  const { height, hash } = block;
  const { cutoffHeight, firstHeight } = db.manifest;
  const previous = db.byHeight.get(height - 1);
  const next = db.byHeight.get(height + 1);
  const elapsed = previous ? block.time - previous.time : null;
  const transactions = block.txids.flatMap(
    (id) => db.transactions.get(id) ?? [],
  );
  const complete = transactions.length === block.txids.length;
  const fees = complete
    ? transactions.reduce<bigint | null>((sum, tx) => {
        if (tx.coinbase || sum === null) return sum;
        return tx.fee === null ? null : sum + tx.fee;
      }, 0n)
    : null;
  const coinbase = transactions.find((tx) => tx.coinbase);
  const moneyWithUnit = (value: bigint | null) =>
    value === null ? "Unknown" : money(value, true) + " " + unit;
  return (
    <>
      <Identity type="block" id={hash} title={"Block " + quantity(height)} />
      <nav aria-label="Adjacent blocks" className={styles.neighbors}>
        {previous ? (
          <Link prefetch={false} href={href("/block/" + previous.hash)}>
            ← Previous block <span>{quantity(previous.height)}</span>
          </Link>
        ) : (
          <span className="muted">
            {height === 0
              ? "Genesis block"
              : height === firstHeight
                ? "Start of snapshot"
                : "Previous block unavailable"}
          </span>
        )}
        {next ? (
          <Link prefetch={false} href={href("/block/" + next.hash)}>
            Next block → <span>{quantity(next.height)}</span>
          </Link>
        ) : (
          <span className="muted">
            {height === cutoffHeight
              ? "End of snapshot"
              : "Next block unavailable"}
          </span>
        )}
      </nav>
      <section className="section" aria-labelledby="block-summary">
        <h2 id="block-summary">Summary</h2>
        <dl className="stats">
          <div>
            <dt>Timestamp ({prefs.relative ? "UTC" : zone})</dt>
            <dd>
              <time dateTime={timestamp(block.time)}>
                {prefs.relative
                  ? fmtDate(block.time) + " · " + utcTime(block.time)
                  : stamp(block.time)}
              </time>
            </dd>
            {prefs.relative && <dd className="muted">{stamp(block.time)}</dd>}
          </div>
          <div>
            <dt>Interval from previous block</dt>
            <dd>
              {elapsed === null
                ? "Unavailable"
                : elapsed < 0
                  ? "Timestamp reversal · " + quantity(-elapsed) + " s earlier"
                  : quantity(elapsed) + " s"}
            </dd>
          </div>
          <div>
            <dt>Size</dt>
            <dd>{quantity(block.size)} bytes</dd>
          </div>
          <div>
            <dt>Transactions</dt>
            <dd>
              <a href="#transactions">{quantity(block.txids.length)}</a>
            </dd>
          </div>
          <div>
            <dt>Difficulty</dt>
            <dd>{difficulty(block.difficulty)}</dd>
          </div>
          <div>
            <dt>Total fees</dt>
            <dd>{moneyWithUnit(fees)}</dd>
          </div>
          <div>
            <dt>Coinbase output total</dt>
            <dd>{moneyWithUnit(coinbase?.total ?? null)}</dd>
            <dd className="muted">May include transaction fees.</dd>
          </div>
          <div>
            <dt>Confirmations</dt>
            <dd>{quantity(cutoffHeight - height + 1)}</dd>
            <dd className="muted">At snapshot tip {quantity(cutoffHeight)}</dd>
          </div>
        </dl>
      </section>
      <details className={styles.technical}>
        <summary>Technical details</summary>
        <dl>
          <div>
            <dt>Version</dt>
            <dd>
              <TechnicalValue value={block.version} />
            </dd>
          </div>
          <div>
            <dt>Weight</dt>
            <dd>
              <TechnicalValue value={block.weight} />
            </dd>
          </div>
          <div>
            <dt>Bits</dt>
            <dd>
              <TechnicalValue value={block.bits} />
            </dd>
          </div>
          <div>
            <dt>Nonce</dt>
            <dd>
              <TechnicalValue value={block.nonce} />
              {block.nonce !== undefined && (
                <TechnicalValue value={"0x" + block.nonce.toString(16)} />
              )}
            </dd>
          </div>
          <div>
            <dt>Merkle root</dt>
            <dd>
              <TechnicalValue value={block.merkleRoot} />
            </dd>
          </div>
          <div>
            <dt>Chainwork</dt>
            <dd>
              <TechnicalValue value={block.chainwork} />
            </dd>
          </div>
          <div>
            <dt>Previous block hash</dt>
            <dd>
              <TechnicalValue value={block.previousHash} />
              {!previous &&
                block.previousHash &&
                !/^0+$/.test(block.previousHash) && (
                  <span className="muted">
                    Parent lies outside this snapshot.
                  </span>
                )}
            </dd>
          </div>
          <div>
            <dt>Next block hash</dt>
            <dd>
              <TechnicalValue value={next?.hash} />
            </dd>
          </div>
        </dl>
      </details>
      <section
        className="section"
        id="transactions"
        aria-labelledby="block-transactions"
      >
        <h2 id="block-transactions">Transactions</h2>
        <p className="muted">
          {quantity(block.txids.length)} in this block · source order starting
          at position 0
        </p>
        {complete ? (
          <TransactionCollection rows={transactions} block={block} />
        ) : (
          <div>
            <p role="alert">
              The transaction records are incomplete. Snapshot integrity check
              failed.
            </p>
            <button type="button" onClick={() => window.location.reload()}>
              Retry
            </button>
          </div>
        )}
      </section>
    </>
  );
}
