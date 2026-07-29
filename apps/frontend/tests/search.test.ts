import assert from "node:assert/strict";
import test from "node:test";
import { fixtureHash, garden } from "../src/lib/garden";
import { examples, messageSearch, resolve } from "../src/lib/search";
import { indexSource } from "../src/lib/snapshot";

const db = indexSource(garden());

test("search opens exact heights, hashes and transaction identifiers", () => {
  const block = db.blocks[0];
  const tx = db.txs[0];
  assert.equal(
    resolve(db, ` ${block.height} `).exact[0]?.path,
    "/block/" + block.height,
  );
  assert.equal(
    resolve(db, block.hash.toUpperCase()).exact[0]?.path,
    "/block/" + block.hash,
  );
  assert.equal(
    resolve(db, tx.txid.toUpperCase()).exact[0]?.path,
    "/tx/" + tx.txid,
  );
  const absent = resolve(db, fixtureHash(9876));
  assert.equal(absent.exact.length, 0);
  assert.match(absent.error, /isn’t included/);
});

test("identifier suggestions need a selection and address lookup preserves case", () => {
  const tx = db.txs[0];
  const prefix = resolve(db, tx.txid.slice(0, 10));
  assert.deepEqual(prefix.exact, []);
  assert.ok(prefix.suggestions.some((hit) => hit.path === "/tx/" + tx.txid));

  const address = db.manifest.examples.activeAddress!;
  assert.equal(
    resolve(db, address, true).exact[0]?.path,
    "/address/" + address,
  );
  assert.deepEqual(resolve(db, address.toLowerCase(), true).exact, []);
  assert.deepEqual(resolve(db, tx.txid, true).exact, []);
});

test("search rejects invalid heights, URLs and controls before offering free-text lookup", () => {
  assert.match(resolve(db, "9007199254740992").error, /too large/);
  assert.match(resolve(db, "-12").error, /nonnegative/);
  assert.equal(resolve(db, "https://example.test").text, false);
  assert.equal(resolve(db, "mixed\u202Etext").text, false);
  assert.equal(resolve(db, "a".repeat(257)).text, false);
  assert.equal(resolve(db, "North plot (A)").text, true);
  assert.equal(resolve(db, "North plot (A)", true).text, false);
});

test("example links identify the message and message searches are scoped by edition", () => {
  assert.equal(
    examples(db)[0].path,
    "/tx/" + db.manifest.examples.message + "#flo-data",
  );
  messageSearch.set("search-test-a", "private query");
  assert.equal(messageSearch.get("search-test-a"), "private query");
  assert.equal(messageSearch.get("search-test-b"), "");
  messageSearch.set("search-test-a", "");
  assert.equal(messageSearch.get("search-test-a"), "");
});

test("a 64-digit collision offers both records without coercing to a height", () => {
  const id = "1".repeat(64);
  const db = indexSource(garden());
  db.byHash.set(id, { ...db.blocks[0], hash: id });
  db.transactions.set(id, { ...db.txs[0], txid: id });
  assert.deepEqual(
    resolve(db, id).exact.map((h) => h.path),
    ["/tx/" + id, "/block/" + id],
  );
});
