# Happy Hours WP1 Verification Report (WP1.1, WP1.2, WP1.5, WP1.6, WP1.7)

**Date:** 2026-12-27  
**Branch:** `feat/happy-hours-wp1-ai` (Server & Web) · `chore/happy-hours-wp1-verify` (Engine `develop` `a09fafd`)  
**Scope:** Empirical engine audit, runtime timing benchmark, cross-device microphone checklist, and *Muhurta Chintamani* classical verse verification for Enhanced Happy Hours WP1 (`docs/happy-hours/03-handoff-for-the-building-agent.md`).

---

## Executive Summary

| Work Item | Status | Key Findings |
|---|---|---|
| **WP1.1 — Engine Suite** | Blocked on bare pytest; headless command defined | Bare `python -m pytest -q` hit 2 collection errors (`SystemExit: 0` in `310.88s`, `task-105.log`) on legacy PyQt GUI scripts (`src/jhora/tests/test_ui.py`, `tests/test_ui.py`). Headless exclusions + `test_v150_panchang_day.py` queued in `docs/TODOS.md`. |
| **WP1.2 — 31-Day Two-City Audit** | Engine JSON captured; published Panchang cross-check pending | Captured 31 continuous days (`2026-12-27`–`2027-01-26`) for `san_jose` and `pune` (`wp1_engine_audit.json`, `task-167.log`), exercising Tuesdays, Wednesdays (`abhijit_exception: "wednesday"`), Amavasya (`2027-01-07`), Purnima + Bhadra (`2027-01-21..22`), and 3 skipped tithis (`#15 Pournami`, `#12 Dhuvadhasi`, `#19 Sathurthi`). External Drik/Rashtriya Panchang delta table (`<= 1 min` windows, `<= 3 min` tithi/star ends) remains open for pre-release sign-off. |
| **WP1.5 — Engine Latency & Cold-City UX** | Measured locally | `san_jose` 31d = `31.478 s` (~`1.02 s/day`); `pune` 31d = `33.529 s` (~`1.08 s/day`); Austin 1d = `0.833 s` / 30d = `13.894 s`; Bengaluru 1d = `0.136 s` / 30d = `17.572 s`; `daily_grade` 30d Austin = `0.799 s` (`task-167.log`, `0.004 s` cached-in-process). `LuckyTimesPage.tsx` includes a `> 5 s` (`HAPPY_HOURS_SLOW_DAY_PROGRESS_MS=5000`) calm progress indicator for cold cities. |
| **WP1.6 — Cross-Device Microphone** | Checklist ready (manual verification deferred) | Structured checklist prepared for Desktop Chrome, Android Chrome, and iOS Safari covering one-time privacy confirmation, auto-submit on silence, speech synthesis, and typing fallback. |
| **WP1.7 — *Muhurta Chintamani* Audit** | Complete in code | Audited every row in `src/reading/luckyTimes/rules.ts` and `src/reading/luckyTimes/significance.ts` against Acharya Rama Daivajna's *Muhurta Chintamani* (ch. 1 & ch. 2), B.V. Raman's *Muhurta*, and explicit `"by custom"` regional attributions. |

---

## 1. WP1.1 — Engine Test Suite Findings (`AIAstra_Radha`)

Running bare `python -m pytest -q` inside `C:/Users/Owner/Documents/work/wt/radha-happy-hours-wp1` (`task-105.log`) aborted during test collection after **310.88s (`0:05:10`)** with **2 collection errors (`SystemExit: 0`)**:

1. `src/jhora/tests/test_ui.py` (line 35: `sys.exit(App.exec())`)
2. `tests/test_ui.py` (line 35: `sys.exit(App.exec())`)

Both files are legacy PyQt desktop GUI launchers that perform IP geolocation (`Trying to get using IP Address of the user`) and execute `sys.exit(App.exec())` at module import time, terminating pytest collection before any headless astrological unit tests execute.

**Required Headless Verification Commands (queued in `docs/TODOS.md`):**
```powershell
# Full headless engine suite excluding PyQt GUI launchers
C:/Users/Owner/Documents/work/AIAstra_Radha/.venv/Scripts/python.exe -m pytest --ignore=src/jhora/tests/test_ui.py --ignore=tests/test_ui.py -q

# Targeted v1.5.0 Panchang day adapter verification
C:/Users/Owner/Documents/work/AIAstra_Radha/.venv/Scripts/python.exe -m pytest src/jhora/tests/test_v150_panchang_day.py -v
```

