import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { lookup } from "../src/lib/catalog";
import { mainID, demoID, quantity } from "../src/lib/snapshot";
import { traceAccount, traceIDs } from "../src/lib/garden";
import { examples } from "../src/lib/search";

const db = lookup(mainID);
const demo = lookup(demoID);
const main = "s/" + mainID + "/",
  garden = "s/" + demoID + "/";
const first = db.blocks.at(-1)!;
const hashPath = main + "block/" + first.hash + "/";
const trace = garden + "address/" + traceAccount + "/?tab=trace";
test("phone keyboard, focus restoration, partial and uppercase search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("./", { waitUntil: "networkidle" });
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await page.keyboard.press("/");
  const field = page.getByRole("dialog").getByRole("combobox");
  await expect(field).toBeFocused();
  await page.keyboard.press("/");
  await expect(field).toHaveValue("/");
  await field.fill(first.hash.slice(0, 10));
  await field.press("Enter");
  await expect(
    page.getByRole("alert").filter({ hasText: "Choose a match" }),
  ).toBeVisible();
  await field.fill(first.hash.toUpperCase());
  await field.press("Enter");
  await expect(page).toHaveURL((url) => url.pathname.endsWith(hashPath));
  await expect(page.locator("main h1")).toBeFocused();
  await expect(page.locator("h1")).toHaveText(
    "Block " + quantity(first.height),
  );
});
test("search preserves invalid input, handles boundary and exact height", async ({
  page,
}) => {
  await page.goto("./", { waitUntil: "networkidle" });
  const field = page.getByRole("combobox", { name: "Search the blockchain" });
  for (const [term, message] of [
    ["https://example.org", "without a URL"],
    ["0", "isn’t included"],
    ["x".repeat(300), "256 characters"],
  ]) {
    await field.fill(term);
    await field.press("Enter");
    await expect(
      page.getByText(message, { exact: false }).first(),
    ).toBeVisible();
    expect(await field.inputValue()).toBe(term.slice(0, 257));
  }
  await field.fill("00" + first.height);
  await field.press("Enter");
  await expect(page.locator("h1")).toHaveText(
    "Block " + quantity(first.height),
  );
});
test("save, undo, recents, unit and compact settings persist within the right scope", async ({
  page,
}) => {
  await page.goto(hashPath, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Preferences" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByLabel("Theme").selectOption("dark");
  await panel.getByLabel("Compact layout").check();
  await panel.getByLabel(/Display amounts/).check();
  await panel.getByLabel(/Remember recent/).check();
  await page.keyboard.press("Escape");
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator(".site")).toHaveClass(/compact/);
  await expect(page.locator(".stats")).toContainText("base units");
  await expect(
    page.getByRole("button", { name: "Saved", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Saved and recent" }).click();
  await expect(page.getByRole("heading", { name: "Recent · 1" })).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).first().click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { name: "Saved · 1" })).toBeVisible();
  await page.goto(garden + "saved/");
  await expect(page.getByRole("heading", { name: "Saved · 0" })).toBeVisible();
});
test("canonical share opens in a fresh page with all public state and exact ID copy", async ({
  page,
  context,
  baseURL,
}) => {
  await context.grantPermissions(["clipboard-write", "clipboard-read"]);
  await page.goto(garden + "block/119/?type=transfer#transactions", {
    waitUntil: "networkidle",
  });
  await page
    .getByRole("button", { name: "Copy block hash", exact: true })
    .click();
  const hash = demo.byHeight.get(119)!.hash;
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(hash);
  await page.getByRole("button", { name: "Copy link" }).click();
  const shared = await page.evaluate(() => navigator.clipboard.readText());
  expect(shared).toBe(
    new URL(garden + "block/" + hash + "/?type=transfer#transactions", baseURL)
      .href,
  );
  const fresh = await context.newPage();
  await fresh.goto(shared);
  await fresh.reload();
  await expect(fresh.locator("h1")).toHaveText("Block 119");
  await expect(
    fresh.getByRole("button", { name: /Remove filter Transaction type/ }),
  ).toBeVisible();
  await expect(fresh.locator("#transactions")).toBeInViewport();
});
test("manual clipboard fallback and storage denial leave lookup usable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Disabled", "SecurityError");
      },
    });
  });
  await page.goto(hashPath, { waitUntil: "networkidle" });
  await expect(page.getByText(/Storage unavailable/)).toBeVisible();
  await page
    .getByRole("button", { name: "Copy block hash", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Select to copy" }),
  ).toHaveValue(first.hash);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Saved", exact: true }),
  ).toBeVisible();
});
test("mainnet tour follows the included spend and exposes only the reviewed message", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("link", { name: "Trace a transfer" }).click();
  const tx = db.transactions.get(db.manifest.examples.spend!)!;
  const output = tx.credits.find((p) => p.spentBy)!;
  const target = page.locator("#output-" + output.index);
  await expect(target).toBeInViewport();
  await target.locator('a[href*="/tx/"]').click();
  await expect(page.locator("#input-" + output.spentBy!.input)).toBeFocused();
  await page.getByRole("link", { name: "View data" }).click();
  await expect(page.getByLabel("Record ID")).toHaveValue(output.spentBy!.txid);
  await page.goto(main + "data/");
  await expect(page.getByText(/Read a reviewed example/)).toBeVisible();
  await page.getByText(/Read a reviewed example/).click();
  await expect(page.locator("#flo-data")).toContainText(
    db.transactions.get(db.manifest.examples.message!)!.data.text!,
  );
});
test("static 404, disabled mempool and legacy alias lead to usable pinned pages", async ({
  page,
}) => {
  const res = await page.goto(garden + "block/99/");
  expect(res?.status()).toEqual(404);
  await expect(
    page.getByText("Synthetic demo", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByRole("combobox")).toBeVisible();
  await page.goto(main + "mempool/");
  await expect(
    page.getByRole("heading", { name: "Mempool unavailable" }),
  ).toBeVisible();
  await page.goto("block/" + first.height + "/?type=coinbase#transactions");
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.endsWith(main + "block/" + first.height + "/") &&
      url.hash === "#transactions" &&
      url.search === "?type=coinbase",
  );
});
test("static tour sends no external or API traffic and stays idle", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(100000);
  const bad: string[] = [],
    errors: string[] = [],
    requests: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) bad.push(r.url());
  });
  await page.route("**/*", (route) => {
    const address = route.request().url(),
      url = new URL(address);
    requests.push(address);
    if (
      url.origin !== new URL(baseURL!).origin ||
      /\/(api|rpc)\//.test(url.pathname)
    ) {
      bad.push(address);
      return route.abort();
    }
    return route.continue();
  });
  for (const path of [
    "./",
    ...examples(db).map((x) => main + x.path.slice(1).replace(/(#|$)/, "/$1")),
    main + "snapshot/",
    main + "developers/",
    trace,
    garden + "tx/" + traceIDs[0] + "/?tab=trace&view=graph",
  ]) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.locator("main h1")).toHaveCount(1);
  }
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
  const count = requests.length;
  await page.waitForTimeout(60000);
  expect(requests.slice(count)).toEqual([]);
});
for (const width of [320, 390, 768, 1024, 1440]) {
  test(
    "reflow at " + width + "px and accessible landmarks",
    async ({ page }) => {
      test.setTimeout(60000);
      await page.emulateMedia({
        colorScheme: width === 390 || width === 1024 ? "dark" : "light",
        reducedMotion: "reduce",
      });
      await page.setViewportSize({ width, height: 844 });
      const violations: string[] = [];
      for (const path of [
        "./",
        main + "block/",
        main + "tx/",
        main + "data/",
        main + "snapshot/",
        main + "network/",
        main + "address/",
        main + "mempool/",
        main + "saved/",
        main + "tx/missing/",
        main + "developers/",
        ...[
          "transactions",
          "overview",
          "analytics",
          "utxos",
          "trace&view=compare",
        ].map((tab) => garden + "address/" + traceAccount + "/?tab=" + tab),
        garden + "block/119/",
        garden + "tx/" + demo.manifest.examples.message + "/",
        trace,
        garden + "tx/" + traceIDs[0] + "/?tab=trace&view=graph",
      ]) {
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        if (path.includes("tab=trace"))
          await expect(
            page
              .getByRole("button", { name: "Graph", exact: true })
              .or(page.getByRole("tab", { name: "Graph", exact: true }))
              .first(),
          ).toBeVisible();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
          path,
        ).toBeLessThanOrEqual(width);
        await expect(page.locator("main h1")).toHaveCount(1);
        if (width === 390 || width === 1440) {
          const result = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
            .analyze();
          for (const v of result.violations)
            if (["serious", "critical"].includes(v.impact || ""))
              violations.push(
                path + " " + v.id + " " + v.nodes[0].target.join(","),
              );
        }
      }
      expect(violations).toEqual([]);
    },
  );
}

