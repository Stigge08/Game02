# Documentation Index

This is the entry point for contributors and AI coding agents. Each topic has one canonical document; avoid duplicating its status or requirements elsewhere.

## Start here

1. [README](../README.md) — setup, commands, controls and multiplayer smoke-test instructions.
2. [Project overview](PROJECT_OVERVIEW.md) — vision, intended experience and scope.
3. [Technical architecture](TECHNICAL_ARCHITECTURE.md) — current code boundaries and modularization direction.
4. [Development guidelines](DEVELOPMENT_GUIDELINES.md) — required plan/review/implement/test/document workflow.
5. [Implementation status](../IMPLEMENTATION.md) — one evidence-based inventory of implemented, partial, tested and planned work.
6. [Roadmap](PROJECT_ROADMAP.md) — sequencing, dependencies and milestone gates.

## Canonical documents

| Subject | Owner |
|---|---|
| Vision and scope | [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) |
| Game pillars, destruction/map/visual intent | [GAME_DESIGN.md](GAME_DESIGN.md) |
| Current architecture and replaceable seams | [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md) |
| AI developer workflow and quality rules | [DEVELOPMENT_GUIDELINES.md](DEVELOPMENT_GUIDELINES.md) |
| Milestone order and acceptance gates | [PROJECT_ROADMAP.md](PROJECT_ROADMAP.md) |
| Current feature implementation/testing status | [../IMPLEMENTATION.md](../IMPLEMENTATION.md) |
| Multiplayer topology, authority and replication | [systems/multiplayer-networking.md](systems/multiplayer-networking.md) |
| Physics and structural destruction specification | [systems/physics-destruction.md](systems/physics-destruction.md) |
| Menu, UI and development-mode specification | [systems/menu-ui-development-mode.md](systems/menu-ui-development-mode.md) |
| Soldier/bot AI design | [systems/ai-system.md](systems/ai-system.md) |
| Soldier class and weapon-role design | [systems/soldier-classes-weapons.md](systems/soldier-classes-weapons.md) |
| Vehicle design (future) | [systems/vehicles.md](systems/vehicles.md) |
| Optional Potion Brawler mode | [modes/potion-brawler.md](modes/potion-brawler.md) |
| Base Destruction mode (planned) | [modes/base-destruction.md](modes/base-destruction.md) |
| Global gameplay settings (planned) | [systems/global-gameplay-settings.md](systems/global-gameplay-settings.md) |
| Asset origins and licensing | [production/assets-and-licenses.md](production/assets-and-licenses.md) |
| Historical physics-engine brief | [archive/physics-engine-implementation-brief.md](archive/physics-engine-implementation-brief.md) |

## Maintenance rules

- Update **IMPLEMENTATION.md** when code or test evidence changes.
- Update **PROJECT_ROADMAP.md** only when sequencing, dependencies or milestone gates change.
- Feature specifications describe desired behaviour; they are not proof that the feature exists.
- Architecture documentation distinguishes **Current** from **Target**.
- Do not mark tests as passing unless they were run and the command/result is recorded.