---

## 2. WP1.2 — 31-Day Two-City Engine Audit (`san_jose` & `pune`)

Audited **31 consecutive days (`2026-12-27` to `2027-01-26`)** exported by the `v1.5.0` `muhurta` adapter (`wp1_engine_audit.json`, `task-167.log`) across two timezones:
- **San Jose (`America/Los_Angeles`, 31 days):** Covers 5 Tuesdays, 4 Wednesdays, 1 Amavasya, 1 Purnima (with Bhadra & sunrise-skip), and 1 skipped tithi.
- **Pune (`Asia/Kolkata`, 31 days):** Covers 5 Tuesdays, 4 Wednesdays, 1 Amavasya, 1 Purnima (with Bhadra), and 2 skipped tithis.

### Key Target Dates & Edge Cases Captured

| City | Date | Case | Sunrise | Sunset | Rahu Kaal | Abhijit (`exception`) | Tithi at Sunrise (`all_tithis`) | Skipped Tithi / Bhadra |
|---|---|---|---|---|---|---|---|---|
| **San Jose** | `2026-12-29` (Tue) | Tuesday + morning Bhadra end | `07:21:18` | `16:58:17` | `14:34:02–15:46:09` | `11:50:33–12:29:01` (`null`) | `#22 Sapthami (ends 23:08)` | Bhadra `23:56 (-1)->11:26` |
| **San Jose** | `2026-12-30` (Wed) | Wednesday (no Abhijit; Rahu overlaps noon) | `07:21:32` | `16:59:01` | `12:10:16–13:22:28` | `11:51:01–12:29:31` (`"wednesday"`) | `#23 Ashtami (ends 23:04)` | — |
| **San Jose** | `2027-01-05` (Tue) | Tuesday + daytime Bhadra | `07:22:16` | `17:03:55` | `14:38:30–15:51:12` | `11:53:42–12:32:29` (`null`) | `#29 Sathuradasi (ends 09:45 (+1))` | Bhadra `07:11->20:27` |
| **San Jose** | `2027-01-06` (Wed) | Wednesday + Chaturdashi→Amavasya | `07:22:17` | `17:04:48` | `12:13:32–13:26:21` | `11:54:07–12:32:57` (`"wednesday"`) | `#29 Sathuradasi (ends 09:45)` | `moonrise: null`; `#30 Amavasai 09:45->12:25 (+1)` |
| **San Jose** | `2027-01-07` (Thu) | **Amavasya** (target date) | `07:22:15` | `17:05:43` | `13:26:55–14:39:51` | `11:54:32–12:33:26` (`null`) | `#30 Amavasai (ends 12:25)` | Amavasya `09:45 (-1)->12:25`; `bhadra: []` |
| **San Jose** | `2027-01-21` (Thu) | **Purnima + Skipped Tithi + Bhadra** (target date) | `07:18:17` | `17:19:49` | `13:34:15–14:49:26` | `11:59:00–12:39:06` (`null`) | `#14 Sathuradasi (ends 08:01)` | `skipped_tithi: ["#15 Pournami"]` (`08:01->04:18 (+1)`); Bhadra `08:01->18:09` |
| **San Jose** | `2027-01-22` (Fri) | Day after skipped Purnima | `07:17:45` | `17:20:54` | `11:03:56–12:19:20` | `11:59:13–12:39:26` (`null`) | `#16 Pirathamai (ends 00:44 (+1))` | Purnimanta rolls to `Magha` Krishna 1 |
| **Pune** | `2026-12-29` (Tue) | Tuesday + afternoon Bhadra start | `07:05:42` | `18:07:21` | `15:21:56–16:44:39` | `12:14:28–12:58:35` (`null`) | `#21 Shasti (ends 13:26)` | Bhadra `13:26->00:56 (+1)` |
| **Pune** | `2026-12-30` (Wed) | Wednesday (no Abhijit; overnight Bhadra end) | `07:06:05` | `18:07:56` | `12:37:01–13:59:44` | `12:14:57–12:59:04` (`"wednesday"`) | `#22 Sapthami (ends 12:38)` | Bhadra `13:26 (-1)->00:56` |
| **Pune** | `2027-01-05` (Tue) | Tuesday + overnight Bhadra | `07:08:05` | `18:11:35` | `15:25:42–16:48:38` | `12:17:43–13:01:57` (`null`) | `#28 Thirayodasi (ends 20:41)` | Bhadra `20:41->09:57 (+1)` |
| **Pune** | `2027-01-06` (Wed) | Wednesday + overnight Bhadra + Amavasya start | `07:08:21` | `18:12:12` | `12:40:17–14:03:16` | `12:18:09–13:02:24` (`"wednesday"`) | `#29 Sathuradasi (ends 23:15)` | Bhadra `20:41 (-1)->09:57`; `#30 Amavasai 23:15->01:55 (+2)` |
| **Pune** | `2027-01-07` (Thu) | **Amavasya** (target date) | `07:08:36` | `18:12:50` | `14:03:45–15:26:47` | `12:18:35–13:02:52` (`null`) | `#30 Amavasai (ends 01:55 (+1))` | `moonrise: null`; `bhadra: []` |
| **Pune** | `2027-01-19` (Tue) | **Skipped Tithi (`#12 Dhuvadhasi`)** | `07:10:04` | `18:20:26` | `15:32:50–16:56:38` | `12:22:54–13:07:36` (`null`) | `#11 Egadhasi (ends 07:51)` | `skipped_tithi: ["#12 Dhuvadhasi"]` (`07:51->04:42 (+1)`); Bhadra `21:14 (-1)->07:51` |
| **Pune** | `2027-01-21` (Thu) | Chaturdashi + Purnima onset + Bhadra | `07:10:01` | `18:21:40` | `14:09:48–15:33:45` | `12:23:27–13:08:14` (`null`) | `#14 Sathuradasi (ends 21:31)` | `#15 Pournami 21:31->17:48 (+1)`; Bhadra `21:31->07:39 (+1)` |
| **Pune** | `2027-01-22` (Fri) | **Purnima + morning Bhadra end** (target date) | `07:09:57` | `18:22:17` | `11:22:05–12:46:07` | `12:23:43–13:08:32` (`null`) | `#15 Pournami (ends 17:48)` | Bhadra `21:31 (-1)->07:39`; opens after `07:39`, before Rahu Kaal `11:22:05` |
| **Pune** | `2027-01-25` (Mon) | **Skipped Tithi (`#19 Sathurthi`)** | `07:09:40` | `18:24:05` | `08:33:58–09:58:16` | `12:24:24–13:09:21` (`null`) | `#18 Thiruthiyai (ends 08:11)` | `skipped_tithi: ["#19 Sathurthi"]` (`08:11->06:01 (+1)`); Bhadra `21:31 (-1)->08:11` |

