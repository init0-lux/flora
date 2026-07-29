import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  csvCell,
  escapeControls,
  formatJson,
  parsesJson,
} from "../src/lib/format";
import { fixtureHash, garden } from "../src/lib/garden";
import { indexSource, type Output, type RecordTx } from "../src/lib/snapshot";
import { validateSnapshot } from "../src/lib/validate";

test("JSON formatting preserves exact source literals and rejects malformed JSON", () => {
  const text =
    '{"large":9007199254740993,"fine":1.234567890123456789,"exponent":1e+999,"array":[{},[],{"string":"a,b: \\"c\\""}]}';
  assert.equal(parsesJson(text), true);
  assert.equal(
    formatJson(text),
    [
      "{",
      '  "large": 9007199254740993,',
      '  "fine": 1.234567890123456789,',
      '  "exponent": 1e+999,',
      '  "array": [',
      "    {},",
      "    [],",
      "    {",
      '      "string": "a,b: \\"c\\""',
      "    }",
      "  ]",
      "}",
    ].join("\n"),
  );
  assert.equal(parsesJson('{"number":9007199254740993,}'), false);
});

test("message rendering escapes controls and treats markup as text", () => {
  const source =
    '<img src="https://example.invalid/pixel" onerror="alert(1)">\n\t\u202eend\u0000';
  const escaped = escapeControls(source);
  assert.equal(
    escaped,
    '<img src="https://example.invalid/pixel" onerror="alert(1)">\n\t\\u202Eend\\u0000',
  );
  const rendered = renderToStaticMarkup(
    createElement("pre", { dir: "ltr" }, escaped),
  );
  assert.match(
    rendered,
    /&lt;img src=&quot;https:\/\/example\.invalid\/pixel&quot;/,
  );
  assert.doesNotMatch(rendered, /<img|<script|\u202e|\u0000/);
});

test("CSV cells quote line breaks and neutralize untrusted spreadsheet formulas", () => {
  assert.equal(
    csvCell('quoted "value", next\nline'),
    '"quoted ""value"", next\nline"',
  );
  assert.equal(csvCell("  =SUM(1,2)"), '"\'  =SUM(1,2)"');
  assert.equal(csvCell("+cmd"), '"\'+cmd"');
  assert.equal(csvCell("-cmd"), '"\'-cmd"');
  assert.equal(csvCell("@cmd"), '"\'@cmd"');
  assert.equal(csvCell("\tvalue"), '"\'\tvalue"');
  assert.equal(csvCell("-9007199254740993"), '"-9007199254740993"');

  const rows = Array.from({ length: 10000 }, (_, index) =>
    [index, "9007199254740993", "=formula"].map(csvCell).join(","),
  );
  assert.equal(rows.length, 10000);
  assert.equal(rows.at(-1), '"9999","9007199254740993","\'=formula"');
});

test("an included block can index 1,000 transactions and a 250-output transfer", () => {
  const source = garden();
  const block = source.blocks.find(
    (candidate) => candidate.txids.length === 1,
  )!;
  const txids = Array.from({ length: 999 }, (_, index) =>
    fixtureHash(50_000 + index),
  );
  const address = source.manifest.examples.activeAddress!;
  const output: Output = { address, value: "1", scriptType: "pubkeyhash" };
  const transactions = txids.map((txid, index): RecordTx => {
    const position = index + 1;
    const outputs = Array.from({ length: position === 1 ? 250 : 1 }, () => ({
      ...output,
    }));
    const previousTxid = fixtureHash(60_000 + index);
    source.previousOutputs.push({
      ...output,
      index: 0,
      txid: previousTxid,
      value: String(outputs.length + 1),
    });
    return {
      txid,
      height: block.height,
      position,
      inputs: [{ txid: previousTxid, index: 0 }],
      outputs,
      version: 2,
      locktime: 0,
      size: 150,
      vsize: 150,
      data: { state: "empty" },
    };
  });

  block.txids.push(...txids);
  source.transactions.push(...transactions);
  validateSnapshot(source);

  const index = indexSource(source);
  const included = index.byHeight.get(block.height)!;
  assert.equal(included.txids.length, 1000);
  assert.deepEqual(included.txids.slice(975), txids.slice(974));
  const transfer = index.transactions.get(txids[0])!;
  assert.equal(transfer.credits.length, 250);
  assert.equal(transfer.credits[249].index, 249);
  assert.equal(transfer.total, 250n);
  assert.equal(transfer.fee, 1n);
});
