"use client";
import { useSyncExternalStore } from "react";
import { ExplorerApp } from "@/components/explorer/app";
import { ids } from "@/lib/catalog";
import { mainID } from "@/lib/snapshot";

export default function Missing() {
  const path = useSyncExternalStore(
    () => () => {},
    () => location.pathname,
    () => "",
  );
  const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const parts = path.slice(base.length).split("/").filter(Boolean);
  const pinned = parts[0] === "s";
  const edition = pinned ? parts[1] : mainID;
  const available = ids.includes(edition);
  const [kind, id] = pinned ? parts.slice(2) : parts;
  const record = ["block", "tx", "address"].includes(kind);
  const reason = !available ? "edition" : record && id ? "record" : "page";
  return (
    <ExplorerApp
      edition={available ? edition : mainID}
      route={["missing", reason]}
    />
  );
}
