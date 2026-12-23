import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { garden } from "../src/lib/garden";
import { indexSource, isoDay } from "../src/lib/snapshot";

const root = "s/garden-v1/";
const db = indexSource(garden());
const { firstHeight, cutoffHeight, examples } = db.manifest;
const busy = db.byHeight.get(examples.busyBlock!)!;

async function openFilters(page: Page) {
  const toggle = page.getByRole("button", { name: "Filters", exact: true });
  await expect(async () => {
    if ((await toggle.getAttribute("aria-expanded")) !== "true")
      await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true", {
      timeout: 250,
    });
  }).toPass({ timeout: 5000 });
}

test("blocks link by canonical identity and transaction count opens the collection", async ({
  page,
}) => {
  await page.goto(root + "block/");
  const table = page
    .getByRole("region", { name: "Block results" })
    .getByRole("table");
  const first = table.getByRole("row").nth(1);
  await expect(first.getByRole("rowheader")).toHaveText(String(cutoffHeight));
  await expect(
    first.getByRole("link", { name: String(cutoffHeight), exact: true }),
  ).toHaveAttribute("href", new RegExp("/block/" + db.manifest.cutoffHash));
  await first.getByRole("cell").nth(2).getByRole("link").click();
  await expect(page).toHaveURL(/#transactions$/);
  await expect(
    page.getByRole("heading", { name: "Block " + cutoffHeight, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("End of snapshot", { exact: true }),
  ).toBeVisible();
});

test("timeline responds to table filters and retains them across windows", async ({
  page,
}) => {
  await page.goto(root + "block/");
  const timeline = page.getByRole("region", { name: "Block timeline" });
  await expect(
    timeline.getByRole("button", { name: "Next window" }),
  ).toBeDisabled();
  await openFilters(page);
  await page.getByLabel("Maximum height").fill(String(firstHeight + 1));
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(
    timeline.getByRole("button", {
      name: new RegExp("^Block " + (firstHeight + 1) + ","),
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    timeline.getByRole("button", { name: "Previous window" }),
  ).toBeDisabled();
  await timeline.getByRole("button", { name: "Next window" }).click();
  await expect(
    timeline.getByRole("button", { name: /outside filters/ }).first(),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp("maxHeight=" + (firstHeight + 1)));
  await timeline.getByLabel("Jump to height").fill(String(firstHeight));
  await timeline.getByRole("button", { name: "Go", exact: true }).click();
  await expect(
    timeline.getByRole("button", {
      name: new RegExp("^Block " + firstHeight + ","),
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page
      .getByRole("region", { name: "Block results" })
      .getByRole("table")
      .getByRole("row"),
  ).toHaveCount(3);
});

test("block detail exposes snapshot boundary, technical values and a lone coinbase", async ({
  page,
}) => {
  await page.goto(root + "block/102/");
  await expect(
    page.getByRole("heading", { name: "Block 102", exact: true }),
  ).toBeVisible();
  const table = page
    .getByRole("region", { name: "Transaction results" })
    .getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(
    table.getByRole("cell", { name: "Coinbase", exact: true }),
  ).toBeVisible();
  await page.getByText("Technical details", { exact: true }).click();
  await expect(
    page.getByText("Previous block hash", { exact: true }),
  ).toBeVisible();
  const adjacent = page.getByRole("navigation", { name: "Adjacent blocks" });
  await adjacent.getByRole("link", { name: /Previous block/ }).click();
  await expect(
    page.getByRole("heading", { name: "Block 101", exact: true }),
  ).toBeVisible();
  await adjacent.getByRole("link", { name: /Previous block/ }).click();
  await expect(
    page.getByText("Start of snapshot", { exact: true }),
  ).toBeVisible();
});

test("block transaction pagination, filtering and export preserve source order", async ({
  page,
}) => {
  await page.goto(root + "block/" + busy.height + "/#transactions");
  const table = page
    .getByRole("region", { name: "Transaction results" })
    .getByRole("table");
  const pager = page.getByRole("navigation", {
    name: "Transactions pagination",
  });
  await expect(table.getByRole("rowheader").first()).toHaveText("0");
  await pager.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/\?page=2#transactions$/);
  await expect(table.getByRole("rowheader").first()).toHaveText("25");
  await page.getByText("Export CSV", { exact: true }).click();

  async function exportRows(scope: RegExp) {
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: scope }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe("transactions-garden-v1.csv");
    return (await readFile((await download.path())!, "utf8"))
      .trimEnd()
      .split("\r\n");
  }
  const current = await exportRows(/^Current page/);
  expect(current).toHaveLength(26);
  expect(current[0]).toContain('"total_outputs_base_units"');
  expect(current[0]).toContain('"dataset_id"');
  expect(current[1]).toContain('"' + busy.txids[25] + '"');
  expect(current[1]).toMatch(/"garden-v1"$/);
  const all = await exportRows(/^Filtered results/);
  expect(all).toHaveLength(busy.txids.length + 1);
  expect(all[1]).toContain('"' + busy.txids[0] + '"');

  await openFilters(page);
  await page
    .getByLabel("Transaction ID", { exact: true })
    .fill(busy.txids.at(-1)!);
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table.getByRole("rowheader").first()).toHaveText(
    String(busy.txids.length - 1),
  );
  await expect(
    page.getByText(new RegExp("^" + busy.txids.length + " in this block")),
  ).toBeVisible();
  await expect(page).toHaveURL(/\?q=[a-f0-9]{64}#transactions$/);
});

test("transactions use inclusion order and validate exact amount filters", async ({
  page,
}) => {
  await page.goto(root + "tx/");
  const table = page
    .getByRole("region", { name: "Transaction results" })
    .getByRole("table");
  const latest = db.txs[0];
  const idLink = table.getByRole("row").nth(1).getByRole("link").first();
  await expect(idLink).toHaveAttribute(
    "href",
    new RegExp("/tx/" + latest.txid),
  );
  await openFilters(page);
  const minimum = page.getByLabel("Minimum total outputs (FLO)", {
    exact: true,
  });
  await minimum.fill("0.000000001");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "8 decimal places",
  );
  await expect(
    page.getByRole("button", { name: "Apply filters" }),
  ).toBeDisabled();
  await minimum.fill("999999999999.99999999");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(
    page.getByText("No matching records.", { exact: true }),
  ).toBeVisible();
  await expect(table).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(table).toBeVisible();
});

test("collection rejects reversed height bounds and clamps an out-of-range page", async ({
  page,
}) => {
  await page.goto(root + "block/?minHeight=120&maxHeight=100");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "minimum height must be at or below the maximum",
  );
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(
    page.getByRole("region", { name: "Block results" }).getByRole("table"),
  ).toBeVisible();
  await page.goto(root + "block/?page=999");
  const pager = page.getByRole("navigation", { name: "Blocks pagination" });
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(
    pager.getByRole("button", { name: "Next", exact: true }),
  ).toBeDisabled();
  await pager.getByLabel("Rows per page").selectOption("50");
  await expect(page).toHaveURL(/\?limit=50$/);
  await expect(
    page
      .getByRole("region", { name: "Block results" })
      .getByRole("table")
      .getByRole("row"),
  ).toHaveCount(db.blocks.length + 1);
});

test("network chart opens the selected full UTC day", async ({ page }) => {
  await page.goto(root + "network/");
  await expect(
    page.getByRole("heading", { name: "Network during this snapshot" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Largest observed block intervals" }),
  ).toBeVisible();
  const start = Math.ceil(db.manifest.timeStart / 86400) * 86400;
  const date = isoDay(start);
  const count = db.blocks.filter((block) => isoDay(block.time) === date).length;
  const chart = page.getByRole("region", { name: "Network charts" });
  const point = chart.getByRole("button", {
    name: date.slice(5) + ", " + count + " blocks",
    exact: true,
  });
  await point.click();
  await chart.getByRole("link", { name: "View records for this day" }).click();
  await expect(page).toHaveURL(
    new RegExp("/block/\\?from=" + date + "&to=" + date),
  );
  await expect(
    page.getByRole("region", { name: "Block results" }).getByRole("row"),
  ).toHaveCount(count + 1);
});

test("keyboard chart drilldown matches a sub-day bucket and restores selection and scroll", async ({
  page,
}) => {
  await checkChartHistory(page);
});

test("offline banner preserves chart scroll on back navigation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "onLine", { get: () => false });
  });
  await checkChartHistory(page);
  await expect(
    page.getByText("Offline. Reconnect to open other pages."),
  ).toBeVisible();
});

async function checkChartHistory(page: Page) {
  await page.goto(root + "network/?range=1h&metric=transfers");
  const chart = page.getByRole("region", { name: "Network charts" });
  await expect(chart.getByLabel("Metric")).toHaveValue("transfers");
  await expect(chart.getByLabel("Range")).toHaveValue("1h");
  const points = chart.getByRole("button", { name: /, [0-9]+ transactions/ });
  await points.first().focus();
  for (let index = 1; index < (await points.count()); index++) {
    await page.keyboard.press("ArrowRight");
  }
  const point = points.last();
  await expect(point).toHaveAttribute("aria-pressed", "true");
  const originalURL = page.url();
  const from = Math.floor(db.manifest.timeEnd / 900) * 900;
  const through = db.manifest.timeEnd;
  const count = db.transfers.filter(
    (record) => record.time >= from && record.time <= through,
  ).length;
  await expect(point).toHaveAccessibleName(
    new RegExp(", " + count + " transactions"),
  );
  await page.keyboard.press("Tab");
  const drilldown = chart.getByRole("link", {
    name: "View records for this interval",
  });
  await expect(drilldown).toBeFocused();
  const scroll = await page.evaluate(() => window.scrollY);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(
    new RegExp(
      "/tx/\\?fromTime=" + from + "&toTime=" + through + "&type=transfer",
    ),
  );
  if (count) {
    await expect(
      page
        .getByRole("region", { name: "Transaction results" })
        .getByRole("row"),
    ).toHaveCount(count + 1);
  } else {
    await expect(
      page.getByText("No matching records.", { exact: true }),
    ).toBeVisible();
  }
  await page.goBack();
  await expect(page).toHaveURL(originalURL);
  await expect(point).toHaveAttribute("aria-pressed", "true");
  await expect(drilldown).toBeVisible();
  await expect
    .poll(async () =>
      Math.abs((await page.evaluate(() => window.scrollY)) - scroll),
    )
    .toBeLessThan(5);
  await page.reload();
  await expect(point).toHaveAttribute("aria-pressed", "true");
}

test.describe("touch chart navigation", () => {
  test.use({ hasTouch: true });
  test("tap pins the bucket and opens its records", async ({ page }) => {
    await page.goto(root + "network/?range=1h");
    const chart = page.getByRole("region", { name: "Network charts" });
    const point = chart.getByRole("button", { name: /, [0-9]+ blocks/ }).last();
    await point.tap();
    await expect(point).toHaveAttribute("aria-pressed", "true");
    await chart
      .getByRole("link", { name: "View records for this interval" })
      .tap();
    await expect(page).toHaveURL(/\?fromTime=\d+&toTime=\d+$/);
  });
});

test("full identifier dialog keeps the hash and copy action readable outside the table", async ({
  page,
}) => {
  await page.goto(root + "tx/", { waitUntil: "networkidle" });
  for (const width of [1360, 320]) {
    await page.setViewportSize({ width, height: 840 });
    const opener = page
      .getByRole("button", { name: "Reveal full transaction ID" })
      .first();
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Full transaction ID" });
    await expect(dialog).toBeVisible();
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
    const copy = dialog.getByRole("button", { name: "Copy transaction ID" });
    await expect(copy).toBeInViewport();
    expect(await copy.evaluate((el) => el.clientWidth)).toBeGreaterThan(120);
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
  }
});
