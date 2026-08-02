import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { verifyReview } from "./review";
import { validateSnapshot } from "../src/lib/validate";
import { ids, lookup, sources } from "../src/lib/catalog";

const nonnegative = { type: "integer", minimum: 0 };
const hash = { type: "string", pattern: "^[a-f0-9]{64}$" };
const expiry = { type: "string", format: "date-time" };
const schema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "Flora snapshot manifest",
  type: "object",
  required: [
    "schemaVersion",
    "id",
    "origin",
    "network",
    "firstHeight",
    "cutoffHeight",
    "cutoffHash",
    "observedFrom",
    "observedThrough",
    "source",
    "counts",
    "coverage",
    "examples",
    "integrity",
  ],
  properties: {
    schemaVersion: { const: 1 },
    id: { type: "string", pattern: "^[a-z0-9-]+$" },
    origin: { enum: ["real", "synthetic"] },
    network: { type: "string" },
    firstHeight: nonnegative,
    cutoffHeight: nonnegative,
    cutoffHash: hash,
    observedFrom: expiry,
    observedThrough: expiry,
    source: { type: "string" },
    counts: {
      type: "object",
      required: [
        "blocks",
        "transactions",
        "transfers",
        "addresses",
        "reviewed",
        "withheld",
        "empty",
        "unknown",
      ],
      additionalProperties: nonnegative,
    },
    coverage: {
      type: "object",
      required: [
        "contiguousBlocks",
        "addressHistory",
        "completeBalances",
        "trace",
        "mempool",
        "contentPolicy",
      ],
      properties: {
        contiguousBlocks: { const: true },
        addressHistory: { const: "within-interval" },
        completeBalances: nonnegative,
        trace: { enum: ["synthetic", "unavailable"] },
        mempool: { const: false },
        contentPolicy: { type: "string" },
      },
      additionalProperties: false,
    },
    examples: {
      type: "object",
      properties: {
        message: hash,
        spend: hash,
        busyBlock: nonnegative,
        coinbase: nonnegative,
        activeAddress: { type: "string" },
        zeroBalance: { type: "string" },
        boundary: nonnegative,
      },
      additionalProperties: false,
    },
    integrity: { const: "integrity.json" },
  },
  additionalProperties: false,
};

const encode = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
const filesFor = (manifest: unknown) => [
  {
    path: "manifest.json",
    body: encode(manifest),
    schema: "manifest.schema.json",
  },
  {
    path: "manifest.schema.json",
    body: encode(schema),
    schema: schema.$schema,
  },
];

async function publish() {
  for (const id of ids) {
    const input = sources[id]();
    validateSnapshot(input);
    verifyReview(input);
    const db = lookup(id);
    const {
      id: release,
      origin,
      network,
      firstHeight,
      cutoffHeight,
      cutoffHash,
      timeStart,
      timeEnd,
      source,
      examples,
    } = db.manifest;
    const countData = (state: string) =>
      db.txs.filter((t) => t.data.state === state).length;
    const manifest = {
      schemaVersion: 1,
      id: release,
      origin,
      network,
      firstHeight,
      cutoffHeight,
      cutoffHash,
      observedFrom: new Date(timeStart * 1000).toISOString(),
      observedThrough: new Date(timeEnd * 1000).toISOString(),
      source,
      counts: {
        blocks: db.blocks.length,
        transactions: db.txs.length,
        transfers: db.transfers.length,
        addresses: db.accounts.size,
        reviewed: countData("reviewed"),
        withheld: countData("withheld"),
        empty: countData("empty"),
        unknown: countData("unknown"),
      },
      coverage: {
        contiguousBlocks: true,
        addressHistory: "within-interval",
        completeBalances: [...db.accounts.values()].filter((a) => a.completeSet)
          .length,
        trace: db.demo ? "synthetic" : "unavailable",
        mempool: false,
        contentPolicy:
          "Only approved FLO data text is included. Withheld records retain their on-chain structure and a payload status.",
      },
      examples,
      integrity: "integrity.json",
    };
    const dir = join("public", "snapshots", id);
    const files = filesFor(manifest);
    await mkdir(dir, { recursive: true });
    await Promise.all(
      files.map((file) => writeFile(join(dir, file.path), file.body)),
    );
    const inventory = {
      schemaVersion: 1,
      files: files.map(({ path, body, schema }) => ({
        path,
        schema,
        bytes: Buffer.byteLength(body),
        count: 1,
        sha256: createHash("sha256").update(body).digest("hex"),
      })),
    };
    await writeFile(join(dir, "integrity.json"), encode(inventory));
  }
}

void publish().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
