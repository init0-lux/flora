import { expect, test } from "@playwright/test";
import { fixtureHash, garden, traceAccount, traceIDs } from "../src/lib/garden";

const demo = garden();
const transfer = demo.manifest.examples.message!;
const spend = demo.manifest.examples.spend!;
const relay = demo.manifest.examples.zeroBalance!;
const path = (route: string) => "s/" + demo.manifest.id + "/" + route + "/";

test("follows an exact spend and returns to the funding output", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path("tx/" + transfer) + "#output-0");
  const funding = page.locator("#output-0");
  await expect(funding).toBeFocused();
  await expect(funding).toContainText("3.00000000 FLO");
  await expect(funding).toContainText("Spent by input 0");
  await funding.getByRole("link", { name: /^[0-9a-f]+…/ }).click();

  await expect(page).toHaveURL(
    (url) =>
      url.pathname.endsWith("/tx/" + spend + "/") && url.hash === "#input-0",
  );
  const input = page.locator("#input-0");
  await expect(input).toBeFocused();
  await expect(input).toContainText("From output 0");
  await expect(input).toContainText("3.00000000 FLO");
  await expect(page.locator("#output-0")).toContainText(
    "Unspent at block " + demo.manifest.cutoffHeight,
  );
  await page.goBack();
  await expect(funding).toBeFocused();
  await expect(funding).toBeInViewport();
});

