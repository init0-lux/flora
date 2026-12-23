"use client";
import {
  createContext,
  useContext,
  useSyncExternalStore,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import {
  amount,
  fmtDate,
  utcTime,
  quantity,
  type Explorer,
} from "@/lib/snapshot";
import { link } from "@/lib/catalog";
const defaults = {
  compact: false,
  relative: false,
  local: false,
  base: false,
  history: false,
};

export type Panel = "search" | "settings" | "menu" | null;
type Notice = { text: string; undo?: () => void };
function useLocal<T>(key: string, fallback: T) {
  const [value, setValue] = useState(fallback);
  const [available, setAvailable] = useState(true);
  useEffect(() => {
    function read() {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const next = JSON.parse(raw);
          if (
            Array.isArray(fallback)
              ? Array.isArray(next) && next.every((i) => typeof i === "string")
              : next &&
                Object.keys(fallback as object).every(
                  (k) => typeof next[k] === "boolean",
                )
          )
            setValue(next);
        } else setValue(fallback);
      } catch {
        setAvailable(false);
      }
    }
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, [key, fallback]);
  function update(next: T) {
    setValue(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setAvailable(false);
    }
  }
  return [value, update, available] as const;
}
function subscribeConnectivity(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

const empty: string[] = [];
function useSession(db: Explorer) {
  const [prefs, setPrefs, canStore] = useLocal("flora:settings", defaults);
  const [saved, setSaved, canSave] = useLocal(
    "flora:saved:" + db.manifest.id,
    empty,
  );
  const [recent, setRecent, canLog] = useLocal(
    "flora:recent:" + db.manifest.id,
    empty,
  );
  const [panel, open] = useState<Panel>(null);
  const [notice, notify] = useState<Notice>();
  const [query, setQuery] = useState("");
  const [manual, setManual] = useState("");
  // Include the banner before restoring scroll on client-side navigation.
  const offline = useSyncExternalStore(
    subscribeConnectivity,
    () => !navigator.onLine,
    () => false,
  );
  useEffect(() => {
    if (notice) {
      const timeout = setTimeout(
        () => notify(undefined),
        notice.undo ? 6000 : 2000,
      );
      return () => clearTimeout(timeout);
    }
  }, [notice]);
  const href = (path: string) => link(db.manifest.id, path);
  function toggle(id: string) {
    if (saved.includes(id)) {
      setSaved(saved.filter((i) => i !== id));
      notify({ text: "Removed from saved", undo: () => setSaved(saved) });
    } else {
      setSaved([id, ...saved]);
      notify({ text: "Saved on this device" });
    }
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify({ text: "Copied" });
    } catch {
      setManual(value);
    }
  }
  const unit = prefs.base ? "base units" : "FLO";
  const money = (n: bigint | null, exact = false) =>
    n === null ? "Unknown" : amount(n, prefs.base, exact);
  const zone = prefs.relative ? "before cutoff" : prefs.local ? "local" : "UTC";
  function stamp(time: number, short = false) {
    if (prefs.relative) {
      const delta = db.manifest.timeEnd - time;
      if (delta === 0) return "At cutoff";
      const [divisor, suffix] =
        delta >= 86400
          ? ([86400, "d"] as const)
          : delta >= 3600
            ? ([3600, "h"] as const)
            : delta >= 60
              ? ([60, "m"] as const)
              : ([1, "s"] as const);
      return Math.floor(delta / divisor) + suffix + " before cutoff";
    }
    return (
      fmtDate(time, {
        timeZone: prefs.local ? undefined : "UTC",
        year: short ? undefined : "numeric",
      }) +
      " · " +
      (prefs.local
        ? new Date(time * 1000).toLocaleTimeString("en-GB")
        : utcTime(time)
      ).slice(0, short ? 5 : 8)
    );
  }
  const range =
    quantity(db.manifest.firstHeight) +
    "–" +
    quantity(db.manifest.cutoffHeight);
  return {
    db,
    prefs,
    setPrefs,
    defaults,
    saved,
    setSaved,
    recent,
    setRecent,
    canStore: canStore && canSave && canLog,
    panel,
    open,
    notice,
    notify,
    query,
    setQuery,
    manual,
    setManual,
    offline,
    href,
    toggle,
    copy,
    unit,
    money,
    zone,
    stamp,
    range,
  };
}
const Context = createContext<ReturnType<typeof useSession> | null>(null);
export function Session({
  db,
  children,
}: {
  db: Explorer;
  children: ReactNode;
}) {
  const session = useSession(db);
  return (
    <Context.Provider value={session}>
      <div className={session.prefs.compact ? "site compact" : "site"}>
        {children}
      </div>
    </Context.Provider>
  );
}
export function useExplorer() {
  const v = useContext(Context);
  if (!v) throw Error("Missing session");
  return v;
}
function subscribe(fn: () => void) {
  window.addEventListener("popstate", fn);
  window.addEventListener("flora-query", fn);
  return () => {
    window.removeEventListener("popstate", fn);
    window.removeEventListener("flora-query", fn);
  };
}
export function useParams() {
  return new URLSearchParams(
    useSyncExternalStore(
      subscribe,
      () => location.search,
      () => "",
    ),
  );
}
export function changeQuery(values: Record<string, string>, clear = false) {
  const q = new URLSearchParams(clear ? "" : location.search);
  for (const [key, v] of Object.entries(values))
    if (v) q.set(key, v);
    else q.delete(key);
  history.pushState(null, "", location.pathname + (q.size ? "?" + q : ""));
  window.dispatchEvent(new Event("flora-query"));
}
