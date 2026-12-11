# STEP 5 — Menu, UI, and Development Mode

## Purpose

After the game restructure, establish the basic player-facing menu and UI shell, plus a development-only mode switch for inspecting and tuning the game. This step creates the navigation and access points that later gameplay systems can plug into; it does not attempt to design every final screen.

## Implementation brief

Before implementation, inspect the restructured project and identify its app entry point, scene/state ownership, input handling, rendering/UI approach, settings persistence, and build configuration. Reuse those systems and conventions. Do not introduce a second UI framework or duplicate state/navigation logic.

Build a small, responsive UI foundation with:

- A main menu with clear routes to the currently available game flow, settings, and exit/back behavior appropriate to the browser build.
- A consistent in-game HUD shell for gameplay status and future additions. Keep it minimal until gameplay data sources are confirmed.
- Reusable UI primitives and a shared visual style for layout, typography, spacing, focus, and interaction states.
- Keyboard and pointer navigation, visible focus, readable contrast, and scaling that works across common browser viewport sizes.
- A settings surface for only the options that already have reliable underlying controls. Do not expose placeholder toggles that do nothing.

## Development mode switch

Add a development-mode switch that is available only in local development builds or through an explicitly enabled development configuration. It must not be a normal player-facing gameplay option in release builds.

When enabled, the switch may expose a small developer panel for existing diagnostics, such as frame timing, physics metrics, AI perception diagnostics, and relevant debug overlays. Each diagnostic should be individually toggleable where practical. Diagnostics must remain read-only and must not change bot knowledge, network authority or player-visible information in shipping play.

Development tuning may provide offline-only invincibility and offline-only weapon damage, fire-rate and reload tuning. A scene reset may reload the current client scene. These controls must be unavailable or disabled in online rooms, must never be sent as player combat or health authority, and must not persist across a scene reset.

Requirements:

- Default development mode off unless the build is explicitly configured for development.
- Keep the build/configuration gate authoritative; hiding a UI control alone is not sufficient release protection.
- Make the current mode obvious to developers, and provide a simple way to turn diagnostics on or off during a local session.
- Keep developer-only data out of ordinary multiplayer replication and player HUD state.
- Avoid persistent storage of a dev-mode-on setting that could silently enable it in a later release session.
- Ensure release builds omit or disable privileged diagnostics and controls.

## Architecture and integration

- Keep menu navigation, HUD presentation, settings, and developer diagnostics in focused modules that fit the restructured architecture.
- Treat gameplay systems as the source of truth; UI reads snapshots/events and sends explicit user actions through existing interfaces.
- Keep UI updates independent of simulation ownership and avoid expensive work in the render loop.
- Provide clean empty/loading/error states for game flows that are not implemented yet, without implying unavailable features are playable.
- Keep developer diagnostics optional and bounded so they do not materially affect frame time.

## Suggested implementation order

1. Inspect the restructured project and write down the existing UI, scene/state, input, settings, and build-mode interfaces.
2. Define the smallest menu flow and HUD data contracts supported by current gameplay.
3. Implement menu navigation and responsive UI primitives.
4. Add only settings backed by real controls.
5. Add the build-gated development-mode switch and connect it to existing diagnostics.
6. Verify keyboard/pointer behavior, viewport scaling, mode gating, and that diagnostics do not affect gameplay state.
7. Document the UI entry points, available controls, dev-mode gate, and known gaps.

## Acceptance criteria

- [ ] Main menu routes only to game flows that exist and provides clear back/exit behavior for the browser.
- [ ] The HUD shell uses real gameplay data and does not invent placeholder status.
- [ ] UI remains usable at supported viewport sizes with keyboard and pointer input.
- [ ] Focus, contrast, and interaction states are visible and consistent.
- [ ] Settings shown in the UI have working underlying controls.
- [ ] Development mode is gated by development build/configuration and defaults off otherwise.
- [ ] Developer diagnostics are optional and excluded or disabled in release builds.
- [ ] Invincibility and weapon tuning are offline-only and disabled in multiplayer rooms.
- [ ] Debug information is not exposed through normal multiplayer/player presentation.
- [ ] UI and diagnostics do not create a second owner for gameplay or simulation state.
- [ ] Relevant behavior, performance impact, and known limitations are documented.

## Out of scope

- Final art direction or complete production UI polish.
- Store, account, matchmaking, or progression flows without existing backend/gameplay support.
- A comprehensive in-game options suite before the underlying settings are defined.
- Developer tools that modify authoritative gameplay state or grant privileged information to regular clients.