test("reconciles a zero-balance address and opens its QR code", async ({
  page,
}) => {
  await page.goto(path("address"));
  await page.getByRole("link", { name: "Address with zero balance" }).click();
  await expect(page).toHaveURL((url) =>
    url.pathname.endsWith("/address/" + relay + "/"),
  );
  await expect(
    page.getByRole("region", { name: "Address summary" }),
  ).toContainText("0 FLO");
  await expect(
    page
      .getByRole("row")
      .filter({ has: page.getByText("Received", { exact: true }) }),
  ).toContainText("+3");
  await expect(
    page
      .getByRole("row")
      .filter({ has: page.getByText("Spent", { exact: true }) }),
  ).toContainText("-3");

  const qr = page.getByRole("button", { name: "QR code", exact: true });
  await qr.click();
  const dialog = page.getByRole("dialog", { name: "Address QR code" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(relay);
  await expect(
    dialog.locator("svg").filter({ has: page.locator("title") }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(qr).toBeFocused();

  await page.getByRole("tab", { name: "UTXOs" }).click();
  await expect(
    page.getByText("No unspent outputs at the cutoff."),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Analytics" }).click();
  await expect(
    page.getByRole("heading", { name: "Address analytics" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Transactions per day" }),
  ).toBeVisible();
});

test("restores an application branch and compares readable and opaque records", async ({
  page,
}) => {
  const [root, readable, opaque] = traceIDs;
  await page.goto(path("address/" + traceAccount) + "?tab=trace");
  await expect(page.getByRole("tab", { name: "Trace" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    page.getByRole("list", {
      name: "Events ordered by block height and transaction position",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Graph", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Application references" }),
  ).toBeVisible();
  const branch = page.getByRole("button", { name: /Branch 2/ });
  await branch.click();
  await expect(branch).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("complementary", { name: "Selected record" }),
  ).toContainText(opaque);
  await page.reload();
  await expect(branch).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("complementary", { name: "Selected record" }),
  ).toContainText(opaque);

  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.getByLabel("First record").selectOption(readable);
  await page.getByLabel("Second record").selectOption(opaque);
  await expect(page.getByText(/Field changes are unknown/)).toBeVisible();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("compare") === opaque,
  );
  await page.getByLabel("Second record").selectOption(root);
  await expect(page.getByText("North bench", { exact: true })).toBeVisible();
  await expect(page.getByText("Glasshouse", { exact: true })).toBeVisible();
});

test("searches reviewed messages privately and opens the anchored original", async ({
  page,
}) => {
  await page.goto(path("data"));
  const search = page.getByRole("searchbox", {
    name: "Search reviewed messages",
  });
  await expect(async () => {
    await search.fill("");
    await search.fill("CALENDULA");
    await expect(
      page.getByRole("button", { name: "Clear search" }),
    ).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 10000 });
  await page
    .getByRole("searchbox", { name: "Search reviewed messages" })
    .press("Enter");
  await expect(page.locator("mark")).toHaveText("Calendula");
  expect(new URL(page.url()).searchParams.has("q")).toBe(false);

  await page.getByText("Read full message", { exact: true }).click();
  await page.getByRole("button", { name: "Formatted JSON" }).click();
  await expect(
    page.locator("pre").filter({ hasText: "Calendula" }),
  ).toContainText('"plot": "north bed"');
  await page.getByRole("link", { name: "Open transaction" }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.endsWith("/tx/" + transfer + "/") &&
      url.hash === "#flo-data",
  );
  await expect(
    page
      .locator("#flo-data")
      .getByRole("button", { name: "Original", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#flo-data pre")).toHaveText(
    demo.transactions.find((tx) => tx.txid === transfer)!.data.text!,
  );
});

test("distinguishes withheld FLO data from an empty message", async ({
  page,
}) => {
  await page.goto(path("tx/" + fixtureHash(426)) + "#flo-data");
  const viewer = page.locator("#flo-data");
  await expect(viewer).toContainText(
    "Message content was withheld from this snapshot.",
  );
  await expect(
    viewer.getByRole("button", { name: "Copy original" }),
  ).toHaveCount(0);

  await page.goto(path("tx/" + spend) + "#flo-data");
  await expect(viewer).toContainText("No FLO data in this transaction.");
});

test("phone address overview keeps IDs, actions and the demo warning in reach", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(path("address/" + traceAccount) + "?tab=overview");
  await expect(
    page.getByRole("heading", { name: "Address overview" }),
  ).toBeVisible();
  const links = page.locator("main dd .idLink");
  await expect(links).toHaveCount(2);
  for (const link of await links.all()) {
    expect(
      await link.evaluate((el) => el.getBoundingClientRect().right),
    ).toBeLessThanOrEqual(320);
  }
  await page.getByRole("button", { name: "QR code", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Synthetic demo address",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Trace" }).click();
  await page.getByRole("button", { name: /View details/ }).click();
  await expect(
    page.getByRole("complementary", { name: "Selected record" }),
  ).toBeFocused();
});

test("Trace identifies earlier context and avoids comparing different cards as revisions", async ({
  page,
}) => {
  await page.goto(path("tx/" + traceIDs[0]) + "?tab=trace&view=graph");
  await expect(
    page.getByRole("button", { name: /Earlier context/ }),
  ).toContainText("Block 98");
  // Both histories have a Compare button. Stall the route and click the
  // old one before Playwright can wait for the new one to become actionable.
  const accountPath = path("address/" + traceAccount);
  const gate = Promise.withResolvers<void>();
  await page.route("**/" + accountPath + "**", async (route) => {
    await gate.promise;
    await route.continue();
  });
  const compare = { name: "Compare", exact: true };
  const card = page.getByRole("region", { name: "Card history" });
  await expect(card.getByRole("button", compare)).toBeVisible();
  await card.getByRole("link", { name: /Open account history/ }).click();
  try {
    await expect(card.getByText("Opening account history…")).toBeVisible();
    await card.getByRole("button", compare).click({ force: true });
    await expect(page).toHaveURL(
      path("tx/" + traceIDs[0]) + "?tab=trace&view=graph",
    );
  } finally {
    gate.resolve();
  }
  await expect(page).toHaveURL(accountPath + "?tab=trace");
  const account = page.getByRole("region", { name: "Account history" });
  await account.getByRole("button", compare).click();
  await account.getByLabel("First record").selectOption(traceIDs[0]);
  await account.getByLabel("Second record").selectOption(traceIDs[3]);
  await expect(account.getByText(/different cards/)).toBeVisible();
  await expect(account.getByText("Changed", { exact: true })).toHaveCount(0);
});

test("message links open Trace across pages and on the same transaction", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path("data"));
  await page
    .getByRole("link", { name: /Trace history/ })
    .first()
    .click();
  const graph = page.getByRole("button", { name: "Graph", exact: true });
  await expect(graph).toBeVisible();
  await page.getByRole("tab", { name: "Transaction", exact: true }).click();
  await page
    .locator("#flo-data")
    .getByRole("link", { name: /Trace history/ })
    .click();
  await expect(graph).toBeInViewport();
  await expect(page.getByRole("tab", { name: "Trace" })).toBeFocused();
});

test("a single event explains why comparison is unavailable", async ({
  page,
}) => {
  await page.goto(path("tx/" + traceIDs[3]) + "?tab=trace&view=compare");
  await expect(
    page.getByRole("heading", { name: "Only one event in this history" }),
  ).toBeVisible();
  await expect(page.getByLabel("Second record")).toHaveCount(0);
  await page.getByRole("button", { name: "Return to timeline" }).click();
  await expect(
    page.getByRole("button", { name: "Timeline", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});
