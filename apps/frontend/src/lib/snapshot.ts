// All amounts in the snapshot are decimal strings in 10^-8 FLO units.
// Keep them exact until display. A missing value must never become a zero.
export type Input = {
  coinbase?: boolean;
  txid?: string;
  index?: number;
  sequence?: number;
};
export type Output = {
  value: string;
  address: string | null;
  scriptType: string;
  scriptHex?: string;
  addresses?: string[];
};
export type Message = {
  state: "reviewed" | "withheld" | "empty" | "unknown";
  text?: string;
};
export type RecordTx = {
  txid: string;
  hash?: string;
  height: number;
  position: number;
  version: number;
  locktime: number;
  size: number;
  vsize: number;
  inputs: Input[];
  outputs: Output[];
  data: Message;
};
export type Block = {
  height: number;
  hash: string;
  previousHash: string;
  time: number;
  size: number;
  bits: string;
  difficulty: number | string;
  txids: string[];
  nonce?: number;
  merkleRoot?: string;
  weight?: number;
  version?: number;
  chainwork?: string;
};
export type Examples = {
  message?: string;
  spend?: string;
  busyBlock?: number;
  coinbase?: number;
  activeAddress?: string;
  zeroBalance?: string;
  boundary?: number;
};
export type Source = {
  manifest: {
    id: string;
    network: string;
    origin: "synthetic" | "real";
    firstHeight: number;
    cutoffHeight: number;
    cutoffHash: string;
    timeStart: number;
    timeEnd: number;
    source: string;
    examples: Examples;
  };
  blocks: Block[];
  transactions: RecordTx[];
  previousOutputs: (Output & { txid: string; index: number })[];
  openingBalances: Record<string, string>;
};
export type Outpoint = Output & {
  txid: string;
  index: number;
  external: boolean;
  spentBy?: { txid: string; input: number };
};
export type Tx = RecordTx & {
  time: number;
  coinbase: boolean;
  credits: Outpoint[];
  debits: (Outpoint | undefined)[];
  total: bigint;
  inputTotal: bigint | null;
  fee: bigint | null;
};
export type Movement = {
  tx: Tx;
  received: bigint;
  spent: bigint;
  net: bigint | null;
  kind: "Received" | "Spent" | "Both" | "Unresolved";
};
export type Account = {
  address: string;
  history: Movement[];
  received: bigint;
  spent: bigint;
  balance: bigint | null;
  opening: bigint | null;
  unspent: Outpoint[];
  completeSet: boolean;
};
export type Day = { key: string; blocks: Block[]; txs: Tx[] };
export const isMessage = (t: RecordTx) =>
  t.data.state === "reviewed" || t.data.state === "withheld";
export const isoDay = (time: number) =>
  new Date(time * 1000).toISOString().slice(0, 10);
export const quantity = (n: number | bigint) => n.toLocaleString("en-US");
export const shorten = (id: string, n = 8) =>
  id.length <= n * 2 + 1 ? id : id.slice(0, n) + "…" + id.slice(-n);
export const fmtDate = (
  time: number,
  options: Intl.DateTimeFormatOptions = {},
) =>
  new Date(time * 1000).toLocaleString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
    ...options,
  });
export const utcTime = (time: number) =>
  new Date(time * 1000).toISOString().slice(11, 19);
