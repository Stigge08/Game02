# Repository Documentation and Architecture Restructure Blueprint

**Repository:** `Stigge08/Game02`  
**Reviewed branch:** `main`  
**Review basis:** repository tree and current tracked documentation/source files  
**Purpose:** guide a safe documentation cleanup and staged modularization. This blueprint is not permission to rewrite gameplay systems wholesale.

---

## 1. Executive summary

The repository is a working browser FPS prototype, not an empty architecture scaffold. It currently uses:

- TypeScript + Vite for the browser client/build.
- Three.js for rendering.
- Rapier 3D for client-side/offline physics.
- Colyseus on Node.js for online rooms and authoritative combat/box/explosive simulation.
- Shared TypeScript modules for protocol, arena, targets, structures and structural calculations.
- Vitest tests alongside many game/server/shared modules.

The main maintainability issue is **not a lack of folders**: the server and shared domain are already separated reasonably. The largest architectural pressure point is `src/main.ts` (about 63 KB in the tree), which contains substantial scene, gameplay, input/HUD and orchestration concerns. Documentation also has overlapping status and architecture narratives.

**Recommended direction:** establish one authoritative source for each kind of information, preserve the current working boundaries, then extract client modules incrementally behind interfaces. Do not start by moving every file or creating empty layers.

## 2. Current repository map (observed)

```text
/
├── README.md                         # concise setup, controls, commands and doc links
├── IMPLEMENTATION.md                 # canonical evidence-backed status
├── package.json / package-lock.json
├── index.html / tsconfig.json
├── src/
│   ├── main.ts                      # client composition/orchestration hotspot
│   ├── game/                        # focused gameplay/physics helpers + tests
│   ├── net/                         # browser networking helpers + tests
│   └── performanceMonitor.ts
├── server/
│   ├── index.ts / app.config.ts
│   ├── rooms/GameRoom.ts             # room lifecycle/orchestration
│   ├── rooms/*                      # validation and server simulation modules
│   └── benchmarks/ + colocated tests
├── shared/                            # protocol, state, arena, targets, structures, physics data
├── scripts/                            # local online/share helpers
├── public/assets/kenney/               # bundled asset pack + license
└── documentation/
    ├── INDEX.md
    ├── PROJECT_OVERVIEW.md
    ├── GAME_DESIGN.md
    ├── TECHNICAL_ARCHITECTURE.md
    ├── DEVELOPMENT_GUIDELINES.md
    ├── PROJECT_ROADMAP.md
    ├── RESTRUCTURE_BLUEPRINT.md
    ├── systems/                        # AI, classes/weapons, vehicles, physics, networking
    ├── modes/                          # optional mode concepts
    ├── production/                     # asset provenance/licenses
    └── archive/                        # retained historical implementation brief
```

This is the present tracked layout. Source directories remain as-is; the architecture target below is intentionally staged and does not imply a source migration has occurred.

## 3. Documentation audit: duplication and ownership

The audit found **overlapping subject/status narratives rather than byte-identical duplicate manuals**. Phase A consolidated them into a single-owner model:

| Subject | Canonical owner | Removed overlap |
|---|---|---|
| Setup, commands, controls | `README.md` | Prototype deep-dive and repeated status prose |
| Vision and scope | `PROJECT_OVERVIEW.md` | Technical architecture and progress claims |
| Gameplay pillars | `GAME_DESIGN.md` | Implementation checklists and architecture detail |
| Current/target code boundaries | `TECHNICAL_ARCHITECTURE.md` | Repeated technical stack exposition |
| AI/developer workflow | `DEVELOPMENT_GUIDELINES.md` | Architecture-specific rules duplicated elsewhere |
| Feature status/evidence | Root `IMPLEMENTATION.md` | Multiple per-document progress ledgers |
| Sequence and gates | `PROJECT_ROADMAP.md` | Full feature-status inventory |
| Physics/destruction requirements | `systems/physics-destruction.md` | Active spec separated from archived original brief |
| Multiplayer authority/replication | `systems/multiplayer-networking.md` | Networking detail extracted from README |
| AI, class/weapon, vehicles | Corresponding files in `systems/` | Root-level duplicate copies removed |
| Optional mode and asset provenance | `modes/` and `production/` | Duplicate root documentation paths removed |

Canonical ownership rule:
- **Vision/scope:** PROJECT_OVERVIEW
- **Gameplay intent:** GAME_DESIGN and system specs
- **Current architecture:** TECHNICAL_ARCHITECTURE plus source
- **Implementation/test evidence:** root IMPLEMENTATION.md
- **Milestone order:** PROJECT_ROADMAP
- **Developer process:** DEVELOPMENT_GUIDELINES
- **Quick start:** README
- **Asset provenance:** production/assets-and-licenses.md

