-- Shared moment-level Panchang store (M62): keyed strictly by (place_key, at_utc, source_type, ayanamsa),
-- NEVER by user_id or kundli_id. Companion to `day_tables` (which stores full-day Panchang + intra-day spans
-- keyed by (place_key, date, ayanamsa)). Additive and idempotent.

CREATE TABLE IF NOT EXISTS "panchang_instants" (
  "id"            TEXT             NOT NULL DEFAULT (uuid_generate_v4())::text,
  "place_key"     TEXT             NOT NULL,
  "lat"           DOUBLE PRECISION NOT NULL,
  "lon"           DOUBLE PRECISION NOT NULL,
  "tz"            DOUBLE PRECISION NOT NULL,
  "at_utc"        TIMESTAMPTZ(6)   NOT NULL,
  "source_type"   TEXT             NOT NULL DEFAULT 'panchanga',
  "ayanamsa"      TEXT             NOT NULL DEFAULT 'LAHIRI',
  "calc_version"  TEXT,
  "engine_commit" TEXT,
  "source_hash"   TEXT             NOT NULL,
  "payload"       JSONB            NOT NULL,
  "fetched_at"    TIMESTAMPTZ(6)   NOT NULL DEFAULT now(),
  CONSTRAINT "panchang_instants_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "panchang_instants_key"
  ON "panchang_instants" ("place_key", "at_utc", "source_type", "ayanamsa");

CREATE INDEX IF NOT EXISTS "panchang_instants_at"
  ON "panchang_instants" ("at_utc");
