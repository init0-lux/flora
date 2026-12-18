package live

import (
	"context"
	"encoding/json"
	"github.com/init0/flora/packages/flo"
	"net/http"
	"net/http/httptest"
	"testing"
)

func (c *chain) Mempool(ctx context.Context) (map[string]flo.Pending, error) {
	return map[string]flo.Pending{id(321): {Size: 250}}, nil
}
func TestHTTP(t *testing.T) {
	pool := testDB(t)
	ctx := context.Background()
	c := new(chain)
	c.add(1, 0)
	c.add(2, 0)
	c.add(3, 2)
	i, err := New(ctx, pool, c, "regtest", 0)
	if err != nil {
		t.Fatal(err)
	}
	api := i.Handler()
	get := func(path string, want int) object {
		t.Helper()
		w := httptest.NewRecorder()
		api.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
		var data object
		if w.Code != want || json.Unmarshal(w.Body.Bytes(), &data) != nil {
			t.Fatalf("%s: %d %s", path, w.Code, w.Body.String())
		}
		return data
	}
	get("/ready", 503)
	syncAll(t, i)
	get("/ready", 200)
	get("/api/v1/tx/abc", 400)
	get("/api/v1/block-height/-1", 400)
	get("/api/v1/tx/"+id(999), 404)
	get("/api/v1/address/Fabsent", 404)
	get("/api/v1/txs?limit=10000", 400)
	get("/api/v1/txs?tip="+id(1), 409)
	get("/api/v1/block-height/0", 200)
	block := get("/api/v1/block/"+id(2), 200)
	if block["confirmations"] != float64(2) || block["nextBlockHash"] != id(3) {
		t.Fatal(block)
	}
	if get("/api/v1/block/"+id(3)+"/txs?page=2&limit=1", 200)["total"] != float64(2) {
		t.Fatal("page total")
	}
	tx := get("/api/tx/"+id(203), 200)
	input := tx["vin"].([]any)[0].(object)
	if input["vout"] != float64(0) || input["addresses"].([]any)[0] != "Fsender" || tx["fee"] != "1" || tx["floData"] != "ledger" || tx["locktime"] != float64(9) {
		t.Fatal(tx)
	}
	origin := get("/api/v1/tx/"+id(102), 200)
	if origin["vout"].([]any)[0].(object)["spentBy"].(object)["txid"] != id(203) {
		t.Fatal(origin)
	}
	acct := get("/api/v1/address/Fsender", 200)
	if acct["balance"] != "100000000" || acct["total"] != float64(3) {
		t.Fatal(acct)
	}
	if get("/api/v1/utxo/Fsender", 200)["total"] != float64(1) {
		t.Fatal("unspent count")
	}
	if len(get("/api/address/Fsender?details=txs&pageSize=1", 200)["txs"].([]any)) != 1 {
		t.Fatal("compatibility page")
	}
	if get("/api/v1/data", 200)["itemsOnPage"] != float64(1) {
		t.Fatal("messages")
	}
	get("/api/v1/search/"+id(203), 200)
	if get("/api/v1/mempool", 200)["items"].([]any)[0].(object)["fee"] != nil {
		t.Fatal("unknown fee")
	}
	if _, err := pool.Exec(ctx, "ALTER TABLE live.spends RENAME TO unavailable"); err != nil {
		t.Fatal(err)
	}
	get("/api/v1/address/Fsender", 503)
	get("/api/v1/tx/"+id(203), 503)
}