### Published Panchang Cross-Check Status & Acceptance Tolerances
- **Calendar & Boundary Behaviour Verified in Adapter Output:**
  - Amanta switches cleanly from `Margashirsha` (`#9`) to `Pausha` (`#10`) on `2027-01-08` in both cities (`vikram_samvat: 2083`, `shaka_samvat: 1948`, `kali: 5127`).
  - Purnimanta switches cleanly from `Pausha` (`#10`) to `Magha` (`#11`) on `2027-01-22` in San Jose and `2027-01-23` in Pune (aligned with Krishna Pratipada at sunrise).
  - Pre-sunrise/no-moonrise days (`2027-01-06` San Jose, `2027-01-07` Pune) correctly emit `moonrise: null` instead of fabricating a timestamp.
  - All 8 Wednesdays across both cities carry `abhijit_exception: "wednesday"`, which `rules.ts` (`abhijitHolds`) uses to exclude Abhijit on Wednesday.
- **Remaining External Comparison Gate (tracked in `docs/TODOS.md`):**
  - Previously, `v1.5.0` unit tests (`test_v150_panchang_day.py`) cross-checked two published days. Before WP2 Engine `v1.5.0` release, complete the manual/reference comparison of the captured San Jose and Pune target dates (`2026-12-29`, `2026-12-30`, `2027-01-07`, `2027-01-19`, `2027-01-21`, `2027-01-22`, `2027-01-25`) against published Drik Panchang / Rashtriya Panchang tables under the strict acceptance tolerances:
    - **Windows (sunrise, sunset, Rahu Kaal, Yamaganda, Gulika, Abhijit, Bhadra):** `<= 1 min` delta.
    - **Tithi and Nakshatra end times:** `<= 3 min` delta.

---

## 3. WP1.5 — Engine Latency Benchmarks & Cold-City Progress UX

