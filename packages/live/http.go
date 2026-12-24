package live

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/init0-lux/flora/packages/flo"
	"github.com/jackc/pgx/v5"
)

type object = map[string]any
type problem struct {
	code    int
	message string
}

func (p problem) Error() string { return p.message }

var (
	bad         = problem{400, "Invalid identifier or query parameter."}
	missing     = problem{404, "No matching record in the indexed history."}
	down        = problem{503, "The live data source is unavailable. Try again shortly."}
	addrPattern = regexp.MustCompile("^[a-zA-Z0-9]{5,90}$")
)

type reader struct {
	context.Context
	pgx.Tx
	index       *Index
	height      int64
	hash        string
	page, limit int
	req         *http.Request
}

func send(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}
func number(value string, def, max int) (int, error) {
	if value == "" {
		return def, nil
	}
	n, err := strconv.Atoi(value)
	if err != nil || n < 1 || n > max {
		return 0, bad
	}
	return n, nil
}

func (i *Index) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) { send(w, 200, object{"alive": true}) })
	mux.HandleFunc("GET /ready", i.serve)
	mux.HandleFunc("GET /api/", func(w http.ResponseWriter, r *http.Request) {
		// Public chain data without cookies or credentials, so any origin may read it.
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Expose-Headers", "X-Flora-Tip")
		i.serve(w, r)
	})
	return mux
}
func (i *Index) serve(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
	defer cancel()
	tx, err := i.db.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		send(w, 503, object{"error": down.message})
		return
	}
	defer tx.Rollback(ctx)
	d := reader{Context: ctx, Tx: tx, index: i, req: r}
	d.height, d.hash, err = tip(ctx, tx)
	if err != nil {
		send(w, 503, object{"error": down.message})
		return
	}
	data, err := d.read()
	if err != nil {
		var p problem
		if errors.Is(err, pgx.ErrNoRows) {
			p = missing
		} else if !errors.As(err, &p) {
			p = down
		}
		send(w, p.code, object{"error": p.message})
		return
	}
	w.Header().Set("X-Flora-Tip", d.hash)
	send(w, 200, data)
}

func (d reader) status() object {
	d.index.mu.RLock()
	s := d.index.sample
	d.index.mu.RUnlock()
	state := s.state
	if state == "" {
		state = "starting"
	} else if state != "unavailable" && time.Since(s.observed) > 45*time.Second {
		state = "stale"
	}
	if state == "current" && (s.info.Blocks != d.height || s.info.BestBlockHash != d.hash || s.info.Headers != d.height) {
		state = "catching-up"
	}
	return object{"network": d.index.network, "state": state, "startHeight": d.index.start, "height": d.height, "hash": d.hash, "nodeHeight": s.info.Blocks, "nodeHash": s.info.BestBlockHash, "headers": s.info.Headers, "observed": s.observed, "fullHistory": d.index.start == 0 && d.height >= 0}
}
func (d reader) read() (any, error) {
	path := strings.TrimSuffix(d.req.URL.Path, "/")
	if path == "/ready" {
		status := d.status()
		if status["state"] != "current" {
			return nil, down
		}
		return status, nil
	}
	path = strings.TrimPrefix(path, "/api/")
	legacy := !strings.HasPrefix(path, "v1/")
	path = strings.TrimPrefix(path, "v1/")
	if !legacy && (path == "status" || path == "network") {
		return d.status(), nil
	}
	if d.height < 0 {
		return nil, down
	}
	if legacy && (d.index.start != 0 || d.status()["state"] != "current") {
		return nil, down
	}
	params := d.req.URL.Query()
	if pin := params.Get("tip"); pin != "" && pin != d.hash {
		return nil, problem{409, "The indexed tip changed. Reload from the first page."}
	}
	var err error
	d.page, err = number(params.Get("page"), 1, 10000000)
	if err != nil {
		return nil, err
	}
	key := "limit"
	if legacy {
		key = "pageSize"
	}
	d.limit, err = number(params.Get(key), 25, 100)
	if err != nil {
		return nil, err
	}
	parts := strings.Split(path, "/")
	kind := parts[0]
	if len(parts) == 1 && !legacy {
		switch kind {
		case "blocks":
			return d.blocks()
		case "txs":
			return d.list("", nil, false)
		case "data":
			return d.list("t.has_data", nil, false)
		case "mempool":
			return d.pending("")
		}
	}
	if len(parts) < 2 || len(parts) > 3 {
		return nil, missing
	}
	id := parts[1]
	if len(parts) == 3 && (legacy || parts[2] != "txs" || kind != "address" && kind != "block") {
		return nil, missing
	}
	switch kind {
	case "block", "block-height":
		if legacy {
			return nil, missing
		}
		if len(parts) == 3 {
			if !hashPattern.MatchString(id) {
				return nil, bad
			}
			var h int64
			if err = d.QueryRow(d, "SELECT height FROM live.blocks WHERE hash=$1", id).Scan(&h); err != nil {
				return nil, err
			}
			return d.list("t.height=$1", h, true)
		}
		return d.block(id)
	case "tx":
		if !hashPattern.MatchString(id) {
			return nil, bad
		}
		return d.transaction(id)
	case "address", "utxo":
		if !addrPattern.MatchString(id) {
			return nil, bad
		}
		if kind == "utxo" {
			return d.utxos(id, legacy)
		}
		return d.address(id, legacy)
	case "search":
		if legacy {
			return nil, missing
		}
		return d.search(id)
	case "mempool":
		if legacy || !hashPattern.MatchString(id) {
			return nil, bad
		}
		return d.pending(id)
	}
	return nil, missing
}

