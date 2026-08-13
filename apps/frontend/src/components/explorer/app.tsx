"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect } from "react";
import { lookup } from "@/lib/catalog";
import { Session, useExplorer } from "./context";
import { Shell } from "./shell";
import { Home } from "./home";
import { Network } from "./activity";
import { SearchField, Examples } from "./search";
import { Saved } from "./saved";
import { remember, restore } from "./visits";
const Blocks = dynamic(() => import("./blocks").then((m) => m.Blocks));
const BlockDetail = dynamic(() =>
  import("./blocks").then((m) => m.BlockDetail),
);
const Transactions = dynamic(() =>
  import("./blocks").then((m) => m.Transactions),
);
const TransactionDetail = dynamic(() =>
  import("./transaction").then((m) => m.TransactionDetail),
);
const AddressLookup = dynamic(() =>
  import("./address").then((m) => m.AddressLookup),
);
const AddressDetail = dynamic(() =>
  import("./address").then((m) => m.AddressDetail),
);
const DataPage = dynamic(() => import("./messages").then((m) => m.DataPage));
const Dataset = dynamic(() => import("./guide").then((m) => m.Dataset));
const Developers = dynamic(() => import("./guide").then((m) => m.Developers));
function Page({ section, id }: { section: string; id?: string }) {
  const { db, href, range } = useExplorer();
  switch (section) {
    case "block": {
      if (!id) return <Blocks />;
      const block = db.byHash.get(id) ?? db.byHeight.get(Number(id));
      if (block) return <BlockDetail block={block} />;
      break;
    }
    case "tx": {
      if (!id) return <Transactions />;
      const tx = db.transactions.get(id);
      if (tx) return <TransactionDetail tx={tx} />;
      break;
    }
    case "address": {
      if (!id) return <AddressLookup />;
      const account = db.accounts.get(id);
      if (account) return <AddressDetail account={account} />;
      break;
    }
    case "data":
      return <DataPage />;
    case "saved":
      return <Saved />;
    case "network":
      return <Network />;
    case "snapshot":
      return <Dataset />;
    case "developers":
      return <Developers />;
    case "mempool":
      return (
        <>
          <p className="eyebrow">
            {db.manifest.id} · Blocks {range}
          </p>
          <h1>Mempool unavailable</h1>
          <p>This snapshot covers confirmed transactions only.</p>
          <Link className="button" href={href("network")}>
            Explore network activity →
          </Link>
        </>
      );
  }
  return (
    <section className="recovery">
      <p className="eyebrow">404 · Flora</p>
      <h1>
        {id === "edition"
          ? "Snapshot unavailable"
          : id === "record"
            ? "Outside this snapshot"
            : "Page not found"}
      </h1>
      {id === "edition" && (
        <p>
          The requested release isn’t available on this host. Open an included
          example below to start a separate search in {db.manifest.id}.
        </p>
      )}
      {id === "record" && (
        <p>
          Check the full block hash, transaction ID or case-sensitive FLO
          address. The record may be outside the captured interval.
        </p>
      )}
      <p>
        Explore blocks {range} or{" "}
        <Link prefetch={false} href={href("snapshot")}>
          check dataset coverage
        </Link>
        .
      </p>
      <SearchField />
      <Examples />
    </section>
  );
}
export function ExplorerApp({
  edition,
  route = [],
}: {
  edition: string;
  route?: string[];
}) {
  const db = lookup(edition),
    [section = "", id] = route;
  useEffect(() => {
    const cancel = restore();
    document.addEventListener("click", remember, true);
    return () => {
      cancel();
      document.removeEventListener("click", remember, true);
    };
  }, [edition, section, id]);
  return (
    <Session db={db} key={edition}>
      <Shell section={section}>
        {!section ? (
          <Home />
        ) : (
          <div className="wrap page" key={section + id}>
            <Page section={section} id={id} />
          </div>
        )}
      </Shell>
    </Session>
  );
}
