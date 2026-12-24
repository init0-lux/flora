package live

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/init0-lux/flora/packages/flo"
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

func (c *chain) GetRawTransaction(_ context.Context, txid string) (*flo.Transaction, error) {
	if txid == id(321) {
		return &flo.Transaction{TxID: txid, Size: 250}, nil
	}
	for _, b := range c.blocks {
		var txs []flo.Transaction
		if err := json.Unmarshal(b.Tx, &txs); err != nil {
			return nil, err
		}
		for _, t := range txs {
			if t.TxID == txid {
				return &t, nil
			}
		}
	}
	return nil, missing
}

func TestPartialHistory(t *testing.T) {
	ctx := context.Background()
	db := testDB(t)
	c := new(chain)
	c.add(1, 0)
	c.add(2, 0)
	c.add(3, 2)
	i, err := New(ctx, db, c, "regtest", 2)
	if err != nil {
		t.Fatal(err)
	}
	syncAll(t, i)
	api := i.Handler()
	for path, want := range map[string]int{
		"/api/v1/address/Fsender":   200,
		"/api/v1/tx/" + id(203):     200,
		"/api/v1/utxo/Fsender":      200,
		"/api/v1/block/1":           404,
		"/api/address/Fsender":      503,
		"/api/v1/search/" + id(321): 200,
	} {
		w := httptest.NewRecorder()
		api.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		var data object
		if w.Code != want || json.Unmarshal(w.Body.Bytes(), &data) != nil {
			t.Fatalf("%s: %d %s", path, w.Code, w.Body)
		}
		switch path {
		case "/api/v1/address/Fsender":
			if data["balance"] != nil || data["spent"] != "100000000" {
				t.Fatal(data)
			}
		case "/api/v1/utxo/Fsender":
			if data["complete"] != false {
				t.Fatal(data)
			}
		case "/api/v1/search/" + id(321):
			if data["path"] != "/mempool/"+id(321) {
				t.Fatal(data)
			}
		}
	}
	if _, err := New(ctx, db, c, "regtest", 0); err == nil {
		t.Fatal("reopened a partial database as full history")
	}
	if _, err := New(ctx, db, c, "main", 2); err == nil {
		t.Fatal("reopened a different network")
	}
}

// Exercise every documented versioned route against the same indexed fixture.
func TestOpenAPIReads(t *testing.T) {
	var spec struct {
		Paths map[string]struct {
			Get struct {
				Responses map[string]struct {
					Content map[string]struct {
						Schema struct {
							Ref string `json:"$ref"`
						}
					}
				}
			}
		}
		Components struct {
			Schemas map[string]struct{ Required []string }
		}
	}
	raw, err := os.ReadFile("../../docs/api-v1.json")
	if err != nil {
		t.Fatal(err)
	}
	if err = json.Unmarshal(raw, &spec); err != nil || len(spec.Paths) != 15 {
		t.Fatal("unexpected API inventory", err)
	}
	pool := testDB(t)
	c := new(chain)
	c.add(1, 0)
	c.add(2, 0)
	c.add(3, 2)
	idx, err := New(context.Background(), pool, c, "regtest", 0)
	if err != nil {
		t.Fatal(err)
	}
	syncAll(t, idx)
	api := idx.Handler()
	for route, op := range spec.Paths {
		t.Run(route, func(t *testing.T) {
			txid := id(203)
			if strings.HasPrefix(route, "/mempool/") {
				txid = id(321)
			}
			path := strings.NewReplacer("{id}", id(2), "{height}", "1", "{hash}", id(3), "{address}", "Fsender", "{txid}", txid, "{query}", id(203)).Replace(route)
			w := httptest.NewRecorder()
			api.ServeHTTP(w, httptest.NewRequest("GET", "/api/v1"+path, nil))
			var body object
			if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &body) != nil {
				t.Fatalf("%s: %d %s", path, w.Code, w.Body)
			}
			ref := op.Get.Responses["200"].Content["application/json"].Schema.Ref
			schema, ok := spec.Components.Schemas[strings.TrimPrefix(ref, "#/components/schemas/")]
			if !ok || len(schema.Required) == 0 {
				t.Fatal("missing response schema", ref)
			}
			for _, key := range schema.Required {
				if _, ok := body[key]; !ok {
					t.Errorf("missing %s", key)
				}
			}
		})
	}
}