The roadmap retains milestone tasks and exit criteria, but no longer acts as a second feature-by-feature implementation inventory. The implementation tracker explicitly distinguishes source evidence from executed test results.

## 4. Consolidated documentation layout

The migration is now applied. Keep this structure lean; add a file only when it has a distinct canonical responsibility.

```text
README.md
IMPLEMENTATION.md
documentation/
├── INDEX.md
├── PROJECT_OVERVIEW.md
├── GAME_DESIGN.md
├── TECHNICAL_ARCHITECTURE.md
├── DEVELOPMENT_GUIDELINES.md
├── PROJECT_ROADMAP.md
├── RESTRUCTURE_BLUEPRINT.md
├── systems/
│   ├── ai-system.md
│   ├── soldier-classes-weapons.md
│   ├── vehicles.md
│   ├── physics-destruction.md
│   └── multiplayer-networking.md
├── modes/
│   └── potion-brawler.md
├── production/
│   └── assets-and-licenses.md
└── archive/
    └── physics-engine-implementation-brief.md
```

Root-level duplicate feature documents were removed after their content was retained in the canonical moved copies. The historical physics brief remains archived, while its active requirements/current status are summarized in the systems specification.

### Migration actions completed

1. Added INDEX and the root IMPLEMENTATION tracker.
2. Simplified README to quick start, commands, controls, multiplayer smoke test and documentation links.
3. Clarified ownership and reduced duplication in overview, game design, technical architecture and developer guidelines.
4. Moved/normalized AI, class/weapon, vehicle, mode, assets and physics brief documents.
5. Added canonical physics/destruction and multiplayer/networking system specifications.
6. Removed superseded old-path copies and repaired relative links.
7. Preserved unique feature design and the physics implementation brief in archive.

## 5. Implementation tracker policy

Use one simple status vocabulary in `IMPLEMENTATION.md`:

- **Implemented** — code exists and the feature is present.
- **Tested** — relevant automated tests pass and/or an explicitly described manual test was performed.
- **Partial** — some of the stated capability exists, with remaining work named.
- **Planned** — specification/roadmap only; no verified implementation.
- **Blocked** — cannot proceed until a dependency/decision is resolved.

Never mark Tested merely because code compiles. Record evidence (test file/command, browser scenario, benchmark) and known limitations. Keep checkboxes for actionable subtasks, but do not replicate the same checklist in the roadmap and system spec.

## 6. Source architecture: preserve replaceable boundaries

### Current reality

- Browser presentation and orchestration are primarily in `src/main.ts`; this is the largest coupling hotspot.
- `src/game/` contains useful isolated gameplay/physics helpers with tests.
- `src/net/` already isolates client networking and connection-status/condition helpers.
- `server/rooms/` has a room orchestrator plus separate simulation/validation modules and tests.
- `shared/` contains cross-runtime contracts and deterministic/domain calculations. Keep it free of DOM, Three.js and server-only APIs.
- The existing client/server separation is meaningful and should not be erased by a large restructure.

### Target high-level dependency direction

```text
Browser composition root (bootstrap)
  ├── Presentation / UI / input
  ├── Rendering adapter (Three.js)
  ├── Client gameplay application
  │    ├── domain/gameplay rules (engine-agnostic)
  │    ├── physics port -> Rapier adapter (offline/client prediction only)
  │    └── networking port -> Colyseus client adapter
  └── shared contracts/domain definitions

Node server composition root
  ├── Colyseus transport/room adapter
  ├── authoritative application services
  ├── gameplay/domain rules
  ├── server physics adapter (Rapier where used)
  └── shared contracts/domain definitions
```

Dependencies point inward to domain contracts. Domain/gameplay modules must not import Three.js, DOM, Colyseus SDK or Vite. Adapters implement interfaces and can be swapped. Shared code must not accidentally become “everything both sides import”; only genuinely cross-runtime contracts, rules and data belong there.

## 7. Proposed source structure (target, staged—not immediate)

