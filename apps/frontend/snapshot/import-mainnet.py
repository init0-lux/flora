#!/usr/bin/env python3
"""Create the public mainnet snapshot from a private Blockbook v2 intake."""

import argparse
import hashlib
import json
from pathlib import Path
import re


ID = re.compile(r"[a-f0-9]{64}")
AMOUNT = re.compile(r"0|[1-9][0-9]*")


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def outpoint_fields(output, script):
    value = output["value"]
    require(isinstance(value, str) and AMOUNT.fullmatch(value), "Invalid base-unit amount")
    addresses = output.get("addresses") or []
    fields = {
        "value": value,
        "address": addresses[0] if output["isAddress"] and len(addresses) == 1 else None,
        "scriptType": script["type"],
    }
    safe_script_patterns = {
        "pubkeyhash": r"76a914[a-f0-9]{40}88ac",
        "scripthash": r"a914[a-f0-9]{40}87",
        "pubkey": r"(?:21(?:02|03)[a-f0-9]{64}|4104[a-f0-9]{128})ac",
        "witness_v0_keyhash": r"0014[a-f0-9]{40}",
        "witness_v0_scripthash": r"0020[a-f0-9]{64}",
    }
    pattern = safe_script_patterns.get(script["type"])
    if pattern and re.fullmatch(pattern, script["hex"]):
        fields["scriptHex"] = script["hex"]
    return fields


