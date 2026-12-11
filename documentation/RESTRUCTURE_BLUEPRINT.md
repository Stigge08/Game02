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
├── README.md
├── index.html
├── package.json / package-lock.json
├── tsconfig.json
├── src/
│   ├── main.ts                  # large browser entry/orchestrator
│   ├── style.css
│   ├── performanceMonitor.ts
│   ├── performanceMonitor.test.ts
│   ├── game/                    # gameplay/physics helpers + tests
│   └── net/                     # client networking + tests
├── server/
│   ├── index.ts
│   ├── app.config.ts
│   ├── rooms/GameRoom.ts
│   ├── rooms/*Sim.ts and validation/hitscan modules
│   ├── benchmarks/
│   └── tests beside modules
├── shared/
│   ├── protocol.ts, gameState.ts
│   ├── arena.ts, targets.ts
│   ├── physicsBoxes.ts, explosives.ts
│   ├── structures.ts
│   ├── structuralIntegrity.ts, structuralBlast.ts
│   └── tests beside modules
├── scripts/                      # local online launcher/share helper
├── public/assets/kenney/...      # licensed asset bundle
└── documentation/
    ├── INDEX.md
    ├── DEVELOPMENT_GUIDELINES.md
    ├── GAME_DESIGN.md
    ├── PROJECT_OVERVIEW.md
    ├── PROJECT_ROADMAP.md
    ├── RESTRUCTURE_BLUEPRINT.md
    ├── TECHNICAL_ARCHITECTURE.md
    ├── archive/physics-engine-implementation-brief.md
    ├── modes/potion-brawler.md
    ├── production/assets-and-licenses.md
    └── systems/{ai-system,physics-destruction,soldier-classes-weapons,vehicles}.md
```

This tree shows existing source boundaries. It does **not** imply that every planned feature in documentation is implemented.

## 3. Documentation audit: overlaps and ownership

There are few exact duplicate files; the problem is repeated/competing explanations and status checklists.

| Existing document | Current issue | Recommended action |
|---|---|---|
| `README.md` | Very detailed live controls and implementation notes; overlaps roadmap status and physics details. | Keep as concise user/developer quick start, controls, online run instructions, commands, links to docs. Move evolving deep implementation notes to the appropriate technical/system doc. |
| `PROJECT_OVERVIEW.md` | Vision/principles mixed with navigation and some architecture-level framing. | Keep vision, target experience, high-level scope and constraints only. |
| `GAME_DESIGN.md` | Contains destruction/map/visual principles that also appear in overview, roadmap and architecture. | Make it gameplay design principles and cross-system rules; point to dedicated feature specs for details. |
| `TECHNICAL_ARCHITECTURE.md` | Describes desired client/server/shared architecture, technology choices and a suggested tree that differs from actual repo; overlaps development guidelines. | Rewrite as actual current architecture + target modular boundaries + ADR links. Clearly label CURRENT vs TARGET. |
| `PROJECT_ROADMAP.md` | Large phase checklist is also the status ledger; README repeats implementation detail. | Keep phases, dependencies, priority and exit criteria. Link to the canonical implementation tracker; avoid duplicated per-feature checked lists. |
| `DEVELOPMENT_GUIDELINES.md` | Strong workflow/performance rules, but numbering/navigation gaps and some duplication with architecture. | Keep AI/developer process, safety rules, review/test/definition-of-done. Remove technology architecture exposition. |
| `STEP_4_BROWSER_PHYSICS_ENGINE.md` | Historical implementation brief overlapped roadmap and current code; some criteria (including ragdolls) remain aspirational. | Preserved as `archive/physics-engine-implementation-brief.md`; active implementation behavior and next panel prototype are consolidated in `systems/physics-destruction.md`. |
| `AI_SYSTEM.md` | Detailed planned AI system; tactical bots are not implemented. | Moved to `systems/ai-system.md`, marked planned, with status owned by root tracker. |
| `soldier_classes_and_weapon_framework.md` | Feature design/checklist overlapped roadmap. | Moved to `systems/soldier-classes-weapons.md`; tracker states implementation status. |
| `vehicle_roster_and_design_goals.md` | Future roster spec overlapped roadmap placeholders. | Moved to `systems/vehicles.md`; roadmap owns sequencing, tracker owns status. |
| `OPTIONAL_GAME_MODE_POTION_BRAWLER.md` | Isolated third-person/melee concept, not core FPS scope. | Moved to `modes/potion-brawler.md` and marked optional/deferred. |
| `ASSETS.md` | Standalone asset/license source notes. | Moved to `production/assets-and-licenses.md`; expand entries as assets are adopted. |

### Canonical information rule

Every fact/checklist has one owner:
- **Vision and scope:** PROJECT_OVERVIEW
- **Gameplay rules/design intent:** GAME_DESIGN and system feature specs
- **Current technical truth:** TECHNICAL_ARCHITECTURE + source code
- **Feature implementation/test status:** IMPLEMENTATION
- **Milestone order and gates:** PROJECT_ROADMAP
- **How contributors/AI must work:** DEVELOPMENT_GUIDELINES
- **Run/use instructions:** README
- **Asset origins/licenses:** `documentation/production/assets-and-licenses.md`

Other documents link to the owner rather than restating it.

## 4. Proposed documentation layout

Prefer a small navigable set, not a document per tiny subsystem:

```text
README.md                          # Quick start, commands, controls, links
IMPLEMENTATION.md                  # Canonical evidence-based implementation status
documentation/
├── INDEX.md                       # Documentation map and canonical owners
├── PROJECT_OVERVIEW.md             # Vision, target player experience, scope/non-goals
├── GAME_DESIGN.md                 # Core gameplay pillars, combat/map/destruction principles
├── TECHNICAL_ARCHITECTURE.md       # Current architecture, boundaries, dependency direction
├── DEVELOPMENT_GUIDELINES.md       # AI/developer workflow, quality/performance gates
├── PROJECT_ROADMAP.md              # Milestones, sequencing, dependencies, exit criteria
├── systems/
│   ├── physics-destruction.md      # Active physics/destruction behavior and planned panel work
│   ├── ai-system.md               # Soldier AI spec (planned)
│   ├── soldier-classes-weapons.md  # Class roles and weapon framework design
│   └── vehicles.md                # Vehicle roster/constraints (planned)
├── archive/
│   └── physics-engine-implementation-brief.md # Historical detailed brief
├── modes/
│   └── potion-brawler.md           # Optional isolated mode concept
└── production/
    └── assets-and-licenses.md      # Asset catalog and license/attribution
```

Avoid creating `models/`, `engine/`, `AI/` etc. as documentation directories unless the project has meaningful content for them. The **source code** should embody the modular separation; docs should describe it.

### Consolidation/migration proposal

1. Create `documentation/INDEX.md` and `IMPLEMENTATION.md` as canonical navigation/status.
2. Rewrite README to quick start and links, preserving useful controls/run commands.
3. Rewrite overview/design/architecture/guidelines/roadmap to remove repeated passages and make their scope explicit.
4. Preserve the physics implementation brief in `archive/` and maintain a concise active `systems/physics-destruction.md` specification that separates current behavior from planned wall-panel work.
5. Move AI, class/weapon, vehicle, mode and asset docs into their canonical directories; update references.
6. Delete old paths only after content has been preserved and path references updated.
7. Make INDEX the post-migration entry point; retain this blueprint as the audit and staged architecture record.

Do not merge all documentation into one mega-file. Separate canonical concerns, use short cross-links, and keep each document readable.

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

### Phase A — documentation-only (safe) — COMPLETED

Completed actions: canonical index and status ledger created; README shortened to setup/commands/controls; overview/design/architecture/guidelines/roadmap rewritten with explicit ownership; AI, class/weapon, vehicle, mode, assets and historical physics brief relocated; active physics/destruction spec added; links and document ownership updated. Test commands remain unexecuted and are explicitly marked in IMPLEMENTATION.
- Audit all markdown and links.
- Establish INDEX and IMPLEMENTATION ownership.
- Consolidate repeated status and stale claims.
- Rename/move docs and repair links.
- Verify every “implemented/tested” assertion against source, tests, and reproducible commands.
- Run `npm test`, `npm run check`, `npm run build`; record outcomes (do not claim success before running).

**Gate:** no lost unique requirements; no broken relative links; one owner per status/design statement.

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
