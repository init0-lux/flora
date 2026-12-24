// Package live projects the canonical FLO chain directly into PostgreSQL.
package live

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"regexp"
	"sync"
	"time"

	"github.com/init0-lux/flora/packages/flo"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed schema.sql
var schema string

var hashPattern = regexp.MustCompile("^[0-9a-f]{64}$")

type Node interface {
	GetBlockchainInfo(context.Context) (*flo.BlockchainInfo, error)
	GetBlockHash(context.Context, int64) (string, error)
	GetBlock(context.Context, string) (*flo.Block, error)
	GetRawTransaction(context.Context, string) (*flo.Transaction, error)
	Mempool(context.Context) (map[string]flo.Pending, error)
}
type Index struct {
	db      *pgxpool.Pool
	node    Node
	start   int64
	network string
	mu      sync.RWMutex
	sample  observation
}
type observation struct {
	info     flo.BlockchainInfo
	observed time.Time
	state    string
}

func New(ctx context.Context, db *pgxpool.Pool, node Node, network string, start int64) (*Index, error) {
	if start < 0 || network == "" {
		return nil, errors.New("invalid network or start height")
	}
	if _, err := db.Exec(ctx, schema); err != nil {
		return nil, err
	}
	var mismatch bool
	if err := db.QueryRow(ctx, "SELECT EXISTS(SELECT FROM live.identity WHERE network<>$1 OR start_height<>$2)", network, start).Scan(&mismatch); err != nil {
		return nil, err
	}
	if mismatch {
		return nil, errors.New("database network or start height mismatch, use a new volume")
	}
	return &Index{db: db, node: node, network: network, start: start}, nil
}

type rowReader interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

func tip(ctx context.Context, q rowReader) (int64, string, error) {
	var height int64
	var hash string
	err := q.QueryRow(ctx, "SELECT height,hash FROM live.blocks ORDER BY height DESC LIMIT 1").Scan(&height, &hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return -1, "", nil
	}
	return height, hash, err
}

func (i *Index) Run(ctx context.Context) {
	for ctx.Err() == nil {
		more, err := i.sync(ctx)
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			i.mu.Lock()
			i.sample.state = "unavailable"
			i.mu.Unlock()
			log.Printf("index sync failed: %v", err)
		} else if more {
			continue
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(5 * time.Second):
		}
	}
}

func (i *Index) observe(info *flo.BlockchainInfo, state string) {
	i.mu.Lock()
	defer i.mu.Unlock()
	i.sample = observation{*info, time.Now(), state}
}

// Each pass checks the stored hash against Core, even if height didn't change.
// The transaction-scoped lock prevents two workers writing competing tips.
func (i *Index) sync(ctx context.Context) (bool, error) {
	ctx, cancel := context.WithTimeout(ctx, 40*time.Second)
	defer cancel()
	q, err := i.db.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer q.Rollback(context.Background())
	var locked bool
	if err = q.QueryRow(ctx, "SELECT pg_try_advisory_xact_lock(644812399)").Scan(&locked); err != nil {
		return false, err
	}
	if !locked {
		return false, errors.New("another indexer holds the chain lock")
	}
	info, err := i.node.GetBlockchainInfo(ctx)
	if err != nil {
		return false, err
	}
	if info == nil || info.Chain != i.network || !hashPattern.MatchString(info.BestBlockHash) || info.Blocks < 0 {
		return false, errors.New("unexpected node network or tip")
	}
	genesis, err := i.node.GetBlockHash(ctx, 0)
	if err != nil {
		return false, err
	}
	if !hashPattern.MatchString(genesis) {
		return false, errors.New("invalid genesis")
	}
	if _, err = q.Exec(ctx, "INSERT INTO live.identity(genesis,network,start_height) VALUES($1,$2,$3) ON CONFLICT DO NOTHING", genesis, i.network, i.start); err != nil {
		return false, err
	}
	var match bool
	if err = q.QueryRow(ctx, "SELECT genesis=$1 AND network=$2 AND start_height=$3 FROM live.identity", genesis, i.network, i.start).Scan(&match); err != nil {
		return false, err
	}
	if !match {
		return false, errors.New("database network or start height mismatch, use a new volume")
	}
	height, hash, err := tip(ctx, q)
	if err != nil {
		return false, err
	}
	if info.Blocks < i.start {
		return false, errors.New("node below configured starting height")
	}
	ancestor := min(height, info.Blocks)
	// Find the last common height in logarithmic time. A disconnected suffix
	// disappears in one commit, including spends of outputs below the fork.
	low, high := i.start-1, ancestor
	for low < high {
		probe := high
		if high != ancestor {
			probe = low + (high-low+1)/2
		}
		var stored string
		if err = q.QueryRow(ctx, "SELECT hash FROM live.blocks WHERE height=$1", probe).Scan(&stored); err != nil {
			return false, err
		}
		canonical, e := i.node.GetBlockHash(ctx, probe)
		if e != nil {
			return false, e
		}
		if !hashPattern.MatchString(canonical) {
			return false, errors.New("invalid canonical hash")
		}
		if stored == canonical {
			low = probe
			hash = stored
		} else {
			high = probe - 1
		}
	}
	if height >= i.start && low < height {
		i.observe(info, "reorganising")
		if _, err = q.Exec(ctx, "DELETE FROM live.blocks WHERE height>$1", low); err != nil {
			return false, err
		}
		return true, q.Commit(ctx)
	}
	next := max(i.start, height+1)
	if next > info.Blocks {
		if hash != info.BestBlockHash {
			return false, errors.New("node changed during reconciliation")
		}
		state := "current"
		if info.Headers != height {
			state = "catching-up"
		}
		i.observe(info, state)
		return false, q.Commit(ctx)
	}
	i.observe(info, "catching-up")
	if next == i.start && next > 0 {
		hash, err = i.node.GetBlockHash(ctx, next-1)
		if err != nil {
			return false, err
		}
	}
	// Bound each commit by both block count and payload volume.
	var batch pgx.Batch
	bytes := 0
	for h := next; h <= info.Blocks && h < next+64 && bytes < 4<<20; h++ {
		id, e := i.node.GetBlockHash(ctx, h)
		if e != nil {
			return false, e
		}
		block, e := i.node.GetBlock(ctx, id)
		if e != nil {
			return false, e
		}
		if block == nil || block.Height != h || block.Hash != id || !hashPattern.MatchString(id) || block.PreviousBlockHash != hash || (h == 0 && id != genesis) {
			return false, fmt.Errorf("chain changed at height %d", h)
		}
		bytes += len(block.Tx)
		if err := i.queue(ctx, q, &batch, block); err != nil {
			return false, fmt.Errorf("block %d: %w", h, err)
		}
		hash = id
	}
	if err = q.SendBatch(ctx, &batch).Close(); err != nil {
		return false, err
	}
	return true, q.Commit(ctx)
}

