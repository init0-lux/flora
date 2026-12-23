# Contributing to Flora

For a bug report, include the build (static or live), revision, steps to reproduce, expected result and what happened. For UI issues, add the browser and viewport. Use a synthetic example if a URL or screenshot could identify someone. Follow [private reporting](SECURITY.md) for sensitive issues.

## Static explorer

Start with the [frontend setup and code map](apps/frontend/README.md). Use the [garden fixture](apps/frontend/src/lib/garden.ts) for reproducible examples. The static site needs no Go services.

From `apps/frontend`, install dependencies and Chromium once. Run the following checks after editing. Playwright serves the **last export** from `out/`, so rebuild before testing a UI change.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm lint && pnpm typecheck && pnpm test
pnpm build && pnpm e2e
```

For links, routing or asset changes, also run the [subpath checks](docs/DEPLOYMENT.md#validate-the-hosted-copy). They replace the root export. Run `pnpm build` again with the base path unset to restore it.

Keep ordinary lookups usable with Trace and artwork disabled. Check keyboard focus, long identifiers, narrow screens and dark mode. A published edition is immutable. Follow the [source review](apps/frontend/snapshot/README.md) before adding a new one and keep earlier links working.

## Live explorer

The current service starts in [apps/live](apps/live/main.go). Its [indexer and read API](packages/live) use PostgreSQL directly. The original scanner, writer and Fiber API belong to the legacy stack.

With Go 1.25, run these from the repository root.

```sh
go vet ./...
go test ./...
```

**Database tests skip when `FLORA_TEST_DATABASE_URL` is unset.** For indexing or API changes, point it at a disposable PostgreSQL 17 database and run `go test -race -count=1 ./packages/live ./packages/flo`. The [live checks](docs/LIVE.md#test-locally) explain the separate node and browser tests. Update the [API guide](docs/API.md) and [OpenAPI document](docs/api-v1.json) when the contract changes.

## Pull requests

Explain the user-visible change, how to reproduce the old behavior and which checks you ran. Add a regression test for a fix. Include desktop and phone screenshots for visual changes. Describe any service, node or dataset needed to repeat the test.

Preserve full identifiers, integer base units and exact output indexes. Keep an unknown balance distinct from zero. A reference in a message and a payment input describe different relationships.
