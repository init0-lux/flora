# Deploy Flora's static explorer

## GitHub Pages

[flora.init0.eu.org](https://flora.init0.eu.org/) serves the snapshot at the domain root. In **Settings → Pages**, keep **Source** set to **GitHub Actions**. Publishing the repository root from a branch can show the README instead of the explorer.

The [Static explorer workflow](../.github/workflows/explorer.yml) builds and tests both the root and `/flora` versions. On a push to `main`, it uploads the tested root build from `apps/frontend/out/`. The `deploy` job waits for both checks before publishing to the `github-pages` environment. Pull requests run the checks without publishing. The live service and its credentials stay out of the artifact.

To redeploy, open **Actions → Static explorer → Run workflow** and select `main`. The final step checks the public homepage for Next.js assets and opens [block 8,632,197](https://flora.init0.eu.org/s/mainnet-v1/block/8632197/) directly. A failed check after deployment leaves the new site in place. To roll back, revert the offending change on `main` and let the workflow rebuild it.

For a fork, remove or replace the repository’s `CNAME` and configure your own domain in Pages settings. If the site lives under a project path such as `/flora/`, match all three places in [the workflow](../.github/workflows/explorer.yml).

1. Set the subpath matrix entry to the actual project path, without a trailing slash.
2. Change the artifact upload condition from `matrix.site == 'root'` to `matrix.site == 'subpath'`. Upload only one artifact.
3. Match the prefixed asset path, for example `src="/flora/_next/static/`, in the homepage check. The direct block check already uses the deployment URL, including its project path.

## Run the demo locally

From the repo root, run the static explorer with Docker Compose.

```sh
docker compose -f docker-compose.demo.yml up --build
```

Open [the local explorer](http://localhost:8080). Set `FLORA_DEMO_PORT` to change the host port if needed. The bundled mainnet edition uses the committed reviewed source. After building, the Nginx container serves the exported HTML and assets with a loopback port binding.

## Build for a static host

Use Node.js 24 and pnpm 10.28.0.

```sh
cd apps/frontend
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Publish the contents of `apps/frontend/out/`. Use a host that serves directory index files and returns the exported `404.html` with HTTP 404 for unmatched paths. Configure the custom error page on the production host. The local preview serves the same error page.

For a subpath deployment, set the path at build time and mount the export at the matching URL prefix.

```sh
NEXT_PUBLIC_BASE_PATH=/flora pnpm build
```

Keep the leading slash and omit the trailing slash in `NEXT_PUBLIC_BASE_PATH`. Serve the root entry and every nested path under `/flora/`, including its assets and custom error page.

## Publish and roll back

1. Start from the approved source and review manifest. The [mainnet source notes](../apps/frontend/snapshot/README.md) cover collection, validation, and payload exclusions.
2. Build the entire static export and stage it with the host's production routing and headers. Test root navigation, both block URL forms, a transaction and its spend target, address links and a missing path from cold visits. Verify that ordinary explorer actions use only the deployed origin.
3. Promote the staged directory atomically. Revalidate the root pointer and HTML on each visit. Fingerprinted assets can be cached immutably. The demo configuration in [nginx.demo.conf](../apps/frontend/nginx.demo.conf) illustrates these headers.
4. Preserve older pinned edition paths and all the assets they reference when promoting a new edition. Restore the previous root pointer and its complete export for rollback. Give a withdrawn edition's URLs a neutral error page and purge any copies under the host's control.

## Live installations

Follow the [live operator guide](LIVE.md) to run the dedicated Go explorer with PostgreSQL. The root `docker-compose.yml` is the legacy development stack. Each installation has its own build and data source.

## Validate the hosted copy

The default route and the pinned mainnet route both open the historical overview. The [synthetic demo](http://localhost:8080/s/garden-v1/) exercises recorded examples without contacting a node. After building or upgrading the Docker demo, run the following from `apps/frontend` with dependencies and Playwright Chromium installed.

```sh
FLORA_TEST_ORIGIN=http://127.0.0.1:8080 pnpm e2e
pnpm measure
```

Use the same revision as the published build. For `pnpm e2e`, set `FLORA_TEST_ORIGIN` to the origin without a trailing slash. Set `NEXT_PUBLIC_BASE_PATH` separately for a subpath. Playwright creates disposable browser contexts and downloads a CSV.

For `pnpm measure`, include any subpath in `FLORA_TEST_ORIGIN` itself. The mobile check throttles each new Chromium context and reports five samples per route. Enable gzip or Brotli for HTML, scripts, styles and JSON on your host.

For a subpath preview with the included server, use matching prefixes for every command.

```sh
export NEXT_PUBLIC_BASE_PATH=/flora
pnpm build
pnpm e2e
pnpm start
```

The preview is at [the mounted path](http://127.0.0.1:8080/flora/). Keep the exported `.nojekyll` file on GitHub Pages so underscore-prefixed framework assets survive publication. Root and subpath builds produce different asset URLs. Build separately for each destination.

Source licensing and historical data redistribution remain separate decisions. Review the [import policy](../apps/frontend/snapshot/README.md) and check generated notices in `out/third-party-notices.txt`. The site never requires private intake files at runtime.
