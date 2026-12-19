import { useState, type ReactNode } from "react";
import { Copy, Check } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { amount, quantity, shorten } from "../../src/lib/snapshot";
import { Fingerprint } from "../../src/components/botanical";

export type Status = {
  network: string;
  hash: string;
  state: string;
  nodeHeight: number;
  headers: number;
  nodeHash: string;
  observed: string;
  startHeight: number;
  height: number;
};
type Block = {
  height: number;
  hash: string;
  time: number;
  txCount: number;
  size: number;
  difficulty: number;
};
type Entry = {
  txid: string;
  time: number;
  height: number;
  total: string;
  net?: string;
  hasData: boolean;
  floData?: string;
  position: number;
};
type Page<T> = {
  items: T[];
  total?: number;
  page: number;
  tip: string;
  hasNext: boolean;
};
type BlockDetail = Block &
  Page<Entry> & {
    nextBlockHash: string;
    previousBlockHash: string;
    merkleRoot: string;
    confirmations: number;
    nonce: number;
    bits: string;
    version: number;
    chainwork: string;
  };
type History = Page<Entry> & {
  balance: string | null;
  net: string;
  received: string;
  spent: string;
};
type Unspent = {
  txid: string;
  vout: number;
  units: string;
  confirmations: number;
};
type Pending = { txid: string; size: number; time: number; fee: number | null };
type Tx = {
  txid: string;
  size: number;
  time: number;
  height: number;
  position: number;
  confirmations: number;
  blockhash: string;
  total: string;
  fee: string | null;
  floData: string | null;
  version: number;
  locktime: number;
  vin: {
    coinbase?: string;
    txid: string;
    vout: number;
    units: string;
    addresses: string[];
  }[];
  vout: {
    n: number;
    units: string;
    spendableScript: boolean;
    scriptPubKey: { type: string; addresses: string[]; hex: string };
    spentBy?: { txid: string; input: number };
  }[];
};
type PoolEntry = {
  transaction: { txid: string; floData?: string; size: number };
  time: number;
  fee: number | null;
};
export type Result =
  | Page<Block>
  | Page<Entry>
  | Page<Unspent>
  | Page<Pending>
  | BlockDetail
  | History
  | Tx
  | PoolEntry;
const coins = (value: string) => amount(BigInt(value)) + " FLO";
const date = (time: number) =>
  new Date(time * 1000).toISOString().slice(0, 19).replace("T", " ") + " UTC";
const fee = (value: number | null) =>
  value == null ? "Unknown" : value.toFixed(8) + " FLO";
