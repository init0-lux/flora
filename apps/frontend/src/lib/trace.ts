import type {
  TraceData,
  TraceLink,
  TraceRecord,
} from "../components/trace/types";
import { fixtureHash, garden, traceAccount, traceIDs } from "./garden";
import { indexSource } from "./snapshot";

const earlierID = fixtureHash(419);
const [revision, northBranch, southBranch, secondCard] = traceIDs;
const application = "FloCard";
const firstCard = "HERBARIUM-01";
const coverage =
  "Synthetic garden edition · blocks 100–131 · one approved earlier reference at block 98";

export async function loadTrace(
  scope: "account" | "record",
  id: string,
): Promise<TraceData> {
  if (scope === "account" ? id !== traceAccount : !traceIDs.includes(id)) {
    return {
      records: [],
      links: [],
      coverage,
      parserVersion: "fixture-1",
      identityKnown: false,
    };
  }
  const explorer = indexSource(garden());
  const earlier: TraceRecord = {
    id: earlierID,
    application,
    card: firstCard,
    operation: "NEW",
    height: 98,
    position: 1,
    time: "2024-05-11T15:00:00.000Z",
    earlierContext: true,
    start: true,
    payload: {
      kind: "readable",
      schema: "synthetic-card-v1",
      fields: { cultivar: "Lemon thyme", plot: "Propagation tray" },
    },
  };
  const records: TraceRecord[] = traceIDs.map((txid) => {
    const tx = explorer.transactions.get(txid);
    if (!tx) throw new Error("Missing synthetic Trace record");
    const card = txid === secondCard ? "SEEDBANK-02" : firstCard;
    const opaque = txid === southBranch;
    const fields =
      txid === secondCard
        ? { cultivar: "Evening primrose" }
        : {
            cultivar: "Lemon thyme",
            plot: txid === revision ? "Glasshouse" : "North bench",
          };
    return {
      id: txid,
      application,
      card,
      height: tx.height,
      position: tx.position,
      time: new Date(tx.time * 1000).toISOString(),
      operation: txid === secondCard ? "NEW" : "UPDT",
      start: txid === secondCard,
      payload: opaque
        ? {
            kind: "opaque",
            length: new TextEncoder().encode(tx.data.text).length,
          }
        : {
            kind: "readable",
            length: new TextEncoder().encode(tx.data.text).length,
            schema: "synthetic-card-v1",
            fields: Object.fromEntries(Object.entries(fields)),
          },
    };
  });
  const links: TraceLink[] = [
    {
      from: earlierID,
      to: revision,
      evidence: "Explicit reference in the reviewed FloCard update.",
    },
    {
      from: revision,
      to: northBranch,
      evidence: "Explicit reference in the reviewed FloCard update.",
    },
    {
      from: revision,
      to: southBranch,
      evidence:
        "Reviewed application reference from the synthetic FloCard fixture.",
    },
  ];
  if (scope === "account") {
    return {
      records,
      links: links.map((link) =>
        link.from === earlierID ? { ...link, boundary: "outside" } : link,
      ),
      coverage,
      parserVersion: "fixture-1",
      identityKnown: true,
    };
  }
  return {
    records:
      id === secondCard
        ? records.filter((record) => record.id === id)
        : [earlier, ...records.filter((record) => record.id !== secondCard)],
    links: id === secondCard ? [] : links,
    coverage,
    parserVersion: "fixture-1",
    identityKnown: true,
  };
}
