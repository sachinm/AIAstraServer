-- doc 14 §3 (fixes found by the 2026-11-22 registration test): the chart status may say `inactive` for a chart whose
-- account is inactive (every sweep skips it, so it will not move on by itself; src/reading/pipeline/types.ts
-- withInactive). M56's check on `kundli_pipeline.stage` lists the eight stages before it and would refuse the new value
-- (writePipelineRow logs and skips a refused write, so the stored row would stay `pulling`).
-- Widens the check only: the new list is the old one plus 'inactive', so every row that passed the old check passes the
-- new one. No column, no data and no other table changes. Written, not applied.
ALTER TABLE "kundli_pipeline" DROP CONSTRAINT IF EXISTS "kundli_pipeline_stage_check";
ALTER TABLE "kundli_pipeline" ADD CONSTRAINT "kundli_pipeline_stage_check"
  CHECK ("stage" IN ('registered', 'pulling', 'checking', 'chart_ready', 'preparing', 'ready', 'blocked', 'paused', 'inactive'));
