# Career reading DAG, as run in December 2026: index

Life aspect: **career** (job search, job change, promotion, security; one long-range wealth variant). This series
records the multi-agent pipeline that read kundli `75b0d618`'s career questions from stored rows only, so that it can be
read, audited and run again for another person. Written 2026-12-26.

| Doc | Read it for |
|---|---|
| [01-dag-and-sequence.md](01-dag-and-sequence.md) | the DAG (twelve stages), the node table, which model held which seat and why, the horizons, the order of techniques every reader follows, the family weights, what the checks changed |
| [02-data-slices.md](02-data-slices.md) | every table, row type and field read; the pulled files and the sheets; what each agent class reads; the allowed joins and the forbidden derivations; provenance fields; the "no weight" list |
| [03-system-prompts.md](03-system-prompts.md) | the shared preamble and the system prompt of every agent: orchestrator, pull runner, readiness checker, sheet builder and checker, the six reader classes, advocate, sceptic, rule-source and independence checkers, public-facts researcher, tally, **Oracle astrologer**, **Personalizer**, guard; the score-line grammars; what Fable 5.1 did and what Sonnet did |
| [04-run-for-another-person.md](04-run-for-another-person.md) | preconditions, the two pull commands, readiness, sheets, the brief template, fan-out and failure handling, tally, Oracle and Personalizer, filing; what changes per person; cost and time; a checklist |
| [05-run-record-2026-12-25.md](05-run-record-2026-12-25.md) | the rounds, counts, briefs, sheets, what the checks caught, where the outputs went, open questions |

Two seats and a ruling to keep in view: the Oracle and Personalizer seats were held by the session model, Claude Fable
5.1, for a research reading of QA-phase data; `docs/privacy/01` excludes Fable 5 and 5.1 from the production synthesis
seat, which is `READING_MODEL_ORACLE` today. The prompts are model-neutral.

Related: the production prompt blueprints by life aspect in `../planning/aspects/` (career and money is
`06-career-and-money.md`); the code-first blind career engine in `docs/techniques/career-blind/`; the runtime prompts in
`src/reading/prompts/` (`oracle/system.md`, `personalizer/career-money.md`); the briefs in `docs/briefs/2026-12-25-*`;
the career technique `docs/reading-engine/43` and the skills `.claude/skills/career-reading` and
`.claude/skills/transit-reading`.
