---
name: jyotish-reading-qa-auditor
description: >-
  Independently audits generated Vedic astrology readings and their extraction scripts
  against live read-only PostgreSQL astronomical tables for procedural adherence,
  empirical anti-hallucination verification, blind isolation, and DOCX table integrity.
  Use as a third-party reviewer after generating any deep-dive or blind reading.
---

# Independent Jyotish Reading QA & Anti-Hallucination Auditor

Always execute this audit in a **fresh isolated context** (never by the same worker that authored the reading) and query **live read-only PostgreSQL rows** directly rather than trusting the author's cached JSON bundles.

## Audit Checklist

1. **Static Extractor & Blind-Isolation Audit (`G1-7`):**
   - Inspect extraction scripts under `scratch/`: verify **only** read-only Prisma delegates (`findUnique`, `findMany`, `findFirst`, `count`), `0` DB writes, `0` LLM SDK imports, `0` forbidden biographical/prior-reading tables, and **`where: { kundli_id }` enforced on all 7 kundli-scoped tables**:
     - `kundlis`, `kundli_data`, `kundli_facts`, `kundli_digest`, `kundli_activation`, `kundli_transit_overlays`, **`transit_snapshots`**.
   - Verify `kundlis` uses an explicit chart-column `select` (no PII/account fields) and `0` forbidden repo paths were read.

2. **Empirical Live-DB Spot-Check (`>= 15` Claims Per Subject):**
   - Independently query the database for each subject and verify verbatim against the report:
     - Birth timestamp, chronological age, `D1`/`D9`/`D10` Lagna degrees, and **equivalent birth-time cusp minutes**.
     - All 9 planet `D1`/`D9`/`D10` houses, dignities, Step 3a Neecha Bhanga cancellations, and Avastha effective multipliers.
     - `dasha.applicable` verdict (`checked === true && applies === true`) and active dasha transition dates.
     - Raw `annual.tajaka` yogas (`Kamboola`, `Ithasala`, `Radda`, `Manahoo`, `Triple Trap`), `36` Saham degrees/parities, and `Mudda`/`Patyayini` dates.
     - Strictly `kundli_id`-scoped `double_transit` houses, eclipses, and exact `Me Rx` / slow-station dates.

3. **Procedural Adherence Audit:**
   - Confirm a reproducible scoring script exists in `scratch/` (no undocumented manual draft JSONs).
   - Verify `3-Method Gate` (`0` buckets `>= 65%` with `< 3` confirming families), exact `0.55/0.45` vs. `0.65/0.35` fusion math, `DIVERGENT_TACTICAL_BREAKOUT` veto guards (`!hasEclipse && !hasMeRx && !hasTripleTrap`), and zero fabricated `NOT STORED` fields (including accurate per-clock `L4: N/A` boundary dates).

4. **Purity, Schema & DOCX Pipe-Table Parity Audit (`G1-1`, `G1-2`, `G1-6`):**
   - Assert `0` matches for internal engine identifiers (`Radha`, `pyjhora`, `jhora`, `AIAstra_Radha`) and `0` fatalistic absolutes (`guaranteed`, `certainly`, `no risk`).
   - Assert `0` active leaks of withheld fields (`Shadbala` totals/ratios/ranks, `Moola`, `Sudasa`, `Kalachakra L2+`) outside the Coverage/Withholding Ledger.
   - Verify every Markdown table row has **identical pipe-split cell count** to its header row (no unescaped `|` inside cells that truncate `scripts/md-to-docx.py` output), and verify all canonical JSON top-level keys exist.

5. **Deliverable:**
   - Emit a structured scorecard (`PASS` / `NUANCE` / `DISCREPANCY`) citing verbatim any hallucination, contamination, or drift found, plus prioritized `P0`/`P1`/`P2` remediation items.
