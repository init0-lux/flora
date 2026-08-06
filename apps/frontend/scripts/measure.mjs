import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { chromium } from "@playwright/test";

const origin = new URL(
  process.env.FLORA_TEST_ORIGIN ?? "http://127.0.0.1:8080/",
);
if (!origin.pathname.endsWith("/")) origin.pathname += "/";
const { manifest } = JSON.parse(
  await readFile(new URL("../snapshot/mainnet.json", import.meta.url), "utf8"),
);
const { busyBlock, message } = manifest.examples;
const root = `s/${manifest.id}/`;
const runs = 5;
const handset = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  serviceWorkers: "block",
  reducedMotion: "reduce",
};
const profile = { cpuRate: 4, latencyMs: 150, downMbps: 1.6, upMbps: 0.75 };
const routes = [
  {
    name: "home",
    path: root,
    ready: "main h1",
    click: 'button[aria-label="Search"]',
    result: "dialog[open]",
    interaction: "Open search",
  },
  {
    name: "block",
    path: `${root}block/${busyBlock}/`,
    ready: "#block-summary",
    click: 'button:text-is("Filters")',
    result: '#transactions button[aria-expanded="true"]',
    interaction: "Open transaction filters",
  },
  {
    name: "transaction",
    path: `${root}tx/${message}/`,
    ready: "#tx-summary",
    click: 'summary:text-is("Normalized transaction JSON")',
    result: "details[open] pre",
    interaction: "Open normalized transaction JSON",
  },
];

function observeMetrics() {
  window.smokeVitals = { lcpMs: null, cls: 0 };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      window.smokeVitals.lcpMs = entry.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });

  let start = 0;
  let latest = 0;
  let score = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue;
      const time = entry.startTime;
      if (score && time - latest < 1000 && time - start < 5000) {
        score += entry.value;
      } else {
        start = time;
        score = entry.value;
      }
      latest = time;
      window.smokeVitals.cls = Math.max(window.smokeVitals.cls, score);
    }
  }).observe({ type: "layout-shift", buffered: true });
}

const gzip = (buffer) => gzipSync(buffer).length;
const kib = (bytes) => Math.round((bytes / 1024) * 10) / 10;
const round = (n) => Math.round(n * 1000) / 1000;

async function compressedEstimates(responses) {
  let js = 0;
  let documentsAndData = 0;

  for (const response of new Map(
    responses.map((res) => [res.url(), res]),
  ).values()) {
    if (!response.ok()) continue;
    const type = response.request().resourceType();
    if (type === "script") {
      js += gzip(await response.body());
    } else if (type === "document") {
      const html = (await response.body()).toString("utf8");
      const document = html.replace(
        /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,
        (tag, attrs, contents) => {
          if (
            /\bsrc\s*=/.test(attrs) ||
            !contents.trim() ||
            /\btype\s*=\s*["'](?:application\/[^"']+|importmap)["']/i.test(
              attrs,
            ) ||
            contents.includes("__next_f")
          )
            return tag;
          js += gzip(contents);
          return "";
        },
      );
      documentsAndData += gzip(document);
    } else if (type === "fetch" || type === "xhr") {
      documentsAndData += gzip(await response.body());
    }
  }
  return { jsGzipKiB: kib(js), documentAndDataGzipKiB: kib(documentsAndData) };
}

async function interaction(page, route) {
  const target = page.locator(route.click);
  await target.scrollIntoViewIfNeeded();
  await target.evaluate((button, selector) => {
    window.smokeInteraction = new Promise((resolve) => {
      button.addEventListener(
        "click",
        (event) => {
          function check() {
            if (document.querySelector(selector)?.getClientRects().length) {
              requestAnimationFrame(() =>
                resolve(performance.now() - event.timeStamp),
              );
            } else if (performance.now() - event.timeStamp < 6000) {
              requestAnimationFrame(check);
            } else {
              resolve(null);
            }
          }
          requestAnimationFrame(check);
        },
        { capture: true, once: true },
      );
    });
  }, route.result);
  await target.click();
  const elapsed = await page.evaluate(() => window.smokeInteraction);
  if (!Number.isFinite(elapsed))
    throw new Error(`No painted result for ${route.interaction}`);
  return elapsed;
}

