# Menu, HUD and Developer Tools

This page describes the current in-game interface. The UI presents gameplay state; it does not own authoritative gameplay rules.

## Player menu

The Nebulizer menu is shared by initial deployment and pausing. It has:

- **Deploy:** class/loadout selection and entry back into gameplay.
- **Settings:** player-facing settings, including first-/third-person camera selection and target-damage difficulty.
- **Developer Settings:** available only in development builds after enabling Developer Mode.

Online class changes after initial deployment are queued for the next respawn. Respawn itself returns directly to gameplay.

## HUD and feedback

The HUD presents health, ammunition, crosshair/hit feedback, incoming-damage direction, objective state where applicable, and compact equipment/interaction feedback. Use existing gameplay state as the source; do not create UI-only copies of health, ammo, team or objective state.

## Developer tools

Developer tools are development-build-only and are disabled for online gameplay actions.

- **Options:** local player/debug settings.
- **Weapons:** local weapon tuning and named browser-stored presets.
- **Map Editor:** search and place registered test assets, select/move placements, and reset developer placements.
- **Animations:** isolated inspection of the shared character/ragdoll animation rigs.

The asset catalogue is registration-based. A new spawnable asset needs catalogue metadata and a spawn/move handler. Developer placements do not change authoritative game state.

Tuning presets are stored in browser local storage. **Promote & Export Defaults** downloads validated JSON for review; it does not edit repository source or change server defaults.

The animation gallery creates an isolated preview world and is excluded from production builds. Its actors and physics do not enter gameplay or multiplayer state.

## Source ownership

- Menu and settings composition: `src/presentation/menu.ts` and `src/main.ts`.
- Camera behavior/tuning: `src/presentation/playerView.ts`, `src/presentation/playerViewTuning.ts`.
- Class/loadout panel: `src/presentation/classSelection.ts`.
- HUD and equipment feedback: modules under `src/presentation/`.
- Asset catalogue and editor orchestration: `src/presentation/assetCatalog.ts` and the relevant developer tooling in `src/main.ts`.
- Animation inspection: `src/presentation/animationGallery.ts`.

Read only the affected presentation module and its tests for a focused UI task.