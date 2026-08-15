"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Dialog } from "./shell";
import { isoDay } from "@/lib/snapshot";
import { csvCell } from "@/lib/format";
import { useExplorer, useParams } from "./context";
import styles from "./collection.module.css";

const narrow = () => window.matchMedia("(max-width: 600px)").matches;
function listen(fn: () => void) {
  const media = window.matchMedia("(max-width: 600px)");
  media.addEventListener("change", fn);
  return () => media.removeEventListener("change", fn);
}
function FilterPanel({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  const mobile = useSyncExternalStore(listen, narrow, () => false);
  return mobile ? (
    <Dialog title="Filters" close={close}>
      {children}
    </Dialog>
  ) : (
    children
  );
}
export type Filter<T> = {
  key: string;
  label: string;
  type: "text" | "date" | "number" | "select";
  options?: { value: string; label: string }[];
  test: (row: T, value: string) => boolean;
  validate?: (value: string) => string | undefined;
};

type CollectionProps<T> = {
  rows: T[];
  name: string;
  filters: Filter<T>[];
  sorts: { key: string; label: string; compare: (a: T, b: T) => number }[];
  defaultOrder?: "asc" | "desc";
  csv: (item: T) => Record<string, string | number>;
  before?: (allMatches: T[], page: T[]) => ReactNode;
  children: (page: T[]) => ReactNode;
  initialLimit?: number;
};

const sizes = [25, 50, 100];
const maximumExport = 10000;

function calendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)
    return undefined;
  return date.getTime() / 1000;
}

export function rangeFilters<
  T extends { height: number; time: number },
>(): Filter<T>[] {
  const date = (value: string) => {
    if (calendarDay(value) === undefined) return "Enter a calendar date.";
  };
  const height = (value: string) => {
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))
      return "Enter a whole nonnegative height.";
  };

  const bounds: Filter<T>[] = (["fromTime", "toTime"] as const).map((key) => ({
    key,
    label: key === "fromTime" ? "Start (UTC seconds)" : "End (UTC seconds)",
    type: "number",
    validate: (v) =>
      !/^\d{1,10}$/.test(v) ? "Enter a Unix timestamp in seconds." : undefined,
    test: (row, v) =>
      key === "fromTime" ? row.time >= Number(v) : row.time <= Number(v),
  }));
  return [
    ...bounds,
    {
      key: "from",
      label: "From date (UTC)",
      type: "date",
      validate: date,
      test: (row, value) => row.time >= calendarDay(value)!,
    },
    {
      key: "to",
      label: "Through date (UTC)",
      type: "date",
      validate: date,
      test: (row, value) => row.time < calendarDay(value)! + 86400,
    },
    {
      key: "minHeight",
      label: "Minimum height",
      type: "number",
      validate: height,
      test: (row, value) => row.height >= Number(value),
    },
    {
      key: "maxHeight",
      label: "Maximum height",
      type: "number",
      validate: height,
      test: (row, value) => row.height <= Number(value),
    },
  ];
}

