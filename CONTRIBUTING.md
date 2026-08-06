# Contributing to Flora

Start with the [product requirements](docs/PRD.md) and [frontend setup](apps/frontend/README.md). Include the route, edition, expected result and steps to reproduce a bug. Use fictional records for screenshots of potentially personal data.

## Before a change

- Keep read-only exploration usable without optional art or Trace. Check long IDs, keyboard focus, narrow screens and dark mode.
- Use full typed identifiers in links. Keep values in integer base units. Preserve unknowns, exact output indexes and the snapshot cutoff.
- Put reproducible examples in the [garden fixture](apps/frontend/src/lib/garden.ts). Avoid committing raw API responses, credentials, private intake files or unreviewed payloads.
- A published edition is immutable. Give changed records a new ID and retain the prior release for shared URLs. Follow the [source review](apps/frontend/snapshot/README.md) and [hosting guide](docs/DEPLOYMENT.md).

## Checks

From `apps/frontend`, run `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e` with Playwright Chromium installed. Include a regression test for changed behavior. For visual changes, include desktop and phone screenshots. For Go changes, run `go test ./...` and `go vet ./...` at the repository root and describe any external services used.

Report a sensitive data exposure privately to the maintainer. Avoid reproducing the content in a public issue.
