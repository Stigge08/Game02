# Project Roadmap

See the [Documentation Index](INDEX.md) for canonical document ownership.

This document owns **sequence, dependencies and milestone exit gates**. Detailed current feature status is maintained once in [IMPLEMENTATION.md](../IMPLEMENTATION.md); feature requirements live in the relevant system spec.

## Current phase

**Prototype consolidation and core-system validation.** The client/server/shared foundations and physics sandbox exist. Before expanding feature scope, make documentation and module boundaries maintainable, validate current regression tests, and reduce the client orchestration hotspot safely.

## Milestones

### M0 — Documentation and status baseline
- [x] Inventory repository and identify canonical owners for docs.
- [x] Consolidate repeated documentation and introduce a single implementation inventory.
- [x] Distinguish existing functionality from planned specifications.
- [ ] Run the complete test/check/build set and record reproducible results.
- [x] Establish a maintained documentation index and audit all relative Markdown file links (0 broken file targets found; anchor fragments were not separately checked).

**Exit gate:** each subject has one canonical owner; claims are evidence-backed; project commands and relative links are correct.

### M1 — Core prototype hardening
- Validate player movement, weapons, health/death/respawn and physics interactions across browser sessions.
- Verify offline and online parity where intended; document intentional differences.
- Add/maintain focused tests for high-risk gameplay transitions.
- Record baseline browser and server performance with repeatable scenarios.

**Exit gate:** `npm test`, `npm run check`, `npm run build` pass; manual smoke scenarios pass; known limitations are recorded.

### M2 — Client modularization
- Map responsibilities/import dependencies in `src/main.ts`.
- Extract one cohesive module at a time (composition/session, input, HUD/presentation, scene setup as appropriate).
- Keep existing `src/game/` and `src/net/` modules; avoid duplicate implementations.
- Add browser smoke coverage if the test infrastructure can support it.

**Exit gate:** no behavior regression, stable public seams, checks pass, and no measurable frame-time regression in comparable runs.

### M2 follow-up — Menu, UI, and development mode
After M2 modularization, implement the player-facing menu/UI foundation and build-gated developer diagnostics defined in the [menu, UI, and development-mode specification](systems/menu-ui-development-mode.md). Reuse the extracted scene, input, HUD/presentation and configuration seams.

**Exit gate:** available game flows and working settings are represented honestly; responsive keyboard/pointer UI and HUD use existing gameplay sources; developer diagnostics are read-only and unavailable in release builds.

### M3 — Architecture adapters and authority cleanup
- Isolate renderer-specific, physics-specific and transport-specific types where concrete coupling exists.
- Clarify server application/use-case responsibilities versus Colyseus room lifecycle.
- Keep shared contracts cross-runtime and minimize shared mutable authority.
- Add integration tests for adapter boundaries.

**Exit gate:** core rules can be tested without renderer/transport, simulation authority is unambiguous, and adapter integration is covered.

### M4 — Core physics and structural destruction refinement
- Benchmark the complete physics section and define scenarios for bodies, player collision, projectiles, near/far/shielded/repeated blasts, support loss, ragdolls, cleanup and late join.
- Integrate stable-ID brick grids on all structures, bounded client-local fracture pieces and ragdolls into the existing Rapier fixed-step simulation (falling pieces became client-local presentation by owner decision on 2026-12-11; see the physics spec).
- Review damage propagation and support graph amplification.
- Validate offline and online state consistency; add cosmetic fragments only within measured budgets.
- Implement constrained player/target ragdolls with controlled animated-to-ragdoll transitions, velocity transfer, self-collision filtering, recovery and bounded cleanup.
- Integrate ragdoll state with death/defeat, health and server authority; never let a client grant ragdoll or combat outcomes.
- Replace target and player temporary death visuals only after ragdoll stability and cleanup budgets pass.
- Expand from one wall only after metrics and gameplay tests justify it.

