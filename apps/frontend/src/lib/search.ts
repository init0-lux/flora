import { quantity, shorten, type Explorer } from "./snapshot";
export type Hit = { path: string; label: string; value: string };
export function examples(db: Explorer): Hit[] {
  const { message, spend, busyBlock } = db.manifest.examples;
  const tx = db.transactions.get(spend!)!;
  const spent = tx.credits.find((p) => p.spentBy);
  const source = spent ?? tx.debits.find((p) => p && !p.external)!;
  return [
    {
      path: "/tx/" + message + "#flo-data",
      label: "Read a message",
      value: shorten(message!),
    },
    {
      path: "/tx/" + source.txid + "#output-" + source.index,
      label: "Trace a transfer",
      value: "Output " + source.index,
    },
    {
      path: "/block/" + busyBlock + "#transactions",
      label: "Busy block",
      value: quantity(busyBlock!),
    },
  ];
}
export function resolve(db: Explorer, raw: string, only = false) {
  const value = raw.trim(),
    hex = value.toLowerCase();
  const exact: Hit[] = [],
    suggestions: Hit[] = [];
  const absent = "This record isn’t included in this snapshot.";
  const result = (error = "", text = false) => ({
    error,
    exact,
    suggestions,
    text,
  });
  if (raw.length > 256) return result("Use at most 256 characters.");
  if (!value)
    return result(
      "Enter " +
        (only
          ? "a FLO address."
          : "a block height, hash, transaction ID or FLO address."),
    );
  if (/[\p{Cc}\p{Cf}]/u.test(value) || /^(?:\w+:|www\.|\/\/)/i.test(value))
    return result("Paste an identifier without a URL or control characters.");
  const address = (a: string) => ({
    path: "/address/" + a,
    label: "Address",
    value: a,
  });
  const block = (hash: string) => ({
    path: "/block/" + hash,
    label: "Block " + quantity(db.byHash.get(hash)!.height),
    value: hash,
  });
  const tx = (id: string) => ({
    path: "/tx/" + id,
    label: "Transaction",
    value: id,
  });
  if (db.accounts.has(value)) exact.push(address(value));
  if (!only && /^[0-9a-f]{64}$/.test(hex)) {
    if (db.transactions.has(hex)) exact.push(tx(hex));
    if (db.byHash.has(hex)) exact.push(block(hex));
    return result(exact.length ? "" : absent);
  }
  if (!only && /^\d+$/.test(value)) {
    const n = Number(value);
    if (!Number.isSafeInteger(n)) return result("Height is too large.");
    const b = db.byHeight.get(n);
    if (b)
      exact.push({ path: "/block/" + n, label: "Block", value: String(n) });
    return result(b ? "" : absent);
  }
  if (exact.length) return result();
  if (!only && /^[a-f0-9]{8,63}$/.test(hex)) {
    for (const key of db.byHash.keys())
      if (key.startsWith(hex)) suggestions.push(block(key));
    for (const key of db.transactions.keys())
      if (key.startsWith(hex)) suggestions.push(tx(key));
  }
  if (value.length >= 6)
    for (const key of db.accounts.keys())
      if (key.startsWith(value)) suggestions.push(address(key));
  if (suggestions.length) {
    suggestions.length = Math.min(5, suggestions.length);
    return result("Choose a match or paste the full identifier.");
  }
  if (/^[Ff][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(value))
    return result(absent + " Check address case.");
  if (/^[13mn][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(value))
    return result("Check the network. Use a FLO address from this edition.");
  if (only)
    return result(
      "Enter a complete FLO address. Addresses are case sensitive.",
    );
  if (/^[+-]?\d[\d.e+-]*$/i.test(value))
    return result("Enter a nonnegative whole block height.");
  return result(
    "No matching identifier. Check the spelling, case and spacing.",
    value.length >= 2 && value.length <= 128,
  );
}
const searches = new Map<string, string>();
export const messageSearch = {
  get: (id: string) => searches.get(id) ?? "",
  set: (id: string, text: string) => searches.set(id, text),
};
