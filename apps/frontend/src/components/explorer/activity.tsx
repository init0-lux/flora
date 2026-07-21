"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  fmtDate,
  isoDay,
  quantity,
  shorten,
  utcTime,
  type Block,
  type Explorer,
} from "@/lib/snapshot";
import { resolve } from "@/lib/search";
import { useExplorer } from "./context";
import styles from "./activity.module.css";

type Metric = "blocks" | "transfers" | "difficulty" | "intervals";
type Point = {
  label: string;
  caption: string;
  value: number;
  link: string;
  partial?: boolean;
  missing?: boolean;
};
const metrics: Record<Metric, { label: string; unit: string }> = {
  blocks: { label: "Block production", unit: "blocks" },
  transfers: { label: "Non-coinbase transactions", unit: "transactions" },
  difficulty: { label: "Difficulty by height", unit: "difficulty" },
  intervals: { label: "Block interval distribution", unit: "observations" },
};
const windows = [
  { label: "All", seconds: 0 },
  { label: "1h", seconds: 3600 },
  { label: "24h", seconds: 86400 },
  { label: "7d", seconds: 604800 },
];
const stamp = (time: number) => `${fmtDate(time)}, ${utcTime(time)} UTC`;
const blockLink = (block: Block) => "/block/" + block.hash;
function blockIntervals(blocks: Block[]) {
  return blocks
    .slice(1)
    .map((last, index) => {
      const first = blocks[index];
      return { first, last, seconds: last.time - first.time };
    })
    .filter(({ first, last }) => last.height === first.height + 1);
}

function pointsFor(
  db: Explorer,
  metric: Metric,
  from: number,
  to: number,
): Point[] {
  const blocks = db.blocks
    .filter((block) => block.time >= from && block.time <= to)
    .sort((a, b) => a.height - b.height);
  if (metric === "difficulty") {
    return blocks.map((block) => ({
      label: String(block.height),
      caption: stamp(block.time),
      value: Number(block.difficulty),
      missing: !Number.isFinite(Number(block.difficulty)),
      link: blockLink(block),
    }));
  }

  if (metric === "intervals") {
    const intervals = blockIntervals(blocks).filter(
      (interval) => interval.seconds > 0,
    );
    if (!intervals.length) return [];
    return [
      { lower: 0, upper: 60, label: "Under 1 min" },
      { lower: 60, upper: 300, label: "1–5 min" },
      { lower: 300, upper: 900, label: "5–15 min" },
      { lower: 900, upper: Infinity, label: "15 min or longer" },
    ].map(({ lower, upper, label }) => {
      const hits = intervals.filter(
        ({ seconds }) => seconds >= lower && seconds < upper,
      );
      const largest = hits.reduce<(typeof hits)[number] | undefined>(
        (max, item) => (!max || item.seconds > max.seconds ? item : max),
        undefined,
      );
      return {
        label,
        caption: "Positive intervals between adjacent heights",
        value: hits.length,
        link: largest ? blockLink(largest.last) : "",
      };
    });
  }

  const width = to - from <= 7200 ? 900 : to - from <= 86400 ? 3600 : 86400;
  const records = metric === "blocks" ? blocks : db.transfers;
  const counts = new Map<number, number>();
  for (const { time } of records) {
    if (time < from || time > to) continue;
    const bucket = Math.floor(time / width) * width;
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }
  const path = metric === "blocks" ? "/block" : "/tx";
  const points: Point[] = [];
  for (let head = Math.floor(from / width) * width; head <= to; head += width) {
    const start = Math.max(head, from);
    const end = Math.min(head + width, to + 1);
    const date = isoDay(start);
    points.push({
      label: width === 86400 ? date.slice(5) : utcTime(start).slice(0, 5),
      caption: `${stamp(start)} to ${stamp(end)} (exclusive)`,
      value: counts.get(head) ?? 0,
      partial: start !== head || end !== head + width,
      link: `${path}?from=${date}&to=${isoDay(end - 1)}${metric === "transfers" ? "&type=transfer" : ""}`,
    });
  }
  return points;
}

