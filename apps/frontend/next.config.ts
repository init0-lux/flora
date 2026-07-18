import type { NextConfig } from "next";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
if (basePath && !/^(\/[a-zA-Z0-9_-]+)+$/.test(basePath))
  throw Error("Use a path such as /flora without a trailing slash");
const config: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  devIndicators: false,
  experimental: { cpus: 4 },
};
export default config;