def digest(payload):
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def import_window(intake, review):
    blocks = []
    transactions = []
    outputs = {}
    previous = {}
    consumed = set()
    seen_transactions = set()
    payload_ids = set()
    examples = dict(review["examples"])
    approved = review["reviewed"]
    for height in range(review["firstHeight"], review["cutoffHeight"] + 1):
        block = json.loads((intake / f"{height}.json").read_text())
        require(block["height"] == height and ID.fullmatch(block["hash"]), f"Invalid block {height}")
        require(block["previousBlockHash"] == (blocks[-1]["hash"] if blocks else review["parentHash"]), f"Noncanonical parent at {height}")
        require(block["totalPages"] == 1 and len(block["txs"]) == block["txCount"], f"Incomplete transactions at {height}")
        summary = {key: block[key] for key in ("height", "hash", "time", "size", "bits", "difficulty", "nonce", "merkleRoot", "version")}
        summary["nonce"] = int(summary["nonce"])
        summary["previousHash"] = block["previousBlockHash"]
        summary["txids"] = []
        blocks.append(summary)
        for position, tx in enumerate(block["txs"]):
            raw = tx["coinSpecificData"]
            txid = tx["txid"]
            require(ID.fullmatch(txid) and txid not in seen_transactions, "Invalid or duplicate transaction ID")
            require(raw["txid"] == txid and tx["blockHeight"] == height and tx["blockHash"] == block["hash"], f"Incorrect block membership for {txid}")
            seen_transactions.add(txid)
            summary["txids"].append(txid)
            coinbase = len(tx["vin"]) == 1 and "coinbase" in tx["vin"][0]
            require(coinbase == (position == 0), f"Incorrect coinbase order at {height}")
            inputs = []
            value_in = 0
            for index, vin in enumerate(tx["vin"]):
                require(vin["n"] == index, f"Invalid input order for {txid}")
                if coinbase:
                    inputs.append({"coinbase": True})
                    continue
                outpoint = (vin["txid"], vin.get("vout", 0))
                require(ID.fullmatch(outpoint[0]) and isinstance(outpoint[1], int) and outpoint[1] >= 0, "Invalid previous outpoint")
                require(outpoint not in consumed, f"Duplicate spend of {outpoint}")
                consumed.add(outpoint)
                if outpoint in outputs:
                    resolved = outputs[outpoint]
                    require(vin.get("value") == resolved["value"], f"Inconsistent previous output {outpoint}")
                else:
                    require(outpoint[0] not in seen_transactions, f"Missing included output {outpoint}")
                    # Blockbook expands earlier inputs with their previous script and value.
                    addresses = vin.get("addresses") or []
                    resolved = {
                        "txid": outpoint[0],
                        "index": outpoint[1],
                        "value": vin["value"],
                        "address": addresses[0] if vin["isAddress"] and len(addresses) == 1 else None,
                        "scriptType": "unknown",
                    }
                    require(AMOUNT.fullmatch(resolved["value"]), f"Invalid previous amount {outpoint}")
                    previous[outpoint] = resolved
                value_in += int(resolved["value"])
                inputs.append({"txid": outpoint[0], "index": outpoint[1], "sequence": vin["sequence"]})
            tx_outputs = []
            require(len(tx["vout"]) == len(raw["vout"]), f"Mismatched output counts for {txid}")
            for index, (vout, raw_output) in enumerate(zip(tx["vout"], raw["vout"])):
                require(vout["n"] == raw_output["n"] == index, f"Invalid output order for {txid}")
                output = outpoint_fields(vout, raw_output["scriptPubKey"])
                tx_outputs.append(output)
                outputs[(txid, index)] = output
            value_out = sum(int(output["value"]) for output in tx_outputs)
            require(str(value_out) == tx["value"] and (coinbase or (value_in >= value_out and str(value_in - value_out) == tx["fees"])), f"Invalid accounting for {txid}")
            if "floData" not in raw:
                data = {"state": "unknown"}
            elif not raw["floData"]:
                data = {"state": "empty"}
            else:
                payload_ids.add(txid)
                payload = raw["floData"]
                data = {"state": "withheld"}
                if txid in approved:
                    require(digest(payload) == approved[txid], f"Message review mismatch for {txid}")
                    data = {"state": "reviewed", "text": payload}
            transactions.append({
                "txid": txid, "hash": raw["hash"], "height": height, "position": position,
                "version": tx["version"], "locktime": raw["locktime"], "size": tx["size"], "vsize": tx["vsize"],
                "inputs": inputs, "outputs": tx_outputs, "data": data,
            })
    require(blocks[-1]["hash"] == review["cutoffHash"], "Cutoff hash mismatch")
    require(approved.keys() <= payload_ids, "Reviewed payload missing")
    require(previous.keys().isdisjoint(outputs), "Previous output created inside the snapshot")
    require(all(txid not in seen_transactions for txid, _ in previous), "Previous input points to a later included transaction")
    require(any(tx["txid"] == examples["message"] and tx["data"]["state"] == "reviewed" for tx in transactions), "Invalid message example")
    require(any(tx["txid"] == examples["spend"] for tx in transactions) and any(txid == examples["spend"] for txid, _ in consumed), "Invalid spend example")
    require(any(block["height"] == examples["coinbase"] and len(block["txids"]) == 1 for block in blocks), "Invalid coinbase example")
    require(any(block["height"] == examples["busyBlock"] and len(block["txids"]) == max(len(row["txids"]) for row in blocks) for block in blocks), "Invalid busiest block example")
    require(examples["boundary"] == blocks[0]["height"], "Invalid boundary example")
    return {
        "manifest": {
            "id": "mainnet-v1", "network": "mainnet", "origin": "real",
            "firstHeight": blocks[0]["height"], "cutoffHeight": blocks[-1]["height"],
            "cutoffHash": blocks[-1]["hash"], "timeStart": min(b["time"] for b in blocks),
            "timeEnd": max(b["time"] for b in blocks),
            "source": "FLO mainnet via FloCard Blockbook v2",
            "examples": examples,
        },
        "blocks": blocks,
        "transactions": transactions,
        "previousOutputs": list(previous.values()),
        "openingBalances": {},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("intake", type=Path, help="Private directory with a complete <height>.json export")
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("mainnet.json"))
    options = parser.parse_args()
    review = json.loads(Path(__file__).with_name("mainnet-review.json").read_text())
    snapshot = import_window(options.intake, review)
    options.output.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
