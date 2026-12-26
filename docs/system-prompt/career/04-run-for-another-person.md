# Running the career reading DAG for another person

Life aspect: **career**. The DAG is [01](01-dag-and-sequence.md), the data [02](02-data-slices.md), the prompts
[03](03-system-prompts.md). This is the recipe, in the order the stages run, with what changes from person to person.

## 1. Before anything: what must be true

| Precondition | How to check | If it fails |
|---|---|---|
| The kundli is the right row | `kundlis.id` from the person's account, never from a name match alone (two "Sachin" rows exist; one is the person, the rest are QA rows) | stop and ask |
| `digest_status` and `facts_status` are `ready` | the kundli row | wait for the digest, or ask for a build (an engine run: needs a yes) |
| Natal and dasha rows exist with four levels where the method needs them | `kundli_data_index.json` from the pull (§2) | note "not stored"; the reader scores 0 at that grain |
| Yearly rows exist for the year(s) in force | `annual.*` rows with `year=<Y>` | an engine pull is needed: needs a yes |
| The shared sky covers the residence place and the dates | `transit_range_skies` rows for the place's offsets and the window | `npm run transits:sky` extends the sky (engine run, shared for all users): needs a yes and the `transit-sky-preparation` skill |
| The overlay covers the kundli and the dates | `kundli_transit_overlays` rows (kind `range`, step `day`, and kind `contacts`) | `npm run transits:overlay -- --kundli <id> --from ... --to ... --step day` (engine run): needs a yes |
| Day tables cover the place and the dates | `day_tables` rows per date for the `place_key` | the day prepull (engine run): needs a yes; without it the day grain cannot run |
| Day overlay months exist | `kundli_day_overlays` for the months | join from the stored rule and mark `J`; file the gap |
| Privacy | the person's data may be read in a session: since 2026-11-08 every stored kundli is QA test data; a real customer's rows need the production path and its models | do not run the session form on a real customer's rows without that decision |
| Money | no paid model call from the server and no engine run without a yes | ask once, with count and cost |

The user's own readings are answered in chat; no document unless asked (2026-12-11). The user's elder brother's readings
followed the same rule.

## 2. Pull (S1)

```powershell
npx tsx --env-file=.env scripts/audit/pull-stored-kundli.ts <kundli id> <out dir>
```

```powershell
npx tsx --env-file=.env scripts/audit/pull-window-readonly.ts <kundli id> <from> <to> <tp year> <place_key prefix> <out dir>
```

`<out dir>` is a folder under the session scratch directory named after the kundli id. The first script writes the kundli
row, the row index, the natal rows, the dasha rows, the facts row, the digest sections and the activation summary. The
second writes the activation, digest annual keys, annual rows, overlays, sky and day tables that touch the window. Where a
round needs more (several years of yearly charts, the long overlay), write a narrow read-only select, run it once, and
delete it the same session; the change-log row says so.

Check `kundli_data_index.json` before going on: `status`, `calc_version` per type, `engine_commit`, `fetched_at`
(02 §5).

## 3. Readiness (S2)

Fan out one Sonnet agent per data step with the prompt in 03 §3.3 and the Source C section of a method brief as the user
prompt. Collect: stored, missing, withheld, disagreeing; ready, with a caution, not ready. Every "disagreeing" and every
"missing" becomes a settled point in the brief ("no weight", "not stored", "unresolved") and, if it is a defect, a
`docs/TODOS.md` item.

## 4. Build the sheets (S3)

Start from the builders of the last round (`j1_build.py`, `d2_halves.py`, `y1_build.py`, `w1_build.py`, and the quarter
and school builders) and change only what is per person:

- the header line of the day sheet reads the birth points from `facts.json` (`bodies`, the ascendant, the arudhas and
  special lagnas): it is built from the row, not typed;
- the residence offsets and the clock-change dates (`tzof` in `y1_build.py`), from the sky rows' `tz` values;
- the K.N. Rao Chara line: only if the person has a desktop export recorded under `docs/data-audit/`; otherwise drop the
  line and the settled point that goes with it;
- the "settled points" header lines, regenerated from this person's readiness reports;
- the yearly charts in force: Tithi Pravesha changes on its own date and the solar return on the birthday; read
  `valid_from` and `valid_to` from the rows and split the sheet there.

Everything else is a join (02 §1 and §6). Run the sheet checker (03 §3.5) before any reader reads a sheet; fix the
builder, rebuild, and re-rate only the cells that changed.

## 5. Write the brief (S5)

`docs/briefs/<date>-<kundli short id>-<horizon>-<question>-agents.md`, with these sections in this order, copied from the
nearest earlier brief and edited:

1. Title line and one sentence: kundli id, residence (place only), what each agent does.
2. Hard rules (the shared preamble of 03 §3.0, in the brief's own words).
3. Files: a table of sheets with one line each on what it holds; the raw JSON files "only if a sheet lacks a value".
4. Technique sources: the folders under `docs/deep-research/` and the project technique docs.
5. Settled points: from readiness and earlier rounds. Never reopen a settled point in a later brief.
6. Birth frame (year and half-year rounds): D1 and D10 facts copied from the stored rows, with the sign-to-house tables,
   so readers do not count houses.
7. Report shape: numbered sections, the word cap, the plain-words sentences, and the score grammar (03 §3.19).
8. Items: classes A to H with one line each. Thirty or more; the person's question decides the classes (a day question
   adds F4 time of day and the H public facts; a wealth question adds the size items and the periods to score).