```text
src/
├── app/
│   ├── bootstrap.ts               # composition root; creates and wires adapters
│   └── gameSession.ts              # lifecycle/orchestration, not feature logic
├── domain/                         # pure rules and domain types; no engine/network imports
│   ├── combat/
│   ├── player/
│   ├── structures/
│   └── world/
├── application/                    # use cases and ports/interfaces
│   ├── gameplay/
│   ├── simulation/
│   └── ports/                      # Renderer, Physics, Network, Audio, Input contracts
├── adapters/
│   ├── rendering/three/
│   ├── physics/rapier/
│   ├── networking/colyseus/
│   ├── input/browser/
│   └── audio/browser/
├── presentation/
│   ├── hud/
│   ├── camera/
│   └── effects/
├── game/                            # migrate existing tested modules by responsibility
└── net/                             # may become adapter; do not duplicate networking
server/
├── app/                              # server bootstrap/composition
├── transport/colyseus/
├── rooms/                            # thin room lifecycle/dispatch
├── application/                      # authoritative use cases/services
├── simulation/                       # server-owned boxes, targets, explosives, combat
├── adapters/physics/rapier/
└── tests/
shared/
├── contracts/                        # wire DTOs, protocol/schema types
├── domain/                           # cross-runtime pure data/rules
├── config/                           # shared tuning only when authority-safe
└── tests/
tests/
├── integration/
└── browser/                           # add only when test tooling exists
```

Do not create all these directories upfront. Extract a module only when there is a concrete responsibility and seam, then update imports/tests. The proposed structure is conceptual; names can be adapted to avoid unnecessary churn.

## 8. Replaceability contracts (engine, AI, models, server)

### Rendering engine
Define a narrow rendering/presentation interface for scene objects, camera, materials, animation and effects. Three.js objects should remain inside the Three adapter/presentation layer. Gameplay state must not store `THREE.Mesh`, `THREE.Vector3` or renderer-specific materials. Use plain domain vectors/transforms or boundary conversion functions.

### Physics engine
Define a physics port for world stepping, body/collider creation, queries, forces, character movement and lifecycle. Rapier handles implementation details behind adapter-owned handles. Gameplay systems depend on semantic physics operations, not Rapier concrete types. Keep fixed-step ownership explicit; avoid two independent physics loops. Test domain calculations without Rapier and adapter integration with Rapier.

### AI
Define AI as an independent decision system: **perception input → decision/intent → action request**. It must not depend on rendering meshes or directly mutate authoritative state. Navigation/perception/action execution are separate capabilities; offline and server AI should share decision rules where practical, while server authority validates/executes actions. AI spec remains planned until source implementation and tests exist.

### Models/entities
Use engine-neutral entity/domain state (IDs, team, health, transform, equipment, structural state). Separate:
- domain/model state,
- network DTO/serialization,
- render model/mesh,
- physics body/collider.
Map between these at adapters; do not use Three.js objects or Colyseus schema objects as the core model.

### Server / transport
Colyseus rooms should own connection lifecycle, message validation/dispatch and replication orchestration—not embed every combat/physics rule. Authoritative application services decide gameplay outcomes. Protocol DTOs stay in shared contracts; server-only state and secrets remain server-side. A future transport replacement should require replacing the adapter/room integration, not rewriting combat rules.

### Assets
Asset paths, import/loading, material conversion and caching should be behind an asset/presentation service. Keep licenses/attribution alongside catalog entries. Avoid hard-coded asset path assumptions in gameplay/domain.

### Audio and UI
Audio and UI consume gameplay events/state; they do not decide hits, health, or authoritative world outcomes. UI/input adapters translate user actions into application commands.

## 9. Migration order and acceptance gates

**Phase A documentation-only status: COMPLETED (documentation commit sequence).** The canonical index and implementation inventory are in place; overlapping core docs have been narrowed to their ownership; feature specs have been relocated; README is now a quick-start reference. Test/check/build execution was not performed during this remote documentation pass.

### Phase A — documentation-only (implemented; verification gate remains)

Completed on the repository default branch:
- Audited tracked Markdown and current source layout.
- Established INDEX and root IMPLEMENTATION as canonical entry/status files.
- Consolidated README to quick-start scope and redirected deep details to system specs.
- Clarified document ownership and rewrote overview, design, architecture and developer workflow to reduce duplicated material.
- Added canonical physics/destruction and multiplayer/networking specifications.
- Normalized/moved AI, soldier classes/weapons, vehicles, optional mode and asset documentation into subject folders.
- Archived the prior physics implementation brief rather than discarding it.
- Removed superseded root-level duplicate document paths and updated internal links.
- Ran a repository-relative Markdown-link existence audit; after repair, no broken file targets were found.

Still outstanding (not claimed complete):
- Execute `npm test`, `npm run check` and `npm run build` on a checkout.
- Browser/two-client smoke tests; these cannot be inferred from GitHub file inspection.

**Gate:** documentation ownership and link cleanup are applied; runtime/test verification remains open until commands are executed and recorded in IMPLEMENTATION.md.

