import { useState } from "react";
import Link from "next/link";
import { useExplorer } from "./context";
import { Dialog } from "./shell";
import { Examples } from "./search";
import { quantity } from "@/lib/snapshot";

export function Saved() {
  const {
    db,
    prefs,
    setPrefs,
    href,
    saved,
    recent,
    setSaved,
    setRecent,
    toggle,
    copy,
  } = useExplorer();
  const [filter, setFilter] = useState("");
  const [confirm, setConfirm] = useState("");
  function list(name: string, items: string[]) {
    const visible = items.filter((k) => k.startsWith(filter));
    return (
      <section className="section">
        <div className="sectionTitle">
          <h2>
            {name} · {visible.length}
          </h2>
          {items.length > 0 && (
            <button className="button" onClick={() => setConfirm(name)}>
              Clear {name.toLowerCase()}
            </button>
          )}
        </div>
        {!items.length ? (
          <>
            <p>Nothing here yet. Try an example.</p>
            <Examples />
          </>
        ) : !visible.length ? (
          <p>
            No matching records.{" "}
            <button className="button" onClick={() => setFilter("")}>
              Show all
            </button>
          </p>
        ) : (
          visible.map((k) => {
            const [type, id] = k.split("/");
            const block = type === "block" && db.byHash.get(id);
            const label = block
              ? "Block " + quantity(block.height)
              : type === "address" && db.accounts.has(id)
                ? "Address"
                : type === "tx" && db.transactions.has(id)
                  ? "Transaction"
                  : "Unavailable";
            return (
              <div className="entry" key={k}>
                {label === "Unavailable" ? (
                  <span>
                    Unavailable · <code>{id}</code>
                  </span>
                ) : (
                  <Link href={href(k)} prefetch={false}>
                    {label}
                    <br />
                    <code>{id}</code>
                  </Link>
                )}
                <button className="button" onClick={() => copy(id)}>
                  Copy
                </button>
                <button
                  className="button"
                  onClick={() =>
                    name === "Saved"
                      ? toggle(k)
                      : setRecent(recent.filter((i) => i !== k))
                  }
                >
                  Remove
                </button>
              </div>
            );
          })
        )}
      </section>
    );
  }
  return (
    <>
      <div className="sectionTitle">
        <h1>Saved and recent</h1>
        <select
          aria-label="Record type"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">All records</option>
          <option value="block/">Blocks</option>
          <option value="tx/">Transactions</option>
          <option value="address/">Addresses</option>
        </select>
      </div>
      <p>These records stay on this device and belong to {db.manifest.id}.</p>
      {list("Saved", saved)}
      <label className="pair">
        <input
          type="checkbox"
          checked={prefs.history}
          onChange={() => setPrefs({ ...prefs, history: !prefs.history })}
        />
        Remember my last 20 records
      </label>
      {(prefs.history || recent.length > 0) && list("Recent", recent)}
      {confirm && (
        <Dialog
          title={"Clear " + confirm.toLowerCase() + " records?"}
          close={() => setConfirm("")}
        >
          <p>
            This removes all {confirm.toLowerCase()} records for this snapshot
            from this device.
          </p>
          <div className="pair">
            <button className="button" onClick={() => setConfirm("")}>
              Cancel
            </button>
            <button
              className="button"
              onClick={() => {
                if (confirm === "Saved") setSaved([]);
                else setRecent([]);
                setConfirm("");
              }}
            >
              Clear all
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
