# Migrations

`schema.sql` is the canonical, idempotent full schema (all `CREATE TABLE IF NOT EXISTS`).

Future schema deltas go in `migrations/NNN_name.sql` and are applied by the
migration runner (to be added alongside SP4 scheduler work). SP1 ships the full
schema only; no delta files yet.
