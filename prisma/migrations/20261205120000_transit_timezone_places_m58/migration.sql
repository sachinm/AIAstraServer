-- M58: Additive timezone-to-city lookup table associating Pune and Delhi into India IST (`Asia/Kolkata`, +5.5)
-- shared horizon-independent transit sky (`transit_range_skies` canonical `place_key = '18.52,73.86,5.5'`).
-- Non-destructive: CREATE TABLE IF NOT EXISTS + idempotent seed upsert.

CREATE TABLE IF NOT EXISTS "transit_timezone_places" (
  "place_key"               TEXT PRIMARY KEY,
  "city_slug"               TEXT NOT NULL UNIQUE,
  "city_label"              TEXT NOT NULL,
  "lat"                     DOUBLE PRECISION NOT NULL,
  "lon"                     DOUBLE PRECISION NOT NULL,
  "iana_tz"                 TEXT NOT NULL,
  "tz_id"                   TEXT NOT NULL,
  "utc_offset_hours"        DOUBLE PRECISION NOT NULL,
  "canonical_sky_place_key" TEXT NOT NULL,
  "created_at"              TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_transit_tz_places_canonical"
  ON "transit_timezone_places" ("canonical_sky_place_key");

INSERT INTO "transit_timezone_places" (
  "place_key", "city_slug", "city_label", "lat", "lon",
  "iana_tz", "tz_id", "utc_offset_hours", "canonical_sky_place_key"
)
VALUES
  ('18.52,73.86,5.5', 'pune',  'Pune, IN',  18.52,   73.857, 'Asia/Kolkata', 'in-ist', 5.5, '18.52,73.86,5.5'),
  ('28.61,77.21,5.5', 'delhi', 'Delhi, IN', 28.6139, 77.209, 'Asia/Kolkata', 'in-ist', 5.5, '18.52,73.86,5.5')
ON CONFLICT ("place_key") DO UPDATE SET
  "city_slug"               = EXCLUDED."city_slug",
  "city_label"              = EXCLUDED."city_label",
  "lat"                     = EXCLUDED."lat",
  "lon"                     = EXCLUDED."lon",
  "iana_tz"                 = EXCLUDED."iana_tz",
  "tz_id"                   = EXCLUDED."tz_id",
  "utc_offset_hours"        = EXCLUDED."utc_offset_hours",
  "canonical_sky_place_key" = EXCLUDED."canonical_sky_place_key";
