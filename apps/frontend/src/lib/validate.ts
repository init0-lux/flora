import { indexSource, pointKey, type Output, type Source } from "./snapshot";

function requireValue(
  condition: unknown,
  description: string,
): asserts condition {
  if (!condition) throw new Error(`Invalid snapshot: ${description}`);
}

const hash = /^[0-9a-f]{64}$/;
const amount = /^\d+$/;
const seconds = (value: number) =>
  Number.isSafeInteger(value) && value >= 0 && value <= 8.64e12;
const natural = (value: number) => Number.isSafeInteger(value) && value >= 0;
const exactValue = (value: unknown) =>
  typeof value === "string" && amount.test(value);

function validateOutput(output: Output, context: string) {
  requireValue(
    exactValue(output.value),
    `${context} has an invalid base-unit value`,
  );
  requireValue(
    output.address === null ||
      (typeof output.address === "string" && output.address.length > 0),
    `${context} has an invalid address`,
  );
  requireValue(
    typeof output.scriptType === "string" && output.scriptType.length > 0,
    `${context} has an invalid script type`,
  );
  requireValue(
    output.scriptHex === undefined ||
      (typeof output.scriptHex === "string" &&
        /^(?:[0-9a-f]{2})*$/i.test(output.scriptHex)),
    `${context} has invalid script hex`,
  );
  requireValue(
    output.addresses === undefined ||
      (Array.isArray(output.addresses) &&
        output.addresses.every(
          (address) => typeof address === "string" && address.length > 0,
        )),
    `${context} has invalid address hints`,
  );
}

