import assert from "node:assert/strict";
import test from "node:test";
import mainnet from "../snapshot/mainnet.json";
import { fixtureHash, garden } from "../src/lib/garden";
import type { Source } from "../src/lib/snapshot";
import { validateSnapshot } from "../src/lib/validate";

test("both shipped editions pass build-time validation", () => {
  validateSnapshot(garden());
  validateSnapshot(mainnet as Source);
});

test("validation checks bounds, canonical parents and transaction coverage", () => {
  const badCutoff = garden();
  badCutoff.manifest.cutoffHash = fixtureHash(501);
  assert.throws(() => validateSnapshot(badCutoff), /cutoff hash/);

  const badParent = garden();
  badParent.blocks[1].previousHash = fixtureHash(502);
  assert.throws(() => validateSnapshot(badParent), /conflicting parent/);

  const incomplete = garden();
  incomplete.transactions.pop();
  assert.throws(
    () => validateSnapshot(incomplete),
    /incomplete transaction coverage/,
  );
});

test("validation prevents mislabeled payloads and undeclared raw fields from being published", () => {
  const leaked = garden();
  const message = leaked.transactions.find(
    (tx) => tx.data.state === "withheld",
  )!;
  message.data = { state: "withheld", text: "private" };
  assert.throws(() => validateSnapshot(leaked), /inconsistent message content/);

  message.data = { state: "withheld" };
  Object.assign(message, { rawHex: "70726976617465" });
  assert.throws(() => validateSnapshot(leaked), /unexpected transaction field/);
});

test("validation checks outpoint references and exact values", () => {
  const badOutpoint = garden();
  const transfer = badOutpoint.transactions.find(
    (tx) => tx.txid === badOutpoint.manifest.examples.spend,
  )!;
  transfer.inputs[0].index = 999;
  assert.throws(
    () => validateSnapshot(badOutpoint),
    /invalid or later included output/,
  );

  const badValue = garden();
  badValue.transactions[0].outputs[0].value = "1.25";
  assert.throws(() => validateSnapshot(badValue), /invalid base-unit value/);
});

test("rejects unapproved message text or changed historical data before export", async () => {
  const { verifyReview } = await import("../scripts/review");
  const { sources } = await import("../src/lib/catalog");
  const data = structuredClone(sources["mainnet-v1"]());
  verifyReview(data);
  const tx = data.transactions.find((t) => t.data.state === "withheld")!;
  tx.data = { state: "reviewed", text: "Outside the reviewed corpus" };
  assert.throws(() => verifyReview(data), /Unapproved message/);
  tx.data = { state: "withheld" };
  data.blocks[0].size += 1;
  assert.throws(() => verifyReview(data), /Reviewed edition changed/);
});