func (d reader) search(id string) (object, error) {
	if len(id) < 64 {
		if n, e := strconv.ParseInt(id, 10, 64); e == nil {
			if n < 0 {
				return nil, bad
			}
			var h int64
			if err := d.QueryRow(d, "SELECT height FROM live.blocks WHERE height=$1", n).Scan(&h); err != nil {
				return nil, err
			}
			return object{"path": "/block/" + strconv.FormatInt(h, 10)}, nil
		}
	}
	if hashPattern.MatchString(strings.ToLower(id)) {
		var kind string
		err := d.QueryRow(d, "SELECT 'tx' FROM live.txs WHERE txid=$1 UNION ALL SELECT 'block' FROM live.blocks WHERE hash=$1", strings.ToLower(id)).Scan(&kind)
		if errors.Is(err, pgx.ErrNoRows) {
			pool, e := d.pool()
			if e != nil {
				return nil, e
			}
			if _, ok := pool[strings.ToLower(id)]; ok {
				return object{"path": "/mempool/" + strings.ToLower(id)}, nil
			}
		}
		if err != nil {
			return nil, err
		}
		return object{"path": "/" + kind + "/" + strings.ToLower(id)}, nil
	}
	if !addrPattern.MatchString(id) {
		return nil, bad
	}
	var found bool
	err := d.QueryRow(d, "SELECT EXISTS(SELECT FROM live.outputs WHERE address=$1 UNION ALL SELECT FROM live.spends WHERE address=$1)", id).Scan(&found)
	if err != nil {
		return nil, err
	}
	if !found {
		return nil, missing
	}
	return object{"path": "/address/" + id}, nil
}
func (d reader) offset() int { return (d.page - 1) * d.limit }
func (d reader) pageOf(items any, length int, total int64) object {
	p := object{"items": items, "page": d.page, "limit": d.limit, "itemsOnPage": length, "tip": d.hash, "hasNext": int64(d.offset()+length) < total}
	if total >= 0 {
		p["total"] = total
		p["totalPages"] = max(1, (total+int64(d.limit)-1)/int64(d.limit))
	}
	return p
}
func (d reader) blocks() (object, error) {
	rows, err := d.Query(d, `SELECT height,hash,stamp AS time,size,tx_count AS "txCount",difficulty FROM live.blocks WHERE height<=$1 ORDER BY height DESC LIMIT $2`, d.height-int64(d.offset()), d.limit)
	if err != nil {
		return nil, err
	}
	items, err := pgx.CollectRows(rows, pgx.RowToMap)
	if err != nil {
		return nil, err
	}
	return d.pageOf(items, len(items), d.height-d.index.start+1), nil
}
func (d reader) block(id string) (object, error) {
	where := "b.hash=$1"
	var arg any = id
	if !hashPattern.MatchString(id) {
		n, err := strconv.ParseInt(id, 10, 64)
		if err != nil || n < 0 {
			return nil, bad
		}
		where = "b.height=$1"
		arg = n
	}
	var meta flo.Block
	var next string
	var count int
	err := d.QueryRow(d, `SELECT b.metadata,coalesce(n.hash,''),b.tx_count FROM live.blocks b LEFT JOIN live.blocks n ON n.height=b.height+1 WHERE `+where, arg).Scan(&meta, &next, &count)
	if err != nil {
		return nil, err
	}
	p, err := d.list("t.height=$1", meta.Height, true)
	if err != nil {
		return nil, err
	}
	p["height"] = meta.Height
	p["hash"] = meta.Hash
	p["previousBlockHash"] = meta.PreviousBlockHash
	p["nextBlockHash"] = next
	p["time"] = meta.Time
	p["size"] = meta.Size
	p["difficulty"] = meta.Difficulty
	p["confirmations"] = d.height - meta.Height + 1
	p["txCount"] = count
	p["merkleRoot"] = meta.MerkleRoot
	p["nonce"] = meta.Nonce
	p["bits"] = meta.Bits
	p["version"] = meta.Version
	p["weight"] = meta.Weight
	p["chainwork"] = meta.Chainwork
	return p, nil
}

