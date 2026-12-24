# Flora releases

## Unreleased

- Keeps Trace on the selected account when a second click lands on the previous card during navigation.
- Tests the static export at the domain root and under `/flora/` before publishing the root build to GitHub Pages.
- Adds a [self-hosted explorer](docs/LIVE.md) with an ordered Go indexer, PostgreSQL, same-origin UI and [read API](docs/API.md).
- Preserves exact FLO amounts, application messages and output zero. Reconciles chain replacements and resumes from committed history.
- Lets browser apps on other origins read the live API.
- Returns complete unspent lists of up to 10,000 outputs from `/api/utxo/{address}` when the client sends no `pageSize`.
- Shows a preview card when a page of the static explorer is shared as a link.
- Renames the Go module to `github.com/init0-lux/flora`, matching the repository.
- Separates incomplete history and unavailable data from known zero balances. Keeps the static deployment independent.

## 1.0.0 · Static explorer

- Adds the Field Guide interface, hash illustrations, command search, local bookmarks and display preferences.
- Publishes separate mainnet and synthetic editions with direct links, block timelines, exact amounts, CSV export and historical network charts.
- Links funding outputs to spending inputs. Address pages distinguish known balances from changes within coverage.
- Adds a reviewed FLO Data browser and synthetic FloCard account and revision views with branching references and comparison.
- Ships a standalone Docker demo, static host instructions and browser tests. The live Go services remain a separate development path.