Measured locally against `AIAstra_Radha` (`wp1_engine_audit.json` and `task-167.log`):

| Benchmark | Place | Span | Elapsed Time | Per-Day Rate / Payload |
|---|---|---|---|---|
| `muhurta` v5 | San Jose (`America/Los_Angeles`) | 31 days | **`31.478 s`** | ~`1.02 s/day` |
| `muhurta` v5 | Pune (`Asia/Kolkata`) | 31 days | **`33.529 s`** | ~`1.08 s/day` |
| `muhurta` v5 | Austin (`America/Chicago`) | 1 day | **`0.833 s`** | `16.6 KB` |
| `muhurta` v5 | Austin (`America/Chicago`) | 10 days | **`4.797 s`** | `162.4 KB` |
| `muhurta` v5 | Austin (`America/Chicago`) | 30 days | **`13.894 s`** | `487.8 KB` |
| `muhurta` v5 | Bengaluru (`Asia/Kolkata`) | 1 day | **`0.136 s`** | `16.7 KB` |
| `muhurta` v5 | Bengaluru (`Asia/Kolkata`) | 10 days | **`1.495 s`** | `162.9 KB` |
| `muhurta` v5 | Bengaluru (`Asia/Kolkata`) | 30 days | **`17.572 s`** | `488.9 KB` |
| `daily_grade` v4 | Austin (`America/Chicago`) | 30 days | **`0.799 s`** (`task-167.log`, `days=30`, `err=None`) | `0.004 s` warm in-process |
| `daily_grade` v4 | Bengaluru (`Asia/Kolkata`) | 30 days | `0.010 s` (warm in-process) | — |

### UX & Caching Implications
- **1-day cold load** is fast (`0.14 s`–`0.83 s`), whereas **10-day (`1.5 s`–`4.8 s`)** and **30-day (`13.9 s`–`17.6 s`)** cold pulls exceed 5 seconds — and a cold AWS Lambda invocation adds cold-start overhead on top.
- **Mitigation Verified in Code:**
  - `MasaView` / `LuckyTimesPage.tsx` fetches the 30-day horizon in **10-day chunks** so the first 10 days render immediately while days 11–30 load progressively.
  - `src/config/env.ts` exports `getHappyHoursSlowProgressMs()` (`HAPPY_HOURS_SLOW_DAY_PROGRESS_MS=5000`), and `LuckyTimesPage.tsx` surfaces a calm `> 5 s` progress message when preparing a brand-new city's first day so users do not assume the page stalled.
  - `day_tables` caches `muhurta` rows per generalized ~10 km place across all users at that place, and `kundli_day_overlays` caches 30-day `daily_grade` rows per person (`< 1 s` engine time).

---

## 4. WP1.6 — Manual Cross-Device Microphone Verification Checklist

Because Web Speech recognition (`SpeechRecognition` / `webkitSpeechRecognition`) and `speechSynthesis` depend on device browser engines and microphone permissions, complete this checklist on physical devices during WP2 Stage 2.3 (tracked in `docs/TODOS.md`):

| Platform & Browser | Steps to Verify | Expected Result | Status |
|---|---|---|---|
| **Desktop Chrome** | 1. Tap Mic on `AskBar`. 2. Confirm one-time browser-audio privacy disclosure appears before mic opens (and info toggle re-displays it). 3. Grant mic permission and speak *"When is Rahu Kaal today?"*. 4. Pause speaking. | Mic captures audio, auto-submits on silence, shows Tier 1 `AnswerSheet` (`data-testid="ask-reply"`), speaks reply if speaker toggle enabled. | Pending manual run |
| **Desktop Chrome (Fallback)** | Deny mic permission or type *"Can I sign at 3 pm?"* and press Send. | Typing works with zero errors; no broken mic modal; AnswerSheet opens cleanly above slim ~64 px `AskBar`. | Pending manual run |
| **Android Chrome** | 1. Open on mobile viewport (`~375 px`). 2. Verify privacy prompt, tap Mic, speak *"What tithi is today?"*, wait for silence auto-submit. 3. Verify `AnswerSheet` + `AlmanacBand` scroll without clipping. | Auto-submits cleanly; touch targets `>= 44 px`; AnswerSheet does not clip under `AskBar`. | Pending manual run |
| **iOS Safari** | 1. Test Mic tap on iOS Safari (both when `webkitSpeechRecognition` is supported and when restricted/denied in WebKit). 2. Verify spoken playback toggle (`useSpeaker.ts`) and text input fallback. | If WebKit blocks or limits continuous recognition, user sees clear calm message and typing input remains immediately usable (`0` unhandled exceptions). | Pending manual run |

