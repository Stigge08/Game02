# Documentation Index

Use this page to find the one document that owns a topic. Read only the documents relevant to the task.

## Start here

1. [README](../README.md) — setup, commands, controls and current play modes.
2. [Development Guidelines](DEVELOPMENT_GUIDELINES.md) — workflow, testing and task-specific context loading.
3. [Current Modes](modes/README.md) — the playable modes and where their rules live in code.
4. [Technical Architecture](TECHNICAL_ARCHITECTURE.md) — actual client/server/shared boundaries.
5. [Implementation Status](../IMPLEMENTATION.md) — current feature state and verification evidence.
6. [Project Roadmap](PROJECT_ROADMAP.md) — next priorities and dependencies.
7. [Gameplay tuning quick reference](gameplay-tuning.md) — direct source links for weapons, explosives, props and structures.

## Canonical ownership

| Topic | Canonical document |
|---|---|
| Project purpose and scope | [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) |
| Gameplay pillars and map/visual intent | [GAME_DESIGN.md](GAME_DESIGN.md) |
| Current source boundaries | [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md) |
| Contributor/agent workflow | [DEVELOPMENT_GUIDELINES.md](DEVELOPMENT_GUIDELINES.md) |
| Current feature status and test evidence | [../IMPLEMENTATION.md](../IMPLEMENTATION.md) |
| Milestone order and dependencies | [PROJECT_ROADMAP.md](PROJECT_ROADMAP.md) |
| Playable modes and mode ownership | [modes/README.md](modes/README.md) |
| Bot implementation and future AI direction | [systems/ai-system.md](systems/ai-system.md) |
| Character locomotion, foot planting and ragdolls | [systems/character-animation-ragdolls.md](systems/character-animation-ragdolls.md) |
| Class roles, loadouts, weapons and planned armor | [systems/soldier-classes-weapons.md](systems/soldier-classes-weapons.md) |
| Physics, explosives and destruction | [systems/physics-destruction.md](systems/physics-destruction.md) |
| Match scoreboard and contribution scoring | [Match scoreboard](systems/match-scoreboard.md) |
| Multiplayer authority and replication | [systems/multiplayer-networking.md](systems/multiplayer-networking.md) |
| Menu, settings and developer tools | [systems/menu-ui-development-mode.md](systems/menu-ui-development-mode.md) |
| 3D asset authoring, origins and licensing | [Blender-first asset authoring](production/assets-and-licenses.md#blender-first-asset-authoring) and [asset provenance](production/assets-and-licenses.md) |

## Visual references

- [Field Outpost building identity](GAME_DESIGN.md#building-identity) — the visual benchmark for new and revised buildings and structures.
- [Game02 Art Reference Board](production/art-reference-board.md) — direct links to the Field Outpost assets and curated studies for environments, weapons, mechanical detailing and destruction. External links are inspiration only, not licensed game assets.

## Developer tooling

- [Performance benchmark](plans/performance-benchmark.md) — local and CI progressive load playtest, metrics, and limitations.

- [Unified Asset Browser implementation plan](plans/unified-asset-browser.md) — gallery, dynamic asset inspection, animation/effect previews and class default-loadout filtering.
- [Full-screen Map Editor plan](plans/fullscreen-map-editor.md) — local custom-map authoring, asset placement and the versioned map-file contract.
- [Editable Heightmap Terrain plan](plans/editable-heightmap-terrain.md) — saved terrain data, Map Editor sculpting, client rendering, server-authoritative Rapier collision and procedural terrain.
- [Procedural Map Generation implementation plan](plans/procedural-map-generation-implementation.md) — deterministic, mode-aware generated maps, settings, validation and terrain dependencies.
- [Water System first milestone plan](plans/water-system-first-milestone.md) — native Map Editor water data, animated terrain-aware water rendering, basic swimming/floating, multiplayer authority and acceptance tests.
- [Custom Maps Go-Live Checklist](plans/custom-maps-go-live-checklist.md) — end-to-end release gate for Map Editor authoring, JSON save/import, runtime loading, all supported modes, multiplayer, physics and verification.
- Implementation entry points: `src/presentation/assetBrowserCatalog.ts`, `src/presentation/assetBrowser.ts`, `src/presentation/mapEditor.ts` and the Character Rig showcase in `src/presentation/animationGallery.ts`.

## Production UI

- [Production UI, responsive menus and match scoreboard plan](plans/production-ui-mobile-scoreboard.md) — coordinated launch/deploy redesign, always-visible Settings and Tools, canonical controls legend, responsive overlays, and desktop/mobile hold-to-view scoreboard.

## Gameplay migration

- [Global gameplay rules delivery plan](plans/global-gameplay-settings.md) — finite ammunition, resupply, melee, lifecycle camera, spotting and results.

- [Unified local and online gameplay migration plan](plans/unified-local-online-gameplay.md) — implementation and acceptance record for one server-backed gameplay path, local/remote hosting, bounded session recovery and authored development scenarios. Current test evidence and remaining owner playtests are in the implementation ledger.

## Archive

Unimplemented concepts and superseded planning documents are retained in [documentation/archive/](archive/README.md). Archive documents are historical references, not active requirements.

## Maintenance rules

- Code and tests define what exists. A specification describes only a requirement that has not yet been implemented or a design constraint that remains useful.
- Update the owning document, not every document that mentions the feature.
- Keep current status and verification evidence in `IMPLEMENTATION.md`; do not duplicate status checklists in the roadmap or feature specs.
- Never mark tests as passing unless the exact command was run and its result recorded.
- Move uncertain or superseded material to the archive rather than deleting it.
