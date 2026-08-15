"use client";

import Link from "next/link";
import { ArrowUpRight, QrCode, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Component, useRef, type ReactNode } from "react";
import { traceAccount } from "@/lib/garden";
import { demoID } from "@/lib/snapshot";
import { link, lookup } from "@/lib/catalog";
import {
  amount,
  fmtDate,
  isoDay,
  quantity,
  type Account,
  type Movement,
  type Outpoint,
} from "@/lib/snapshot";
import { Collection, rangeFilters, type Filter } from "./collection";
import { changeQuery, useExplorer, useParams } from "./context";
import { IdLink, Identity, Tabs, Trace } from "./shared";
import { SearchField } from "./search";
import styles from "./address.module.css";

export function AddressLookup() {
  const { db, href, range, saved } = useExplorer();
  const examples = db.manifest.examples;
  const savedAddresses = saved
    .filter((item) => item.startsWith("address/"))
    .map((item) => item.slice(8));
  return (
    <>
      <header className={styles.lookup}>
        <p className="eyebrow">
          {db.manifest.network} · Blocks {range}
        </p>
        <h1>Address lookup</h1>
        <p>Paste a full address to explore its activity in this snapshot.</p>
        <SearchField addressOnly />
      </header>
      <section className="section" aria-labelledby="examples-heading">
        <h2 id="examples-heading">Example addresses</h2>
        <ul className={styles.examples}>
          {!db.demo && (
            <>
              <li>
                <Link
                  prefetch={false}
                  href={href(
                    "address/" +
                      db.txs
                        .find((t) => t.txid === examples.spend)
                        ?.credits.find((c) => c.spentBy)?.address,
                  )}
                >
                  Address with a linked spend →
                </Link>
              </li>
              <li>
                <Link
                  prefetch={false}
                  href={link(
                    demoID,
                    "address/" + lookup(demoID).manifest.examples.zeroBalance,
                  )}
                >
                  Zero balance · Synthetic demo →
                </Link>
              </li>
            </>
          )}
          {examples.activeAddress && (
            <li>
              <Link
                href={href("/address/" + examples.activeAddress)}
                prefetch={false}
              >
                Active address <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </li>
          )}
          {examples.zeroBalance && (
            <li>
              <Link
                href={href("/address/" + examples.zeroBalance)}
                prefetch={false}
              >
                Address with zero balance{" "}
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </li>
          )}
        </ul>
      </section>
      {savedAddresses.length > 0 && (
        <section className="section" aria-labelledby="saved-heading">
          <h2 id="saved-heading">Saved on this device</h2>
          <ul className={styles.examples}>
            {savedAddresses.map((address) => (
              <li key={address}>
                {db.accounts.has(address) ? (
                  <Link
                    className="mono"
                    href={href("/address/" + address)}
                    prefetch={false}
                  >
                    {address}
                  </Link>
                ) : (
                  <span className="mono">
                    {address} · Unavailable in this snapshot
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

class QRBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? (
      <p>The QR code is unavailable. You can copy the address below.</p>
    ) : (
      this.props.children
    );
  }
}

function AddressQR({ address }: { address: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { copy, db } = useExplorer();
  return (
    <>
      <button
        ref={button}
        type="button"
        className="button"
        onClick={() => dialog.current?.showModal()}
      >
        <QrCode size={16} aria-hidden="true" /> QR code
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="address-qr-title"
        onClose={() => button.current?.focus()}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className={styles.dialogBody}>
          <div className="sectionTitle">
            <h2 id="address-qr-title">Address QR code</h2>
            <button
              type="button"
              className="button"
              aria-label="Close QR code"
              onClick={() => dialog.current?.close()}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <p>
            {db.demo
              ? "Synthetic demo address. Do not send funds."
              : "Historical mainnet address. Verify the recipient before use."}
          </p>
          <QRBoundary>
            <QRCodeSVG
              className={styles.qr}
              value={address}
              size={192}
              marginSize={4}
              title="QR code for the displayed address"
            />
          </QRBoundary>
          <p className="mono">{address}</p>
          <button
            type="button"
            className="button"
            onClick={() => void copy(address)}
          >
            Copy address
          </button>
        </div>
      </dialog>
    </>
  );
}

const movementKinds: Movement["kind"][] = [
  "Received",
  "Spent",
  "Both",
  "Unresolved",
];
const signed = (net: bigint | null, format: (value: bigint | null) => string) =>
  (net !== null && net > 0n ? "+" : "") + format(net);
const bigCompare = (left: bigint, right: bigint) =>
  left === right ? 0 : left > right ? 1 : -1;
const blockSort = (left: Movement, right: Movement) =>
  left.tx.height - right.tx.height || right.tx.position - left.tx.position;
const ascending = (left: Movement, right: Movement) =>
  left.tx.height - right.tx.height || left.tx.position - right.tx.position;

function activityBounds(history: Movement[]) {
  const ordered = [...history].sort(ascending);
  return { oldest: ordered[0], newest: ordered.at(-1) };
}

function Activity({ account }: { account: Account }) {
  const { db, href, money, stamp, unit, zone } = useExplorer();
  const filters: Filter<Movement>[] = [
    {
      key: "activity",
      label: "Activity",
      type: "select",
      options: movementKinds.map((kind) => ({ value: kind, label: kind })),
      test: (item, value) => item.kind === value,
    },
    {
      key: "after",
      label: "From instant (UTC)",
      type: "text",
      test: (item, value) => item.tx.time >= Date.parse(value) / 1000,
      validate: (value) => {
        if (
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
          !Number.isFinite(Date.parse(value)) ||
          new Date(value).toISOString() !== value
        )
          return "Enter a UTC instant in ISO format.";
      },
    },
    ...rangeFilters<Movement["tx"]>().map((filter) => ({
      ...filter,
      test: (item: Movement, value: string) => filter.test(item.tx, value),
    })),
  ];
  return (
    <section className="section" aria-labelledby="address-activity">
      <div className="sectionTitle">
        <h2 id="address-activity">Transactions</h2>
        <span className="muted">
          {unit} · {zone}
        </span>
      </div>
      <Collection
        rows={account.history}
        name="address-transactions"
        filters={filters}
        sorts={[
          { key: "block", label: "Block", compare: blockSort },
          {
            key: "time",
            label: "Timestamp",
            compare: (a, b) => a.tx.time - b.tx.time || blockSort(a, b),
          },
        ]}
        csv={(item) => ({
          txid: item.tx.txid,
          block_height: item.tx.height,
          time_utc: new Date(item.tx.time * 1000).toISOString(),
          activity: item.kind,
          net_flo:
            item.net === null
              ? ""
              : amount(item.net, false, true).replaceAll(",", ""),
          received_base_units: item.received.toString(),
          spent_base_units: item.spent.toString(),
          fee_base_units: item.tx.fee?.toString() ?? "",
          confirmations: db.confirmations(item.tx.height),
        })}
      >
        {(page) => (
          <div
            className={styles.scroll}
            role="region"
            aria-label="Address transactions table"
            tabIndex={0}
          >
            <table className={styles.table + " records"}>
              <thead>
                <tr>
                  <th scope="col">Transaction</th>
                  <th scope="col">Block</th>
                  <th scope="col">Time</th>
                  <th scope="col">Activity</th>
                  <th data-numeric scope="col">
                    Net change
                  </th>
                  <th scope="col">Transaction fee</th>
                  <th scope="col">Confirmations</th>
                </tr>
              </thead>
              <tbody>
                {page.map((item) => (
                  <tr key={item.tx.txid}>
                    <td data-label="Transaction">
                      <IdLink type="tx" id={item.tx.txid} />
                    </td>
                    <td data-label="Block">
                      <Link
                        href={href("/block/" + item.tx.height)}
                        prefetch={false}
                      >
                        {quantity(item.tx.height)}
                      </Link>
                    </td>
                    <td data-label="Time">{stamp(item.tx.time, true)}</td>
                    <td data-label="Activity">
                      <details>
                        <summary>{item.kind}</summary>
                        <div className={styles.breakdown}>
                          <span>
                            Received {money(item.received)} {unit}
                          </span>
                          <span>
                            Spent {money(item.spent)} {unit}
                          </span>
                          {item.net === null && (
                            <span>Some funds could not be attributed.</span>
                          )}
                        </div>
                      </details>
                    </td>
                    <td data-label="Net change" className="mono">
                      {signed(item.net, money)}
                    </td>
                    <td data-label="Transaction fee" className="mono">
                      {item.tx.coinbase ? "Coinbase" : money(item.tx.fee)}
                    </td>
                    <td data-label="Confirmations">
                      {quantity(db.confirmations(item.tx.height))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Collection>
    </section>
  );
}

function Unspent({ account }: { account: Account }) {
  const { db, href, money, unit } = useExplorer();
  const height = (output: Outpoint) => db.transactions.get(output.txid)?.height;
  return (
    <section className="section" aria-labelledby="address-utxos">
      <div className="sectionTitle">
        <h2 id="address-utxos">Unspent outputs</h2>
        <span className="muted">
          At block {quantity(db.manifest.cutoffHeight)}
        </span>
      </div>
      {!account.completeSet && (
        <p>The known outputs make up an incomplete set.</p>
      )}
      {account.unspent.length ? (
        <Collection
          rows={account.unspent}
          name="address-utxos"
          filters={[]}
          sorts={[
            {
              key: "amount",
              label: "Amount",
              compare: (a, b) => bigCompare(BigInt(a.value), BigInt(b.value)),
            },
            {
              key: "height",
              label: "Origin height",
              compare: (a, b) => (height(a) ?? -1) - (height(b) ?? -1),
            },
          ]}
          csv={(item) => ({
            txid: item.txid,
            index: item.index,
            value_base_units: item.value,
            origin_height: height(item) ?? "",
          })}
        >
          {(page) => (
            <div
              className={styles.scroll}
              role="region"
              aria-label="Unspent outputs table"
              tabIndex={0}
            >
              <table className={styles.table + " records"}>
                <thead>
                  <tr>
                    <th scope="col">Outpoint</th>
                    <th data-numeric scope="col">
                      Value ({unit})
                    </th>
                    <th scope="col">Origin height</th>
                    <th scope="col">Confirmations</th>
                    <th scope="col">Origin type</th>
                  </tr>
                </thead>
                <tbody>
                  {page.map((item) => {
                    const tx = db.transactions.get(item.txid);
                    return (
                      <tr key={item.txid + ":" + item.index}>
                        <td data-label="Outpoint">
                          {tx ? (
                            <IdLink
                              type="tx"
                              id={item.txid}
                              anchor={"#output-" + item.index}
                            />
                          ) : (
                            <span className="mono">{item.txid}</span>
                          )}
                          <span className="mono">:{item.index}</span>
                        </td>
                        <td data-label={"Value · " + unit} className="mono">
                          {money(BigInt(item.value))}
                        </td>
                        <td data-label="Origin height">
                          {tx ? (
                            <Link
                              href={href("/block/" + tx.height)}
                              prefetch={false}
                            >
                              {quantity(tx.height)}
                            </Link>
                          ) : (
                            "Before snapshot"
                          )}
                        </td>
                        <td data-label="Confirmations">
                          {tx
                            ? quantity(db.confirmations(tx.height))
                            : "Unknown"}
                        </td>
                        <td data-label="Origin type">
                          {tx
                            ? tx.coinbase
                              ? "Coinbase"
                              : "Transaction"
                            : "Unknown"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Collection>
      ) : (
        <p>
          {account.completeSet
            ? "No unspent outputs at the cutoff."
            : "No unspent outputs are known in this snapshot."}
        </p>
      )}
      {account.unspent.length > 0 && (
        <p className="muted">
          Spendability depends on the output’s script and network rules.
        </p>
      )}
    </section>
  );
}

function balanceHistory(account: Account) {
  let balance: bigint | null = account.opening ?? 0n;
  return [...account.history].sort(ascending).map((item) => {
    balance = balance !== null && item.net !== null ? balance + item.net : null;
    return { ...item, balance };
  });
}

function Analytics({ account }: { account: Account }) {
  const { db, href, money, unit } = useExplorer();
  const params = useParams();
  const duration = db.manifest.timeEnd - db.manifest.timeStart;
  const options = [
    { label: "24h", seconds: 86400 },
    { label: "7d", seconds: 604800 },
    { label: "30d", seconds: 2592000 },
    { label: "90d", seconds: 7776000 },
    { label: "1y", seconds: 31536000 },
  ].filter((option) => option.seconds <= duration);
  const range = options.find((option) => option.label === params.get("range"));
  const start = range
    ? db.manifest.timeEnd - range.seconds
    : db.manifest.timeStart;
  const knownOpening = account.opening !== null;
  const title = knownOpening
    ? "Balance after activity"
    : "Net change from snapshot start";
  const points = balanceHistory(account).filter(
    (item) => item.tx.time >= start,
  );
  const peak = points.reduce<bigint | null>((value, point) => {
    if (point.balance === null) return value;
    return value === null || point.balance > value ? point.balance : value;
  }, null);
  const days = db.days
    .filter((day) => day.key >= isoDay(start))
    .map((day) => ({
      ...day,
      count: points.filter((item) => isoDay(item.tx.time) === day.key).length,
    }));
  const maximum = Math.max(1, ...days.map((day) => day.count));
  const known = points.flatMap((point, index) =>
    point.balance === null ? [] : [{ value: point.balance, index }],
  );
  const low = known.reduce(
    (value, point) => (point.value < value ? point.value : value),
    known[0]?.value ?? 0n,
  );
  const high = peak ?? low;
  const magnitude = high - low;
  const coordinates = known.map((point) => ({
    x:
      points.length === 1 ? 160 : 8 + (point.index * 304) / (points.length - 1),
    y:
      magnitude === 0n
        ? 48
        : 88 - Number(((point.value - low) * 8000n) / magnitude) / 100,
  }));
  return (
    <section className="section" aria-labelledby="address-analytics">
      <div className="sectionTitle">
        <h2 id="address-analytics">Address analytics</h2>
        <span className="muted">UTC · {unit}</span>
      </div>
      <label className={styles.range}>
        Range{" "}
        <select
          value={range?.label ?? ""}
          onChange={(event) => changeQuery({ range: event.target.value })}
        >
          <option value="">All in snapshot</option>
          {options.map((option) => (
            <option key={option.label}>{option.label}</option>
          ))}
        </select>
      </label>
      <p className="muted">
        {fmtDate(start)} through {fmtDate(db.manifest.timeEnd)}. First and last
        calendar days use the covered interval.
      </p>
      <div className={styles.analytics}>
        <section className={styles.panel}>
          <h3>{title}</h3>
          <p className={styles.peak}>
            {peak === null || points.some((item) => item.balance === null)
              ? "Unknown peak"
              : `${money(peak)} ${unit} peak`}
          </p>
          {coordinates.length > 0 && (
            <svg
              className={styles.sparkline}
              viewBox="0 0 320 96"
              role="img"
              aria-label={title + " in block order"}
            >
              <path d="M8 88H312" className={styles.axis} />
              <polyline
                points={coordinates
                  .map((point) => `${point.x},${point.y}`)
                  .join(" ")}
                fill="none"
              />
              {coordinates.length === 1 && (
                <circle cx={coordinates[0].x} cy={coordinates[0].y} r={4} />
              )}
            </svg>
          )}
          <details>
            <summary>Values by transaction ({points.length})</summary>
            <ul className={styles.series}>
              {points.map((item) => (
                <li key={item.tx.txid}>
                  <IdLink type="tx" id={item.tx.txid} />
                  <span>{isoDay(item.tx.time)}</span>
                  <span className="mono">{money(item.balance)}</span>
                </li>
              ))}
            </ul>
          </details>
        </section>
        <section className={styles.panel}>
          <h3>Transactions per day</h3>
          <ul className={styles.bars}>
            {days.map((day) => (
              <li key={day.key}>
                <Link
                  href={href(
                    "/address/" +
                      account.address +
                      "?from=" +
                      day.key +
                      "&to=" +
                      day.key +
                      (range && day.key === isoDay(start)
                        ? "&after=" +
                          encodeURIComponent(
                            new Date(start * 1000).toISOString(),
                          )
                        : ""),
                  )}
                  prefetch={false}
                >
                  <span>{day.key}</span>
                  <span className={styles.track} aria-hidden="true">
                    <span
                      style={{ width: `${(day.count / maximum) * 100}%` }}
                    />
                  </span>
                  <span>
                    {day.count}
                    <span className={styles.srOnly}>
                      {" "}
                      {day.count === 1 ? "transaction" : "transactions"} on this
                      UTC day
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </section>
  );
}

function Overview({ account }: { account: Account }) {
  const { db, href, stamp } = useExplorer();
  const { oldest, newest } = activityBounds(account.history);
  const messages = account.history.filter(
    (item) => item.tx.data.state === "reviewed",
  );
  return (
    <section className="section" aria-labelledby="address-overview">
      <h2 id="address-overview">Address overview</h2>
      <p className="muted">
        The activity list covers blocks {quantity(db.manifest.firstHeight)}{" "}
        through {quantity(db.manifest.cutoffHeight)}.
      </p>
      <p>
        {account.opening === null
          ? "The opening balance is unknown."
          : "The opening balance is known."}
      </p>
      <dl className={styles.overview}>
        <div>
          <dt>First included transaction</dt>
          <dd>
            {oldest ? (
              <>
                <IdLink type="tx" id={oldest.tx.txid} />
                <small>{stamp(oldest.tx.time, true)}</small>
              </>
            ) : (
              "No included activity"
            )}
          </dd>
        </div>
        <div>
          <dt>Last included transaction</dt>
          <dd>
            {newest ? (
              <>
                <IdLink type="tx" id={newest.tx.txid} />
                <small>{stamp(newest.tx.time, true)}</small>
              </>
            ) : (
              "No included activity"
            )}
          </dd>
        </div>
        {movementKinds.map((kind) => {
          const count = account.history.filter(
            (item) => item.kind === kind,
          ).length;
          return (
            <div key={kind}>
              <dt>{kind}</dt>
              <dd>
                <Link
                  href={href(
                    "/address/" + account.address + "?activity=" + kind,
                  )}
                  prefetch={false}
                >
                  {quantity(count)}{" "}
                  {count === 1 ? "transaction" : "transactions"}
                </Link>
              </dd>
            </div>
          );
        })}
      </dl>
      <h3>Related FLO data</h3>
      {messages.length > 0 ? (
        <ul className={styles.examples}>
          {messages.map((item) => (
            <li key={item.tx.txid}>
              <IdLink type="tx" id={item.tx.txid} />
            </li>
          ))}
        </ul>
      ) : (
        <p>No reviewed messages in this address history.</p>
      )}
      <p className="muted">
        Net change is credited value minus debited value for this address. A
        transaction can include both directions.
      </p>
    </section>
  );
}

export function AddressDetail({ account }: { account: Account }) {
  const { db, money, unit, stamp, range } = useExplorer();
  const requested = useParams().get("tab") ?? "transactions";
  const tabs = ["transactions", "analytics", "utxos", "overview"];
  if (db.demo && account.address === traceAccount) tabs.push("trace");
  const tab = tabs.includes(requested) ? requested : tabs[0];
  const { oldest, newest } = activityBounds(account.history);
  const net = account.history.some((item) => item.net === null)
    ? null
    : account.received - account.spent;
  return (
    <>
      <Identity
        type="address"
        title="Address"
        id={account.address}
        extra={<AddressQR address={account.address} />}
      />
      <p className="muted">
        {db.manifest.network} · Blocks {range}
      </p>
      {tab !== "trace" && (
        <section className={styles.summary} aria-label="Address summary">
          <div className={styles.balance}>
            <p>
              {account.balance === null
                ? "Net change in this snapshot"
                : "Confirmed balance at cutoff"}
            </p>
            <p className={styles.balanceValue}>
              {account.balance === null
                ? signed(net, money)
                : money(account.balance)}{" "}
              <span>{unit}</span>
            </p>
          </div>
          <dl className={styles.metrics}>
            <div>
              <dt>Received</dt>
              <dd>
                {money(account.received)} {unit}
              </dd>
            </div>
            <div>
              <dt>Spent</dt>
              <dd>
                {money(account.spent)} {unit}
              </dd>
            </div>
            <div>
              <dt>Transactions</dt>
              <dd>{quantity(account.history.length)}</dd>
            </div>
            <div>
              <dt>Known unspent</dt>
              <dd>{quantity(account.unspent.length)}</dd>
            </div>
            <div>
              <dt>First observed</dt>
              <dd>{oldest ? stamp(oldest.tx.time, true) : "—"}</dd>
            </div>
            <div>
              <dt>Last observed</dt>
              <dd>{newest ? stamp(newest.tx.time, true) : "—"}</dd>
            </div>
          </dl>
        </section>
      )}
      <Tabs items={tabs} />
      {tab === "transactions" && (
        <Activity key={account.address} account={account} />
      )}
      {tab === "utxos" && <Unspent key={account.address} account={account} />}
      {tab === "analytics" && <Analytics account={account} />}
      {tab === "overview" && <Overview account={account} />}
      {tab === "trace" && (
        <section className="section">
          <Trace scope="account" id={account.address} />
        </section>
      )}
    </>
  );
}