export function validateSnapshot(source: Source): void {
  const { manifest, blocks, transactions, previousOutputs, openingBalances } =
    source;
  const {
    firstHeight,
    cutoffHeight,
    cutoffHash,
    timeStart,
    timeEnd,
    examples,
  } = manifest;
  requireValue(
    typeof manifest.id === "string" &&
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.id),
    "invalid edition ID",
  );
  requireValue(
    manifest.origin === "synthetic" || manifest.origin === "real",
    "invalid origin",
  );
  requireValue(
    typeof manifest.network === "string" &&
      manifest.network.trim() &&
      typeof manifest.source === "string" &&
      manifest.source.trim(),
    "missing source description or network",
  );
  requireValue(
    natural(firstHeight) &&
      natural(cutoffHeight) &&
      cutoffHeight >= firstHeight,
    "invalid height bounds",
  );
  requireValue(
    seconds(timeStart) && seconds(timeEnd) && timeStart <= timeEnd,
    "invalid time bounds",
  );
  requireValue(
    Array.isArray(blocks) && blocks.length === cutoffHeight - firstHeight + 1,
    "incomplete block coverage",
  );
  requireValue(
    Array.isArray(transactions) && Array.isArray(previousOutputs),
    "missing transaction or previous-output list",
  );

  const orderedBlocks = [...blocks].sort(
    (left, right) => left.height - right.height,
  );
  const blockHashes = new Set<string>();
  const included = new Map<string, { height: number; position: number }>();
  let earliest = Infinity;
  let latest = -Infinity;
  for (const [offset, block] of orderedBlocks.entries()) {
    const context = `block ${block.height}`;
    requireValue(
      block.height === firstHeight + offset,
      `${context} is missing or out of sequence`,
    );
    requireValue(
      hash.test(block.hash) &&
        hash.test(block.previousHash) &&
        !blockHashes.has(block.hash),
      `${context} has an invalid or repeated hash`,
    );
    requireValue(
      offset === 0 || block.previousHash === orderedBlocks[offset - 1].hash,
      `${context} has a conflicting parent hash`,
    );
    requireValue(
      seconds(block.time) && block.time >= timeStart && block.time <= timeEnd,
      `${context} is outside the time bounds`,
    );
    requireValue(
      natural(block.size) && block.size > 0,
      `${context} has an invalid size`,
    );
    earliest = Math.min(earliest, block.time);
    latest = Math.max(latest, block.time);
    blockHashes.add(block.hash);
    requireValue(
      Array.isArray(block.txids) && block.txids.length > 0,
      `${context} is missing transaction positions`,
    );
    for (const [position, txid] of block.txids.entries()) {
      requireValue(
        hash.test(txid) && !included.has(txid),
        `${context} has an invalid or repeated transaction ID`,
      );
      included.set(txid, { height: block.height, position });
    }
  }
  requireValue(
    orderedBlocks.at(-1)?.hash === cutoffHash,
    "cutoff hash does not match the final block",
  );
  requireValue(
    earliest === timeStart && latest === timeEnd,
    "time bounds do not match observed block timestamps",
  );
  requireValue(
    included.size === transactions.length,
    "incomplete transaction coverage",
  );

  const points = new Set<string>();
  const spent = new Set<string>();
  for (const output of previousOutputs) {
    const key = pointKey(output.txid, output.index);
    requireValue(
      hash.test(output.txid) &&
        natural(output.index) &&
        !included.has(output.txid) &&
        !points.has(key),
      `invalid or duplicate previous output ${key}`,
    );
    validateOutput(output, key);
    points.add(key);
  }
  for (const [address, balance] of Object.entries(openingBalances)) {
    requireValue(
      address.length > 0 && exactValue(balance),
      `invalid opening balance for ${address}`,
    );
  }

  const records = new Set<string>();
  const orderedTxs = [...transactions].sort(
    (left, right) =>
      left.height - right.height || left.position - right.position,
  );
  for (const tx of orderedTxs) {
    const context = `transaction ${tx.txid}`;
    const expected = included.get(tx.txid);
    requireValue(
      expected &&
        tx.height === expected.height &&
        tx.position === expected.position &&
        !records.has(tx.txid),
      `${context} has a duplicate or inconsistent position`,
    );
    records.add(tx.txid);
    requireValue(
      Array.isArray(tx.inputs) &&
        tx.inputs.length > 0 &&
        Array.isArray(tx.outputs) &&
        tx.outputs.length > 0,
      `${context} is missing inputs or outputs`,
    );
    const coinbase = tx.position === 0;
    requireValue(
      coinbase
        ? tx.inputs.length === 1 && tx.inputs[0].coinbase === true
        : tx.inputs.every((input) => !input.coinbase),
      `${context} has an invalid coinbase position`,
    );
    for (const input of tx.inputs) {
      if (coinbase) {
        requireValue(
          input.txid === undefined && input.index === undefined,
          `${context} coinbase spends a previous output`,
        );
        continue;
      }
      requireValue(
        typeof input.txid === "string" &&
          hash.test(input.txid) &&
          input.index !== undefined &&
          natural(input.index),
        `${context} has an invalid outpoint reference`,
      );
      const key = pointKey(input.txid, input.index);
      requireValue(!spent.has(key), `${context} repeats a spend of ${key}`);
      requireValue(
        !included.has(input.txid) || points.has(key),
        `${context} references an invalid or later included output ${key}`,
      );
      spent.add(key);
    }
    for (const [index, output] of tx.outputs.entries()) {
      validateOutput(output, `${context} output ${index}`);
      points.add(pointKey(tx.txid, index));
    }

    const message = tx.data;
    requireValue(
      message &&
        ["reviewed", "withheld", "empty", "unknown"].includes(message.state),
      `${context} has an invalid message state`,
    );
    requireValue(
      Object.keys(message).every((key) => key === "state" || key === "text"),
      `${context} has an unexpected message field`,
    );
    requireValue(
      message.state === "reviewed"
        ? typeof message.text === "string" && message.text.length > 0
        : message.text === undefined,
      `${context} has inconsistent message content`,
    );
    requireValue(
      Object.keys(tx).every((key) =>
        [
          "txid",
          "hash",
          "height",
          "position",
          "version",
          "locktime",
          "size",
          "vsize",
          "inputs",
          "outputs",
          "data",
        ].includes(key),
      ),
      `${context} has an unexpected transaction field`,
    );
  }

  const index = indexSource(source);
  const message = examples.message && index.transactions.get(examples.message);
  requireValue(
    message && message.data.state === "reviewed",
    "reviewed message example is missing or unavailable",
  );
  const spend = examples.spend && index.transactions.get(examples.spend);
  requireValue(
    spend &&
      !spend.coinbase &&
      (spend.credits.some((output) => output.spentBy) ||
        spend.debits.some((output) => output && !output.external)),
    "transfer example is missing its included outpoint link",
  );
  requireValue(
    examples.busyBlock !== undefined &&
      (index.byHeight.get(examples.busyBlock)?.txids.length ?? 0) > 1,
    "busy block example is missing or has no transfers",
  );
  for (const height of [examples.coinbase, examples.boundary]) {
    requireValue(
      height === undefined || index.byHeight.has(height),
      "block example is outside coverage",
    );
  }
  requireValue(
    examples.activeAddress === undefined ||
      index.accounts.has(examples.activeAddress),
    "active address example is missing",
  );
  requireValue(
    examples.zeroBalance === undefined ||
      index.accounts.get(examples.zeroBalance)?.balance === 0n,
    "zero-balance example is unresolved",
  );
}
