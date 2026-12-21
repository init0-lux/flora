"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- Go owns deep links and serves one HTML entry point. */
import { useEffect, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Moon, Sun, Search } from "lucide-react";
import { useTheme } from "next-themes";
import { Bloom, Rosette } from "../../src/components/botanical";
import { quantity } from "../../src/lib/snapshot";
import { Records, Network, type Result, type Status } from "./records";
import "./live.css";

const menu = {
  block: "Blocks",
  tx: "Transactions",
  address: "Address",
  data: "FLO Data",
  mempool: "Mempool",
  network: "Network",
};
async function read<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch("/api/v1/" + path, {
    signal: AbortSignal.any([
      AbortSignal.timeout(18000),
      ...(signal ? [signal] : []),
    ]),
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("The live API is unavailable.");
  const body = await res.json();
  if (!res.ok) throw Error(body.error || "Could not load this record.");
  return body;
}
function Lookup() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = String(new FormData(event.currentTarget).get("id")).trim();
    setError("");
    if (!/^[a-zA-Z0-9]{1,90}$/.test(id))
      return setError(
        "Enter a block height, hash, transaction ID or FLO address.",
      );
    setBusy(true);
    try {
      const result = await read<{ path: string }>("search/" + id);
      location.assign(result.path);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search unavailable.");
      setBusy(false);
    }
  }
  return (
    <form role="search" onSubmit={search}>
      <div className="finder">
        <input
          id="lookup"
          required
          aria-label="Search the FLO chain"
          name="id"
          placeholder="Block, transaction or address"
          autoComplete="off"
          spellCheck="false"
          autoCapitalize="none"
          maxLength={100}
        />
        <button className="button" aria-label="Search" disabled={busy}>
          <Search size={18} />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
function route() {
  const [kind, id, ...tail] = location.pathname
    .replace(/\/$/, "")
    .slice(1)
    .split("/");
  const params = new URLSearchParams(location.search);
  const tab =
    kind === "address" && id && params.get("tab") === "utxo" ? "utxo" : "";
  const page = params.get("page") || "1";
  const tip = params.get("tip");
  const query = new URLSearchParams({ page });
  if (tip) query.set("tip", tip);
  let path = "";
  if (!tail.length && (!id || /^[a-zA-Z0-9]{1,90}$/.test(id))) {
    if (!kind) path = "blocks?limit=8";
    else if (kind === "network" && !id) path = "network";
    else if (kind === "address" && !id) path = "lookup";
    else if (
      ["tx", "block", "mempool", "address"].includes(kind) ||
      (kind === "data" && !id)
    )
      path =
        (id
          ? (tab || kind) + "/" + id
          : kind + (["tx", "block"].includes(kind) ? "s" : "")) +
        "?" +
        query;
  }
  return { kind, id, tab, path };
}
export default function Explorer() {
  const [view, setView] = useState<ReturnType<typeof route>>();
  const { resolvedTheme, setTheme } = useTheme();
  useEffect(() => {
    const current = route();
    // Go serves this entry point for every record, including direct links.
    const handle = requestAnimationFrame(() => setView(current));
    function focus(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement)
      ) {
        e.preventDefault();
        document.getElementById("lookup")?.focus();
      }
    }
    addEventListener("keydown", focus);
    return () => {
      cancelAnimationFrame(handle);
      removeEventListener("keydown", focus);
    };
  }, []);
  const { kind, id, tab, path } = view ?? {};
  const status = useQuery({
    queryKey: ["status"],
    queryFn: ({ signal }) => read<Status>("status", signal),
    refetchInterval: 15000,
    staleTime: 0,
  });
  const stableList = !id && ["", "block", "tx", "data"].includes(kind ?? "");
  const record = useQuery({
    queryKey: ["record", path],
    enabled: !!path && path !== "network" && path !== "lookup",
    queryFn: ({ signal }) => read<Result>(path!, signal),
    refetchInterval: stableList ? false : kind === "mempool" ? 10000 : 15000,
    refetchOnWindowFocus: !stableList,
    staleTime: 0,
  });
  const s = status.data;
  const changed =
    stableList &&
    s?.hash &&
    record.data &&
    "tip" in record.data &&
    record.data.tip !== s.hash;
  const title =
    kind === undefined
      ? ""
      : kind === ""
        ? "Explore the FLO blockchain"
        : !path
          ? "Page unavailable"
          : id
            ? {
                tx: "Transaction",
                block: "Block",
                address: "Address",
                mempool: "Pending transaction",
              }[kind] +
              " " +
              (id.length > 18 ? id.slice(0, 10) + "…" : id)
            : menu[kind as keyof typeof menu];
  useEffect(() => {
    if (title) document.title = title + " · Flora";
  }, [title]);
  const loaded = record.isSuccess;
  useEffect(() => {
    if (!loaded || !location.hash) return;
    const target = document.getElementById(location.hash.slice(1));
    target?.setAttribute("data-focused", "");
    target?.scrollIntoView();
    return () => target?.removeAttribute("data-focused");
  }, [loaded]);
  return (
    <div className="site ledger">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header>
        <div className="wrap top">
          <a className="brand" href="/">
            <Rosette />
            Flora
          </a>
          <nav aria-label="Explore">
            {Object.entries(menu).map(([name, label]) => (
              <a
                key={name}
                href={"/" + name}
                aria-current={name === kind ? "page" : undefined}
              >
                {label}
              </a>
            ))}
          </nav>
          <button
            className="icon"
            aria-label="Switch theme"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
          >
            {resolvedTheme === "dark" ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <main id="main" className="wrap page">
        <div className="introLive">
          <div>
            <a className="eyebrow" href="/network">
              {s?.network || "FLO"} ·{" "}
              {status.isError ? "Status unavailable" : s?.state || "Connecting"}
              {s && s.height >= 0 ? " · #" + quantity(s.height) : ""}
            </a>
            <h1>{title}</h1>
            <Lookup />
          </div>
          {kind === "" && (
            <aside>
              <Bloom />
            </aside>
          )}
        </div>
        {status.isError ? (
          <p role="alert">
            Cannot verify the indexed tip.{" "}
            <button className="button" onClick={() => status.refetch()}>
              Retry
            </button>
          </p>
        ) : s && s.state !== "current" ? (
          <p className="notice">
            Index {s.state}. Confirmations and balances reflect the last indexed
            block. <a href="/network">Check progress</a>
          </p>
        ) : null}
        {s && s.startHeight > 0 && (
          <p className="notice">
            Partial history from block {quantity(s.startHeight)}. Earlier inputs
            may fall outside this index. Balances are unknown.
          </p>
        )}
        {changed && (
          <p className="notice" role="status">
            The chain tip changed.{" "}
            <a href={location.pathname}>Show latest records</a>
          </p>
        )}
        {!view ? (
          <p role="status">Connecting to Flora…</p>
        ) : !path ? (
          <p>
            Unknown route. <a href="/">Back to overview</a>
          </p>
        ) : path === "network" ? (
          s && <Network info={s} />
        ) : path === "lookup" ? (
          <p>
            Enter an address above to inspect its confirmed activity and unspent
            outputs.
          </p>
        ) : record.isError ? (
          <div role="alert">
            <p>{record.error.message}</p>
            <div className="links">
              <button className="button" onClick={() => record.refetch()}>
                Retry
              </button>
              {kind === "mempool" && id && (
                <a href={"/tx/" + id}>Check confirmed transaction</a>
              )}
              <a href={location.pathname + (tab ? "?tab=utxo" : "")}>
                Reset page
              </a>
              <a href="/">Overview</a>
            </div>
          </div>
        ) : record.isPending ? (
          <p role="status">Loading records…</p>
        ) : (
          <Records {...view} data={record.data} start={s?.startHeight} />
        )}
      </main>
      <footer>
        <div className="links wrap">
          <span>Flora · Read-only FLO explorer</span>
          {path && path !== "lookup" && (
            <a href={"/api/v1/" + path}>View API response</a>
          )}
          <a href="/third-party-notices.txt">Notices</a>
        </div>
      </footer>
    </div>
  );
}
