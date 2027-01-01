-- Additive & idempotent migration M65: register four D2 Hora chart variants at registration tier.
-- All four share radha_type = 'd2' with calc_version = '5' and served = true; per-variant
-- fixedParams (chart_method + ayanamsa) and attributes live in src/reading/chartData/catalog.ts.
INSERT INTO "chart_data_types" ("id", "family", "radha_type", "change_class", "tier", "variant_kind", "served", "calc_version", "legacy_column", "sort_order", "label") VALUES
  ('varga.d2.kashinath', 'varga', 'd2', 'natal', 'registration', 'natal', true, '5', NULL, 130, 'D2 Kashinatha Hora (Lahiri)'),
  ('varga.d2.kp', 'varga', 'd2', 'natal', 'registration', 'natal', true, '5', NULL, 131, 'D2 Uma Shambu Hora (KP)'),
  ('varga.d2.parashara_kp', 'varga', 'd2', 'natal', 'registration', 'natal', true, '5', NULL, 132, 'D2 Traditional Parashara Hora (KP)'),
  ('varga.d2.kashinath_kp', 'varga', 'd2', 'natal', 'registration', 'natal', true, '5', NULL, 133, 'D2 Kashinatha Hora (KP)')
ON CONFLICT ("id") DO UPDATE SET
  "family" = EXCLUDED."family",
  "radha_type" = EXCLUDED."radha_type",
  "change_class" = EXCLUDED."change_class",
  "tier" = EXCLUDED."tier",
  "variant_kind" = EXCLUDED."variant_kind",
  "served" = EXCLUDED."served",
  "calc_version" = EXCLUDED."calc_version",
  "legacy_column" = EXCLUDED."legacy_column",
  "sort_order" = EXCLUDED."sort_order",
  "label" = EXCLUDED."label",
  "enabled" = true,
  "updated_at" = now();
