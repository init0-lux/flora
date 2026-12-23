# Reviewed FLO mainnet snapshot

`mainnet-v1` covers FLO mainnet blocks 8,632,169–8,632,199 inclusive. It contains 31 canonical blocks, 42 confirmed transactions and one spend between included transactions. The funding transaction is in block 8,632,197 and its output is spent in the cutoff block. The busiest block contains eight transactions.

The source is [FloCard Blockbook v2](https://blockbook.flocard.app/api/v2/block/8632197). The [RanchiMall Blockbook height endpoint](https://blockbook.ranchimall.net/api/blockheight/8632199) independently returned the same cutoff hash. The review manifest pins the cutoff and the first block's parent. Amounts are exact integer base units read from the source's string fields.

The import retains one reviewed public mining pool announcement. It marks 11 nonempty fields withheld and 30 fields empty. The allowlist pins the approved text by transaction ID and SHA-256 digest. Raw transaction hex, coinbase bytes, input scripts and arbitrary output script bytes are excluded. Neighboring blocks with sensitive material were outside the selected interval. The snapshot contains no approved FloCard Trace payloads or predecessor records. Use the synthetic edition for Trace, complete address balance and large-block examples.

Blockbook supplies amounts and address attribution when available for the 16 inputs funded before the interval. The private intake contains the spending transaction's input script, so the importer labels the earlier output's script class unknown. Script details shown for included outputs come from the source. Address activity is limited to the selected interval and complete opening balances are unavailable.

## Regenerate

Keep private intake files outside the repository. Fetch one complete Blockbook v2 JSON document per height via the source endpoint and save each as `<height>.json` in the intake directory. Use a source that serves the pinned branch and all transactions per block in one response.

```sh
python3 apps/frontend/snapshot/import-mainnet.py /path/to/private-intake \
  --output /path/to/private-intake/candidate.json
cmp /path/to/private-intake/candidate.json apps/frontend/snapshot/mainnet.json
```

The importer validates coverage, parent hashes, transaction membership, outpoint accounting and the reviewed examples. The command compares the reduced file with the committed edition. If it differs, inspect the source and review manifest before proceeding. Omitting `--output` overwrites the committed source. The packaged edition can build from the reviewed file without network access.

## Review boundary

The build verifies the approved message digests and the reduced source digest in `mainnet-review.json`. The latter covers the UTF-8 encoding of `JSON.stringify` on the parsed snapshot, including key order. It detects changes to a reviewed edition. It does not independently verify blockchain consensus or establish redistribution rights. Review any new intake separately and publish changed records under a new edition ID.
