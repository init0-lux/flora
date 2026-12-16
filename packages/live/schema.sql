-- The last committed block is the checkpoint. All derived rows belong to
-- the transaction that introduced them, including the debit side of a spend.
CREATE SCHEMA IF NOT EXISTS live;
CREATE TABLE IF NOT EXISTS live.identity (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    genesis text NOT NULL, network text NOT NULL, start_height bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS live.blocks (
    height bigint PRIMARY KEY, hash text UNIQUE NOT NULL, parent text NOT NULL,
    stamp bigint NOT NULL, size bigint NOT NULL, difficulty float8 NOT NULL,
    tx_count integer NOT NULL, metadata jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS live.txs (
    txid text PRIMARY KEY,
    height bigint NOT NULL REFERENCES live.blocks ON DELETE CASCADE,
    pos integer NOT NULL, size bigint NOT NULL, total bigint NOT NULL,
    has_data boolean NOT NULL, body bytea NOT NULL,
    UNIQUE(height,pos)
);
CREATE INDEX IF NOT EXISTS message_order ON live.txs(height,pos) WHERE has_data;
CREATE TABLE IF NOT EXISTS live.outputs (
    txid text REFERENCES live.txs ON DELETE CASCADE, n integer,
    amount bigint NOT NULL CHECK (amount >= 0), address text,
    PRIMARY KEY (txid,n)
);
CREATE INDEX IF NOT EXISTS output_address ON live.outputs(address) WHERE address IS NOT NULL;
CREATE TABLE IF NOT EXISTS live.spends (
    txid text REFERENCES live.txs ON DELETE CASCADE, n integer,
    prev text NOT NULL, vout integer NOT NULL,
    amount bigint NOT NULL CHECK (amount >= 0), address text,
    PRIMARY KEY (txid,n), UNIQUE(prev,vout)
);
CREATE INDEX IF NOT EXISTS spending_address ON live.spends(address) WHERE address IS NOT NULL;
