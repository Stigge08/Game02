# Development Guidelines

Follow **PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT**. Keep changes incremental and evidence-based.

## Workflow

1. **Plan:** state the requested outcome, acceptance criteria, affected areas and non-goals. Identify multiplayer authority and performance implications.
2. **Review:** inspect the relevant source and tests before assuming behavior. Reuse existing modules and configuration.
3. **Implement:** make the smallest cohesive change. Preserve unrelated work and avoid speculative abstractions.
4. **Test:** run focused tests first, then the full checks when appropriate:
   ```sh
   npm test
   npm run check
   npm run build
   ```
5. **Document:** update the canonical owner and `IMPLEMENTATION.md` only with evidence. Change the roadmap only when sequencing/dependencies change.

The user normally performs browser, gameplay and two-client playtests. Ask for explicit approval before an agent runs these high-cost playtests. Otherwise, state exactly what remains for the user to verify.

## Task-specific context

Always read `AGENTS.md`, `README.md`, this file and [Documentation Index](INDEX.md). Then load only the relevant material:

| Task | Read next |
|---|---|
| Play mode, round flow or map | [Mode index](modes/README.md), the affected mode page, `shared/playSession.ts`, `shared/checkpoint.ts` where relevant, `src/presentation/playSession.ts`, and `server/rooms/GameRoom.ts` |
| Class, loadout, weapon or equipment | [Class and weapon system](systems/soldier-classes-weapons.md), `shared/soldierClasses.ts`, `shared/soldierLoadouts.ts`, the affected shared/client/server module and tests |
| Explosives, physics or destruction | [Physics and destruction](systems/physics-destruction.md), relevant `shared/`, `src/game/` and `server/rooms/` modules and tests |
| Multiplayer, protocol or authority | [Networking](systems/multiplayer-networking.md), `shared/protocol.ts`, `shared/gameState.ts`, `src/net/`, affected server room code and integration tests |
| Bots or AI | [AI system](systems/ai-system.md), `server/rooms/sparringBrain.ts`, `shared/playSession.ts` and relevant room tests |
| Character animation, foot planting or ragdolls | [Character animation and ragdolls](systems/character-animation-ragdolls.md), `shared/ragdolls.ts`, affected `src/game/` modules and colocated tests |
| Menu, HUD or developer tools | [Menu/UI/developer tools](systems/menu-ui-development-mode.md), relevant `src/presentation/` modules, `src/main.ts` and tests |
| Create, prototype or replace a 3D asset | [Blender-first asset authoring](production/assets-and-licenses.md#blender-first-asset-authoring), the existing exporter and runtime adapter for that asset type |
| Asset browser/catalog, preview or class-loadout filter | [Asset Browser plan](plans/unified-asset-browser.md), `src/presentation/assetBrowserCatalog.ts`, `src/presentation/assetBrowser.ts`, canonical class/loadout/protection modules and tests |
| Architecture/refactor | [Technical Architecture](TECHNICAL_ARCHITECTURE.md), affected module imports and tests |
| Roadmap/status-only update | [Implementation status](../IMPLEMENTATION.md) and [Project Roadmap](PROJECT_ROADMAP.md) |

Read another document only when the task crosses its ownership boundary. Do not load every system specification for a focused change.

## Shared engineering rules

- Source code is the authority for current behavior; docs must distinguish implemented, partial and planned work.
- Online client input is untrusted. The server validates requests and owns gameplay outcomes.
- Keep `shared/` browser/Node compatible and free of DOM, Three.js, Rapier and Colyseus-specific types.
- Reuse canonical tuning/configuration. Do not duplicate values across runtimes, presets or tests.
- Start new or replacement 3D assets in Blender, even for rough prototypes. Save the editable source before integrating its exports; keep gameplay rules and tuning in their existing owners.
- Keep physics, debris, timers, allocations and network updates bounded.
- Before Rapier changes, verify behavior against the official [Rapier documentation](https://rapier.rs/docs/) and installed TypeScript declarations.
- Extract `src/main.ts` incrementally; do not perform broad architecture rewrites.
- Keep tests beside the module or integration boundary they protect. Prefer distinct behavior/contract assertions over repeated tests of the same outcome. Do not delete tests based only on file size or overlapping names; confirm that no unique behavior or regression boundary is lost.

## Definition of done

Acceptance criteria are met; relevant automated tests, type-check and build results are reported; user playtests still needed are listed; performance/authority implications are considered; and the owning docs are accurate. Never report a test or feature as verified unless it was actually executed and observed.

### Official and custom map compatibility

Official maps and imported custom maps are two content sources for the same game systems, not separate gameplay implementations. This is a standing compatibility requirement for all future work:

- New gameplay features, physics, damage/destruction, interactions, effects, pickups, AI, rendering and world-object systems must support both official and custom maps wherever the feature applies.
- New reusable assets must be authored and integrated so they can be used by both map sources. Preserve the metadata and runtime contracts needed by the Map Editor and custom-map loader (for example team ownership, structural profiles, attachment/group relationships, collision and interaction definitions when applicable).
- Prefer shared systems and canonical data/configuration. Keep map-source differences in content, authored metadata or narrow adapters; do not fork gameplay behavior into parallel official/custom implementations.
- When a change intentionally applies to only one map source, state why in the plan and owning documentation. Treat unsupported parity as an explicit exception requiring user approval, not an accidental limitation.
- Add or update tests that exercise the relevant behavior through both an official map and an imported custom map. For visual/physics/networked features, cover the appropriate client presentation, authoritative server behavior and replication. Include switching maps or starting a fresh session when lifecycle can affect the result.

This requirement is part of review and definition of done. A feature is not complete merely because it works on an official map or on a custom map in isolation.
