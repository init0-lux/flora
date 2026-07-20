import {
  demoID,
  type Block,
  type Message,
  type Output,
  type RecordTx,
  type Source,
} from "./snapshot";

const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function sequence(seed: number, length: number, digits: string) {
  let number = seed;
  return Array.from({ length }, () => {
    number ^= number << 13;
    number ^= number >>> 17;
    number ^= number << 5;
    return digits[(number >>> 0) % digits.length];
  }).join("");
}

export const fixtureHash = (seed: number) =>
  sequence(seed, 64, "0123456789abcdef");
const address = (seed: number) => "F" + sequence(seed, 33, alphabet);
const [sender, relay, recipient, nursery, grower, reserve] = [
  11, 12, 13, 14, 15, 16,
].map(address);
const minerA = address(31);
const minerB = address(32);
const openingTx = fixtureHash(410);
export const traceAccount = address(17);
export const traceIDs = [420, 421, 422, 423].map(fixtureHash);

const firstHeight = 100;
const cutoffHeight = 131;
const timeStart = Date.UTC(2024, 4, 12, 7, 20) / 1000;
const blockHash = (height: number) => fixtureHash(1000 + height);
const coinbaseID = (height: number) => fixtureHash(2000 + height);
const empty: Message = { state: "empty" };
const reviewed = (text: string): Message => ({ state: "reviewed", text });
const output = (value: number, address: string): Output => ({
  value: String(value),
  address,
  scriptType: "pubkeyhash",
});
const input = (txid: string, index = 0) => ({
  txid,
  index,
  sequence: 4294967295,
});

export function garden(): Source {
  const blocks: Block[] = [];
  const transactions: RecordTx[] = [];
  const previousOutputs = [
    { ...output(500000000, sender), txid: openingTx, index: 0 },
    { ...output(900000000, reserve), txid: fixtureHash(411), index: 0 },
    { ...output(400000000, grower), txid: fixtureHash(412), index: 0 },
  ];
  const openingBalances: Source["openingBalances"] = {
    [sender]: "500000000",
    [relay]: "0",
    [recipient]: "0",
    [reserve]: "900000000",
    [grower]: "400000000",
    [nursery]: "0",
    [traceAccount]: "0",
    [minerA]: "0",
    [minerB]: "0",
  };
  const transfer = fixtureHash(413);
  const spend = fixtureHash(414);
  const final = fixtureHash(425);

  for (let height = firstHeight; height <= cutoffHeight; height++) {
    const offset = height - firstHeight;
    // Preserve a gap and uneven acquisition intervals in the fixed sample.
    const time =
      timeStart +
      offset * 14600 +
      (offset >= 15 ? 86500 : 0) +
      (offset % 4) * 607;
    const block: Block = {
      height,
      hash: blockHash(height),
      previousHash: blockHash(height - 1),
      time,
      size: 0,
      bits: "1e0ffff0",
      difficulty: (820 + (offset % 7) * 47) / 100,
      txids: [],
      nonce: 82000 + offset * 319,
      version: 1,
      merkleRoot: fixtureHash(3000 + height),
    };
    blocks.push(block);

    function add(
      txid: string,
      inputs: RecordTx["inputs"],
      outputs: Output[],
      data = empty,
    ) {
      const size =
        88 +
        inputs.length * 148 +
        outputs.length * 34 +
        (data.text?.length ?? 0);
      transactions.push({
        txid,
        height,
        position: block.txids.length,
        size,
        vsize: size,
        version: 2,
        locktime: 0,
        inputs,
        outputs,
        data,
      });
      block.txids.push(txid);
      block.size += size;
    }

    add(
      coinbaseID(height),
      [{ coinbase: true }],
      [output(1250000000, offset % 3 ? minerA : minerB)],
    );
    if (height === 100) {
      add(
        transfer,
        [input(openingTx)],
        [output(300000000, relay), output(199980000, sender)],
        reviewed(
          '{"plot":"north bed","note":"Calendula seeds shared with the nursery","packet":3}',
        ),
      );
    }
    if (height === 101) {
      add(spend, [input(transfer)], [output(299990000, recipient)]);
    }
    if (height === 107) {
      add(
        traceIDs[0],
        [input(fixtureHash(411))],
        [output(899990000, traceAccount)],
        reviewed(
          JSON.stringify({
            application: "FloCard",
            operation: "UPDT",
            card: "HERBARIUM-01",
            reference: fixtureHash(419),
            cultivar: "Lemon thyme",
            plot: "Glasshouse",
          }),
        ),
      );
    }
    if (height === 111 || height === 113) {
      const branch = height === 111;
      const plot = branch ? "North bench" : "South bench";
      add(
        traceIDs[branch ? 1 : 2],
        [input(coinbaseID(height - 2))],
        [output(199990000, traceAccount), output(1050000000, nursery)],
        branch
          ? reviewed(
              JSON.stringify({
                application: "FloCard",
                operation: "UPDT",
                card: "HERBARIUM-01",
                reference: traceIDs[0],
                cultivar: "Lemon thyme",
                plot,
              }),
            )
          : reviewed("FloCard UPDT · opaque fixture payload"),
      );
    }
    if (height === 116) {
      add(
        traceIDs[3],
        [input(coinbaseID(114))],
        [output(1249990000, traceAccount)],
        reviewed(
          JSON.stringify({
            application: "FloCard",
            operation: "NEW",
            card: "SEEDBANK-02",
            cultivar: "Evening primrose",
          }),
        ),
      );
    }
    if (height === 119) {
      let change = 400000000;
      let previous = input(fixtureHash(412));
      for (let position = 1; position <= 54; position++) {
        const txid = fixtureHash(500 + position);
        change -= 1010000;
        const data =
          position % 9 === 0
            ? reviewed(
                `Seed envelope ${position}: dried in the shade and filed with the garden log.`,
              )
            : empty;
        add(
          txid,
          [previous],
          [output(1000000, nursery), output(change, grower)],
          data,
        );
        previous = input(txid, 1);
      }
    }
    if (height === 123) {
      add(
        fixtureHash(424),
        [input(traceIDs[0]), input(traceIDs[3])],
        [
          output(750000000, nursery),
          output(700000000, nursery),
          output(699970000, traceAccount),
        ],
        reviewed(
          "The seed exchange sent two envelopes to the nursery. The evening batch was logged separately.",
        ),
      );
    }
    if (height === 125) {
      add(
        fixtureHash(426),
        [input(coinbaseID(124))],
        [output(1249990000, nursery)],
        { state: "withheld" },
      );
    }
    if (height === 131) {
      add(
        final,
        [input(fixtureHash(554), 1)],
        [output(75000000, nursery), output(270450000, grower)],
        reviewed(
          "Field note 031. The evening primrose opened at the edge of the south bed. Seed pods from the first flush are dry enough to sort.",
        ),
      );
    }
    block.size += 81;
  }

  return {
    manifest: {
      id: demoID,
      network: "Demo network",
      origin: "synthetic",
      firstHeight,
      cutoffHeight,
      cutoffHash: blockHash(cutoffHeight),
      timeStart,
      timeEnd: blocks[blocks.length - 1].time,
      source: "Synthetic demo generated from fictional garden records.",
      examples: {
        message: transfer,
        spend,
        busyBlock: 119,
        coinbase: 102,
        activeAddress: grower,
        zeroBalance: relay,
        boundary: firstHeight,
      },
    },
    blocks,
    transactions,
    previousOutputs,
    openingBalances,
  };
}