// A script with several keys cannot be attributed in full to any one key.
func owner(out flo.Vout) any {
	s := out.ScriptPubKey
	if len(s.Addresses) == 1 && s.Type != "nulldata" && s.Type != "multisig" {
		return s.Addresses[0]
	}
	return nil
}

func (i *Index) queue(ctx context.Context, q pgx.Tx, batch *pgx.Batch, b *flo.Block) error {
	var txs []flo.Transaction
	if err := json.Unmarshal(b.Tx, &txs); err != nil || len(txs) == 0 {
		return errors.New("getblock must include decoded transactions (verbosity 2)")
	}
	meta := *b
	meta.Tx = nil
	meta.NextBlockHash = ""
	meta.Confirmations = 0
	batch.Queue("INSERT INTO live.blocks VALUES($1,$2,$3,$4,$5,$6,$7,$8)", b.Height, b.Hash, b.PreviousBlockHash, b.Time, b.Size, b.Difficulty, len(txs), meta)
	for pos, tx := range txs {
		if (pos == 0 && len(tx.Vin) != 1) || !hashPattern.MatchString(tx.TxID) || len(tx.Vin) == 0 || len(tx.Vout) == 0 || tx.Size <= 0 || (tx.Vin[0].Coinbase != "") != (pos == 0) {
			return errors.New("invalid transaction or position")
		}
		var total int64
		for n, out := range tx.Vout {
			if out.N != int64(n) || out.Value < 0 || int64(out.Value) > math.MaxInt64-total {
				return errors.New("invalid output")
			}
			total += int64(out.Value)
		}
		body, err := json.Marshal(tx)
		if err != nil {
			return err
		}
		batch.Queue("INSERT INTO live.txs VALUES($1,$2,$3,$4,$5,$6,$7)", tx.TxID, b.Height, pos, tx.Size, total, tx.FloData != nil && *tx.FloData != "", body)
		for n, in := range tx.Vin {
			if in.Coinbase != "" && pos == 0 && len(tx.Vin) == 1 {
				continue
			}
			if !hashPattern.MatchString(in.TxID) || in.Vout < 0 || in.Coinbase != "" {
				return errors.New("invalid input")
			}
			// Flush only for clipped history, where a missing previous transaction
			// has to be retrieved from Core's txindex before recording the debit.
			if i.start > 0 {
				if err = q.SendBatch(ctx, batch).Close(); err != nil {
					return err
				}
				*batch = pgx.Batch{}
				var exists bool
				if err = q.QueryRow(ctx, "SELECT EXISTS(SELECT FROM live.outputs WHERE txid=$1 AND n=$2)", in.TxID, in.Vout).Scan(&exists); err != nil {
					return err
				}
				if !exists {
					prev, e := i.node.GetRawTransaction(ctx, in.TxID)
					if e != nil {
						return e
					}
					if prev == nil || prev.TxID != in.TxID || in.Vout >= int64(len(prev.Vout)) || prev.Vout[in.Vout].N != in.Vout {
						return errors.New("unknown previous output")
					}
					out := prev.Vout[in.Vout]
					batch.Queue("INSERT INTO live.spends VALUES($1,$2,$3,$4,$5,$6)", tx.TxID, n, in.TxID, in.Vout, int64(out.Value), owner(out))
					continue
				}
			}
			batch.Queue(`INSERT INTO live.spends
    SELECT $1,$2,$3,$4,p.amount,p.address FROM (VALUES(1)) AS required
    LEFT JOIN live.outputs p ON p.txid=$3 AND p.n=$4`, tx.TxID, n, in.TxID, in.Vout)
		}
		for _, out := range tx.Vout {
			address := owner(out)
			if b.Height == 0 {
				address = nil
			}
			batch.Queue("INSERT INTO live.outputs VALUES($1,$2,$3,$4)", tx.TxID, out.N, int64(out.Value), address)
		}
	}
	return nil
}
