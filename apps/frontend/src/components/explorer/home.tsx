import Link from "next/link";
import {
  ArrowRight,
  ArrowLeftRight,
  ArrowUpRight,
  CodeXml,
  Box,
  ChevronRight,
  GitFork,
} from "lucide-react";
import { Bloom } from "../botanical";
import {
  demoID,
  fmtDate,
  quantity,
  shorten,
  isMessage,
  type Tx,
} from "@/lib/snapshot";
import { traceAccount } from "@/lib/garden";
import { link } from "@/lib/catalog";
import { useExplorer } from "./context";
import { Examples, SearchField } from "./search";
import { Activity } from "./activity";

export function TxSymbol({ tx }: { tx: Tx }) {
  const Icon = isMessage(tx) ? CodeXml : tx.coinbase ? Box : ArrowLeftRight;
  return <Icon aria-hidden size={17} strokeWidth={1.6} />;
}
function endpoints(tx: Tx) {
  const first = (rows: Tx["debits"]) =>
    (rows[0]?.address ? shorten(rows[0].address, 4) : "Unattributed") +
    (rows.length > 1 ? " +" + (rows.length - 1) : "");
  return (
    (tx.coinbase ? "Coinbase" : first(tx.debits)) + " → " + first(tx.credits)
  );
}
export function Home() {
  const { db, href, money, stamp, unit, zone, range, prefs } = useExplorer();
  const { cutoffHeight, timeStart, timeEnd } = db.manifest;
  const stats = [
    ["End height", cutoffHeight, "block/" + cutoffHeight],
    ["Blocks", db.blocks.length, "block"],
    ["Transfers", db.transfers.length, "tx?type=transfer"],
    ["FLO messages", db.messages.length, "data"],
  ] as const;
  const start = new Date(timeStart * 1000);
  const end = new Date(timeEnd * 1000);
  const endDate = fmtDate(timeEnd, { month: "long" });
  const startDate = fmtDate(timeStart, { month: "long" });
  const sameMonth =
    start.getUTCFullYear() === end.getUTCFullYear() &&
    start.getUTCMonth() === end.getUTCMonth();
  const dates =
    startDate === endDate
      ? startDate
      : (sameMonth ? start.getUTCDate() : startDate) + "–" + endDate;
  return (
    <>
      <div className="hero">
        <div className="wrap">
          {!prefs.compact && (
            <figure>
              <Bloom />
            </figure>
          )}
          <div className="intro">
            <Link className="eyebrow" prefetch={false} href={href("snapshot")}>
              FLO · {dates} <span> · Blocks {range}</span>
            </Link>
            <h1>
              Explore the <em>FLO</em> chain
            </h1>
            <SearchField />
            <Examples />
          </div>
        </div>
      </div>
      <div className="strip">
        <div className="wrap">
          {stats.map(([label, value, path]) => (
            <Link key={label} prefetch={false} href={href(path)}>
              {label}
              <strong>{quantity(value)}</strong>
            </Link>
          ))}
        </div>
      </div>
      <div className="wrap">
        <section className="latest">
          <div className="sectionTitle">
            <h2>Last transactions in snapshot</h2>
            <Link href={href("tx")} prefetch={false}>
              View all <ArrowRight />
            </Link>
          </div>
          <div className="teaser txTeaser colNames">
            <span>Transaction ID</span>
            <span>Block</span>
            <span>Time · {zone}</span>
            <span>FLO data / Type</span>
            <span>Total outputs · {unit}</span>
          </div>
          {db.txs.slice(0, 4).map((t) => (
            <Link
              key={t.txid}
              prefetch={false}
              className="teaser txTeaser"
              href={href("tx/" + t.txid)}
            >
              <span className="pair mono">
                <TxSymbol tx={t} />
                {shorten(t.txid, 6)}
              </span>
              <span className="mono">{quantity(t.height)}</span>
              <span>{stamp(t.time, true)}</span>
              <span className="preview">
                {t.data.text ??
                  (isMessage(t)
                    ? "Message withheld"
                    : t.coinbase
                      ? "Coinbase"
                      : "Transfer")}
                <small className="mono">{endpoints(t)}</small>
              </span>
              <span className="mono">{money(t.total)}</span>
              <ChevronRight size={15} />
            </Link>
          ))}
        </section>
        <aside className="tracePromo">
          <GitFork size={22} />
          <div>
            <b>FloCard Trace</b>
            <span>
              See how a card changes across transactions in a synthetic demo.
            </span>
          </div>
          <Link
            className="button"
            prefetch={false}
            href={link(demoID, "address/" + traceAccount + "?tab=trace")}
          >
            Explore Trace <ArrowUpRight size={16} />
          </Link>
        </aside>
        <section className="latest">
          <div className="sectionTitle">
            <h2>Last blocks in snapshot</h2>
            <Link href={href("block")} prefetch={false}>
              View all <ArrowRight />
            </Link>
          </div>
          <div className="teaser blockTeaser colNames">
            <span>Height</span>
            <span>Block hash</span>
            <span>Time · {zone}</span>
            <span>Transactions</span>
            <span>Size · B</span>
          </div>
          {db.blocks.slice(0, 4).map((b) => (
            <Link
              key={b.hash}
              className="teaser blockTeaser"
              prefetch={false}
              href={href("block/" + b.height)}
            >
              <span className="pair mono">
                <Box size={17} />
                {quantity(b.height)}
              </span>
              <span className="mono">{shorten(b.hash, 7)}</span>
              <span>{stamp(b.time, true)}</span>
              <span>
                {b.txids.length}
                <span className="countUnit">
                  {b.txids.length === 1 ? " transaction" : " transactions"}
                </span>
              </span>
              <span className="mono">{quantity(b.size)}</span>
              <ChevronRight size={15} />
            </Link>
          ))}
        </section>
        <Activity />
        <p className="muted">
          Frozen at block {quantity(cutoffHeight)} · {fmtDate(timeEnd)} UTC.{" "}
          <Link prefetch={false} href={href("snapshot")}>
            See coverage and exclusions <ArrowUpRight size={14} />
          </Link>
        </p>
      </div>
    </>
  );
}
