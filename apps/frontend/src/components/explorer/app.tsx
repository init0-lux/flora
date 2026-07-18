"use client";
import { lookup, sections } from "@/lib/catalog";
import { Session } from "./context";
import { Shell } from "./shell";
import { Home } from "./home";
import { Network } from "./activity";
export function ExplorerApp({
  edition,
  route = [],
}: {
  edition: string;
  route?: string[];
}) {
  const db = lookup(edition),
    [section = ""] = route;
  return (
    <Session db={db} key={edition}>
      <Shell section={section}>
        {!section ? (
          <Home />
        ) : (
          <div className="wrap page">
            {section === "network" ? <Network /> : <h1>{sections[section]}</h1>}
          </div>
        )}
      </Shell>
    </Session>
  );
}
