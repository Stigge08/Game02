# Agent Instructions

This file is the required entry point for every AI-assisted change.

## Before changing anything

1. Read this file, [README.md](README.md), [Documentation Index](documentation/INDEX.md), and [Development Guidelines](documentation/DEVELOPMENT_GUIDELINES.md).
2. Inspect the current source and tests. Source code is the authority for implemented behavior; documentation must not override it.
3. Load only the task-specific documents listed in the [context-loading guide](documentation/DEVELOPMENT_GUIDELINES.md#task-specific-context). Do not read every specification for an unrelated task.
4. Confirm the current branch and preserve unrelated changes.
5. Check all branches for unfinished features and suggest to finish those first or close/delete them if not needed anymore.

## Non-negotiable rules

- Always create a branch from the latest `main`. Never commit directly to `main`. And wotk on that branch until acceptance criterias is met. Then suggest to merge with main.
- Follow **PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT**.
- Keep changes small, reversible and within the requested scope.
- Preserve existing behavior unless the task explicitly changes it.
- Start every new or replacement 3D game asset in Blender, including the first prototype. Use an editable `.blend` blockout instead of a code-built stand-in. Follow the [Blender-first asset authoring workflow](documentation/production/assets-and-licenses.md#blender-first-asset-authoring).
- Start all new maps in the Map Editor using shared Asset Library assets. Use Available Modes to check the required spawns, objectives, and team-owned structures for the intended modes. Save a normal Map Editor JSON export and import it in Deploy to test it. Only put owner-approved exports in [`maps/official/`](maps/official/README.md); restart the game server and reload Deploy to pick up changes. Do not hardcode new official arenas, migrate the built-in Legacy arenas, or retire them without owner direction.
- Keep online gameplay outcomes server-authoritative. Treat client requests as untrusted.
- Keep `shared/` cross-runtime and free of DOM, Three.js, Rapier and Colyseus-specific types.
- Reuse canonical gameplay tuning/configuration. Do not scatter duplicate constants.
- The repository owner (@Stigge08) owns [player combat tuning](shared/playerCombatTuning.ts). Agents must ask for and receive explicit owner approval before changing weapon tuning values, including player weapons and explosives. Moving existing values without changing gameplay does not require separate approval.
- Verify Rapier behavior against the official documentation and installed TypeScript declarations before physics changes.
- Do not claim tests, builds, browser playtests or features passed unless actually verified.
- The user normally performs gameplay/browser/two-client playtests. Ask for explicit approval before an agent runs those high-cost playtests.
- Update the owning document and `IMPLEMENTATION.md` only with evidence. Update the roadmap only when sequencing or dependencies change.
- Do not silently discard unique ideas or old specifications. Move superseded or undecided material to `documentation/archive/` for the user to review.

## Credit budget

- **Estimate first.** Classify every request before starting work and ask if changeing the model is wanted if the wrong model is choosen:
  - **Small** — a few files, focused tests. Just do it.
  - **Medium** — several files or a new feature slice. Say so in one line, then continue.
  - **Large** — many files, a branch or milestone check, browser/two-client checks, benchmarks, a broad refactor or long research. Warn the owner with the size, what drives the AI Usage and a cheaper alternative if one exists, then wait for a go-ahead.

  The estimate is a size class, not a credit figure; agents cannot see billing. Warn again if a task grows a class while in progress.

- **Recommend a model tier.** Agents cannot switch models; the owner does. Give the recommendation with the estimate, and before starting work say so if the current model looks wrong for the task:
  - **Cheaper, faster model** — well-specified work with a clear check: compile and lint fixes, renames, documentation edits, small single-file changes, test updates, questions about existing code, routine verification runs.
  - **More capable model** — work where a wrong design is expensive: new features across client, server and shared code; physics, networking or server-authority changes; bugs with an unknown cause; architecture or `src/main.ts` extraction; plans; reviewing or redoing work that went wrong.

  When unsure, plan with the capable model and implement the agreed plan with the cheaper one. A failed cheap attempt costs more than one capable attempt, so stop and recommend switching up after a second failed fix instead of continuing to iterate.

- **Verify at the cheapest sufficient level** (defined in [documentation/DEVELOPMENT_GUIDELINES.md](documentation/DEVELOPMENT_GUIDELINES.md#4-test)):
  - **Routine** (every code change): focused tests for the changed code, `npm run check`, `npm run build`. Documentation-only changes need no commands.
  - **Branch** (once, when a feature branch is finished and before it merges): add the full `npm test`.
  - **Milestone** (a roadmap exit gate is reached, or the owner asks): add browser and two-client smoke tests. Benchmarks follow the separate rule below.
  - **Benchmarks** — CI runs automatically only when a new pull request targeting `main` opens. Otherwise run benchmarks only on demand with explicit owner approval for that run. Branch or milestone approval alone does not authorize benchmarking.

  Do not run the full suite, browser, two-client or benchmark checks outside their level unless asked. Report which level ran and what was skipped.

- **Keep output small.** Filter command output to failures and totals (for example `npm test 2>&1 | grep -E "×|FAIL|Test Files|Tests "`), read file ranges instead of whole large files, and do not re-read what is already in context.
- **Short reports.** Outcome, verification level and result, open decisions and risks.
- **Plans are cheap.** When asked for a plan, answer from what is already known where possible.

## Required report

Summarize changed files, behavior, tests actually run, user playtests still needed, unresolved decisions and risks.

- **Official/custom map parity is a default requirement.** Every new gameplay implementation, world system, interaction, effect and reusable asset must work on both official maps and imported custom maps wherever that feature is supported. Do not build official-map-only behavior or custom-map-only substitutes by default. Reuse the same gameplay rules and runtime systems; provide map-specific adapters or authored metadata only where the content genuinely differs. If a feature cannot support both map sources, document the reason and get explicit approval before treating it as complete.
- When adding or changing map-facing functionality, test or add focused coverage for both an official-map path and a custom-map path. Include map switching/session lifecycle where relevant, and keep server authority identical across both. Do not declare the work done based on one map source alone.
