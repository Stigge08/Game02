# Development Guidelines

These rules apply to AI-assisted and human development. Read [INDEX](INDEX.md), [TECHNICAL_ARCHITECTURE](TECHNICAL_ARCHITECTURE.md), and the relevant feature spec before a substantial change.

## PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT

### Plan
- Inspect working tree, branch and commit; preserve user changes.
- Read relevant docs/source; trace callers, dependencies and tests.
- State outcome, affected modules, risks, performance and multiplayer implications.
- Reuse systems where suitable and define verification.

### Review
- Check boundaries and canonical documentation ownership.
- Call out unresolved choices and alternatives.
- Do not silently expand scope or replace technologies.

### Implement
- Prefer small, responsibility-focused changes.
- Avoid duplicate logic, premature abstractions, unnecessary dependencies and unrelated refactors.
- Keep domain/gameplay separate from rendering and transport where practical.
- Avoid expensive work/allocations in per-frame and per-tick paths.
- Bound physics, debris, particles and network updates.
- Preserve behavior unless explicitly changing it.

### Test
- Run relevant unit/integration tests, type checks and production build.
- Exercise browser behavior and online two-client scenarios when affected.
- Inspect console/server errors and cleanup/lifecycle.
- Measure performance for significant physics, rendering, networking or scale changes.
- Distinguish passed tests, tests not run and manual checks. Compilation alone is not feature verification.

### Document
- Update canonical system specification when requirements change.
- Update root [IMPLEMENTATION](../IMPLEMENTATION.md) with evidence-backed status.
- Update [PROJECT_ROADMAP](PROJECT_ROADMAP.md) only for priority, dependency or milestone changes.
- Report changed files, behavior, checks, limitations and follow-up.

## Performance and stability

Evaluate relevant effects on frame time, CPU/GPU, memory, physics step cost, network traffic and server load. Establish baselines, test busy/worst-case scenarios, and do not claim acceptable performance without measurements. Clean up inactive bodies, listeners, timers, effects and network state.

## Multiplayer rules

- Important shared outcomes are server-authoritative.
- Validate client-originated actions and bounds.
- Never trust client-provided damage, victims or physical state.
- Consider latency, late joiners, disconnects and cleanup.
- Keep prediction/presentation distinct from authoritative simulation.

## Documentation ownership

- Vision/scope: [PROJECT_OVERVIEW](PROJECT_OVERVIEW.md)
- Gameplay intent: [GAME_DESIGN](GAME_DESIGN.md) and system specs
- Current technical truth: [TECHNICAL_ARCHITECTURE](TECHNICAL_ARCHITECTURE.md) plus source
- Implementation/test status: root [IMPLEMENTATION](../IMPLEMENTATION.md)
- Milestones: [PROJECT_ROADMAP](PROJECT_ROADMAP.md)
- Commands/controls: root [README](../README.md)
- Assets/licenses: [asset register](production/assets-and-licenses.md)

Do not maintain duplicate completion checklists. Specs state requirements; tracker states implementation and verification.

## Definition of done

A feature is complete only when requirements are met and integrated, relevant tests pass with evidence, regressions are checked, performance and multiplayer implications are assessed, limitations documented, and implementation reviewed.

If a request conflicts with architectural, security, performance or project constraints, explain the trade-off and propose a safe alternative before proceeding.
