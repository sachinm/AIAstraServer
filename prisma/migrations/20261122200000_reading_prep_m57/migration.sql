-- M57 (docs/techniques/11 rev 4 §4.3, §4.5, phase 2): the preparation queue, the store of prepared answers, the chart's
-- preparation lease and a scope key on kundli_slices. Additive: three new tables and one nullable column. Written, not
-- applied. Nothing reads or writes the new tables while READING_PREP=0.
--
-- NOTE: `kundli_slices.scope_key` is a new column on a table the live path reads without a select list
-- (src/reading/slices/store.ts, src/reading/clocks/layerCache.ts). Apply this migration before a build carrying it is
-- deployed, or those reads fail on the unknown column.

-- one row per chart × dashboard × pass (§4.3): the queue
CREATE TABLE IF NOT EXISTS "reading_prep_jobs" (
  "id" TEXT NOT NULL DEFAULT (uuid_generate_v4())::text,
  "kundli_id" TEXT NOT NULL,
  "dashboard" TEXT NOT NULL,
  "pass" TEXT NOT NULL DEFAULT 'pass1',
  "seq" INTEGER NOT NULL,
  "priority" INTEGER NOT NULL DEFAULT 100,
  "status" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lease_until" TIMESTAMPTZ(6),
  "claimed_by" TEXT,
  "started_at" TIMESTAMPTZ(6),
  "finished_at" TIMESTAMPTZ(6),
  -- the first time the job reached done, skipped or failed; a retry of a failed job does not re-lock the gate
  "settled_at" TIMESTAMPTZ(6),
  "calls" INTEGER NOT NULL DEFAULT 0,
  "cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "error" TEXT,
  -- [{ unit, scope, scopeKey, state: found|run_now|missing, id, where, madeAt, validFrom, validTo, note }]
  "requirements" JSONB NOT NULL DEFAULT '[]',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "reading_prep_jobs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reading_prep_jobs_kundli_fkey" FOREIGN KEY ("kundli_id") REFERENCES "kundlis"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "reading_prep_jobs_status_check" CHECK ("status" IN ('waiting_data', 'queued', 'running', 'done', 'failed', 'skipped'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "reading_prep_jobs_key" ON "reading_prep_jobs" ("kundli_id", "dashboard", "pass");
CREATE INDEX IF NOT EXISTS "idx_reading_prep_jobs_claim" ON "reading_prep_jobs" ("status", "priority", "seq");

-- every prepared answer (§4.5): chart, unit, scope, its own dates, the hash of what it read and of its prompt
CREATE TABLE IF NOT EXISTS "reading_prepared" (
  "id" TEXT NOT NULL DEFAULT (uuid_generate_v4())::text,
  "kundli_id" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  -- '' for a chart unit; the board, lens or card id otherwise
  "scope_key" TEXT NOT NULL DEFAULT '',
  "board" TEXT,
  "lens" TEXT,
  -- a natal unit with no date carries 1900-01-01 .. 9999-12-31 (a NULL would let the unique key hold duplicates)
  "valid_from" DATE NOT NULL,
  "valid_to" DATE NOT NULL,
  "input_hash" TEXT NOT NULL,
  "prompt_hash" TEXT NOT NULL DEFAULT '',
  "answer" JSONB NOT NULL,
  "keys_given" JSONB NOT NULL DEFAULT '[]',
  "keys_cited" JSONB NOT NULL DEFAULT '[]',
  "input_tokens" INTEGER NOT NULL DEFAULT 0,
  "cached_tokens" INTEGER NOT NULL DEFAULT 0,
  "output_tokens" INTEGER NOT NULL DEFAULT 0,
  "ms" INTEGER NOT NULL DEFAULT 0,
  "cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "model" TEXT,
  "job_id" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "reading_prepared_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reading_prepared_kundli_fkey" FOREIGN KEY ("kundli_id") REFERENCES "kundlis"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "reading_prepared_scope_check" CHECK ("scope" IN ('chart', 'board', 'lens', 'card'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "reading_prepared_key" ON "reading_prepared" ("kundli_id", "unit", "scope", "scope_key", "valid_from", "valid_to", "input_hash");
CREATE INDEX IF NOT EXISTS "idx_reading_prepared_lookup" ON "reading_prepared" ("kundli_id", "unit", "scope_key");

-- one preparation at a time per chart (§4.3): claimed in one statement (INSERT … ON CONFLICT DO UPDATE … WHERE lapsed)
CREATE TABLE IF NOT EXISTS "reading_prep_leases" (
  "kundli_id" TEXT NOT NULL,
  "owner" TEXT NOT NULL,
  "lease_until" TIMESTAMPTZ(6) NOT NULL,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "reading_prep_leases_pkey" PRIMARY KEY ("kundli_id"),
  CONSTRAINT "reading_prep_leases_kundli_fkey" FOREIGN KEY ("kundli_id") REFERENCES "kundlis"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);
CREATE INDEX IF NOT EXISTS "idx_reading_prep_leases_until" ON "reading_prep_leases" ("lease_until");

-- the scope a slice was cut for (§4.5 "Slices … kundli_slices, with a scope key"): chart | board:<id> | lens:<id>.
-- NULL = a slice written by the live path, as today
ALTER TABLE "kundli_slices" ADD COLUMN IF NOT EXISTS "scope_key" TEXT;
CREATE INDEX IF NOT EXISTS "idx_kundli_slices_scope" ON "kundli_slices" ("kundli_id", "scope_key");
