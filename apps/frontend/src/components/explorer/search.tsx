"use client";
import { useState, useRef, useId } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, ArrowRight, ArrowUpRight } from "lucide-react";
import { examples, resolve, messageSearch, type Hit } from "@/lib/search";
import { shorten } from "@/lib/snapshot";
import { useExplorer } from "./context";

export function Examples() {
  const { db, href } = useExplorer();
  return (
    <div className="examples">
      {examples(db).map((x) => (
        <Link prefetch={false} key={x.path} href={href(x.path)} title={x.value}>
          {x.label}
          <ArrowUpRight size={15} />
        </Link>
      ))}
    </div>
  );
}
export function SearchField({
  palette = false,
  addressOnly = false,
}: {
  palette?: boolean;
  addressOnly?: boolean;
}) {
  const { db, href, open, query, setQuery, range, recent, prefs } =
    useExplorer();
  const router = useRouter(),
    id = useId();
  const [address, setAddress] = useState("");
  const value = addressOnly ? address : query,
    set = addressOnly ? setAddress : setQuery;
  const [index, select] = useState(-1),
    [submitted, submit] = useState(false),
    [active, focus] = useState(palette);
  const input = useRef<HTMLInputElement>(null);
  const { error, suggestions, exact, text } = resolve(db, value, addressOnly);
  const pages: Hit[] = [
    { label: "Address lookup", value: "Addresses", path: "/address" },
    { label: "Snapshot details", value: db.manifest.id, path: "/snapshot" },
  ];
  const visits = prefs.history
    ? recent.slice(0, 3).map((p) => ({
        label: "Recent " + p.split("/")[0],
        path: "/" + p,
        value: shorten(p.split("/")[1]),
      }))
    : [];
  const rows = value.trim()
    ? [
        ...exact,
        ...suggestions,
        ...(text
          ? [{ path: "/data", label: "Search FLO Data", value: value.trim() }]
          : []),
      ]
    : palette
      ? [...examples(db), ...visits, ...pages]
      : [];
  function go(hit: Hit) {
    if (hit.path === "/data") {
      messageSearch.set(db.manifest.id, value.trim());
      window.dispatchEvent(new Event("flora-message-search"));
    }
    open(null);
    set("");
    focus(false);
    submit(false);
    select(-1);
    const path = href(hit.path);
    router.push(path);
    const target = new URL(
      (process.env.NEXT_PUBLIC_BASE_PATH || "") + path,
      location.origin,
    );
    let frames = 0;
    function focusRecord() {
      const el =
        target.pathname === location.pathname &&
        (target.hash
          ? document.getElementById(target.hash.slice(1))
          : document.querySelector("main h1"));
      if (el instanceof HTMLElement) {
        el.tabIndex = -1;
        el.focus({ preventScroll: true });
      } else if (++frames < 120) requestAnimationFrame(focusRecord);
    }
    requestAnimationFrame(focusRecord);
  }
  const visible = active && (palette || rows.length > 0 || submitted);
  return (
    <form
      className={"finder " + (palette ? "palette" : "")}
      role="search"
      onBlur={(e) => {
        if (!palette && !e.currentTarget.contains(e.relatedTarget))
          focus(false);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        focus(true);
        if (rows[index]) go(rows[index]);
        else if (exact.length === 1) go(exact[0]);
        else submit(true);
      }}
    >
      {palette && (
        <p>
          Blocks {range} · {db.manifest.id}
        </p>
      )}
      <div className="searchBox">
        <Search size={20} />
        <input
          ref={input}
          autoFocus={palette}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-label={addressOnly ? "FLO address" : "Search the blockchain"}
          role="combobox"
          aria-expanded={visible}
          aria-controls={id}
          aria-activedescendant={index >= 0 ? id + index : undefined}
          placeholder={
            addressOnly
              ? "Enter a FLO address"
              : "Block, transaction or address"
          }
          value={value}
          onChange={(e) => {
            set(e.target.value.slice(0, 257));
            select(-1);
            submit(e.target.value.length > 256);
            focus(true);
          }}
          onFocus={() => focus(true)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && !palette) {
              focus(false);
              input.current?.blur();
            }
            if (rows.length && ["ArrowUp", "ArrowDown"].includes(e.key)) {
              e.preventDefault();
              const next =
                index < 0
                  ? e.key === "ArrowUp"
                    ? rows.length - 1
                    : 0
                  : (index + (e.key === "ArrowUp" ? -1 : 1) + rows.length) %
                    rows.length;
              select(next);
              document
                .getElementById(id + next)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        <button aria-label="Submit search" type="submit">
          <ArrowRight size={19} />
        </button>
      </div>
      <div className="suggest" hidden={!visible}>
        {submitted && error && (
          <div role="alert">
            {error}{" "}
            <Link href={href("/snapshot")} prefetch={false}>
              Coverage · {range}
            </Link>
          </div>
        )}
        {submitted && error && !rows.length && (
          <button
            type="button"
            onClick={() =>
              go(
                addressOnly
                  ? {
                      path: "/address/" + [...db.accounts.keys()][0],
                      label: "",
                      value: "",
                    }
                  : examples(db)[0],
              )
            }
          >
            Open an included example <ArrowRight size={16} />
          </button>
        )}
        <div role="listbox" aria-label="Search suggestions" id={id}>
          {rows.map((row, i) => (
            <button
              key={row.label + row.path}
              type="button"
              role="option"
              id={id + i}
              aria-selected={index === i}
              onClick={() => go(row)}
            >
              <span>{row.label}</span>
              <code>
                {suggestions.includes(row) ? (
                  <>
                    <mark>{row.value.slice(0, value.trim().length)}</mark>
                    {row.value.slice(value.trim().length)}
                  </>
                ) : (
                  row.value
                )}
              </code>
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}