function Stats({ values }: { values: Record<string, ReactNode> }) {
  return (
    <dl className="stats">
      {Object.entries(values).map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function Identity({ value }: { value: string }) {
  const [state, setState] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("Copied");
    } catch {
      setState("Select the text to copy");
    }
    setTimeout(() => setState(""), 2500);
  }
  return (
    <div className="pair identity">
      {value.length === 64 && <Fingerprint id={value} />}
      <code>{value}</code>
      <button className="icon" aria-label="Copy identifier" onClick={copy}>
        {state === "Copied" ? <Check /> : <Copy />}
      </button>
      <small role="status">{state}</small>
    </div>
  );
}
function TxLink({
  id,
  anchor = "",
  children,
}: {
  id: string;
  anchor?: string;
  children?: ReactNode;
}) {
  return (
    <a className="mono" title={id} href={"/tx/" + id + anchor}>
      {children ?? shorten(id)}
    </a>
  );
}
function Height({ height }: { height: number }) {
  return <a href={"/block/" + height}>#{quantity(height)}</a>;
}
function Owners({ addresses }: { addresses: string[] }) {
  return addresses.length === 1 ? (
    <a className="mono" href={"/address/" + addresses[0]}>
      {addresses[0]}
    </a>
  ) : (
    <code>{addresses.join(" · ") || "No single address"}</code>
  );
}
function Message({ text }: { text: string }) {
  return (
    <pre className="payload" dir="auto">
      {text}
    </pre>
  );
}
function Transaction({ tx }: { tx: Tx }) {
  return (
    <>
      <Identity value={tx.txid} />
      <Stats
        values={{
          Block: (
            <a href={"/block/" + tx.blockhash}>
              #{quantity(tx.height)} · position {tx.position}
            </a>
          ),
          Confirmations: quantity(tx.confirmations),
          "Total outputs": coins(tx.total),
          Fee: tx.fee === null ? "Coinbase" : coins(tx.fee),
          Size: quantity(tx.size) + " B",
        }}
      />
      <p className="muted">
        {date(tx.time)} · Version {tx.version} · Lock time {tx.locktime}
      </p>
      {tx.floData && (
        <section className="section">
          <h2>FLO Data</h2>
          <Message text={tx.floData} />
        </section>
      )}
      <section className="section">
        <h2>Inputs · {quantity(tx.vin.length)}</h2>
        {tx.vin.map((v, n) => (
          <div className="line" key={n} id={"input-" + n}>
            <strong>#{n}</strong>
            {v.coinbase ? (
              <span>Coinbase</span>
            ) : (
              <>
                <div>
                  <Owners addresses={v.addresses} />
                  <br />
                  <TxLink id={v.txid} anchor={"#output-" + v.vout}>
                    From {shorten(v.txid)} · output {v.vout}
                  </TxLink>
                </div>
                <span>{coins(v.units)}</span>
              </>
            )}
          </div>
        ))}
      </section>
      <section className="section">
        <h2>Outputs · {quantity(tx.vout.length)}</h2>
        {tx.vout.map((v) => (
          <div className="line" key={v.n} id={"output-" + v.n}>
            <strong>#{v.n}</strong>
            <div>
              <Owners addresses={v.scriptPubKey.addresses} />
              <br />
              {v.spentBy ? (
                <TxLink
                  id={v.spentBy.txid}
                  anchor={"#input-" + v.spentBy.input}
                >
                  Spent by {shorten(v.spentBy.txid)} · input {v.spentBy.input}
                </TxLink>
              ) : (
                <small>
                  {v.spendableScript ? "Unspent at indexed tip" : "Unspendable"}
                </small>
              )}
              <details>
                <summary>{v.scriptPubKey.type}</summary>
                <code>{v.scriptPubKey.hex}</code>
              </details>
            </div>
            <span>{coins(v.units)}</span>
          </div>
        ))}
      </section>
    </>
  );
}
export function Network({ info: s }: { info: Status }) {
  return (
    <>
      <Stats
        values={{
          Network: s.network,
          Index: s.state,
          From: quantity(s.startHeight),
          Indexed: s.height < 0 ? "Starting" : <Height height={s.height} />,
          Node: s.nodeHash ? quantity(s.nodeHeight) : "Unknown",
          Headers: s.nodeHash ? quantity(s.headers) : "Unknown",
        }}
      />
      <section className="section">
        <h2>Indexed tip</h2>
        {s.hash ? <Identity value={s.hash} /> : <p>No committed blocks.</p>}
      </section>
      <h2>Last node observation</h2>
      {s.nodeHash ? (
        <>
          <Identity value={s.nodeHash} />
          <p>{new Date(s.observed).toUTCString()}</p>
        </>
      ) : (
        <p>Waiting for FLO Core.</p>
      )}
      <p className="muted">
        Current means the indexed block matches this node’s tip and header
        height. An isolated node can still lag the wider network.
      </p>
    </>
  );
}
function BlockHeader({
  block: b,
  start,
}: {
  block: BlockDetail;
  start?: number;
}) {
  return (
    <>
      <Identity value={b.hash} />
      <div className="links">
        {b.previousBlockHash && b.height !== (start ?? 0) && (
          <a href={"/block/" + b.previousBlockHash}>← Previous block</a>
        )}
        <Height height={b.height} />
        {b.nextBlockHash && (
          <a href={"/block/" + b.nextBlockHash}>Next block →</a>
        )}
      </div>
      <Stats
        values={{
          Time: date(b.time),
          Confirmations: quantity(b.confirmations),
          Size: quantity(b.size) + " B",
          Difficulty: b.difficulty,
        }}
      />
      <details>
        <summary>Block header</summary>
        <p>
          Version {b.version} · Nonce {b.nonce} · Bits {b.bits}
        </p>
        <p>
          Merkle root <code>{b.merkleRoot}</code>
        </p>
        <p>
          Chainwork <code>{b.chainwork}</code>
        </p>
      </details>
      <h2 className="section">Transactions · {quantity(b.txCount)}</h2>
    </>
  );
}
function Feed({ items, kind }: { items: Entry[]; kind: string }) {
  return (
    <>
      {items.map((t) => (
        <article key={t.txid}>
          <div className="line">
            <div>
              <TxLink id={t.txid} />
              {t.hasData && <small> · FLO Data</small>}
              <br />
              <small>{date(t.time)}</small>
            </div>
            <div>
              <Height height={t.height} /> ·{" "}
              {t.position === 0 ? "Coinbase" : "position " + t.position}
            </div>
            <span>
              {t.net !== undefined ? "Net " + coins(t.net) : coins(t.total)}
            </span>
          </div>
          {kind === "data" && t.floData && <Message text={t.floData} />}
        </article>
      ))}
    </>
  );
}
function Pager({
  data,
  tab,
  pin,
}: {
  data: Page<unknown>;
  tab: string;
  pin: boolean;
}) {
  const url = (n: number) =>
    "?page=" +
    n +
    (tab ? "&tab=" + tab : "") +
    (pin && n > 1 ? "&tip=" + data.tip : "");
  return (
    <div className="section links">
      {data.page > 1 && (
        <a className="button" href={url(data.page - 1)}>
          ← Previous
        </a>
      )}
      <span>Page {quantity(data.page)}</span>
      {data.hasNext && (
        <a className="button" href={url(data.page + 1)}>
          Next →
        </a>
      )}
    </div>
  );
}
export function Records({
  kind,
  id,
  tab,
  data,
  start,
}: {
  kind: string;
  id?: string;
  tab: string;
  data: Result;
  start?: number;
}) {
  if ("vin" in data) return <Transaction tx={data} />;
  if ("transaction" in data)
    return (
      <>
        <Identity value={data.transaction.txid} />
        <Stats
          values={{
            "Seen by node": date(data.time),
            Fee: fee(data.fee),
            Size: data.transaction.size + " B",
          }}
        />
        {data.transaction.floData && (
          <Message text={data.transaction.floData} />
        )}
        <details>
          <summary>Decoded transaction</summary>
          <pre>{JSON.stringify(data.transaction, null, 2)}</pre>
        </details>
      </>
    );
  const home = !kind;
  return (
    <>
      {home && (
        <div className="sectionTitle">
          <h2>Latest blocks</h2>
          <a href="/block">All blocks →</a>
        </div>
      )}
      {"merkleRoot" in data && <BlockHeader block={data} start={start} />}
      {kind === "address" && id && (
        <>
          <Identity value={id} />
          <details>
            <summary>Address QR code</summary>
            <QRCodeSVG value={id} marginSize={4} title="FLO address" />
          </details>
          {"balance" in data && (
            <Stats
              values={{
                "Indexed balance":
                  data.balance === null ? "Unknown" : coins(data.balance),
                Received: coins(data.received),
                Spent: coins(data.spent),
                Net: coins(data.net),
                Transactions: data.total,
              }}
            />
          )}
          <div className="links section">
            <a
              className="button"
              href="?tab=history"
              aria-current={!tab ? "page" : undefined}
            >
              Activity
            </a>
            <a
              className="button"
              href="?tab=utxo"
              aria-current={tab ? "page" : undefined}
            >
              Unspent outputs
            </a>
          </div>
        </>
      )}
      {kind === "data" && (
        <p className="muted">
          Public messages from transactions. Treat their contents as unverified.
        </p>
      )}
      {kind === "mempool" && (
        <p>
          {data.total} pending on this node. Transactions can be replaced,
          confirmed or dropped.
        </p>
      )}
      {!data.items.length && (
        <p>
          No{" "}
          {tab
            ? "unspent outputs"
            : kind === "mempool"
              ? "pending transactions"
              : "records"}{" "}
          on this page.
        </p>
      )}
      {home || (kind === "block" && !id) ? (
        (data.items as Block[]).map((b) => (
          <div className="line" key={b.hash}>
            <div>
              <Height height={b.height} />
              <br />
              <small>{date(b.time)}</small>
            </div>
            <a className="mono" href={"/block/" + b.hash}>
              {shorten(b.hash)}
            </a>
            <span>
              {quantity(b.txCount)}{" "}
              {b.txCount === 1 ? "transaction" : "transactions"} ·{" "}
              {quantity(b.size)} B
            </span>
          </div>
        ))
      ) : tab ? (
        (data.items as Unspent[]).map((u) => (
          <div className="line" key={u.txid + u.vout}>
            <TxLink id={u.txid} anchor={"#output-" + u.vout}>
              {shorten(u.txid)} · output {u.vout}
            </TxLink>
            <span>{quantity(u.confirmations)} confirmations</span>
            <span>{coins(u.units)}</span>
          </div>
        ))
      ) : kind === "mempool" ? (
        (data.items as Pending[]).map((t) => (
          <div className="line" key={t.txid}>
            <a className="mono" href={"/mempool/" + t.txid}>
              {shorten(t.txid)}
            </a>
            <small>{date(t.time)}</small>
            <span>
              {t.size} B · Fee {fee(t.fee)}
            </span>
          </div>
        ))
      ) : (
        <Feed kind={kind} items={data.items as Entry[]} />
      )}
      {!home && <Pager data={data} tab={tab} pin={kind !== "mempool"} />}
    </>
  );
}
