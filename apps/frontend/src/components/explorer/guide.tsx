"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowDownToLine, ArrowRight, Copy, ExternalLink } from "lucide-react";
import { ids, link, repo } from "@/lib/catalog";
import { fmtDate, quantity, utcTime, type Explorer } from "@/lib/snapshot";
import { traceAccount, traceIDs } from "@/lib/garden";
import { changeQuery, useExplorer, useParams } from "./context";
import styles from "./guide.module.css";

const docs = repo + "/blob/main/docs/";
const deployGuide = docs + "DEPLOYMENT.md";
const releaseGuide = docs + "prd/release.md";
const provenance = repo + "/blob/main/apps/frontend/snapshot/README.md";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const dockerCommand = "docker compose -f docker-compose.demo.yml up --build";

function packageURL(edition: string, file: string) {
  return basePath + "/snapshots/" + edition + "/" + file;
}

function headingTime(time: number) {
  return fmtDate(time) + " · " + utcTime(time) + " UTC";
}

function SectionLinks({
  entries,
}: {
  entries: Array<{ label: string; path: string }>;
}) {
  const { href } = useExplorer();
  return (
    <ul className={styles.links}>
      {entries.map(({ label, path }) => (
        <li key={label}>
          <Link href={href(path)} prefetch={false}>
            {label}
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function exampleLinks({ manifest, demo, transactions }: Explorer) {
  const {
    message,
    spend,
    busyBlock,
    coinbase,
    activeAddress,
    zeroBalance,
    boundary,
  } = manifest.examples;
  const examples = [];
  if (message)
    examples.push({ label: "Read a FLO message", path: "/tx/" + message });
  if (spend) {
    const transaction = transactions.get(spend);
    const output = transaction?.credits.find((credit) => credit.spentBy);
    const input = transaction?.debits.findIndex(
      (debit) => debit && !debit.external,
    );
    const anchor = output
      ? "#output-" + output.index
      : input != null && input >= 0
        ? "#input-" + input
        : "";
    examples.push({
      label: "Follow a spent output",
      path: "/tx/" + spend + anchor,
    });
  }
  if (busyBlock != null)
    examples.push({
      label: "Browse the busiest block",
      path: "/block/" + busyBlock,
    });
  if (coinbase != null)
    examples.push({
      label: "Inspect a coinbase-only block",
      path: "/block/" + coinbase,
    });
  if (activeAddress)
    examples.push({
      label: "Explore address activity",
      path: "/address/" + activeAddress,
    });
  if (zeroBalance)
    examples.push({
      label: "Inspect a zero balance",
      path: "/address/" + zeroBalance + "?tab=analytics",
    });
  if (boundary != null)
    examples.push({
      label: "Explore the coverage boundary",
      path: "/block/" + boundary,
    });
  if (demo) {
    examples.push({
      label: "Follow a FloCard revision",
      path: "/tx/" + traceIDs[0] + "?tab=trace",
    });
    examples.push({
      label: "Browse a FloCard account",
      path: "/address/" + traceAccount + "?tab=trace",
    });
  }
  return examples;
}

export function Dataset() {
  const { db, href, copy, range } = useExplorer();
  const { manifest, demo } = db;
  const { cutoffHash, id, source } = manifest;
  const reviewed = db.txs.filter((t) => t.data.state === "reviewed").length;
  const withheld = db.txs.filter((t) => t.data.state === "withheld").length;
  const unknown = db.txs.filter((t) => t.data.state === "unknown").length;
  const otherEditions = ids.filter((edition) => edition !== id);
  const completeBalances = [...db.accounts.values()].filter(
    (a) => a.completeSet,
  ).length;

  return (
    <div className={styles.guide}>
      <header className={styles.intro}>
        <p className="eyebrow">
          {demo ? "Synthetic demo" : "FLO mainnet snapshot"}
        </p>
        <h1>Dataset details</h1>
        <p>
          This frozen edition covers blocks {range} and the transactions
          confirmed in them. Transactions, spent outputs and confirmations are
          shown as of the last included block.
        </p>
      </header>

      <dl className={"stats " + styles.tally}>
        {[
          ["Blocks", db.blocks.length],
          ["Transactions", db.txs.length],
          ["Transfers", db.transfers.length],
          ["Reviewed messages", reviewed],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{quantity(Number(value))}</dd>
          </div>
        ))}
      </dl>

      <section className="section">
        <h2>Edition and coverage</h2>
        <dl className={styles.facts}>
          <div>
            <dt>Edition</dt>
            <dd className="mono">{id}</dd>
          </div>
          <div>
            <dt>Network</dt>
            <dd>{demo ? manifest.network : "FLO mainnet"}</dd>
          </div>
          <div>
            <dt>Height range</dt>
            <dd>{range}</dd>
          </div>
          <div>
            <dt>First observed timestamp</dt>
            <dd>{headingTime(manifest.timeStart)}</dd>
          </div>
          <div>
            <dt>Last observed timestamp</dt>
            <dd>{headingTime(manifest.timeEnd)}</dd>
          </div>
          <div>
            <dt>Cutoff hash</dt>
            <dd className={styles.hash}>
              <Link
                className="mono"
                href={href("/block/" + cutoffHash)}
                prefetch={false}
              >
                {cutoffHash}
              </Link>
              <button
                type="button"
                className="button"
                onClick={() => void copy(cutoffHash)}
                aria-label="Copy cutoff hash"
              >
                <Copy size={15} />
              </button>
            </dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd>{source}</dd>
          </div>
        </dl>
        <SectionLinks
          entries={[
            {
              label: "Open first block",
              path: "/block/" + manifest.firstHeight,
            },
            { label: "Open cutoff block", path: "/block/" + cutoffHash },
          ]}
        />
      </section>

      <section className="section">
        <h2>How to read the coverage</h2>
        <div className={styles.notes}>
          <div>
            <h3>Included records</h3>
            <p>
              Every block in the height range is included. The cutoff block has
              one confirmation. A block one height earlier adds one
              confirmation.
            </p>
          </div>
          <div>
            <h3>Earlier activity and balances</h3>
            <p>
              Some inputs spend outputs created before the first block. Address
              history starts at the snapshot boundary.{" "}
              {completeBalances
                ? quantity(completeBalances) +
                  " addresses have complete balances and reconciled unspent outputs."
                : "Opening balances are unavailable, so addresses show activity and amounts received or spent during the interval."}
            </p>
          </div>
          <div>
            <h3>FLO data review</h3>
            <p>
              {quantity(reviewed)} reviewed{" "}
              {reviewed === 1 ? "message is" : "messages are"} readable.
              Withheld messages · {quantity(withheld)}. Unknown message status ·{" "}
              {quantity(unknown)}.{" "}
              {demo
                ? "The fixture includes synthetic Trace examples."
                : "The synthetic edition contains the Trace examples."}
            </p>
          </div>
          <div>
            <h3>Source and redistribution</h3>
            <p>
              {demo
                ? "The fixture is generated in this repository from synthetic records."
                : "The edition derives from FloCard Blockbook v2. See the source notes for acquisition and payload exclusions."}
            </p>
            {!demo && (
              <a href={provenance}>
                Read source notes <ExternalLink size={13} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Explore this edition</h2>
        <SectionLinks entries={exampleLinks(db)} />
      </section>

      <section className="section">
        <h2>Files and support</h2>
        <div className={styles.actions}>
          <a className="button" href={packageURL(id, "manifest.json")} download>
            <ArrowDownToLine size={16} aria-hidden="true" /> Download manifest
          </a>
          <a
            className="button"
            href={packageURL(id, "integrity.json")}
            download
          >
            Integrity inventory
          </a>
          <a className="button" href={deployGuide}>
            Deployment guide
          </a>
          <a className="button" href={repo + "/issues"}>
            Report a dataset issue
          </a>
        </div>
        {otherEditions.length > 0 && (
          <>
            <h3 className={styles.editions}>Other editions</h3>
            {otherEditions.map((edition) => (
              <Link
                key={edition}
                className="button"
                href={link(edition)}
                prefetch={false}
              >
                {edition === "garden-v1"
                  ? "Open synthetic demo"
                  : "Open FLO mainnet"}{" "}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            ))}
          </>
        )}
      </section>
    </div>
  );
}

const kinds = ["tx", "block", "address"] as const;
type Kind = (typeof kinds)[number];
const labels: Record<Kind, string> = {
  tx: "Transaction",
  block: "Block",
  address: "Address",
};
const hints: Record<Kind, string> = {
  tx: "Enter a 64-character hexadecimal transaction ID.",
  block: "Enter a block height or a 64-character hexadecimal block hash.",
  address: "Enter a base58 address with its original letter case.",
};
const signatures: Record<Kind, RegExp> = {
  tx: /^[\da-f]{64}$/i,
  block: /^(?:[\da-f]{64}|\d{1,10})$/i,
  address: /^[1-9A-HJ-NP-Za-km-z]{26,35}$/,
};

function resolve(db: Explorer, kind: Kind, id: string) {
  if (kind === "block") {
    const block =
      id.length === 64
        ? db.byHash.get(id.toLowerCase())
        : db.byHeight.get(Number(id));
    if (block) return { path: "/block/" + block.hash, body: block };
  }
  if (kind === "tx") {
    const tx = db.transactions.get(id.toLowerCase());
    if (tx) {
      const {
        txid,
        hash,
        height,
        position,
        version,
        locktime,
        size,
        vsize,
        inputs,
        outputs,
        data,
        fee,
      } = tx;
      return {
        path: "/tx/" + txid,
        body: {
          txid,
          hash,
          height,
          position,
          version,
          locktime,
          size,
          vsize,
          inputs,
          outputs,
          data,
          fee: fee?.toString() ?? null,
        },
      };
    }
  }
  if (kind === "address") {
    const account = db.accounts.get(id);
    if (account)
      return {
        path: "/address/" + id,
        body: {
          address: id,
          cutoffHeight: db.manifest.cutoffHeight,
          transactionsInSnapshot: account.history.length,
          received: account.received.toString(),
          spent: account.spent.toString(),
          opening: account.opening?.toString() ?? null,
          balance: account.balance?.toString() ?? null,
          completeUnspentSet: account.completeSet,
        },
      };
  }
  return null;
}

function CodePanel({ children, label }: { children: string; label: string }) {
  const { copy } = useExplorer();
  return (
    <div className={styles.codePanel}>
      <div className={styles.codeHeading}>
        <span>{label}</span>
        <button
          type="button"
          className="button"
          onClick={() => void copy(children)}
        >
          <Copy size={15} aria-hidden="true" /> Copy
        </button>
      </div>
      <pre className="mono" tabIndex={0}>
        <code>{children}</code>
      </pre>
    </div>
  );
}

function Inspector({ kind, id }: { kind: Kind; id: string }) {
  const { db, href, range } = useExplorer();
  const [kindInput, setKindInput] = useState(kind);
  const [idInput, setIdInput] = useState(id);
  const invalid = Boolean(id) && !signatures[kind].test(id);
  const result = id && !invalid ? resolve(db, kind, id) : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    changeQuery({ type: kindInput, id: idInput.trim() });
  }

  return (
    <>
      <form className={styles.inspector} onSubmit={submit}>
        <label>
          Record type
          <select
            value={kindInput}
            onChange={(event) => setKindInput(event.target.value as Kind)}
          >
            {kinds.map((option) => (
              <option value={option} key={option}>
                {labels[option]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Record ID
          <input
            value={idInput}
            onChange={(event) => setIdInput(event.target.value)}
            maxLength={128}
            required
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        <button className="button" type="submit">
          Inspect
        </button>
      </form>
      {invalid && <p role="status">{hints[kind]}</p>}
      {id && !invalid && !result && (
        <p role="status">
          This {labels[kind].toLowerCase()} is outside the included records in
          blocks {range}.
        </p>
      )}
      {result && (
        <>
          <CodePanel label={labels[kind] + " · " + db.manifest.id}>
            {JSON.stringify(result.body, null, 2)}
          </CodePanel>
          <Link
            className={styles.recordLink}
            href={href(result.path)}
            prefetch={false}
          >
            Open {labels[kind].toLowerCase()}{" "}
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </>
      )}
    </>
  );
}

export function Developers() {
  const { db } = useExplorer();
  const params = useParams();
  const kind = kinds.find((option) => option === params.get("type")) ?? "tx";
  const exampleID = {
    tx: db.manifest.examples.message ?? db.txs[0]?.txid,
    block: db.manifest.cutoffHash,
    address:
      db.manifest.examples.activeAddress ?? db.accounts.keys().next().value,
  };
  const id = params.get("id") ?? exampleID[kind] ?? "";
  const snippet =
    "curl http://localhost:3099/api/v1/block-height/" +
    db.manifest.cutoffHeight;

  return (
    <div className={styles.guide}>
      <header className={styles.intro}>
        <p className="eyebrow">Build and inspect</p>
        <h1>Developers</h1>
        <p>
          Run the bundled explorer, inspect a record in this edition, or read
          the live service deployment requirements.
        </p>
      </header>

      <section className={"section " + styles.notes}>
        <div>
          <h2>Run the demo</h2>
          <p>
            Install Docker with Compose and run this command at the repository
            root. Open the demo and verify an example transaction loads.
          </p>
          <CodePanel label="Terminal">{dockerCommand}</CodePanel>
          <a className={styles.recordLink} href="http://localhost:8080">
            Open the local demo <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
        <div>
          <h2>Connect a FLO node</h2>
          <p>
            A live installation uses a FLO node, indexer and API. The existing
            service stack has outstanding deployment and compatibility checks.
            The static host serves files from a frozen edition.
          </p>
          <a className={styles.recordLink} href={deployGuide}>
            Read deployment instructions{" "}
            <ExternalLink size={14} aria-hidden="true" />
          </a>
          <a className={styles.recordLink} href={releaseGuide}>
            Read the live compatibility table{" "}
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="section">
        <h2>Inspect example</h2>
        <p>
          Read one record at a time from{" "}
          <span className="mono">{db.manifest.id}</span>. Amounts are decimal
          strings in base units. Unknown balances and fees are returned as null.
        </p>
        <SectionLinks
          entries={kinds.flatMap((option) =>
            exampleID[option]
              ? [
                  {
                    label: labels[option] + " example",
                    path:
                      "/developers?type=" +
                      option +
                      "&id=" +
                      encodeURIComponent(exampleID[option]!),
                  },
                ]
              : [],
          )}
        />
        <Inspector key={kind + ":" + id} kind={kind} id={id} />
      </section>

      <section className="section">
        <h2>Formats and source</h2>
        <p>
          Lookups accept transactions by ID, blocks by height or hash, and
          addresses in their original case. The inspector reports invalid IDs
          and records outside the edition. The static host publishes the
          manifest and schema as downloadable files.
        </p>
        <div className={styles.actions}>
          <a
            className="button"
            href={packageURL(db.manifest.id, "manifest.schema.json")}
            download
          >
            Manifest schema v1
          </a>
          <a
            className="button"
            href={packageURL(db.manifest.id, "manifest.json")}
            download
          >
            Release manifest
          </a>
          <a className="button" href={repo}>
            Source repository
          </a>
        </div>
        <details className={styles.liveExample}>
          <summary>HTTP example for a live installation</summary>
          <p>
            Substitute the gateway origin configured for your live service.
            Block height must be a nonnegative integer.
          </p>
          <CodePanel label="Live API request example">{snippet}</CodePanel>
        </details>
      </section>
    </div>
  );
}