test("prerendered headings and record text are readable before hydration", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  for (const path of [
    "./",
    main,
    hashPath,
    main + "tx/" + db.manifest.examples.message + "/",
    garden + "address/" + traceAccount + "/",
  ]) {
    await page.goto(path);
    await expect(page.locator("#content h1")).toBeVisible();
    await expect(page.locator(".brand")).toBeVisible();
  }
  await page.close();
});

test("account filters survive a round trip to one record's earlier context", async ({
  page,
}) => {
  await page.goto(trace);
  const cards = page.getByRole("combobox", { name: "Card", exact: true });
  const events = page.getByRole("list", {
    name: "Events ordered by block height and transaction position",
  });
  const follow = events.getByRole("link", { name: "Follow record" });
  await expect(follow).toHaveCount(4);
  await cards.selectOption("HERBARIUM-01");
  await expect(follow).toHaveCount(3);
  await follow.first().click();
  await expect(page.locator("h2", { hasText: "Card history" })).toBeVisible();
  await expect(page.getByText(/Earlier context/).first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText("SEEDBANK-02");
  await page.goBack();
  await expect(cards).toHaveValue("HERBARIUM-01");
  await expect(follow).toHaveCount(3);
});

test("unavailable release and unknown output keep clear recovery paths", async ({
  page,
}) => {
  await page.goto("s/withdrawn-v1/block/1/");
  await expect(page.locator("main h1")).toHaveText("Snapshot unavailable");
  await page.goto(
    garden + "tx/" + demo.manifest.examples.message + "/#output-600",
  );
  await expect(page.getByText(/no matching output/)).toBeVisible();
  await expect(page.locator("#output-0")).toBeAttached();
});

test("mobile filter sheet discards drafts and desktop fingerprint is stable across themes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(garden + "tx/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const panel = page.getByRole("dialog");
  await panel.getByLabel("Minimum height").fill("121");
  await panel.getByRole("button", { name: "Cancel" }).click();
  expect(new URL(page.url()).search).toBe("");
  await page.setViewportSize({ width: 1100, height: 820 });
  await page.goto(hashPath, { waitUntil: "networkidle" });
  const flower = page.getByRole("button", {
    name: "View botanical fingerprint",
  });
  const petals = await flower.innerHTML();
  await flower.click();
  await expect(panel).toContainText(first.hash);
  await page.keyboard.press("Escape");
  await expect(flower).toBeFocused();
  await page.getByRole("button", { name: "Preferences" }).click();
  await panel.getByLabel("Theme").selectOption("dark");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.keyboard.press("Escape");
  expect(await flower.innerHTML()).toBe(petals);
});

test("readable filter survives reload and the data output is distinguished from a spend", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(main + "data/", { waitUntil: "networkidle" });
  const filter = page.getByRole("button", { name: "Readable only" });
  await filter.click();
  await expect(page).toHaveURL(/format=readable/);
  await page.reload();
  await expect(filter).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("link", { name: "Open transaction" }),
  ).toHaveCount(1);
  await page.getByRole("link", { name: "Open transaction" }).click();
  await expect(page.locator("#output-0")).toContainText("unspendable");
  await expect(page.locator("#output-0")).not.toContainText("Unspent at block");
});

test("phone paging starts at the next set of results and accepts a replacement page number", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(main + "tx/", { waitUntil: "networkidle" });
  const pager = page.getByRole("navigation", { name: /pagination/ });
  await pager.getByRole("button", { name: "Next", exact: true }).click();
  const result = page.getByRole("status").filter({ hasText: "26–42 of 42" });
  await expect(result).toBeFocused();
  await expect(result).toBeInViewport();
  const number = pager.getByRole("spinbutton");
  await number.clear();
  await expect(number).toHaveValue("");
  await number.fill("1");
  await number.press("Enter");
  await expect(page.getByText("1–25 of 42")).toBeInViewport();
});
