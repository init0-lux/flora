# Deploy Flora's static explorer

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

## Legacy live services

The root `docker-compose.yml` defines the separate live-service stack. The static explorer build reads bundled data and runs with its own demo Compose file. The legacy API and indexer remain development surfaces. The [release specification](prd/release.md) lists the infrastructure, data coverage, and parity checks for a live deployment.
