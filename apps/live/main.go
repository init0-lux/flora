// Command live runs a single FLO indexer, read API and same-origin web UI.
package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"syscall"
	"time"

	"github.com/init0-lux/flora/packages/flo"
	"github.com/init0-lux/flora/packages/live"
	"github.com/jackc/pgx/v5/pgxpool"
)

func setting(k, fallback string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return fallback
}

func run(ctx context.Context) error {
	for _, key := range []string{"FLO_RPC_URL", "FLO_RPC_USER", "FLO_RPC_PASS", "DATABASE_URL"} {
		if os.Getenv(key) == "" {
			return fmt.Errorf("%s is required", key)
		}
	}
	rpc, err := url.Parse(os.Getenv("FLO_RPC_URL"))
	if err != nil || rpc.Host == "" || rpc.User != nil || rpc.Scheme != "http" && rpc.Scheme != "https" {
		return errors.New("invalid FLO_RPC_URL")
	}
	start, err := strconv.ParseInt(setting("FLO_START_HEIGHT", "0"), 10, 64)
	if err != nil || start < 0 {
		return errors.New("FLO_START_HEIGHT must be a nonnegative integer")
	}
	pool, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		return errors.New("invalid DATABASE_URL")
	}
	defer pool.Close()
	node := flo.New(rpc.String(), os.Getenv("FLO_RPC_USER"), os.Getenv("FLO_RPC_PASS"))
	idx, err := live.New(ctx, pool, node, setting("FLO_NETWORK", "main"), start)
	if err != nil {
		return fmt.Errorf("initialise index: %w", err)
	}
	mux := http.NewServeMux()
	api := idx.Handler()
	for _, path := range []string{"/api/", "/health", "/ready"} {
		mux.Handle("GET "+path, api)
	}
	if root := os.Getenv("FLORA_WEB"); root != "" {
		index := filepath.Join(root, "index.html")
		if _, err := os.Stat(index); err != nil {
			return err
		}
		assets := http.FileServer(http.Dir(root))
		for _, path := range []string{"/_next/", "/icon.svg", "/third-party-notices.txt"} {
			mux.Handle("GET "+path, assets)
		}
		mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Cache-Control", "no-cache")
			w.Header().Set("Referrer-Policy", "no-referrer")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			http.ServeFile(w, r, index)
		})
	}
	server := &http.Server{Addr: setting("FLORA_LISTEN", "127.0.0.1:3099"), Handler: mux, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 25 * time.Second, IdleTimeout: 60 * time.Second}
	worker, cancel := context.WithCancel(ctx)
	defer cancel()
	go idx.Run(worker)
	go func() {
		<-worker.Done()
		stop, done := context.WithTimeout(context.Background(), 10*time.Second)
		defer done()
		_ = server.Shutdown(stop)
	}()
	log.Printf("serving Flora at %s", server.Addr)
	if err := server.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}
func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx); err != nil {
		log.Fatal(err)
	}
}
