"use client";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useTheme } from "next-themes";
import {
  ArrowUpRight,
  CalendarDays,
  Menu,
  Search,
  Settings2,
  Star,
  X,
} from "lucide-react";
import { Rosette } from "../botanical";
import { sections, repo } from "@/lib/catalog";
import { useExplorer } from "./context";
import { SearchField } from "./search";
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement;
    el.showModal();
    el.querySelector<HTMLInputElement>('input[role="combobox"]')?.focus();
    return () => {
      el.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);
  // A table cell's width and text styles should never constrain an open dialog.
  return createPortal(
    <dialog
      ref={ref}
      className="modal"
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="sectionTitle">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}
function Preferences() {
  const { prefs, setPrefs, defaults, stamp, db, money, unit, zone } =
    useExplorer();
  const { theme, setTheme } = useTheme();
  return (
    <>
      <label className="setting">
        Theme
        <select value={theme} onChange={(e) => setTheme(e.target.value)}>
          {["system", "light", "dark"].map((t) => (
            <option key={t} value={t}>
              {t[0].toUpperCase() + t.slice(1)}
            </option>
          ))}
        </select>
      </label>
      {(["base", "relative", "local", "compact", "history"] as const).map(
        (k, i) => (
          <label className="setting" key={k}>
            {
              [
                "Display amounts in base units",
                "Show time relative to snapshot end",
                "Use local time instead of UTC",
                "Compact layout",
                "Remember recent records on this device",
              ][i]
            }
            <input
              type="checkbox"
              disabled={k === "local" && prefs.relative}
              checked={prefs[k]}
              onChange={() => setPrefs({ ...prefs, [k]: !prefs[k] })}
            />
          </label>
        ),
      )}
      <p className="muted">
        {stamp(db.manifest.timeStart)} {prefs.relative ? "" : zone} ·{" "}
        {money(123450000n)} {unit}
      </p>
      <p>
        Press <kbd>/</kbd> or <kbd>Ctrl / ⌘ + K</kbd> to search. Escape closes a
        dialog.
      </p>
      <button
        className="button"
        onClick={() => {
          setPrefs(defaults);
          setTheme("system");
        }}
      >
        Reset preferences
      </button>
    </>
  );
}
export function Shell({
  section,
  children,
}: {
  section: string;
  children: ReactNode;
}) {
  const {
    db,
    href,
    panel,
    open,
    notice,
    notify,
    manual,
    setManual,
    canStore,
    offline,
  } = useExplorer();
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        e.altKey ||
        e.shiftKey ||
        document.querySelector("dialog[open]") ||
        (e.target as Element)?.closest?.(
          "textarea, input, select, [contenteditable]",
        )
      )
        return;
      if (
        (e.key === "/" && !e.ctrlKey && !e.metaKey) ||
        (e.key.toLowerCase() === "k" && e.ctrlKey !== e.metaKey)
      ) {
        e.preventDefault();
        open("search");
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [open]);
  const nav = (key: string) => (
    <Link
      key={key}
      prefetch={false}
      aria-current={section === key ? "page" : undefined}
      href={href(key)}
      onClick={() => open(null)}
    >
      {sections[key] || "Overview"}
    </Link>
  );
  const primary = ["", "block", "tx", "data", "network"];
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="mast">
        <div className="wrap bar">
          <Link className="brand" href={href("")} prefetch={false}>
            <Rosette />
            Flora
          </Link>
          <nav aria-label="Main">{primary.map(nav)}</nav>
          <div className="tools">
            <Link
              className="edition"
              data-demo={db.demo || undefined}
              prefetch={false}
              href={href("/snapshot")}
            >
              <CalendarDays size={14} />
              {db.demo ? (
                "Synthetic demo"
              ) : (
                <>
                  Snapshot<span> · Mainnet</span>
                </>
              )}
            </Link>
            <button
              className="icon"
              aria-label="Search"
              aria-keyshortcuts="/ Control+k Meta+k"
              onClick={() => open("search")}
            >
              <Search />
            </button>
            <Link
              className="icon wide"
              prefetch={false}
              aria-label="Saved and recent"
              href={href("saved")}
            >
              <Star />
            </Link>
            <button
              className="icon wide"
              aria-label="Preferences"
              onClick={() => open("settings")}
            >
              <Settings2 />
            </button>
            <button
              className="icon"
              aria-label="Menu"
              onClick={() => open("menu")}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      {!canStore && (
        <p role="status" className="wrap">
          Storage unavailable. Changes may be lost on reload.
        </p>
      )}
      {offline && (
        <p role="status" className="wrap">
          Offline. Reconnect to open other pages.
        </p>
      )}
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <footer>
        <div className="wrap">
          <div className="links">
            <Link prefetch={false} href={href("/snapshot")}>
              {db.manifest.id}
            </Link>
            <Link prefetch={false} href={href("/address")}>
              Address lookup
            </Link>
            <Link prefetch={false} href={href("/developers")}>
              Developers
            </Link>
            <a href={repo + "/blob/main/docs/DEPLOYMENT.md"}>
              Self-hosting <ArrowUpRight size={14} />
            </a>
            <a
              href={
                (process.env.NEXT_PUBLIC_BASE_PATH || "") +
                "/third-party-notices.txt"
              }
            >
              Notices
            </a>
            <a href={repo}>
              GitHub <ArrowUpRight size={14} />
            </a>
            <a href={repo + "/blob/main/CHANGELOG.md"}>
              Flora v1.0.0 <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      </footer>
      {panel && (
        <Dialog
          key={panel}
          close={() => open(null)}
          title={
            panel === "settings"
              ? "Preferences"
              : panel === "menu"
                ? "Explore Flora"
                : "Search Flora"
          }
        >
          {panel === "search" ? (
            <SearchField palette />
          ) : panel === "settings" ? (
            <Preferences />
          ) : (
            <nav className="menu">
              {[...primary, "address", "saved", "snapshot", "developers"].map(
                nav,
              )}
              <button onClick={() => open("settings")}>Preferences</button>
            </nav>
          )}
        </Dialog>
      )}
      {manual && (
        <Dialog title="Copy manually" close={() => setManual("")}>
          <textarea
            aria-label="Select to copy"
            readOnly
            onFocus={(e) => e.target.select()}
            value={manual}
          />
        </Dialog>
      )}
      <div role="status" className="toast">
        {notice && (
          <div>
            {notice.text}
            {notice.undo && (
              <button
                onClick={() => {
                  notice.undo?.();
                  notify(undefined);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