**Exit gate:** destruction changes collision/routes correctly, ragdolls transition and recover or settle without instability, authoritative brick state and ragdoll triggers converge for existing/late clients (falling pieces and ragdoll poses are client-local presentation), cleanup is bounded, and browser/server measurements meet agreed budgets.

### M5 — Gameplay loop and class tools
- Build a separate checkpoint graybox for the first round loop, leaving the Training Range for systems testing. Use a basic sparring bot slice ahead of M6 to enable solo playtests. Detailed balance and real-team play remain separate from this one-human validation path.
- Decide and implement teams, objectives/capture, match start/end, scoreboard and respawn rules.
- Add player animations and reconnect behavior where needed.
- Implement class tools using the staged sequence in the [soldier class and weapon specification](systems/soldier-classes-weapons.md): minimal validated tool-action foundation, Medic downed/revive, Medical Kit healing, Support ammunition crate, Engineer sentry and repair, Support compact artillery, Recon adhesive proximity bombs and binoculars, Assault breaching charge, and final integration/balance. Medical/ammunition packs, repair and binoculars are built-in equipment independent of Q deployable choices. Ground mines are deferred as a possible separate Engineer option, not part of Recon bomb handling.
- Design additional selectable class-specific deployables. Every class must finish with at least two selectable deployable options; built-in equipment and its standard/upgraded variants do not count as additional alternatives.
- A loadout equips the number of options configured for its class. Support both single-option and multi-option loadouts through arrays for default and selected option IDs plus a per-class maximum. Keep options class-specific, each slice small and independently testable. Multiplayer outcomes remain server-authoritative; offline play should reuse the same gameplay rules where practical.
- Treat team identity as an explicit dependency for friendly/enemy filtering. If the team system is not ready when a tool is implemented, define a clearly scoped prototype hostility rule and replace it deliberately when teams arrive.

**Exit gate:** one complete, repeatable playable match loop with server-owned outcomes and a documented test plan; each class has at least two selectable tool options, each implemented option has focused automated coverage and bounded lifecycle/resource use, and offline/two-client smoke verification is complete.

### M6 — Tactical AI
- Build on the basic sparring slice rather than replacing training targets or starting over. Defer advanced positioning, squad tactics and dynamic navigation until the solo loop exposes a concrete need.
- Implement perception inputs and debug visualization, then navigation/decision/action interfaces.
- Build target selection, memory, cover and tactical behavior incrementally.
- Reuse movement, weapons and damage rules; server owns online bot decisions.
- Keep target dummies clearly distinguished from actual bots.

**Exit gate:** bots act under normal rules, obey occlusion/memory constraints, have bounded update cost and reproducible tests.

### M7 — Maps, vehicles and presentation
- Add modular environments and terrain only after collision/render budgets are understood.
- Prototype vehicles as independent feature modules behind movement/physics interfaces.
- Improve models, animation, lighting, VFX and audio incrementally.
- Keep the optional Potion Brawler mode separate unless explicitly promoted.

**Exit gate:** feature-specific acceptance and performance tests; shared core remains stable.

### M8 — Release and operations
- Profile CPU/GPU, physics, network, memory and long-session stability.
- Add cleanup, browser compatibility, reconnect and abuse protection.
- Establish deployment, server monitoring, error reporting and configuration documentation.
- Replace temporary tunnels with an intentional deployment path.

**Exit gate:** repeatable deploy/rollback, operational visibility, security baseline and release test matrix.

## Dependency order

Documentation baseline → core validation → client extraction → menu/UI and development mode → explicit adapter seams → destruction refinement/game loop and class tools → tactical AI/content → release hardening.

Vehicles, large maps and optional modes should not block stabilization of core FPS and multiplayer foundations unless priorities are deliberately changed.

## Change policy

Reorder milestones when evidence or user priorities change. Record the rationale and dependencies here; do not copy feature-level status/checklists into the roadmap.
