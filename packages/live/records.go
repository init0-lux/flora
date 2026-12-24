package live

import (
	"encoding/json"
	"fmt"
	"strconv"

	"github.com/init0-lux/flora/packages/flo"
	"github.com/jackc/pgx/v5"
)

func units(n int64) string { return strconv.FormatInt(n, 10) }
func (d reader) transaction(id string) (object, error) {
	var body []byte
	var total, height, stamp int64
	var pos int
	var block string
	err := d.QueryRow(d, `SELECT t.body,t.total,t.height,t.pos,b.hash,b.stamp FROM live.txs t JOIN live.blocks b USING(height) WHERE t.txid=$1`, id).Scan(&body, &total, &height, &pos, &block, &stamp)
	if err != nil {
		return nil, err
	}
	var t flo.Transaction
	if err = json.Unmarshal(body, &t); err != nil {
		return nil, err
	}
	vin := make([]object, len(t.Vin))
	for n, v := range t.Vin {
		vin[n] = object{"sequence": v.Sequence, "addresses": []string{}}
		if v.Coinbase != "" {
			vin[n]["coinbase"] = v.Coinbase
			continue
		}
		vin[n]["txid"] = v.TxID
		vin[n]["vout"] = v.Vout
		vin[n]["scriptSig"] = v.ScriptSig
		vin[n]["txinwitness"] = v.TxInWitness
	}
	vout := make([]object, len(t.Vout))
	for n, v := range t.Vout {
		if v.ScriptPubKey.Addresses == nil {
			v.ScriptPubKey.Addresses = []string{}
		}
		vout[n] = object{"n": n, "value": v.Value, "units": units(int64(v.Value)), "scriptPubKey": object{"addresses": v.ScriptPubKey.Addresses, "type": v.ScriptPubKey.Type, "hex": v.ScriptPubKey.Hex}, "spendableScript": v.ScriptPubKey.Type != "nulldata" && height != 0}
	}
	rows, err := d.Query(d, `SELECT n,amount,address,prev,vout FROM live.spends WHERE txid=$1`, id)
	if err != nil {
		return nil, err
	}
	var inputs int64
	count := 0
	var n int
	var val int64
	var addr *string
	var prev string
	var out int
	_, err = pgx.ForEachRow(rows, []any{&n, &val, &addr, &prev, &out}, func() error {
		if n < 0 || n >= len(vin) || prev != t.Vin[n].TxID || int64(out) != t.Vin[n].Vout {
			return fmt.Errorf("input mismatch")
		}
		count++
		inputs += val
		vin[n]["value"] = flo.Coins(val)
		vin[n]["units"] = units(val)
		if addr != nil {
			vin[n]["addresses"] = []string{*addr}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	var fee any
	if pos != 0 {
		if count != len(vin) || inputs < total {
			return nil, fmt.Errorf("unresolved inputs")
		}
		fee = units(inputs - total)
	}
	rows, err = d.Query(d, "SELECT vout,txid,n FROM live.spends WHERE prev=$1", id)
	if err != nil {
		return nil, err
	}
	var spender string
	_, err = pgx.ForEachRow(rows, []any{&out, &spender, &n}, func() error {
		if out < 0 || out >= len(vout) {
			return fmt.Errorf("output mismatch")
		}
		vout[out]["spentBy"] = object{"txid": spender, "input": n}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return object{"txid": id, "hash": t.Hash, "height": height, "blockheight": height, "blockhash": block, "position": pos, "time": stamp, "confirmations": d.height - height + 1, "vin": vin, "vout": vout, "version": t.Version, "locktime": t.LockTime, "size": t.Size, "vsize": t.VSize, "floData": t.FloData, "total": units(total), "fee": fee}, nil
}

// Aggregate at transaction granularity so change and multiple inputs don't
// count the same transaction twice. Genesis outputs cannot enter the UTXO set.
const movements = `WITH movements AS (
 SELECT txid, amount AS credit,0::bigint AS debit FROM live.outputs WHERE address=$1
 UNION ALL SELECT txid,0,amount FROM live.spends WHERE address=$1
), activity AS (
 SELECT txid,sum(credit) AS received,sum(debit) AS spent FROM movements GROUP BY txid
) `

func (d reader) address(address string, legacy bool) (object, error) {
	var received, spent int64
	var count int64
	err := d.QueryRow(d, movements+`SELECT count(*),coalesce(sum(received),0)::bigint,coalesce(sum(spent),0)::bigint FROM activity`, address).Scan(&count, &received, &spent)
	if err != nil {
		return nil, err
	}
	if count == 0 {
		return nil, missing
	}
	rows, err := d.Query(d, movements+`SELECT t.txid,t.height,t.pos AS position,b.stamp AS time,t.has_data AS "hasData",t.total::text AS total,t.size,a.received::text AS received,a.spent::text AS spent,(a.received-a.spent)::text AS net FROM activity a JOIN live.txs t USING(txid) JOIN live.blocks b USING(height) ORDER BY t.height DESC,t.pos DESC LIMIT $2 OFFSET $3`, address, d.limit, d.offset())
	if err != nil {
		return nil, err
	}
	items, err := pgx.CollectRows(rows, pgx.RowToMap)
	if err != nil {
		return nil, err
	}
	p := d.pageOf(items, len(items), count)
	p["address"] = address
	p["received"] = units(received)
	p["spent"] = units(spent)
	p["net"] = units(received - spent)
	p["balance"] = nil
	if d.index.start == 0 {
		p["balance"] = units(received - spent)
	}
	if legacy {
		txs := make([]object, 0, len(items))
		for _, row := range items {
			item, e := d.transaction(row["txid"].(string))
			if e != nil {
				return nil, e
			}
			txs = append(txs, item)
		}
		delete(p, "items")
		p["txs"] = txs
		p["txApperances"] = count
		p["balance"] = flo.Coins(received - spent)
		p["totalReceived"] = flo.Coins(received)
		p["totalSent"] = flo.Coins(spent)
	}
	return p, nil
}

// The compatibility route returns whole lists. Larger ones are refused, never truncated.
const maxLegacyUTXO = 10000

func (d reader) utxos(address string, legacy bool) (any, error) {
	const from = ` FROM live.outputs o JOIN live.txs t USING(txid) WHERE o.address=$1 AND NOT EXISTS (SELECT FROM live.spends s WHERE s.prev=o.txid AND s.vout=o.n)`
	var total int64
	err := d.QueryRow(d, "SELECT count(*)"+from, address).Scan(&total)
	if err != nil {
		return nil, err
	}
	if total == 0 {
		var known bool
		if err = d.QueryRow(d, "SELECT EXISTS(SELECT FROM live.outputs WHERE address=$1 UNION ALL SELECT FROM live.spends WHERE address=$1)", address).Scan(&known); err != nil {
			return nil, err
		}
		if !known {
			return nil, missing
		}
	}
	if legacy && !d.req.URL.Query().Has("pageSize") {
		d.limit = maxLegacyUTXO
	}
	if legacy && total > int64(d.limit) {
		return nil, problem{422, "Use the paginated UTXO endpoint for this address."}
	}
	if legacy && d.page != 1 {
		return nil, bad
	}
	rows, err := d.Query(d, `SELECT o.txid,o.n AS vout,o.amount::text AS units,t.height,($2::bigint-t.height+1) AS confirmations`+from+` ORDER BY t.height DESC,t.pos DESC,o.n LIMIT $3 OFFSET $4`, address, d.height, d.limit, d.offset())
	if err != nil {
		return nil, err
	}
	items, err := pgx.CollectRows(rows, pgx.RowToMap)
	if err != nil {
		return nil, err
	}
	if legacy {
		for _, row := range items {
			n, e := strconv.ParseInt(row["units"].(string), 10, 64)
			if e != nil {
				return nil, e
			}
			row["amount"] = flo.Coins(n)
		}
		return items, nil
	}
	p := d.pageOf(items, len(items), total)
	p["complete"] = d.index.start == 0
	return p, nil
}
