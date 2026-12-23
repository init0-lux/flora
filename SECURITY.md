# Reporting a vulnerability or exposed data

Use **Report a vulnerability** on the [repository security page](https://github.com/init0-lux/flora/security) if available. If that option is missing, [open an issue](https://github.com/init0-lux/flora/issues/new) asking the maintainer for a private reporting channel. Leave the affected URL, identifiers and technical details out of the public request.

In private, include the affected commit or snapshot edition, whether the problem affects the static site or a self-hosted instance, and the smallest steps that show the impact. For a withdrawn or sensitive message, identify the affected edition and location without copying the payload.

Keep RPC credentials, database dumps, raw intake files and browser traces private. A trace can include page contents and search terms. For an incident confined to a self-hosted deployment, contact its operator directly.

See the [snapshot review boundary](apps/frontend/snapshot/README.md#review-boundary) for published data and the [operator guide](docs/LIVE.md#browser-and-api) for live access and message handling.
