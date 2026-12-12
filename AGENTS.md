# Agent Instructions

## Credit budget

The project owner pays per AI credit. Spend as little as the task allows.

- **Estimate first.** Classify every request before starting work:
  - **Small** — a few files, focused tests. Just do it.
  - **Medium** — several files or a new feature slice. Say so in one line, then continue.
  - **Large** — many files, a branch or milestone check, browser/two-client checks, benchmarks, a broad refactor or long research. Warn the owner with the size, what drives the cost and a cheaper alternative if one exists, then wait for a go-ahead.

  The estimate is a size class, not a credit figure; agents cannot see billing. Warn again if a task grows a class while in progress.
- **Recommend a model tier.** Agents cannot switch models; the owner does. Give the recommendation with the estimate, and before starting work say so if the current model looks wrong for the task:
  - **Cheaper, faster model** — well-specified work with a clear check: compile and lint fixes, renames, documentation edits, small single-file changes, test updates, questions about existing code, routine verification runs.
  - **More capable model** — work where a wrong design is expensive: new features across client, server and shared code; physics, networking or server-authority changes; bugs with an unknown cause; architecture or `src/main.ts` extraction; plans; reviewing or redoing work that went wrong.

  When unsure, plan with the capable model and implement the agreed plan with the cheaper one. A failed cheap attempt costs more than one capable attempt, so stop and recommend switching up after a second failed fix instead of continuing to iterate.
- **Verify at the cheapest sufficient level** (defined in [documentation/DEVELOPMENT_GUIDELINES.md](documentation/DEVELOPMENT_GUIDELINES.md#4-test)):
  - **Routine** (every code change): focused tests for the changed code, `npm run check`, `npm run build`. Documentation-only changes need no commands.
  - **Branch** (once, when a feature branch is finished and before it merges): add the full `npm test`.
  - **Milestone** (a roadmap exit gate is reached, or the owner asks): add browser and two-client smoke tests and relevant benchmarks.

  Do not run the full suite, browser, two-client or benchmark checks outside their level unless asked. Report which level ran and what was skipped.
- **Keep output small.** Filter command output to failures and totals (for example `npm test 2>&1 | grep -E "×|FAIL|Test Files|Tests "`), read file ranges instead of whole large files, and do not re-read what is already in context.
- **No extras unless asked.** No sub-agents, review passes, screenshots, benchmarks or exploratory refactors.
- **Short reports.** Outcome, verification level and result, open decisions and risks.
- **Plans are cheap.** When asked for a plan, answer from what is already known where possible.

## Read before working

Read only what the task needs:

- The canonical document that owns the affected area: the relevant file under `documentation/systems/`, `documentation/modes/` or `documentation/production/`, and [documentation/GAME_DESIGN.md](documentation/GAME_DESIGN.md) for gameplay intent. [documentation/INDEX.md](documentation/INDEX.md) maps subjects to documents.
- The matching rows and entries of [IMPLEMENTATION.md](IMPLEMENTATION.md) when status is affected. Search it; do not read the whole file.
- [documentation/DEVELOPMENT_GUIDELINES.md](documentation/DEVELOPMENT_GUIDELINES.md) for Medium and Large tasks.

Read the full set only for architecture changes, `src/main.ts` extraction, cross-system features or milestone work:

1. [documentation/RESTRUCTURE_BLUEPRINT.md](documentation/RESTRUCTURE_BLUEPRINT.md)
2. [documentation/DEVELOPMENT_GUIDELINES.md](documentation/DEVELOPMENT_GUIDELINES.md)
3. [documentation/TECHNICAL_ARCHITECTURE.md](documentation/TECHNICAL_ARCHITECTURE.md)
4. [documentation/PROJECT_ROADMAP.md](documentation/PROJECT_ROADMAP.md)
5. [IMPLEMENTATION.md](IMPLEMENTATION.md)

## Workflow and guardrails

Apply the `PLAN -> REVIEW -> IMPLEMENT -> TEST -> DOCUMENT` workflow and the blueprint guardrails:

- Preserve existing behavior and unrelated user changes.
- Keep changes small, tested and reversible.
- Distinguish implemented behavior from planned design.
- Keep `src/main.ts` extraction incremental; do not begin broad architecture rewrites.
- Keep domain/shared code free of browser, Three.js, Rapier and Colyseus-specific types.
- Preserve server authority for multiplayer gameplay outcomes.
- Use existing tests and add focused tests for changed behavior.
- Verify at the level set by the credit budget above.
- Update canonical documentation only with evidence; do not mark tests or features passing unless they were executed and verified, and record the verification level.
- Report changed files, rationale, test results, unresolved decisions and risks.
- Always create a branch with changes. Never commit directly to main.
