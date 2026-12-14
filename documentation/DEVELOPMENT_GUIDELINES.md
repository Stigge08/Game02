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

Run the relevant focused tests, then as appropriate:

```sh
npm test
npm run check
npm run build
```

The user normally performs gameplay and feature playtesting, including browser and two-client smoke tests. If an agent considers browser, gameplay or two-client playtests necessary for quality assurance, it must first request approval, explain the scope and why the test is needed, and receive the user's explicit approval before running them because of their high AI credit cost. Otherwise agents list which behavior needs a user playtest. Automated tests, type-checks and builds remain part of the normal workflow. Measure performance for physics/destruction/network changes within these approval boundaries. Never report a test as passing unless it was actually run; include command or scenario and result, and distinguish agent-run tests from user-confirmed playtests.

### 5. Document

- Update [IMPLEMENTATION.md](../IMPLEMENTATION.md) only with evidence-backed status.
- Update [PROJECT_ROADMAP.md](PROJECT_ROADMAP.md) only when sequence, dependencies or gates change.
- Update the owning feature spec for design/requirements changes.
- Record limitations, test results and any follow-up work.

## Centralized tuning and configuration

- Treat tunable gameplay and simulation values as configuration, not incidental implementation constants.
- Before introducing or changing a tunable value, search for its canonical tuning owner and reuse it. Do not duplicate the same value across call sites, asset definitions, client/server implementations or presets.
- If no canonical owner exists, create or extend a domain-specific tuning module with a clear responsibility (for example physics assets, weapons, explosives or movement). Prefer shared, engine-neutral modules only when values genuinely apply across runtimes and are safe to share; server-owned outcomes remain authoritative.
- Keep configuration separate from placement/identity, lifecycle code and algorithms. Use explicit named archetypes/presets where values vary by asset family.
- Migrate existing scattered values incrementally when working in that system; avoid broad unrelated refactors. Update tests and documentation when the source of truth changes.
- README lists current tuning owners and planned domain modules. Do not reference a planned module as implemented until it exists.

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
- relevant automated tests pass and results are reported;
- typecheck/build pass, and affected browser/multiplayer behavior has been playtested by the user or by an agent with the user's explicit prior approval;
- performance/authority implications have been evaluated;
- limitations and docs/status are updated;
- no unrelated regressions or unexplained dependencies are introduced.

## AI coding-agent instruction

Inspect first, state assumptions, plan changes, evaluate if we can reuse existing systems, implement narrowly, run tests, and report files changed plus evidence. Do not invent completed features, silently delete unique requirements, or perform a large architecture rewrite without explicit approval.
