"use client";
import Link from "next/link";
import { repo } from "@/lib/catalog";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="wrap page">
      <p className="eyebrow">Flora · Data unavailable</p>
      <h1>Couldn’t open this record</h1>
      <p>
        Reconnect and retry. If the problem persists, include the code{" "}
        <code>FLORA-READ</code> in your report.
      </p>
      <div className="links">
        <button className="button" onClick={reset}>
          Retry
        </button>
        <button className="button" onClick={() => location.reload()}>
          Reload
        </button>
        <Link href="/">Home</Link>
        <a href={repo + "/issues"}>Report a problem ↗</a>
      </div>
    </main>
  );
}
