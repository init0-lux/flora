import { createHash } from "node:crypto";
import review from "../snapshot/mainnet-review.json";
import { mainID, demoID, type Source } from "../src/lib/snapshot";

const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");
export function verifyReview(source: Source) {
  const { manifest } = source;
  if (manifest.id === demoID && manifest.origin === "synthetic") return;
  if (manifest.id !== mainID || manifest.origin !== "real")
    throw Error("Edition has no approved review");
  const approved = new Map(Object.entries(review.reviewed));
  for (const tx of source.transactions) {
    if (tx.data.state !== "reviewed") continue;
    if (!tx.data.text || digest(tx.data.text) !== approved.get(tx.txid))
      throw Error("Unapproved message in historical source");
    approved.delete(tx.txid);
  }
  if (
    approved.size ||
    review.parentHash !== source.blocks[0].previousHash ||
    review.cutoffHash !== manifest.cutoffHash ||
    digest(JSON.stringify(source)) !== review.sourceSha256
  )
    throw Error(
      "Reviewed edition changed. Check the source and assign a new release ID before publication.",
    );
}
