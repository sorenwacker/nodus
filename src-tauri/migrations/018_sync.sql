-- Sync between computers over SSH
-- (docs/content/PRODUCT_DESIGN.md > Sync between computers over SSH).
-- The triggers that fill sync_log are created by src/sync/schema.rs from the
-- list of synced tables, so they follow that list.

-- One row: this database's device id, its hybrid logical clock, its local
-- sequence number, and whether a sync is applying received changes, which
-- the triggers must not record as local ones
CREATE TABLE IF NOT EXISTS sync_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    device TEXT NOT NULL,
    clock INTEGER NOT NULL,
    seq INTEGER NOT NULL,
    applying INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO sync_state (id, device, clock, seq, applying)
VALUES (1, lower(hex(randomblob(16))), 0, 0, 0);

-- Clocks, not values: the value is in the row. col is a column name, '*' for
-- the whole row (an insert), '-' for a deletion
CREATE TABLE IF NOT EXISTS sync_log (
    tbl TEXT NOT NULL,
    row_id TEXT NOT NULL,
    col TEXT NOT NULL,
    clock INTEGER NOT NULL,
    device TEXT NOT NULL,
    seq INTEGER NOT NULL,
    PRIMARY KEY (tbl, row_id, col)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_sync_log_seq ON sync_log(seq);

-- Per peer: the highest of its sequence numbers this database has applied
CREATE TABLE IF NOT EXISTS sync_peers (
    device TEXT PRIMARY KEY,
    applied_seq INTEGER NOT NULL
);
