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
    // The link preview reuses the overview's flower, fonts and colours.
    const card = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    await card.goto(origin + "/", { waitUntil: "networkidle" });
    await card.evaluate(async () => {
      const bloom = document.querySelector('svg[viewBox="-200 -200 400 400"]')!;
      bloom.removeAttribute("class");
      bloom.setAttribute(
        "style",
        "position:absolute;left:590px;top:-115px;width:860px;height:860px",
      );
      const text = document.createElement("div");
      text.setAttribute("style", "position:absolute;left:72px;bottom:64px");
      text.innerHTML = `
        <div style="font:700 200px/1 var(--serif);letter-spacing:-.03em;margin-left:-8px">Flora</div>
        <div style="font-size:38px;font-weight:500;line-height:1.3;margin-top:28px">An explorer and indexer<br>for FLO, in Go.</div>
        <div style="font:500 28px/1 var(--mono);color:var(--spot);margin-top:28px">flora.init0.eu.org</div>`;
      const frame = document.createElement("div");
      frame.setAttribute(
        "style",
        "position:fixed;inset:0;z-index:9999;overflow:hidden;background:var(--paper);color:var(--ink)",
      );
      frame.append(bloom, text);
      document.body.append(frame);
      await document.fonts.ready;
    });
    await card.screenshot({
      path: "src/app/opengraph-image.png",
      animations: "disabled",
    });
    await card.close();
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
