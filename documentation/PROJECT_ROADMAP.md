# Project Roadmap

The roadmap owns **sequencing and milestone gates**, not the detailed feature status checklist. The canonical status/evidence ledger is [IMPLEMENTATION](../IMPLEMENTATION.md); feature requirements live in system specifications.

## Priority order

1. Validate and modularize existing sandbox/client foundations.
2. Strengthen multiplayer authority, latency handling and reproducible load validation.
3. Complete and measure structural destruction and panel-based wall prototype.
4. Expand core combat, modes and map capabilities.
5. Improve presentation, audio and animation.
6. Optimize, stabilize and prepare deployment.

Do not force phase completion; dependencies and measured quality matter more than numbering.

## Milestones

### M1 — Technical sandbox and core FPS
**State:** Prototype exists; continued validation/modularization needed.
- Maintain first-person movement, camera, collision, health/death/respawn, weapons and HUD.
- Keep repeatable browser performance benchmark and record target browser/device.
- Improve coverage of movement/vertical collision and browser behavior.
- **Exit:** repeatable baseline, reliable controls, checks/build and regression evidence.

### M2 — Multiplayer foundation
**State:** Thin playable slice exists; not production-ready.
- Continue testing multiple clients, server validation, join/leave and authoritative outcomes.
- Validate boxes, explosives and combat under latency and collision-heavy conditions.
- Address limitations in pose validation, ammunition/reload validation, reconnect and prediction.
- **Exit:** authority matrix, stable lifecycle, latency/load evidence and late-join reconstruction.

### M3 — Physics and destruction
**State:** Rapier sandbox and component-based explosive destruction foundations exist; smaller damage-dependent wall panels remain planned.
- Establish client/server baselines.
- Prototype connected panels with stable IDs, integrity, exposed blast damage, support behavior and bounded debris.
- Validate cover, movement, collision queries, authority and late joining.
- Separate cosmetic fragments from gameplay debris.
- **Exit:** repeatable close/distant/shielded/repeated blast, support-loss, cleanup, network and performance tests.

### M4 — Gameplay depth
**State:** Planned/incomplete.
- Refine weapon roles and combat feedback.
- Add teams, objectives, match lifecycle and scoreboard in dependency order.
- Add AI through independent perception/decision/action modules after navigation and authority seams are ready.
- Treat vehicles as later modules with dedicated physics, damage and networking scope.
- **Exit:** coherent playable loop and validated server outcomes/costs.

### M5 — Maps and world
**State:** Small procedural test arena and buildings exist.
- Improve indoor/outdoor spaces, modular structures, terrain, roads and vegetation.
- Scale geometry, streaming and world size only after profiling.
- **Exit:** representative map meets visual, physics and network budgets.

### M6 — Presentation
**State:** Basic cel-shading, outlines and muzzle flashes exist; broader visual/audio layer remains.
- Establish palette/material standards, lighting, shadows, atmospheric and damage effects.
- Improve player/weapon models and animation.
- Add audio and positional sound.
- **Exit:** consistent identity, readable feedback and no unacceptable performance regression.

### M7 — Optimization, stability and release
**State:** Not release-ready.
- Profile CPU/GPU, rendering, physics, networking, memory and server.
- Validate long sessions, cleanup, reconnect, browser/hardware variation and stress.
- Add deployment, monitoring, error reporting and configuration documentation.
- **Exit:** repeatable deployment and reliability/performance evidence.

## Architectural sequencing

- Preserve `src/`, `server/` and `shared/` boundaries.
- First source refactor should be a responsibility map and test-preserving extraction from `src/main.ts`, not wholesale rewrite.
- Introduce renderer/physics/network ports at real seams, incrementally.
- Keep AI, vehicles and optional modes from leaking assumptions into core FPS.
- Reprioritize when measurements or dependencies justify it.

## Acceptance principle

A milestone needs reproducible evidence. Code or a checklist alone is insufficient. Record commands, automated tests, browser/manual scenario, environment and limitations in [IMPLEMENTATION](../IMPLEMENTATION.md).