### Phase B — extract the client composition root
- Inventory `src/main.ts` regions by responsibility and import graph.
- Extract one tested subsystem at a time (input/HUD/session/render setup before complex gameplay).
- Keep public contracts stable and maintain behavior.
- Add/retain unit tests and a browser smoke test where feasible.

**Gate:** same offline sandbox behavior, controls and HUD; no console errors; checks/build/tests pass; measurable frame-time regression absent.

### Phase C — adapter seams
- Introduce engine-neutral interfaces only where current coupling makes a swap realistic.
- Isolate Three.js and Rapier types at adapter boundaries.
- Keep shared modules platform-neutral.
- Move server room orchestration away from feature logic in small steps.

**Gate:** domain tests run without browser/renderer/server framework; integration tests cover adapters; no duplicate simulation owner.

### Phase D — feature modules and expansion
- Add AI, vehicles, teams/objectives and modes only through feature-owned modules/specs.
- Do not prematurely build a general plugin system or ECS unless concrete scale/requirements justify it.
- Treat optional Potion Brawler as a mode package consuming common services, not as changes to core FPS assumptions.

**Gate:** feature can be enabled/disabled or replaced with limited changes to composition/configuration, and shared/core tests remain stable.

## 10. Repository review checklist for the implementing AI

Before changing files, the AI developer must:

1. Confirm branch, working tree status and current commit; preserve user changes.
2. Read this blueprint and all current docs; build an old-path → new-path map.
3. Inspect import graph and responsibility hotspots in `src/main.ts`, server room and shared modules.
4. Distinguish existing functionality, planned design, and stale documentation.
5. Identify duplicate statements and choose a canonical owner; preserve unique requirements.
6. Propose a small migration plan and report destructive/deletion actions before applying them.
7. Perform documentation moves/rewrites in a coherent pass; update links and headings.
8. For source changes, use incremental PR-sized changes; no broad rewrite or engine replacement.
9. Run and report `npm test`, `npm run check`, `npm run build`; browser/multiplayer smoke test and benchmarks when relevant.
10. Update IMPLEMENTATION only with evidence, and roadmap only for milestone sequencing/exit criteria.
11. Report changed/removed/moved files, rationale, tests, unresolved decisions and risks.

## 11. Non-goals / guardrails

- Do not change rendering engine, physics engine, server framework or protocol as part of a documentation cleanup.
- Do not move all source files merely to match a theoretical architecture diagram.
- Do not claim bots, vehicles, ragdolls, large maps, capture modes or production deployment are implemented unless source and tests verify them.
- Do not delete historical/unique design intent without preserving it or explicitly asking.
- Do not create duplicate IMPLEMENTATION/ROADMAP checklists.
- Do not add a dependency or paid service without justification and approval.

## 12. First recommended action

Phase A is complete. **Next: validate the documentation and run the test/check/build commands**, then propose the first source extraction from `src/main.ts` with a dependency map and regression plan. Keep the current prototype runnable throughout.


## 13. Phase A execution record

- Created `documentation/INDEX.md` as the entry point and canonical ownership map.
- Created root `IMPLEMENTATION.md` with evidence-based feature status and explicit verification caveats.
- Rewrote README, overview, game design, technical architecture, development guidelines and roadmap to remove overlapping ownership and distinguish current implementation from target architecture.
- Moved AI, soldier/class/weapon, vehicle, optional mode and asset documentation into `systems/`, `modes/` and `production/`; retained the original physics implementation brief under `archive/`.
- Added the active physics/destruction system document; the historical brief is no longer treated as current implementation truth.
- No source-code files or runtime behavior were intentionally changed.
- Validation still required: run `npm test`, `npm run check`, `npm run build`, verify relative Markdown links, and perform browser/two-client smoke tests. These were not run by this remote docs-only operation.


## 13. Phase A execution record

- Created `documentation/INDEX.md` as entry point and canonical ownership map.
- Consolidated the existing implementation ledger at root `IMPLEMENTATION.md` and corrected its AI-spec link.
- Reworked README into a quick-start/control/commands/limitations guide.
- Simplified overview, game design, technical architecture, development guidelines and roadmap so each has a distinct responsibility.
- Relocated AI, class/weapon, vehicle, mode and asset specs into `systems/`, `modes/` and `production/`; preserved the original physics brief in `archive/` and retained a current active physics/destruction spec.
- Removed superseded old document paths after new canonical copies were created.
- No runtime/source-code files were intentionally modified.
- Not run: `npm test`, `npm run check`, `npm run build`, browser smoke tests or multiplayer tests. Link audit is to be reported separately after checking current tree.
