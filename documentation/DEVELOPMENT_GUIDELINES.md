# Development Guidelines

These rules apply to human contributors and AI coding agents. Keep changes incremental, testable and aligned with current architecture.

## Required workflow: PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT

### 1. Plan
- Restate the requested outcome, scope, acceptance criteria and explicit non-goals.
- Identify affected files, dependencies, risks, multiplayer authority and performance implications.
- For broad work, propose stages and pause for approval where architectural or destructive choices are involved.

### 2. Review
- Read the canonical docs and inspect actual code before assuming a system exists.
- Search for reusable helpers/tests; do not create duplicate paths.
- Separate current implementation from aspirational requirements.
- Preserve unrelated user changes and existing behavior.

### 3. Implement
- Prefer the smallest cohesive change.
- Keep responsibilities separated and interfaces explicit.
- Avoid unrelated refactors, dependencies and speculative abstractions.
- Keep client-provided values untrusted online; server validates and owns authoritative outcomes.
- Bound physics, debris, timers, allocations and network updates.
- Do not put Three.js/DOM/Colyseus/Rapier-specific objects into engine-neutral shared domain models.

### 4. Test
Verification has three levels, so routine changes stay cheap and the expensive checks run where they gate something:

| Level | When | What runs |
|---|---|---|
| Routine | Every code change | Focused tests for the changed behavior, `npm run check`, `npm run build` |
| Branch | Once, when a feature branch is finished and before it merges | Routine plus the full `npm test` |
| Milestone | A roadmap exit gate is reached, or the project owner asks | Branch plus browser and two-client smoke tests for affected input, rendering, networking or multiplayer, and performance measurements for physics/destruction/network changes |

Documentation-only changes need no commands. Never report a test as passing unless it was actually run; report the level, the commands and the results, and name what was skipped. A change verified below milestone level is recorded at that level, not as fully verified.

### 5. Document
- Update [IMPLEMENTATION.md](../IMPLEMENTATION.md) only with evidence-backed status. Keep each verification entry to one or two lines: date, level, commands, result and limits.
- Update [PROJECT_ROADMAP.md](PROJECT_ROADMAP.md) only when sequence, dependencies or gates change.
- Update the owning feature spec for design/requirements changes.
- Record limitations, test results and any follow-up work.

## Performance and stability

- For every physics change, verify relevant behavior against the official [Rapier documentation](https://rapier.rs/docs/) and the installed TypeScript API declarations before editing. Confirm body/collider ownership, fixed stepping, joints/motors, collision filtering, wake/sleep, CCD, force/impulse units and removal order.
- Establish a baseline before optimizing.
- Separate CPU/gameplay, physics, rendering and network costs when possible.
- Use fixed-step simulation with bounded catch-up where required.
- Set active-object and lifetime limits; clean up listeners, bodies, timers and temporary effects.
- Avoid expensive work on every frame unless necessary.
- Do not trade correctness or authority for a benchmark improvement without documenting it.

## Architecture and replacement safety

- Keep client, server and shared responsibilities explicit.
- Shared modules should be cross-runtime and framework-neutral.
- Rendering, physics and transport are replaceable adapters in the target design; do not leak concrete engine types into domain rules.
- Introduce interfaces only when they isolate a real coupling or enable a defined replacement/test seam.
- Extract `src/main.ts` in small slices; preserve existing tested module boundaries.

## Scope and prioritization

- **High:** stability, correctness, server authority, core movement/combat and the integrated physics/destruction/ragdoll system with measurable performance.
- **Medium:** gameplay variety, map improvements, presentation and tools that enable validated core features.
- **Later:** vehicles, tactical AI, large worlds, optional modes and production services unless explicitly reprioritized.

## Definition of done

A change is done when:
- acceptance criteria are met and behavior is integrated;
- focused automated tests, typecheck and build pass and results are reported (routine level);
- performance/authority implications have been evaluated;
- limitations, the verification level and docs/status are updated;
- no unrelated regressions or unexplained dependencies are introduced.

A feature branch is done when the full suite also passes (branch level). A milestone is done when its roadmap exit gate passes at milestone level, including the affected browser/multiplayer smoke tests.

## AI coding-agent instruction

Inspect first, state assumptions, plan changes, reuse existing systems, implement narrowly, run tests, and report files changed plus evidence. Do not invent completed features, silently delete unique requirements, or perform a large architecture rewrite without explicit approval. Follow the credit budget in [AGENTS.md](../AGENTS.md): estimate the size of each request, warn before large work, and verify at routine level unless a branch or milestone check is due.
