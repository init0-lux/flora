"use client";
import { hasOrigin } from "./visits";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronRight,
  Copy,
  Link2,
  Star,
  CodeXml,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { shorten, quantity } from "@/lib/snapshot";
import { sections } from "@/lib/catalog";
import { traceAccount } from "@/lib/garden";
import { Fingerprint } from "../botanical";
import { useExplorer, useParams, changeQuery } from "./context";
import { Dialog } from "./shell";

const TracePanel = dynamic(
  () => import("../trace/trace-panel").then((m) => m.TracePanel),
  { ssr: false, loading: () => <p role="status">Opening Trace…</p> },
);
export function Trace({
  scope,
  id,
}: {
  scope: "account" | "record";
  id: string;
}) {
  const { db, href } = useExplorer();
  return (
    <TracePanel
      scope={scope}
      id={id}
      cacheKey={db.manifest.id}
      transactionHref={(t) => href("tx/" + t)}
      accountHref={
        scope === "record"
          ? href("address/" + traceAccount + "?tab=trace")
          : undefined
      }
      coverageHref={href("snapshot")}
      load={async (s, i) => (await import("@/lib/trace")).loadTrace(s, i)}
    />
  );
}
type Kind = "block" | "tx" | "address";
const kinds = { block: "block hash", tx: "transaction ID", address: "address" };
export function IdLink({
  type,
  id,
  n = 8,
  anchor = "",
}: {
  type: Kind;
  id: string;
  n?: number;
  anchor?: string;
}) {
  const { href, copy } = useExplorer();
  const [show, reveal] = useState(false);
  return (
    <span className="idLink">
      <Link
        className="mono"
        prefetch={false}
        href={href(type + "/" + id + anchor)}
        title={id}
      >
        {shorten(id, n)}
      </Link>
      <button
        title="Copy"
        aria-label={"Copy " + kinds[type] + " " + shorten(id, 4)}
        onClick={() => copy(id)}
      >
        <Copy size={14} />
      </button>
      <button
        title="Reveal full identifier"
        aria-label={"Reveal full " + kinds[type]}
        onClick={() => reveal(true)}
      >
        …
      </button>
      {show && (
        <Dialog title={"Full " + kinds[type]} close={() => reveal(false)}>
          <p className="mono">{id}</p>
          <button className="button" onClick={() => copy(id)}>
            Copy {kinds[type]}
          </button>
        </Dialog>
      )}
    </span>
  );
}
export function Tabs({ items }: { items: string[] }) {
  const params = useParams();
  const active = items.find((k) => k === params.get("tab")) ?? items[0];
  return (
    <div className="tabs" role="tablist" aria-label="Record views">
      {items.map((k, i) => (
        <button
          key={k}
          role="tab"
          tabIndex={k === active ? 0 : -1}
          aria-selected={k === active}
          onClick={(event) => {
            if (k === active) return;
            const tab = event.currentTarget;
            changeQuery({ tab: i ? k : "" }, true);
            requestAnimationFrame(() =>
              tab.scrollIntoView({ block: "nearest" }),
            );
          }}
          onKeyDown={(e) => {
            const to: Record<string, number> = {
              Home: 0,
              End: items.length - 1,
              ArrowRight: (i + 1) % items.length,
              ArrowLeft: (i + items.length - 1) % items.length,
            };
            if (e.key in to) {
              e.preventDefault();
              const next =
                e.currentTarget.parentElement!.querySelectorAll("button")[
                  to[e.key]
                ];
              next.focus();
              next.click();
            }
          }}
        >
          {k === "utxos" ? "UTXOs" : k[0].toUpperCase() + k.slice(1)}
        </button>
      ))}
    </div>
  );
}
export function Identity({
  type,
  id,
  title,
  extra,
}: {
  type: Kind;
  id: string;
  title: string;
  extra?: ReactNode;
}) {
  const { href, db, prefs, saved, toggle, copy, recent, setRecent } =
    useExplorer();
  const key = type + "/" + id;
  const isSaved = saved.includes(key);
  const tx = type === "tx" ? db.transactions.get(id) : null;
  const router = useRouter();
  const canBack = useSyncExternalStore(
    () => () => {},
    hasOrigin,
    () => false,
  );
  useEffect(() => {
    if (prefs.history && recent[0] !== key)
      setRecent([key, ...recent.filter((i) => i !== key)].slice(0, 20));
  }, [prefs.history, key, recent, setRecent]);
  function share() {
    const url = new URL(location.href);
    url.pathname = (process.env.NEXT_PUBLIC_BASE_PATH || "") + href(key);
    return copy(url.href);
  }
  return (
    <div className="identity">
      <nav aria-label="Breadcrumb" className="crumb">
        {canBack && (
          <button onClick={() => router.back()}>
            <ArrowLeft size={15} /> Back
          </button>
        )}
        <Link prefetch={false} href={href(type)}>
          {sections[type]}
        </Link>
        {tx && (
          <>
            <ChevronRight size={14} />
            <Link prefetch={false} href={href("block/" + tx.height)}>
              Block {quantity(tx.height)}
            </Link>
          </>
        )}
      </nav>
      <div className="sectionTitle">
        <h1>{title}</h1>
        <div className="actions">
          {type === "address" && extra}
          <button
            className="button"
            aria-pressed={isSaved}
            onClick={() => toggle(key)}
          >
            <Star size={16} fill={isSaved ? "currentColor" : "none"} />
            {isSaved ? "Saved" : "Save"}
          </button>
          <button className="button" onClick={share}>
            <Link2 size={16} /> Copy link
          </button>
          <Link
            className="button"
            prefetch={false}
            href={href("developers?type=" + type + "&id=" + id)}
          >
            <CodeXml size={16} />
            View data
          </Link>
        </div>
      </div>
      <div className="fullId">
        {type !== "address" && !prefs.compact && <Fingerprint id={id} />}
        <code>{id}</code>
        <button
          className="icon"
          aria-label={"Copy " + kinds[type]}
          title={"Copy " + kinds[type]}
          onClick={() => copy(id)}
        >
          <Copy />
        </button>
      </div>
      {type !== "address" && extra}
    </div>
  );
}
