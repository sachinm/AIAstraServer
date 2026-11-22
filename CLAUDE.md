# CLAUDE.md

Read and follow `AGENTS.md`. It holds the rules for every agent in this repo. Three you must not miss:

- **File every finding.** Any error, bug or issue you find and do not fix on the spot goes in `docs/TODOS.md` before your
  session ends. Read that file before starting work in an area.
- **Radha is the only source of astrological data.** Node computes nothing astrological, not even a lookup.
- **Worktree and delete commands take literal paths only.** Never run `git worktree add`, `git worktree remove`,
  `rm -rf`, `Remove-Item -Recurse` or `git clean` with a variable, a substitution or an empty path, and check that the
  main checkout still has `.git` and `docs` afterwards. On 2026-10-31 a `git worktree add` with an empty path deleted
  the main checkout.
- **Never say or output `Radha` or `pyjhora` anywhere in readings, reports, or user-facing responses.** Read and follow `SOUL.md` alongside `AGENTS.md`; this prohibition is also hardcoded in the system prompt sent to every agent.
- **Installs and worktree creation go to Haiku at medium effort.** Dependency installs (server, web, local, worktree) and
  creating worktrees are done only by a Haiku sub-agent at medium effort, given the literal folder. See `AGENTS.md`.
- **A new worktree links `node_modules`; it never installs.** Make a junction from the worktree's `node_modules` to the
  main checkout's installed packages and copy `.env`; run `npm ci` only when the worktree's lockfile adds a package.
  Recipe and the safe removal order (junction first, never `-Recurse` on it) are in `AGENTS.md` under "Installs and
  worktree creation".
- **We are making a Vedic astrology personal assistant.** Specific to the person or not shown; the chart leads the
  question and the assistant confirms before it predicts; questions follow known facts; no general prediction. See
  "We are making a Vedic astrology personal assistant" in `AGENTS.md`.
- **Every sub-task runs in the background.** Sub-agents, side sessions, test runs, builds and long scripts start in
  background mode so nothing blocks the next step; keep working and read the result when notified. Sub-agents run on
  Opus 5.5 at medium effort with fast mode. See "Work in parallel by default" in `AGENTS.md`.
- **The reading is never cut for cost or speed.** No limit, prompt, merge of calls or layout may shorten or hide the
  astrological reading; a limit continues or queues, never cuts. See "Reading depth is a release gate" in `AGENTS.md`
  and §5 of `SOUL.md`.
- **Kill any local server you started** (Node or otherwise) as soon as the work that needed it is done.
- **Gemini caches live for one request, 45 minutes at most.** Made only for the post-registration sub-agent run, a
  dashboard's card reading (Oracle and Personalizer) and a chat answer, never at sign-up, login or chart completion;
  every cache id goes into `llm_cache_entries` with `expire_by = created_at + 45 min`, is deleted as soon as its request
  is done, and a 5-minute sweep deletes anything overdue. See `docs/gemini-cache/README.md` and `AGENTS.md`.
- **Plans cover the whole thing before code.** Any plan goes under `docs/` and follows "How a plan is written" in
  `AGENTS.md`: start (facts checked), end goal, deliverable, exactly how backend / API / frontend / UI-UX work when done,
  architecture, ingredients, numbered action steps in sequence, development phases, one recommendation. Not a list of
  patches.
