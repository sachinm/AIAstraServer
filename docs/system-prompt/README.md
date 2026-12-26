# System prompts, by life aspect

Everything under `docs/system-prompt/` is a prompt or a prompt pipeline, organised by the life aspect it reads. Draft and
review prompts here before promoting them into `src/reading/prompts/` (`planning/00` §1.2 has the rules: registry row,
technique contract, digest slices, cache plan, sealed models, no PII in prompts or fixtures).

| Life aspect | Production prompt blueprint (planned) | Session-run pipeline (as run) | Runtime prompts today (`src/reading/prompts/`) |
|---|---|---|---|
| Self, mind, body, health, spiritual | `planning/aspects/01-self-mind-dreams-body-health-spiritual.md` | | `oracle/self*.md`, `personalizer/self*.md`, `readers/R15-self.md`, `cards/*` |
| Love: romantic, partner, spouse | `planning/aspects/02-relationships-romantic-girlfriend-wife.md` | | `love.*` techniques read through `oracle/system.md` |
| Family: mother, siblings, household | `planning/aspects/03-relationships-family-mother-siblings.md` | | |
| Work relationships: bosses, clients, charisma | `planning/aspects/04-relationships-work-bosses-clients-charisma-followers.md` | | |
| Legal, immigration, taxes, authorities | `planning/aspects/05-legal-immigration-citizenship-taxes-authorities.md` | | |
| **Career and money** | `planning/aspects/06-career-and-money.md` | **[`career/`](career/00-index.md)**: the multi-agent DAG that read the career questions of December 2026 from stored rows (DAG, data slices, every agent's system prompt, run guide, run record) | `personalizer/career-money.md`, `oracle/system.md`; code engine `src/reading/careerBlind/` |
| Wealth, long range | (inside career and money) | `career/01` §4 and the brief `docs/briefs/2026-12-25-sumit-long-range-wealth-agents.md` | |
| Whole life, cross-aspect | `planning/06-aspect-fusion-master-index-and-whole-life-oracle-personalizer.md` | | `synth.md`, `oracle/system.md` |

Cross-cutting prompt specs (not by aspect): `planning/01` Oracle agent, `planning/02` Personalizer agent, `planning/03`
lineman and specialist sub-agents, `planning/04` dashboard and zine builders, `planning/05` state contracts and
evaluation rubric.

Related series elsewhere: `docs/techniques/` (technique contracts and one-page illustrations by board, with the blind
career engine in `docs/techniques/career-blind/`), `docs/reading-engine/` (the reading method and plans, numbered),
`docs/reading-preparations/01` (how the user's own three-school readings were prepared), `docs/briefs/` (the shared
instructions each agent round followed).

Seats and models. The session-run career pipeline held its Oracle and Personalizer seats on the session model (Claude
Fable 5.1) with Sonnet readers; the production seats are `READING_MODEL_ORACLE` and `SELF_PERSONALIZER_MODEL`, and
`docs/privacy/01` excludes Fable 5 and 5.1 from production synthesis. Every prompt here is written model-neutral.
