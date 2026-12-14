# Agent Instructions

Before any implementation or documentation task, read:

1. [documentation/RESTRUCTURE_BLUEPRINT.md](documentation/RESTRUCTURE_BLUEPRINT.md)
2. [documentation/DEVELOPMENT_GUIDELINES.md](documentation/DEVELOPMENT_GUIDELINES.md)
3. [documentation/TECHNICAL_ARCHITECTURE.md](documentation/TECHNICAL_ARCHITECTURE.md)
4. [documentation/PROJECT_ROADMAP.md](documentation/PROJECT_ROADMAP.md)
5. [IMPLEMENTATION.md](IMPLEMENTATION.md)

Then read any additional canonical documentation that owns the affected area:

- [documentation/INDEX.md](documentation/INDEX.md) for the canonical document map
- [documentation/GAME_DESIGN.md](documentation/GAME_DESIGN.md) for gameplay intent
- The relevant file under `documentation/systems/`, `documentation/modes/`, or `documentation/production/`

Apply the `PLAN -> REVIEW -> IMPLEMENT -> TEST -> DOCUMENT` workflow and the blueprint guardrails:

- Preserve existing behavior and unrelated user changes.
- Keep changes small, tested and reversible.
- Distinguish implemented behavior from planned design.
- Keep `src/main.ts` extraction incremental; do not begin broad architecture rewrites.
- Keep domain/shared code free of browser, Three.js, Rapier and Colyseus-specific types.
- Preserve server authority for multiplayer gameplay outcomes.
- Reuse canonical centralized tuning/configuration modules for tunable values; do not scatter or duplicate gameplay constants. If no owner exists, establish a domain-specific tuning module and migrate incrementally.
- Use existing tests and add focused tests for changed behavior; tests should reference canonical tuning/configuration values rather than duplicate literals where practical.
- Run the relevant test, type-check and build commands.
- The user normally performs all gameplay and feature playtesting. If browser, gameplay or two-client playtests are necessary for quality assurance, agents must first request approval, explain the scope and why the test is needed, and receive the user's explicit approval before running them because of their high AI credit cost. Otherwise report which behavior needs the user's playtest. Record only executed, verified results and distinguish agent-run tests from user-confirmed playtests.
- Update canonical documentation only with evidence; do not mark tests or features passing unless they were executed and verified.
- Report changed files, rationale, test results, unresolved decisions and risks.
- Always create a branch with changes. never commit directly to main
