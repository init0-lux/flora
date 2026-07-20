import assert from "node:assert/strict";
import test from "node:test";
import { fixtureHash, garden, traceAccount, traceIDs } from "../src/lib/garden";
import { indexSource, pointKey } from "../src/lib/snapshot";
import { loadTrace } from "../src/lib/trace";

test("garden is deterministic and indexed in contiguous canonical order", () => {
  const source = garden();
  const index = indexSource(source);
  assert.deepEqual(source, garden());
  assert.equal(source.manifest.origin, "synthetic");
  assert.equal(index.blocks.length, 32);
  assert.equal(index.txs.length, source.transactions.length);
  assert.equal(index.blocks[0].hash, index.manifest.cutoffHash);
  assert.equal(index.confirmations(index.manifest.cutoffHeight), 1);
  for (const block of index.blocks.slice(0, -1)) {
    assert.equal(
      block.previousHash,
      index.byHeight.get(block.height - 1)?.hash,
    );
  }
  for (const tx of index.transfers) assert.ok(tx.fee !== null && tx.fee >= 0n);
  for (const account of index.accounts.values())
    assert.equal(account.completeSet, true);
});

test("worked transfer reconciles the opening output, spent output and exact zero", () => {
  const index = indexSource(garden());
  const t = index.transactions.get(index.manifest.examples.message!);
  const u = index.transactions.get(index.manifest.examples.spend!);
  assert.ok(t && u);
  assert.equal(t.height, 100);
  assert.equal(u.height, 101);
  assert.equal(index.byHeight.get(102)?.txids.length, 1);
  assert.equal(t.fee, 20000n);
  assert.equal(u.fee, 10000n);
  assert.equal(t.debits[0]?.external, true);
  assert.deepEqual(index.points.get(pointKey(t.txid, 0))?.spentBy, {
    txid: u.txid,
    input: 0,
  });
  assert.equal(t.credits[1].value, "199980000");
  assert.equal(t.credits[1].spentBy, undefined);
  assert.equal(u.credits[0].value, "299990000");
  assert.equal(u.credits[0].spentBy, undefined);
  const a = index.accounts.get(t.debits[0]!.address!);
  assert.equal(a?.opening, 500000000n);
  assert.equal(a?.balance, 199980000n);
  const b = index.accounts.get(index.manifest.examples.zeroBalance!);
  assert.equal(b?.balance, 0n);
  assert.equal(b?.history.length, 2);
  assert.deepEqual(b?.unspent, []);
});

test("busy block and address have multiple pages of reconciled activity", () => {
  const index = indexSource(garden());
  const busy = index.byHeight.get(index.manifest.examples.busyBlock!);
  assert.equal(busy?.txids.length, 55);
  assert.ok(busy && index.transactions.get(busy.txids[0])?.coinbase);
  const active = index.accounts.get(index.manifest.examples.activeAddress!);
  assert.ok(
    active &&
      active.history.length > 50 &&
      active.received > 0n &&
      active.spent > 0n,
  );
  assert.equal(active?.completeSet, true);
  assert.ok(
    index.messages.some(
      (tx) => tx.data.state === "withheld" && tx.data.text === undefined,
    ),
  );
});

test("Trace records have independent references and inspectable branches", async () => {
  const index = indexSource(garden());
  const [revision, northBranch, southBranch, secondCard] = traceIDs;
  const earlierId = fixtureHash(419);
  const account = await loadTrace("account", traceAccount);
  assert.equal(new Set(account.records.map((record) => record.card)).size, 2);
  assert.equal(account.records.length, 4);
  assert.equal(
    account.links.find((link) => link.from === earlierId)?.boundary,
    "outside",
  );
  const card = await loadTrace("record", revision);
  assert.equal(card.records.length, 4);
  assert.ok(
    card.records.some(
      (record) => record.id === earlierId && record.earlierContext,
    ),
  );
  assert.ok(card.records.every((record) => record.id !== secondCard));
  assert.deepEqual(
    card.links.filter((link) => link.from === revision).map((link) => link.to),
    [northBranch, southBranch],
  );
  assert.equal(
    card.records.find((record) => record.id === southBranch)?.payload.kind,
    "opaque",
  );
  assert.ok(!index.transactions.has(earlierId));
  const funding = index.transactions.get(revision)?.debits[0]?.txid;
  assert.ok(
    funding &&
      funding !== earlierId &&
      card.records.every((record) => record.id !== funding),
  );
});