function positiveInteger(value: string | null) {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

export function Collection<T>({
  rows,
  name,
  filters: suppliedFilters,
  sorts,
  defaultOrder = "desc",
  csv,
  before,
  children,
  initialLimit = 25,
}: CollectionProps<T>) {
  const { db } = useExplorer();
  const params = useParams();
  const [adjusted, setAdjusted] = useState("");
  const filters = suppliedFilters.filter(
    (f) => !["fromTime", "toTime"].includes(f.key) || params.has(f.key),
  );
  const query = params.toString();
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const [jump, setJump] = useState<string | null>(null);
  const countRef = useRef<HTMLParagraphElement>(null);
  const [exportState, setExportState] = useState("");
  const exportMenu = useRef<HTMLDetailsElement>(null);
  const exportTask = useRef<AbortController | null>(null);

  useEffect(() => {
    const read = () => {
      setDraft(null);
      setJump(null);
    };
    function closeExport(event: PointerEvent) {
      const menu = exportMenu.current;
      if (
        menu?.open &&
        event.target instanceof Node &&
        !menu.contains(event.target)
      )
        menu.open = false;
    }
    document.addEventListener("pointerdown", closeExport);
    window.addEventListener("popstate", read);
    window.addEventListener("flora-query", read);
    return () => {
      document.removeEventListener("pointerdown", closeExport);
      window.removeEventListener("popstate", read);
      window.removeEventListener("flora-query", read);
      exportTask.current?.abort();
    };
  }, []);

  const defaultLimit = sizes.includes(initialLimit) ? initialLimit : 25;
  const selectedLimit = positiveInteger(params.get("limit"));
  const limit =
    selectedLimit && sizes.includes(selectedLimit)
      ? selectedLimit
      : defaultLimit;
  const selectedSort =
    sorts.find((sort) => sort.key === params.get("sort")) ?? sorts[0];
  const direction = params.get("order");
  const order =
    direction === "asc" || direction === "desc" ? direction : defaultOrder;
  const values = Object.fromEntries(
    filters.map(({ key }) => [key, params.get(key) ?? ""]),
  );

  function validation(active: Record<string, string>) {
    for (const { key, label, validate, options } of filters) {
      const value = active[key];
      if (value && options && !options.some((option) => option.value === value))
        return `${label}: choose an available option.`;
      const error = value ? validate?.(value) : undefined;
      if (error) return `${label}: ${error}`;
    }
    if (
      active.fromTime &&
      active.toTime &&
      Number(active.fromTime) > Number(active.toTime)
    )
      return "The start time must precede or match the end time.";
    if (active.from && active.to && active.from > active.to)
      return "The start date must precede or match the end date.";
    if (
      active.minHeight &&
      active.maxHeight &&
      Number(active.minHeight) > Number(active.maxHeight)
    ) {
      return "The minimum height must be at or below the maximum height.";
    }
  }

  const error = validation(values);
  const matches = error
    ? []
    : rows.filter((row) =>
        filters.every(
          (filter) =>
            !values[filter.key] || filter.test(row, values[filter.key]),
        ),
      );
  if (selectedSort) {
    const multiplier = order === "asc" ? 1 : -1;
    matches.sort(
      (left, right) => multiplier * selectedSort.compare(left, right),
    );
  }

  const pageCount = Math.ceil(matches.length / limit);
  const requestedPage = positiveInteger(params.get("page")) ?? 1;
  const page = Math.max(1, Math.min(requestedPage, pageCount));
  const start = (page - 1) * limit;
  const shown = matches.slice(start, start + limit);

  const canonical = new URLSearchParams(params);
  function setParam(target: URLSearchParams, key: string, value: string) {
    if (value) target.set(key, value);
    else target.delete(key);
  }
  if (!error) setParam(canonical, "page", page === 1 ? "" : String(page));
  setParam(canonical, "limit", limit === defaultLimit ? "" : String(limit));
  setParam(
    canonical,
    "sort",
    selectedSort && selectedSort !== sorts[0] ? selectedSort.key : "",
  );
  setParam(canonical, "order", order === defaultOrder ? "" : order);
  const canonicalQuery = canonical.toString();

  useEffect(() => {
    if (new URLSearchParams(window.location.search).toString() !== query)
      return;
    const url = new URL(window.location.href);
    if (url.searchParams.toString() === canonicalQuery) return;
    const invalidPage =
      url.searchParams.has("page") &&
      String(page) !== url.searchParams.get("page");
    if (invalidPage && !error)
      window.requestAnimationFrame(() =>
        setAdjusted("Page adjusted to the available results."),
      );
    url.search = canonicalQuery;
    window.history.replaceState(null, "", url);
    window.dispatchEvent(new Event("flora-query"));
  }, [canonicalQuery, query, page, error]);

  function navigate(changes: Record<string, string>) {
    const url = new URL(window.location.href);
    setAdjusted("");
    for (const [key, value] of Object.entries(changes))
      setParam(url.searchParams, key, value);
    if (url.href !== window.location.href)
      window.history.pushState(null, "", url);
    window.dispatchEvent(new Event("flora-query"));
    setJump(null);
  }

  function changePage(value: number) {
    const next = Math.min(Math.max(value, 1), pageCount);
    if (next < 1 || next === page) {
      setJump(null);
      return;
    }
    navigate({ page: next === 1 ? "" : String(next) });
    showResults();
  }

  function showResults() {
    window.requestAnimationFrame(() => {
      countRef.current?.focus({ preventScroll: true });
      countRef.current?.scrollIntoView({ block: "start" });
    });
  }

  function resetFilters() {
    navigate({
      ...Object.fromEntries(filters.map(({ key }) => [key, ""])),
      page: "",
    });
    setDraft(null);
  }

  async function download(records: T[]) {
    if (!records.length || records.length > maximumExport || exportTask.current)
      return;
    const task = new AbortController();
    exportTask.current = task;
    try {
      setExportState(`Preparing ${records.length} rows…`);
      const fields = Object.keys(csv(records[0])).filter(
        (field) => field !== "dataset_id",
      );
      const lines = [[...fields, "dataset_id"].map(csvCell).join(",")];
      for (let offset = 0; offset < records.length; offset += 250) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        if (task.signal.aborted) return;
        for (const record of records.slice(offset, offset + 250)) {
          const data = csv(record);
          lines.push(
            [...fields.map((field) => data[field] ?? ""), db.manifest.id]
              .map(csvCell)
              .join(","),
          );
        }
        setExportState(
          `Prepared ${lines.length - 1} of ${records.length} rows…`,
        );
      }
      const url = URL.createObjectURL(
        new Blob([lines.join("\r\n") + "\r\n"], {
          type: "text/csv;charset=utf-8",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${db.manifest.id}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportState(`Exported ${records.length} rows.`);
    } catch {
      setExportState("Export failed. Choose a scope to retry.");
    } finally {
      exportTask.current = null;
    }
  }

  const active = filters.filter(({ key }) => values[key]);
  const clipped =
    !error &&
    ((values.from && values.from < isoDay(db.manifest.timeStart)) ||
      (values.to && values.to > isoDay(db.manifest.timeEnd)) ||
      (values.minHeight &&
        Number(values.minHeight) < db.manifest.firstHeight) ||
      (values.maxHeight &&
        Number(values.maxHeight) > db.manifest.cutoffHeight));
  const draftError = draft ? validation(draft) : undefined;
  const exportBusy =
    exportState.startsWith("Preparing") || exportState.startsWith("Prepared");

  return (
    <div className={styles.collection}>
      <div className={styles.toolbar}>
        {filters.length > 0 && (
          <button
            type="button"
            aria-expanded={draft !== null}
            onClick={() => setDraft(draft ? null : values)}
          >
            Filters
          </button>
        )}
        {sorts.length > 0 && (
          <>
            <label>
              Sort by
              <select
                value={selectedSort?.key}
                onChange={(event) =>
                  navigate({
                    sort:
                      event.target.value === sorts[0].key
                        ? ""
                        : event.target.value,
                    page: "",
                  })
                }
              >
                {sorts.map((sort) => (
                  <option key={sort.key} value={sort.key}>
                    {sort.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Direction
              <select
                value={order}
                onChange={(event) =>
                  navigate({
                    order:
                      event.target.value === defaultOrder
                        ? ""
                        : event.target.value,
                    page: "",
                  })
                }
              >
                <option value="desc">Descending</option>
                <option value="asc">Ascending</option>
              </select>
            </label>
          </>
        )}
        <details
          className={styles.export}
          ref={exportMenu}
          onKeyDown={(event) => {
            if (event.key === "Escape" && event.currentTarget.open) {
              event.currentTarget.open = false;
              event.currentTarget.querySelector("summary")?.focus();
            }
          }}
        >
          <summary>Export CSV</summary>
          <div className={styles.exportPanel}>
            <button
              disabled={
                exportBusy || !matches.length || matches.length > maximumExport
              }
              type="button"
              onClick={() => void download(matches)}
            >
              Filtered results ({matches.length})
            </button>
            <button
              disabled={exportBusy || !shown.length}
              type="button"
              onClick={() => void download(shown)}
            >
              Current page ({shown.length})
            </button>
            {matches.length > maximumExport && (
              <small>Narrow the results or export the current page.</small>
            )}
            {exportBusy && (
              <button
                type="button"
                onClick={() => {
                  exportTask.current?.abort();
                  setExportState("Export canceled.");
                }}
              >
                Cancel export
              </button>
            )}
          </div>
        </details>
      </div>
      {exportState && <p role="status">{exportState}</p>}
      {draft && (
        <FilterPanel close={() => setDraft(null)}>
          <form
            className={styles.filters}
            onSubmit={(event) => {
              event.preventDefault();
              if (draftError) return;
              navigate({ ...draft, page: "" });
              setDraft(null);
            }}
          >
            <div className={styles.fields}>
              {filters.map(({ key, label, type, options }) => (
                <label key={key}>
                  {label}
                  {type === "select" ? (
                    <select
                      value={draft[key]}
                      onChange={(event) =>
                        setDraft({ ...draft, [key]: event.target.value })
                      }
                    >
                      <option value="">Any</option>
                      {options?.map((option) => (
                        <option value={option.value} key={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={type === "number" ? "text" : type}
                      inputMode={type === "number" ? "decimal" : undefined}
                      value={draft[key]}
                      onChange={(event) =>
                        setDraft({ ...draft, [key]: event.target.value })
                      }
                    />
                  )}
                </label>
              ))}
            </div>
            {draftError && <p role="alert">{draftError}</p>}
            <div className={styles.toolbar}>
              <button type="submit" disabled={Boolean(draftError)}>
                Apply filters
              </button>
              <button type="button" onClick={() => setDraft(null)}>
                Cancel
              </button>
            </div>
          </form>
        </FilterPanel>
      )}
      {adjusted && <small role="status">{adjusted}</small>}
      {clipped && (
        <small>
          Only the part of this range covered by the snapshot is included.
        </small>
      )}
      {active.length > 0 && (
        <div className={styles.chips} aria-label="Active filters">
          {active.map(({ key, label, options }) => (
            <button
              key={key}
              type="button"
              aria-label={`Remove filter ${label}`}
              onClick={() => {
                navigate({ [key]: "", page: "" });
                setDraft(null);
              }}
            >
              {label} ·{" "}
              {options?.find((option) => option.value === values[key])?.label ??
                (key === "fromTime" || key === "toTime"
                  ? new Date(Number(values[key]) * 1000).toUTCString()
                  : values[key])}{" "}
              ×
            </button>
          ))}
          <button type="button" onClick={resetFilters}>
            Clear filters
          </button>
        </div>
      )}
      {before?.(matches, shown)}
      {error ? (
        <p role="alert">{error} Open Filters to correct the link.</p>
      ) : (
        <>
          <p
            ref={countRef}
            tabIndex={-1}
            className={styles.count}
            role="status"
          >
            {matches.length
              ? `${start + 1}–${start + shown.length} of ${matches.length}`
              : rows.length
                ? "No matching records."
                : "No records in this collection."}
          </p>
          {shown.length > 0 && children(shown)}
          {(matches.length > sizes[0] || limit !== defaultLimit) &&
            matches.length > 0 && (
              <nav
                className={styles.pagination}
                aria-label={`${name} pagination`}
              >
                {pageCount > 1 && (
                  <>
                    {" "}
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => changePage(1)}
                    >
                      First
                    </button>
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => changePage(page - 1)}
                    >
                      Previous
                    </button>
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        changePage(positiveInteger(jump ?? "") ?? page);
                      }}
                    >
                      <label>
                        Page{" "}
                        <input
                          type="number"
                          min="1"
                          max={pageCount}
                          value={jump ?? page}
                          onChange={(event) => setJump(event.target.value)}
                        />
                      </label>
                      <span>of {pageCount}</span>
                      <button type="submit">Go</button>
                    </form>
                    <button
                      type="button"
                      disabled={page >= pageCount}
                      onClick={() => changePage(page + 1)}
                    >
                      Next
                    </button>
                    <button
                      type="button"
                      disabled={page >= pageCount}
                      onClick={() => changePage(pageCount)}
                    >
                      Last
                    </button>
                  </>
                )}{" "}
                <label>
                  Rows per page
                  <select
                    value={limit}
                    onChange={(event) => {
                      navigate({
                        limit:
                          Number(event.target.value) === defaultLimit
                            ? ""
                            : event.target.value,
                        page: "",
                      });
                      showResults();
                    }}
                  >
                    {sizes.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
              </nav>
            )}
        </>
      )}
    </div>
  );
}
