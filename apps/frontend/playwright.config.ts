import { defineConfig, devices } from "@playwright/test";

const prefix = process.env.NEXT_PUBLIC_BASE_PATH || "";
const port = process.env.PORT || "4173";
const external = process.env.FLORA_TEST_ORIGIN;
const baseURL = (external || "http://127.0.0.1:" + port) + prefix + "/";
export default defineConfig({
  testDir: "e2e",
  timeout: 30000,
  expect: { timeout: 6000 },
  workers: 3,
  reporter: "list",
  forbidOnly: !!process.env.CI,
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    colorScheme: "light",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: external
    ? undefined
    : {
        command: "node scripts/serve.mjs",
        env: { PORT: port },
        url: baseURL,
        timeout: 15000,
      },
});