function ActivityChart({ compact = false }: { compact?: boolean }) {
  const { db, href } = useExplorer();
  const [metric, setMetric] = useState<Metric>(
    compact ? "transfers" : "blocks",
  );
  const [range, setRange] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const { timeStart, timeEnd } = db.manifest;
  const from = range ? Math.max(timeStart, timeEnd - range + 1) : timeStart;
  const points = pointsFor(db, metric, from, timeEnd);
  const max = points.reduce(
    (largest, point) =>
      point.missing ? largest : Math.max(largest, point.value),
    1,
  );
  const active = selected === null ? undefined : points[selected];
  const options = Object.keys(metrics).filter(
    (key) => !compact || key === "blocks" || key === "transfers",
  ) as Metric[];

  return (
    <section
      className={styles.chart}
      aria-label={compact ? "Snapshot activity" : "Network charts"}
    >
      <div className="sectionTitle">
        <h2>{compact ? "Activity" : "Network charts"}</h2>
        <label className={styles.control}>
          Metric
          <select
            value={metric}
            onChange={(event) => {
              setMetric(event.target.value as Metric);
              setSelected(null);
            }}
          >
            {options.map((value) => (
              <option key={value} value={value}>
                {metrics[value].label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={styles.chartMeta}>
        <p className="muted">
          {isoDay(from)} to {isoDay(timeEnd)} UTC · {metrics[metric].unit} ·
          linear scale 0–{quantity(max)}
        </p>
        {!compact && (
          <label className={styles.control}>
            Range
            <select
              value={range}
              onChange={(event) => {
                setRange(Number(event.target.value));
                setSelected(null);
              }}
            >
              {windows
                .filter(
                  ({ seconds }) =>
                    !seconds || seconds <= timeEnd - timeStart + 1,
                )
                .map(({ label, seconds }) => (
                  <option key={seconds} value={seconds}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>
      {points.length > 0 ? (
        <>
          <div
            className={styles.chartOverflow}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSelected(null);
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
                return;
              const focused = buttons.current.findIndex(
                (button) => button === document.activeElement,
              );
              if (focused < 0) return;
              const next = Math.min(
                Math.max(focused + (event.key === "ArrowLeft" ? -1 : 1), 0),
                points.length - 1,
              );
              event.preventDefault();
              buttons.current[next]?.focus();
            }}
          >
            <div
              className={styles.bars}
              style={{
                gridTemplateColumns: `repeat(${points.length}, minmax(2.25rem, 1fr))`,
              }}
            >
              {points.map((point, index) => (
                <button
                  key={point.label + index}
                  type="button"
                  ref={(node) => {
                    buttons.current[index] = node;
                  }}
                  onFocus={() => setSelected(index)}
                  onMouseEnter={() => setSelected(index)}
                  onClick={() => setSelected(index)}
                  aria-pressed={selected === index}
                  aria-label={`${point.label}, ${point.missing ? "unavailable" : quantity(point.value) + " " + metrics[metric].unit}${point.partial ? ", partial bucket" : ""}`}
                >
                  <span className={styles.barTrack}>
                    {!point.missing && (
                      <span
                        className={point.partial ? styles.partial : styles.bar}
                        style={{ height: `${(point.value / max) * 100}%` }}
                      />
                    )}
                  </span>
                  <span className={styles.tick}>{point.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className={styles.legend}>
            {active ? (
              <>
                <span role="status">
                  <strong>{active.label}</strong> ·{" "}
                  {active.missing
                    ? "Unavailable"
                    : `${quantity(active.value)} ${metrics[metric].unit}`}{" "}
                  · {active.caption}
                  {active.partial && " · Partial bucket"}
                </span>
                {active.link && (
                  <Link prefetch={false} href={href(active.link)}>
                    {metric === "blocks" || metric === "transfers"
                      ? "View records for this day"
                      : "View block"}
                  </Link>
                )}
              </>
            ) : (
              <span className="muted">
                Select a point to inspect its value.
                {points.some(({ partial }) => partial) &&
                  " Hatched bars indicate partial coverage."}
              </span>
            )}
          </div>
          <details className={styles.values}>
            <summary>Chart values</summary>
            <ul>
              {points.map((point, index) => (
                <li key={point.label + index}>
                  {point.label} ·{" "}
                  {point.missing
                    ? "Unavailable"
                    : `${quantity(point.value)} ${metrics[metric].unit}`}{" "}
                  · {point.caption}
                  {point.partial && " · Partial bucket"}
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <p className="muted">
          There are no observations for this metric in the selected range.
        </p>
      )}
    </section>
  );
}

export function Activity() {
  return <ActivityChart compact />;
}

export function Timeline({
  matches: matchingBlocks,
  page,
}: {
  matches: Block[];
  page: Block[];
}) {
  const { db, href } = useExplorer();
  const [narrow, setNarrow] = useState(false);
  const [end, setEnd] = useState<number>();
  const [selected, setSelected] = useState<number>();
  const [jump, setJump] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const media = window.matchMedia("(max-width: 40rem)");
    const read = () => setNarrow(media.matches);
    read();
    media.addEventListener("change", read);
    return () => media.removeEventListener("change", read);
  }, []);

  const blocks = [...db.blocks].reverse();
  const matched = new Set(matchingBlocks.map((block) => block.height));
  const matches = (block: Block) => matched.has(block.height);
  const highestHeight = page.reduce(
    (highest, block) => Math.max(highest, block.height),
    -1,
  );
  const highest = blocks.findIndex((block) => block.height === highestHeight);
  const width = narrow ? 8 : 24;
  const last = Math.min(
    end ?? (highest < 0 ? blocks.length - 1 : highest),
    blocks.length - 1,
  );
  const first = Math.max(0, last - width + 1);
  const visible = blocks.slice(first, last + 1);
  const active =
    visible.find((block) => block.height === selected) ?? visible.at(-1);
  const largest = visible.reduce(
    (max, block) => Math.max(max, block.txids.length),
    1,
  );

  if (!blocks.length)
    return <p className="muted">No blocks available for the timeline.</p>;

  function windowTo(index: number) {
    setEnd(index);
    setSelected(blocks[index]?.height);
    setError("");
  }

  return (
    <section className={styles.chart} aria-label="Block timeline">
      <div className="sectionTitle">
        <h2>Block timeline</h2>
        <div className={styles.controls}>
          <button
            type="button"
            disabled={first === 0}
            onClick={() => windowTo(Math.max(0, last - width))}
          >
            Previous window
          </button>
          <button
            type="button"
            disabled={last >= blocks.length - 1}
            onClick={() => windowTo(Math.min(blocks.length - 1, last + width))}
          >
            Next window
          </button>
        </div>
      </div>
      <div className={styles.chartMeta}>
        <p className="muted">
          Heights {quantity(visible[0].height)}–
          {quantity(visible.at(-1)!.height)} · height order · bars show
          transactions. Dimmed blocks are outside the filters.
        </p>
        <form
          className={styles.controls}
          onSubmit={(event) => {
            event.preventDefault();
            const result = resolve(db, jump);
            const index =
              /^\d+$/.test(jump.trim()) &&
              result.exact.some((hit) => hit.path.startsWith("/block/"))
                ? blocks.findIndex((block) => block.height === Number(jump))
                : -1;
            if (index < 0) {
              setError(result.error || "Enter an included block height.");
              return;
            }
            windowTo(index);
          }}
        >
          <label className={styles.control}>
            Jump to height{" "}
            <input
              inputMode="numeric"
              value={jump}
              onChange={(event) => setJump(event.target.value)}
            />
          </label>
          <button type="submit">Go</button>
        </form>
      </div>
      {error && <p role="alert">{error}</p>}
      <div
        className={styles.chartOverflow}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          if (!(event.target instanceof HTMLButtonElement)) return;
          const sibling =
            event.key === "ArrowLeft"
              ? event.target.previousElementSibling
              : event.target.nextElementSibling;
          if (sibling instanceof HTMLButtonElement) {
            event.preventDefault();
            sibling.focus();
          }
        }}
      >
        <div
          className={styles.bars}
          style={{
            gridTemplateColumns: `repeat(${visible.length}, minmax(2.25rem, 1fr))`,
          }}
        >
          {visible.map((block) => (
            <button
              key={block.hash}
              type="button"
              aria-pressed={active?.height === block.height}
              aria-label={`Block ${block.height}, ${block.txids.length} transactions${matches(block) ? "" : ", outside filters"}`}
              className={matches(block) ? undefined : styles.excluded}
              onFocus={() => setSelected(block.height)}
              onClick={() => setSelected(block.height)}
            >
              <span className={styles.barTrack}>
                <span
                  className={styles.bar}
                  style={{ height: `${(block.txids.length / largest) * 100}%` }}
                />
              </span>
              <span className={styles.tick}>
                {String(block.height).slice(-4)}
              </span>
            </button>
          ))}
        </div>
      </div>
      {active && (
        <div className={styles.legend}>
          <span role="status">
            <strong>Block {quantity(active.height)}</strong> ·{" "}
            {stamp(active.time)} · {quantity(active.size)} bytes ·{" "}
            {quantity(active.txids.length)} transactions
          </span>
          <Link prefetch={false} href={href(blockLink(active))}>
            Open block
          </Link>
        </div>
      )}
    </section>
  );
}

export function Network() {
  const { db, href } = useExplorer();
  const { blocks, manifest, txs, transfers, messages } = db;
  const ordered = [...blocks].sort((a, b) => a.height - b.height);
  const intervals = blockIntervals(ordered);
  const positive = intervals
    .filter(({ seconds }) => seconds > 0)
    .sort((left, right) => right.seconds - left.seconds);
  const midpoint = Math.floor(positive.length / 2);
  const median = positive.length
    ? (positive[midpoint].seconds +
        positive[Math.floor((positive.length - 1) / 2)].seconds) /
      2
    : null;
  const unknown = txs.filter((tx) => tx.data.state === "unknown").length;
  const denominator = txs.length - unknown;
  const rate =
    manifest.timeEnd > manifest.timeStart
      ? transfers.length / (manifest.timeEnd - manifest.timeStart)
      : null;

  return (
    <div className={styles.network}>
      <header>
        <p className="eyebrow">Network observations</p>
        <h1>Network during this snapshot</h1>
        <p className="muted">
          {manifest.network} · {stamp(manifest.timeStart)} to{" "}
          {stamp(manifest.timeEnd)}
        </p>
        <p>
          Heights{" "}
          <Link prefetch={false} href={href("/block/" + manifest.firstHeight)}>
            {quantity(manifest.firstHeight)}
          </Link>
          {" to "}
          <Link prefetch={false} href={href("/block/" + manifest.cutoffHash)}>
            {quantity(manifest.cutoffHeight)}
          </Link>
        </p>
      </header>
      <dl className={styles.stats}>
        <div>
          <dt>Included blocks</dt>
          <dd>
            <Link prefetch={false} href={href("/block")}>
              {quantity(blocks.length)}
            </Link>
          </dd>
        </div>
        <div>
          <dt>Confirmed transactions</dt>
          <dd>
            <Link prefetch={false} href={href("/tx")}>
              {quantity(txs.length)}
            </Link>
          </dd>
        </div>
        <div>
          <dt>Non-coinbase transactions</dt>
          <dd>
            <Link prefetch={false} href={href("/tx?type=transfer")}>
              {quantity(transfers.length)}
            </Link>
          </dd>
          {rate !== null && (
            <dd className="muted">
              {rate > 0 && rate < 0.00001
                ? rate.toExponential(2)
                : Number(rate.toFixed(5))}{" "}
              per covered second
            </dd>
          )}
        </div>
        <div>
          <dt>Median block interval</dt>
          <dd>{median === null ? "Unavailable" : `${quantity(median)} s`}</dd>
          <dd className="muted">
            {quantity(positive.length)} positive intervals ·{" "}
            {quantity(intervals.length - positive.length)} timestamp anomalies
          </dd>
        </div>
        <div>
          <dt>FLO data share</dt>
          <dd>
            {denominator ? (
              <Link prefetch={false} href={href("/tx?hasData=true")}>
                {((messages.length / denominator) * 100).toFixed(1)}%
              </Link>
            ) : (
              "Unavailable"
            )}
          </dd>
          <dd className="muted">
            {messages.length} of {denominator} with known presence · {unknown}{" "}
            unknown
          </dd>
        </div>
      </dl>
      <ActivityChart />
      <section className={styles.panel}>
        <h2>Largest observed block intervals</h2>
        <p className="muted">
          Intervals measure differences in timestamps at adjacent heights. They
          cannot establish downtime.
        </p>
        {positive.length ? (
          <ol className={styles.records}>
            {positive.slice(0, 5).map(({ first, last, seconds }) => (
              <li key={last.hash}>
                <span>
                  <Link prefetch={false} href={href(blockLink(first))}>
                    {quantity(first.height)}
                  </Link>{" "}
                  to{" "}
                  <Link prefetch={false} href={href(blockLink(last))}>
                    {quantity(last.height)}
                  </Link>
                </span>
                <span>{quantity(seconds)} s</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted">No positive intervals were observed.</p>
        )}
      </section>
      <section className={styles.panel}>
        <div className="sectionTitle">
          <h2>Last blocks in snapshot</h2>
          <Link prefetch={false} href={href("/block")}>
            View all blocks
          </Link>
        </div>
        <ul className={styles.records}>
          {ordered
            .slice(-5)
            .reverse()
            .map((block) => (
              <li key={block.hash}>
                <Link prefetch={false} href={href(blockLink(block))}>
                  {quantity(block.height)} ·{" "}
                  <span className="mono">{shorten(block.hash)}</span>
                </Link>
                <span>
                  {stamp(block.time)} · {quantity(block.txids.length)} tx
                </span>
              </li>
            ))}
        </ul>
      </section>
    </div>
  );
}