export const pointKey = (txid: string, index: number) => txid + ":" + index;
export const unit = 100000000n;
export function amount(n: bigint, base = false, exact = false) {
  if (base) return quantity(n);
  const v = n < 0n ? -n : n;
  const frac = String(v % unit).padStart(8, "0");
  return (
    (n < 0n ? "-" : "") +
    quantity(v / unit) +
    (exact ? "." + frac : ("." + frac).replace(/0+$/, "").replace(/\.$/, ""))
  );
}
export function parseFlo(s: string) {
  if (!/^\d{1,12}(\.\d{1,8})?$/.test(s)) return null;
  const [w, f = ""] = s.split(".");
  return BigInt(w) * unit + BigInt(f.padEnd(8, "0"));
}
export function indexSource(source: Source) {
  const { manifest } = source;
  const blocks = source.blocks.slice().sort((a, b) => b.height - a.height);
  const byHeight = new Map(blocks.map((b) => [b.height, b]));
  const byHash = new Map(blocks.map((b) => [b.hash, b]));
  const points = new Map<string, Outpoint>();
  const accounts = new Map<string, Account>();
  const transactions = new Map<string, Tx>();
  const account = (address: string) => {
    let a = accounts.get(address);
    if (!a) {
      const start = source.openingBalances[address];
      const opening = start == null ? null : BigInt(start);
      a = {
        address,
        history: [],
        unspent: [],
        received: 0n,
        spent: 0n,
        opening,
        balance: opening,
        completeSet: false,
      };
      accounts.set(address, a);
    }
    return a;
  };
  for (const p of source.previousOutputs)
    points.set(pointKey(p.txid, p.index), { ...p, external: true });
  const ordered = source.transactions
    .slice()
    .sort((a, b) => a.height - b.height || a.position - b.position);
  for (const raw of ordered) {
    const { inputs, outputs, txid } = raw;
    const block = byHeight.get(raw.height);
    if (!block || block.txids[raw.position] !== txid || transactions.has(txid))
      throw Error("Inconsistent transaction index");
    const coinbase = Boolean(inputs[0]?.coinbase);
    const debits = inputs.map((input, i) => {
      if (!input.txid || input.index == null) return;
      const p = points.get(pointKey(input.txid, input.index));
      if (p?.spentBy) throw Error("Duplicate spend");
      if (p) p.spentBy = { txid, input: i };
      return p;
    });
    const credits = outputs.map((o, index) => {
      const p = { ...o, txid, index, external: false };
      points.set(pointKey(txid, index), p);
      return p;
    });
    const total = credits.reduce((s, v) => s + BigInt(v.value), 0n);
    const inputTotal =
      coinbase || debits.some((p) => !p)
        ? null
        : debits.reduce((s, v) => s + BigInt(v!.value), 0n);
    const fee = inputTotal === null ? null : inputTotal - total;
    if (fee !== null && fee < 0n) throw Error("Outputs exceed inputs");
    const tx = {
      ...raw,
      time: block.time,
      credits,
      debits,
      coinbase,
      total,
      inputTotal,
      fee,
    };
    transactions.set(txid, tx);
    const addresses = new Set(
      [...debits, ...credits].flatMap((p) =>
        p?.address ? [p.address] : (p?.addresses ?? []),
      ),
    );
    for (const address of addresses) {
      const a = account(address);
      const incoming = credits.filter((p) => p.address === address),
        outgoing = debits.filter((p) => p?.address === address);
      const received = incoming.reduce((s, p) => s + BigInt(p.value), 0n);
      const spent = outgoing.reduce((s, p) => s + BigInt(p!.value), 0n);
      const partial =
        (!coinbase && debits.some((p) => !p)) ||
        [...credits, ...debits].some(
          (p) => !p?.address && p?.addresses?.includes(address),
        );
      const net = partial ? null : received - spent;
      a.history.push({
        tx,
        received,
        spent,
        net,
        kind: partial
          ? "Unresolved"
          : incoming.length
            ? outgoing.length
              ? "Both"
              : "Received"
            : "Spent",
      });
      a.received += received;
      a.spent += spent;
      a.balance = a.balance === null || net === null ? null : a.balance + net;
    }
  }
  for (const p of points.values())
    if (p.address && !p.spentBy) accounts.get(p.address)?.unspent.push(p);
  for (const a of accounts.values()) {
    a.completeSet =
      a.balance !== null &&
      a.unspent.reduce((sum, o) => sum + BigInt(o.value), 0n) === a.balance;
    a.history.sort(
      (a, b) => b.tx.height - a.tx.height || a.tx.position - b.tx.position,
    );
  }
  const txs = blocks.flatMap((b) =>
    b.txids.map((id) => {
      const tx = transactions.get(id);
      if (!tx) throw Error("Incomplete block");
      return tx;
    }),
  );
  const days = new Map<string, Day>();
  for (
    let t = Math.floor(manifest.timeStart / 86400) * 86400;
    t <= manifest.timeEnd;
    t += 86400
  ) {
    const key = isoDay(t);
    days.set(key, { key, blocks: [], txs: [] });
  }
  for (const b of blocks) {
    const day = days.get(isoDay(b.time))!;
    day.blocks.push(b);
    day.txs.push(...b.txids.map((id) => transactions.get(id)!));
  }
  const messages = txs.filter(isMessage);
  const transfers = txs.filter((t) => !t.coinbase);
  return {
    manifest,
    blocks,
    byHeight,
    byHash,
    transactions,
    txs,
    accounts,
    points,
    days: [...days.values()],
    messages,
    transfers,
    confirmations: (h: number) => manifest.cutoffHeight - h + 1,
    demo: manifest.origin === "synthetic",
    base: "/s/" + manifest.id,
  };
}
export type Explorer = ReturnType<typeof indexSource>;
export const demoID = "garden-v1";
export const mainID = "mainnet-v1";