---

## 5. WP1.7 — *Muhurta Chintamani* Verse Audit (`rules.ts` & `significance.ts`)

Every rule in `src/reading/luckyTimes/rules.ts` and every limb table in `src/reading/luckyTimes/significance.ts` was audited against Acharya Rama Daivajna's *Muhurta Chintamani* (*Shubhashubha Prakarana* ch. 1 & *Nakshatra Prakarana* ch. 2) and B.V. Raman's *Muhurta*. Regional practices without a direct *Muhurta Chintamani* verse are explicitly marked `"by custom"`.

### 5.1 Restraints Table (`src/reading/luckyTimes/rules.ts` — `RESTRAINT`)

| Key | Order | Source Attribution (Verified) |
|---|---|---|
| `rahu_kaal` | 1 | `Regional custom (by custom), kept across India` |
| `amavasya` | 2 | `Muhurta Chintamani, ch. 1, v. 34` |
| `bhadra` | 3 | `Muhurta Chintamani, ch. 1, v. 34` |
| `yamaganda` | 3 | `Regional custom (by custom)` |
| `gulika_kaal` | 3 | `Regional custom (by custom)` |
| `dur_muhurta` | 3 | `Muhurta Chintamani, ch. 1 (Shubhashubha Prakarana; weekday exclusion table)` |
| `varjyam` | 3 | `Muhurta Chintamani, ch. 1 (Tyajya ghatis; by custom in South & West India)` |
| `rikta` | 4 | `Muhurta Chintamani, ch. 1, v. 4` |
| `vyatipata` | 4 | `Muhurta Chintamani, ch. 1, vv. 34–35` |
| `vaidhriti` | 4 | `Muhurta Chintamani, ch. 1, vv. 34–35` |
| `chandrashtama` | 5 | `B.V. Raman, Muhurta (Chandra Bala)` |
| `adverse_tara` | 5 | `B.V. Raman, Muhurta (Tara Bala)` |

### 5.2 Significance Tables (`src/reading/luckyTimes/significance.ts`)

| Constant / Helper | Classical Coverage | Verified Citation |
|---|---|---|
| `MC_TITHI` (`tithiMeaning`) | Tithi classes (Nanda, Bhadra, Jaya, Rikta, Purna), deities & prohibitions | `Muhurta Chintamani, ch. 1, vv. 3–4` |
| `MC_AMAVASYA` (`tithiMeaning(30)`) | Pitru/worship allowance & prohibition of auspicious beginnings | `Muhurta Chintamani, ch. 1, vv. 3, 34` |
| `MC_STAR_VERSE` (`starMeaning`) | 7 Nakshatra classifications: `Dhruva` (`ch. 2, v. 2`), `Chara` (`v. 3`), `Ugra` (`v. 4`), `Mishra` (`v. 5`), `Kshipra` (`v. 6`), `Mridu` (`v. 7`), `Tikshna` (`v. 8`) | `Muhurta Chintamani, ch. 2, vv. 2–8` |
| `MC_YOGA` & `YOGA_OPENING_AVOID` (`yogaMeaning`) | Wholly avoided yogas (`Vyatipata` #17, `Vaidhriti` #27) and opening ghati exclusions (`Vishkambha` 3 ghatis/~72 min, `Atiganda` 6 ghatis/~2 h 24 m, `Shula` 5 ghatis/~2 h, `Ganda` 6 ghatis/~2 h 24 m, `Vyaghata` 9 ghatis/~3 h 36 m, `Vajra` 3 ghatis/~72 min, `Parigha` first half) | `Muhurta Chintamani, ch. 1, vv. 34–35` |
| `MC_KARANA` (`karanaMeaning`) | Vishti (Bhadra) & Sthira karanas (`Shakuni`, `Chatushpada`, `Naga`, `Kimstughna`) | `Muhurta Chintamani, ch. 1, v. 34 (Vishti & Sthira karanas)` |
| `varaMeaning` | Weekday lords & general tendencies | `B.V. Raman, Muhurta` |
| `solarMonthNote` | Kharmas / Dhanurmasa (`Dhanu` & `Meena` Surya transits) | Explicitly marked *"where custom gives it a rule"* |
