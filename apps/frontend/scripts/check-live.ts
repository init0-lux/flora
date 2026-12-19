import { chromium, expect } from "@playwright/test";

// Use an operator-selected, confirmed non-coinbase transfer with a FLO message.
async function check() {
  const baseURL = process.env.FLORA_TEST_ORIGIN || "http://127.0.0.1:8080";
  const txid = process.env.FLORA_TEST_TX;
  const pending = process.env.FLORA_TEST_PENDING;
  if (!txid || !/^[a-f0-9]{64}$/.test(txid))
    throw Error("Set FLORA_TEST_TX to a confirmed message transaction");
  const browser = await chromium.launch();
  try {
    for (const width of [1280, 360]) {
      const page = await browser.newPage({
        baseURL,
        viewport: { width, height: 900 },
      });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (r) => {
        if (
          new URL(r.url()).origin !== new URL(baseURL).origin ||
          r.url().includes("/snapshots/")
        )
          errors.push(r.url());
      });
      const ready = await page.request.get("/ready");
      expect(ready.status()).toBe(200);
      const tx = await (await page.request.get("/api/v1/tx/" + txid)).json();
      expect(tx.floData).toBeTruthy();
      const address = tx.vout.find(
        (v: { scriptPubKey: { addresses: string[] } }) =>
          v.scriptPubKey.addresses.length === 1,
      ).scriptPubKey.addresses[0];
      async function inspect(name: string) {
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
          name,
        ).toBeLessThanOrEqual(width);
        if (process.env.FLORA_SCREENSHOTS)
          await page.screenshot({
            path:
              process.env.FLORA_SCREENSHOTS + "/" + width + "-" + name + ".png",
          });
      }
      await page.goto("/");
      await expect(page.locator(".line").first()).toBeVisible();
      await inspect("home");
      await page.keyboard.press("/");
      await page.keyboard.insertText(txid);
      await page.keyboard.press("Enter");
      await expect(page.locator(".payload")).toHaveText(tx.floData);
      await inspect("tx");
      await page.locator('#input-0 a[href*="#output-"]').click();
      await expect(page.locator("#output-" + tx.vin[0].vout)).toContainText(
        "Spent by",
      );
      await page
        .locator("#output-" + tx.vin[0].vout + ' a[href$="#input-0"]')
        .click();
      await expect(page.locator("#input-0[data-focused]")).toBeVisible();
      await page.getByText(address, { exact: true }).first().click();
      await expect(page.getByText("Indexed balance")).toBeVisible();
      await inspect("address");
      await page.getByText("Unspent outputs", { exact: true }).click();
      await expect(page.locator("[aria-current=page].button")).toHaveText(
        "Unspent outputs",
      );
      await inspect("utxo");
      for (const [name, path, selector] of [
        ["blocks", "/block", ".line"],
        ["block", "/block/" + tx.blockhash, "details"],
        ["feed", "/tx", ".line"],
        ["messages", "/data", ".payload"],
        ["network", "/network", ".identity"],
        ["pool", "/mempool", "text=pending on this node"],
        ["missing", "/tx/" + "f".repeat(64), "[role=alert]"],
      ]) {
        await page.goto(path);
        await expect(page.locator(selector).first()).toBeVisible();
        await inspect(name);
        if (name === "blocks" && (await page.getByText("Next →").count())) {
          await page.getByText("Next →").click();
          await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
        }
      }
      if (pending) {
        await page.goto("/mempool");
        await page.locator('a[href="/mempool/' + pending + '"]').click();
        await expect(page.getByText("Decoded transaction")).toBeVisible();
        await inspect("pending");
      }
      expect(errors).toEqual([]);
      await page.close();
      console.log("Live explorer passed at " + width + "px");
    }
  } finally {
    await browser.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
