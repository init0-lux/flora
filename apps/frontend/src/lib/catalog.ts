import { garden } from "./garden";
import primary from "../../snapshot/mainnet.json";
import {
  indexSource,
  type Source,
  type Explorer,
  mainID,
  demoID,
} from "./snapshot";
const editions = new Map<string, Explorer>();
export const sources: Record<string, () => Source> = {
  [demoID]: garden,
  [mainID]: () => primary as Source,
};
export function lookup(edition: string) {
  const cached = editions.get(edition);
  if (cached) return cached;
  const db = indexSource(sources[edition]());
  if (db.manifest.id !== edition) throw Error("Snapshot edition mismatch");
  editions.set(edition, db);
  return db;
}
export const sections: Record<string, string> = {
  block: "Blocks",
  tx: "Transactions",
  data: "FLO Data",
  network: "Network",
  address: "Address lookup",
  snapshot: "Dataset details",
  saved: "Saved and recent",
  developers: "Developers",
  mempool: "Mempool",
};
export function paths(db: Explorer) {
  return [
    [],
    ...Object.keys(sections).map((s) => [s]),
    ...db.blocks.flatMap((b) => [
      ["block", String(b.height)],
      ["block", b.hash],
    ]),
    ...db.txs.map((t) => ["tx", t.txid]),
    ...[...db.accounts.keys()].map((a) => ["address", a]),
  ];
}
export const ids = [mainID, demoID];
export const repo = "https://github.com/init0-lux/flora";
export function link(edition: string, path = "") {
  const [raw] = path.split(/[?#]/);
  return (
    "/s/" +
    edition +
    "/" +
    raw
      .split("/")
      .filter(Boolean)
      .map((x) => x + "/")
      .join("") +
    path.slice(raw.length)
  );
}
