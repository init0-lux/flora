package live

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"testing"

	"github.com/init0-lux/flora/packages/flo"
	"github.com/jackc/pgx/v5/pgxpool"
)

type chain struct {
	*flo.Client
	blocks []*flo.Block
}

func (c *chain) GetBlockchainInfo(context.Context) (*flo.BlockchainInfo, error) {
	h := int64(len(c.blocks) - 1)
	return &flo.BlockchainInfo{Chain: "regtest", Blocks: h, Headers: h, BestBlockHash: c.blocks[h].Hash}, nil
}
func (c *chain) GetBlockHash(_ context.Context, h int64) (string, error) {
	return c.blocks[h].Hash, nil
}
func (c *chain) GetBlock(_ context.Context, hash string) (*flo.Block, error) {
	for _, b := range c.blocks {
		if b.Hash == hash {
			return b, nil
		}
	}
	return nil, fmt.Errorf("missing block")
}
func id(n int) string { return fmt.Sprintf("%064x", n) }
func (c *chain) add(n, prev int) {
	h := len(c.blocks)
	msg := "ledger"
	txs := []flo.Transaction{{TxID: id(n + 100), Size: 165, Vin: []flo.Vin{{Coinbase: "00"}}, Vout: []flo.Vout{{Value: 100000000, ScriptPubKey: flo.ScriptPubKey{Addresses: []string{"Fsender"}}}}}}
	if prev > 0 {
		txs = append(txs, flo.Transaction{TxID: id(n + 200), Size: 120, Version: 2, LockTime: 9, FloData: &msg, Vin: []flo.Vin{{TxID: id(prev + 100), Vout: 0}}, Vout: []flo.Vout{{Value: 99999999, ScriptPubKey: flo.ScriptPubKey{Addresses: []string{"Frecipient"}}}}})
	}
	raw, _ := json.Marshal(txs)
	b := &flo.Block{Hash: id(n), Height: int64(h), Tx: raw}
	if h > 0 {
		b.PreviousBlockHash = c.blocks[h-1].Hash
	}
	c.blocks = append(c.blocks, b)
}
func testDB(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("FLORA_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set FLORA_TEST_DATABASE_URL to a disposable database")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	// Refuse to touch an existing installation, even if a production URL was supplied.
	var exists bool
	if err = pool.QueryRow(ctx, "SELECT to_regnamespace('live') IS NOT NULL").Scan(&exists); err != nil || exists {
		t.Fatal("test requires an empty database", err)
	}
	t.Cleanup(func() {
		if _, err := pool.Exec(ctx, "DROP SCHEMA live CASCADE"); err != nil {
			t.Error(err)
		}
	})
	return pool
}
func syncAll(t *testing.T, i *Index) {
	t.Helper()
	for n := 0; n < 10; n++ {
		more, err := i.sync(context.Background())
		if err != nil {
			t.Fatal(err)
		}
		if !more {
			return
		}
	}
	t.Fatal("did not converge")
}
func TestProjection(t *testing.T) {
	ctx := context.Background()
	pool := testDB(t)
	c := new(chain)
	c.add(1, 0)
	c.add(2, 0)
	c.add(3, 2)
	i, err := New(ctx, pool, c, "regtest", 0)
	if err != nil {
		t.Fatal(err)
	}
	syncAll(t, i)
	i, err = New(ctx, pool, c, "regtest", 0)
	if err != nil {
		t.Fatal(err)
	}
	syncAll(t, i)
	check := func(n, spends int) {
		t.Helper()
		_, hash, err := tip(ctx, pool)
		if err != nil || hash != id(n) {
			t.Fatalf("tip %s, %v", hash, err)
		}
		var count int
		if err := pool.QueryRow(ctx, "SELECT count(*) FROM live.spends").Scan(&count); err != nil || count != spends {
			t.Fatal(count, err)
		}
	}
	check(3, 1)
	c.blocks = c.blocks[:2]
	c.add(4, 0)
	syncAll(t, i)
	check(4, 0)
	c.blocks = c.blocks[:1]
	c.add(5, 0)
	c.add(6, 5)
	c.add(7, 0)
	syncAll(t, i)
	check(7, 1)
	c.blocks = c.blocks[:2]
	syncAll(t, i)
	check(5, 0)
	c.add(8, 5)
	c.add(9, 5)
	if _, err := i.sync(ctx); err == nil {
		t.Fatal("accepted double spend")
	}
	check(5, 0)
	c.blocks = c.blocks[:3]
	syncAll(t, i)
	check(8, 1)
	c.add(10, 0)
	c.blocks[3].Tx = json.RawMessage(`["hash"]`)
	if _, err := i.sync(ctx); err == nil {
		t.Fatal("accepted undecoded transactions")
	}
	check(8, 1)
}
