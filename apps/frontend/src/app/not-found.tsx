"use client";
import { useSyncExternalStore } from "react";
import { ExplorerApp } from "@/components/explorer/app";
import { ids } from "@/lib/catalog";
import { mainID } from "@/lib/snapshot";
function detect() {
  const id = location.pathname.split("/s/")[1]?.split("/")[0];
  return ids.includes(id) ? id : mainID;
}
export default function Missing() {
  const edition = useSyncExternalStore(
    () => () => {},
    detect,
    () => mainID,
  );
  return <ExplorerApp edition={edition} route={["missing"]} />;
}