Keep out of the brief: the person's name beyond the kundli id, employer, title, past events, health, anything they said
in confidence. The residence place is needed (transit dates) and is the only personal fact in a brief.

## 6. Fan out (S6, S7)

One Sonnet agent per item, background, fast mode, prompt `Read <brief>. Your item: <id> <one line>.` Start the checkers
with the readers. Keep the concurrency under the account's limit (64 in these runs). Save every report to
`<out dir>/<round>_reports/<item>.txt` the moment it arrives; the task transcripts are empty.

Failures: an agent stopped by the usage limit (HTTP 429) is resumed with one short message after the reset, never
restarted; an agent that returns no score lines is asked once for them; an agent that broke a hard rule (opened a
forbidden file, computed a value) is discarded and its item rerun. Record counts: started, stopped, resumed, restarted,
discarded.

## 7. Tally (S8)

Run the tally (03 §3.15) with this round's families from G5; never reuse another person's weights. Print the table, the
robust list and the stretch averages. Where an item's lines did not parse, read them by hand and fix the parser, not
the report.

## 8. Oracle and Personalizer (S9, S10)

Give the Oracle (03 §3.16) the question, the brief, the tally, every report, the checks, the public facts, the settled
points and the open findings. Give the Personalizer (03 §3.17) the ledger and only what the person said in chat. In a
session the same model holds both seats in order; in a product run they are two agents and nothing but the ledger passes
between them. Redact the engine names (S11) and deliver in chat.

## 9. File and log (S12)

Findings not fixed go to `docs/TODOS.md` in its item format (`P<n> · open · title`, owner, done, origin). The brief stays
in `docs/briefs/`. One row in the day's `docs/change-log/` file per brief and per filing: what, why, where, who, undo,
verified. If the sheets must be kept beyond the session, copy them under `docs/` only after removing the birth-points
line and checking that no row carries birth data; by default they are not kept.

## 10. What changes from person to person

| Item | Why it changes | Where it is read |
|---|---|---|
| Residence place and offsets | transit dates are read for where the person lives; clock changes differ by place | sky `tz` values, `day_tables.place_key` |
| Years in force | Tithi Pravesha and solar return start on the person's own dates | `annual.*` `valid_from`, `valid_to` |
| Applicable clocks | the conditional dashas depend on the chart | `dasha.applicable` |
| Age gate | D9 confirmation applies at 36 and over (`D9_MATURITY_AGE_YEARS`) | birth year from the row, used as an age band only |
| Dual-lord signs | which houses fall in Scorpio and Aquarius changes which readers must see both lords | `dignities.houses[].natural_lord` |
| K.N. Rao's Chara | not stored; needs a desktop export or is skipped | `docs/data-audit/` addendum, if any |
| Disagreeing records | a cancellation flag against a yoga row, a label clash | readiness reports |
| Stored day-overlay months | which months are `S` and which are joined `J` | `kundli_day_overlays` |
| What the person said | question, stage, residence, how they want the answer | the chat, nothing else |
| Voice | they/them unless the person stated otherwise | the chat |

## 11. Cost and time as run (estimates, not measurements)

| Stage | Wall-clock | Paid calls | Notes |
|---|---|---|---|
| Pull and readiness | 10 to 20 min | none | read-only selects; Sonnet agents for readiness |
| Sheets and check | 30 to 60 min | none | most of the time is writing the joins |
| Brief | 20 to 40 min | none | |
| Fan-out (30 to 113 agents) | 15 to 60 min | none from the server | Claude usage in the session; 46 of 48 agents hit the account limit once |
| Tally, Oracle, Personalizer | 60 to 120 min | none | the session seat |
| Whole round | half a day | none | no engine run, no database write |

Token use was not measured in these runs; a product run would log it through `withAgentRun`.

## 12. Checklist

- [ ] Kundli id fixed from the account, residence `place_key` fixed, horizon and question type fixed, as-of date fixed
- [ ] Rows pulled read-only; index checked (status, versions, dates); nothing printed that is birth data
- [ ] Readiness agents reported; settled points and "no weight" list written from them
- [ ] Sheets built by joins only; header says stored values only; checker compared sixty or more values; builder fixed
- [ ] Brief written in the eight sections; no personal facts beyond kundli id and residence
- [ ] Thirty or more Sonnet agents in background with fast mode; checkers beside them; reports saved as they arrive
- [ ] Failures counted; 429 stops resumed, not restarted
- [ ] Tally with this round's families; sensitivity run; stretch averages printed
- [ ] Oracle ledger written in its ten sections; Personalizer answer in its seven parts; engine names redacted
- [ ] Earlier answers replaced explicitly where a check changed them
- [ ] TODOS filed; change-log row written; brief kept; scratch not copied into docs

## 13. Toward a product technique

`docs/reading-preparations/01` §9 proposes the technique contracts (`ledger.*`, `school.*`, `assess.gaps`) and the new
pieces (a rule record store, a rule-pairing piece, a derivation registry, finding flags, a back-test ledger);
`docs/techniques/career-blind/03` proposes nine reusable agents with typed contracts for the code-first engine. This
DAG adds what neither has in code yet: the school fan-out with attribution tiers, the independence check and family
weights, the sheet check loop, and the Oracle-to-Personalizer ledger for a dated career question. Promotion follows
`docs/system-prompt/planning/00` §1.2 and the registration rules in `AGENTS.md` ("Every agent and function is registered
and tagged").