func (d reader) list(condition string, arg any, ascending bool) (object, error) {
	// The global feed uses one look-ahead row instead of counting the entire chain.
	args := []any{}
	where := ""
	if condition != "" {
		where = " WHERE " + condition
	}
	total := int64(-1)
	if arg != nil {
		args = append(args, arg)
		if err := d.QueryRow(d, "SELECT count(*) FROM live.txs t"+where, args...).Scan(&total); err != nil {
			return nil, err
		}
	}
	order := " ORDER BY t.height DESC,t.pos DESC"
	if ascending {
		order = " ORDER BY t.pos"
	}
	extra := ""
	if condition == "t.has_data" {
		extra = ",t.body"
	}
	rows, err := d.Query(d, `SELECT t.txid,t.height,t.pos AS position,b.stamp AS time,t.size,t.total::text AS total,t.has_data AS "hasData"`+extra+` FROM live.txs t JOIN live.blocks b ON b.height=t.height`+where+order+" LIMIT "+strconv.Itoa(d.limit+1)+" OFFSET "+strconv.Itoa(d.offset()), args...)
	if err != nil {
		return nil, err
	}
	items, err := pgx.CollectRows(rows, pgx.RowToMap)
	if err != nil {
		return nil, err
	}
	more := len(items) > d.limit
	if more {
		items = items[:d.limit]
	}
	if condition == "t.has_data" {
		for _, row := range items {
			raw, ok := row["body"].([]byte)
			if !ok {
				return nil, down
			}
			delete(row, "body")
			var t flo.Transaction
			if err = json.Unmarshal(raw, &t); err != nil {
				return nil, err
			}
			row["floData"] = t.FloData
		}
	}
	p := d.pageOf(items, len(items), total)
	p["hasNext"] = more
	return p, nil
}

func (d reader) pool() (map[string]flo.Pending, error) {
	// Avoid mixing an unverified node with records from a previous connection.
	state := d.status()["state"]
	if state != "current" && state != "catching-up" {
		return nil, down
	}
	return d.index.node.Mempool(d)
}

func (d reader) pending(id string) (object, error) {
	entries, err := d.pool()
	if err != nil {
		return nil, down
	}
	observed := time.Now()
	if id != "" {
		item, ok := entries[id]
		if !ok {
			return nil, problem{404, "This transaction is absent from the node’s mempool. It may have confirmed or been dropped."}
		}
		tx, err := d.index.node.GetRawTransaction(d, id)
		if err != nil || tx == nil || tx.TxID != id {
			return nil, down
		}
		if tx.Confirmations != 0 {
			return nil, problem{409, "The transaction left the mempool. Check the confirmed chain."}
		}
		return object{"transaction": tx, "fee": item.Fee, "observed": observed, "time": item.Time}, nil
	}
	ids := make([]string, 0, len(entries))
	for key := range entries {
		ids = append(ids, key)
	}
	sort.Slice(ids, func(a, b int) bool {
		l, r := entries[ids[a]], entries[ids[b]]
		if l.Time == r.Time {
			return ids[a] < ids[b]
		}
		return l.Time > r.Time
	})
	items := []object{}
	for _, key := range ids[min(len(ids), d.offset()):min(len(ids), d.offset()+d.limit)] {
		entry := entries[key]
		items = append(items, object{"txid": key, "time": entry.Time, "size": entry.Size, "fee": entry.Fee})
	}
	p := d.pageOf(items, len(items), int64(len(ids)))
	p["observed"] = observed
	return p, nil
}
