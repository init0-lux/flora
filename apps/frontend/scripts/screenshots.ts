import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { traceIDs } from "../src/lib/garden";
import { link } from "../src/lib/catalog";
import { demoID } from "../src/lib/snapshot";

async function capture() {
  const dir = "../../docs/images";
  await mkdir(dir, { recursive: true });
  const origin = process.env.FLORA_TEST_ORIGIN || "http://127.0.0.1:8080";
  const browser = await chromium.launch();
  try {
    for (const [name, width, height, colorScheme, path] of [
      ["overview", 1360, 888, "light", "/"],
      ["mobile", 390, 790, "dark", "/"],
      [
        "trace",
        1360,
        1000,
        "light",
        link(demoID, "tx/" + traceIDs[0] + "?tab=trace&view=graph"),
      ],
    ] as const) {
      const page = await browser.newPage({
        viewport: { width, height },
        deviceScaleFactor: 1,
        colorScheme,
        reducedMotion: "reduce",
      });
      await page.goto(origin + path, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      if (name === "trace") {
        await page
          .getByRole("button", { name: "Graph", exact: true })
          .waitFor();
        await page
          .getByRole("tab", { name: "Trace", exact: true })
          .evaluate((el) => el.scrollIntoView({ block: "start" }));
      }
      await page.screenshot({
        path: dir + "/" + name + ".png",
        animations: "disabled",
      });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
void capture();