async function sample(browser, route, iteration) {
  const context = await browser.newContext(handset);
  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: profile.latencyMs,
      downloadThroughput: (profile.downMbps * 1e6) / 8,
      uploadThroughput: (profile.upMbps * 1e6) / 8,
      connectionType: "cellular4g",
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpuRate });
    await page.addInitScript(observeMetrics);
    const responses = [];
    const record = (response) => responses.push(response);
    page.on("response", record);
    const navigation = await page.goto(new URL(route.path, origin).href);
    if (!navigation?.ok())
      throw new Error(`Navigation failed (${navigation?.status()})`);
    await page.locator(route.ready).waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.waitForLoadState("networkidle");
    const initial = await page.evaluate(() => {
      const resources = [
        ...performance.getEntriesByType("navigation"),
        ...performance.getEntriesByType("resource"),
      ];
      return {
        ...window.smokeVitals,
        transfer: resources.reduce(
          (bytes, resource) => bytes + resource.transferSize,
          0,
        ),
      };
    });
    page.off("response", record);
    if (initial.lcpMs === null)
      throw new Error("No LCP observation before initial network idle");
    const sizes = await compressedEstimates(responses);
    const interactionMs = await interaction(page, route);
    return {
      run: iteration,
      lcpMs: Math.round(initial.lcpMs),
      cls: round(initial.cls),
      ...sizes,
      browserTransferKiB: kib(initial.transfer),
      clickToPaintMs: Math.round(interactionMs),
    };
  } finally {
    await context.close();
  }
}

function percentile(values, fraction) {
  return [...values].sort((a, b) => a - b)[
    Math.ceil(values.length * fraction) - 1
  ];
}

const browser = await chromium.launch();
let breached = false;
try {
  console.log(
    JSON.stringify(
      {
        release: manifest.id,
        origin: origin.href,
        browser: `Chromium ${browser.version()}`,
        handset,
        profile,
        cache: "New browser context per navigation with HTTP cache disabled",
        measurement:
          "Initial through network idle after fonts settle. Browser transfer includes fonts and response headers. Gzip estimates use response bodies. Document and data includes embedded Flight payloads and fetched data. Click-to-paint uses the animation frame after the result first becomes visible.",
      },
      null,
      2,
    ),
  );
  for (const route of routes) {
    const samples = [];
    for (let iteration = 1; iteration <= runs; iteration++) {
      samples.push(await sample(browser, route, iteration));
    }
    const stat = (metric, fraction = 0.5) =>
      percentile(
        samples.map((result) => result[metric]),
        fraction,
      );
    const summary = {
      medianLcpMs: stat("lcpMs"),
      medianCls: stat("cls"),
      medianJsGzipKiB: stat("jsGzipKiB"),
      medianDocumentAndDataGzipKiB: stat("documentAndDataGzipKiB"),
      medianBrowserTransferKiB: stat("browserTransferKiB"),
      p95ClickToPaintMs: stat("clickToPaintMs", 0.95),
    };
    const budgetBreaches = [];
    if (summary.medianLcpMs > 2500) budgetBreaches.push("LCP > 2500 ms");
    if (summary.medianCls > 0.1) budgetBreaches.push("CLS > 0.1");
    if (summary.p95ClickToPaintMs > 200)
      budgetBreaches.push("p95 click-to-paint > 200 ms");
    if (route.name === "home" && summary.medianJsGzipKiB > 300)
      budgetBreaches.push("Home initial gzip JS > 300 KiB");
    if (route.name === "home" && summary.medianDocumentAndDataGzipKiB > 250)
      budgetBreaches.push("Home document and data gzip estimate > 250 KiB");
    breached ||= budgetBreaches.length > 0;
    console.log(
      JSON.stringify(
        {
          route: route.name,
          path: route.path,
          interaction: route.interaction,
          samples,
          summary,
          budgetBreaches,
        },
        null,
        2,
      ),
    );
  }
} finally {
  await browser.close();
}
if (breached) process.exitCode = 1;
