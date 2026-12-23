# Flora frontend

Next.js App Router exports a static explorer with a shared, typed snapshot index. Inter, Source Serif 4 and JetBrains Mono are served locally. All snapshot reads work without a runtime API.

For the [live installation](../../docs/LIVE.md), `pnpm build:live` exports a separate entry point under `live/out/`. The Go service owns record routes and same-origin API requests. The live build shares fonts, theme and botanical components. Publish only `out/` to a static host.

## Development

From this directory, use Node.js 22 or 24 with pnpm 10.28.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [the development site](http://localhost:3000). The root loads the historical edition. The [synthetic edition](http://localhost:3000/s/garden-v1/) includes Trace and complete balance examples.

## Verify and preview

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm e2e
pnpm start
```

The production preview listens on [localhost:8080](http://127.0.0.1:8080). Set `PORT` to change it. The test runner starts its own static server unless `FLORA_TEST_ORIGIN` points at a running site. On Linux, Playwright may also require its system dependencies.

CI uses the [Playwright image](https://playwright.dev/docs/docker) with Chromium preinstalled. When updating `@playwright/test`, match the image tag in the [static workflow](../../.github/workflows/explorer.yml) to the new package version.

For a subpath, set `NEXT_PUBLIC_BASE_PATH=/flora` for the build, preview and tests. Each build replaces `out/`. The output to publish is `out/`. See [deployment](../../docs/DEPLOYMENT.md) for the hosting contract.

With the Docker demo running, use `pnpm measure` for the throttled mobile check and `pnpm screenshots` to regenerate the README images. Both default to the local root on port 8080.

## Implementation map

| Area | Start here |
| --- | --- |
| Editions and route inventory | [catalog.ts](src/lib/catalog.ts), [static route](src/app/s/%5Bedition%5D/%5B%5B...route%5D%5D/page.tsx) |
| Data checks and exact arithmetic | [validate.ts](src/lib/validate.ts), [snapshot.ts](src/lib/snapshot.ts), [unit tests](tests) |
| Field Guide and navigation | [global styles](src/app/globals.css), [shell](src/components/explorer/shell.tsx), [artwork](src/components/botanical.tsx) |
| Search, filters, exports | [resolver](src/lib/search.ts), [collection controls](src/components/explorer/collection.tsx) |
| Blocks, transactions and addresses | [pages](src/components/explorer), [browser journeys](e2e) |
| Card history | [Trace panel](src/components/trace), [fixture adapter](src/lib/trace.ts) |
| Publication | [manifest generator](scripts/publish.ts), [export verifier](scripts/check-export.ts), [source notes](snapshot/README.md) |

Both small sources fit in local browser modules. The static build computes the same deterministic index for rendering. Page code is split by route and the Trace inspector loads on request. For larger editions, split the data into indexed shards before increasing the capture window. Keep the edition ID in shared URLs and use the full hash to link to a specific block.
