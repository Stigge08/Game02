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

## Rework implementation sequence

This rework expands the prototype UI in small slices; it does not introduce a second UI framework.

1. **Shared navigation shell.** Use one Deploy / Settings / Developer Settings tab shell inside the existing Nebulizer interface for initial entry and explicit pausing. Escape and ordinary loss of pointer lock return to Deploy; the top action resumes play after initial entry. Downing/death retains mouse capture, and respawn returns directly to gameplay without opening the menu. If capture was explicitly released, a canvas click reacquires it. Class choices after initial deployment are saved for the next spawn, not another deployment screen. Keep the menu action sticky while scrolling. Developer Settings appears only when the existing build-gated Developer Mode is enabled.
2. **Class selection.** Use the existing class and loadout catalogues as the source for role, strengths, play style, options and availability. Add a selected-class presentation panel and image slot; class content must remain data-driven. Keep the existing class-lock and server validation rules.
3. **Player character rigs.** Replace the remote-player placeholder geometry with the shared powered ragdoll rig used by targets. A live player uses the powered rig; authoritative death turns that same rig limp; respawn rebuilds or revives it from the server pose. Keep local first-person camera presentation and server authority intact. Remove placeholder geometry only after online join, death, respawn and late-join tests pass.
4. **HUD pass.** Rework existing health, ammo, objective/status and notification components from actual game state. Preserve combat feedback and accessibility, and validate multiple viewport sizes before adding UI for abilities or teams that do not exist yet.
5. **Developer asset browser and placement.** Build a data-driven asset catalogue with category, search, thumbnail and description fields. Start with assets already present in the game. The Map Editor is the only asset placement flow: select one or more assets, preview the group on a rendered top-down view of the full arena, place the group, and drag placed markers to move assets. Reset removes all developer placements. Keep this offline-only until a server-authorized online workflow exists. Bound active spawned objects and provide cleanup.
6. **Gameplay tuning and presets.** Expose only existing tunable values first, then add class/loadout/AI values when those systems have authoritative definitions. Support edit, save/load, reset and promotion through a versioned tuning format. Presets remain client-local and are validated/clamped on load; multiplayer gameplay authority never reads client tuning as trusted state.

### Acceptance gates

- Navigation is keyboard and pointer accessible, responsive, and uses one reusable tab pattern. Settings is no longer a modal; Developer Settings is absent when the build gate is off.
- Class selection reads the canonical class/loadout data and shows the selected class description, preview and supported choices without inventing unavailable options.
- Remote players use the shared powered rig while alive and transition to the same rig as a death ragdoll. Server state still decides death and respawn; placeholder geometry is removed only after lifecycle tests pass.
- HUD values come from existing gameplay state, remain readable at narrow and wide aspect ratios, and avoid showing unimplemented features as active.
- Asset placement previews and confirms an in-bounds point, uses existing spawn definitions, and can clear all developer-spawned objects without affecting authoritative world state.
- Tuning presets are versioned, validated, persistent between local sessions, resettable and isolated from online authority. Promotion to defaults has an explicit, reviewable export step.

### Known implementation dependencies

- The repository has no production character or class portrait assets yet. The initial class panel uses a reusable vector soldier illustration with class-specific accents; production still images require licensed/generated source assets and attribution.
- Asset world behavior lives across world setup and physics modules; the editor catalogue is registration-based for searchable presentation metadata. New spawnable assets must register a catalogue entry and provide a spawn/move handler; the editor list refreshes when a new entry is registered.
- “Promote to defaults” must not silently rewrite source files from a browser session. The initial safe path is export of a validated defaults file for review.

### Current implementation slice

- Normal **Settings → Camera view** provides First person / Third person independently of Developer Mode, including production builds and online play. First person is the initial default. This session-only preference survives death, revive and respawn but is not saved across reloads. Third person displays the local shared animated rig and its held weapon; switching back restores the first-person viewmodel. It does not spawn bots, change gameplay movement or alter server authority. Camera implementation and tuning live in [playerView.ts](../../src/presentation/playerView.ts) and [playerViewTuning.ts](../../src/presentation/playerViewTuning.ts).

- The existing Nebulizer menu uses a shared Deploy / Settings / Developer Settings tab pattern. The developer tab is exposed only after the development-build mode toggle is enabled.
- The class panel reads the canonical class and loadout catalogues for role, play style, weapons and available tools. Its portrait is an illustrated fallback because the repository has no licensed class art.
- Remote players now use persistent powered ragdoll rigs while alive, then transition to limp physics on the authoritative death event and revive from the next server pose.
- The developer catalogue includes dynamic boxes, an explosive cuboid physics box for comparison against the explosive cylinder, wooden and explosive barrels, non-firing powered player ragdolls, destructible brick-grid house placeholders, cover and stress boxes. Explosive barrels use the shared 150 HP burn, detonation and chain-reaction rules and remain removable through Reset Placements. Spawned ragdolls use the practice target's hitboxes, hit reactions, death and respawn behavior. The Map Editor previews groups on the full 38 m arena overhead view, lets users drag placed assets to move them, and resets all developer placements. A registration-based catalogue refreshes when another spawnable asset registers its metadata.
- Tuning currently covers mouse sensitivity, target damage difficulty and the two firearm definitions present in the browser catalogue. Named presets are stored in browser local storage. Promotion updates this browser's default and downloads validated JSON for review; it does not edit source files or change a server default.
- HUD refinements stay within existing health, ammo, objective, toast and combat-feedback data. Ability/team panels remain out of scope until those gameplay state sources are implemented.
- **Animations** is a development-build-only inspection tab. It lazily creates an isolated preview world using the real ragdoll/animation controller and twenty-four labelled, non-firing actors: idle, aim/raise/lower/pitch sweep, forward/back/left/right/diagonal walking, actual-speed tactical jog and standing strafe, run, sprint carry/aim, crouch idle/walk and actual-speed strafe, jump/fall/land with small-hop/high-jump and directional-lean comparisons, stationary turn, standing locomotion transitions, crouched idle/forward/backward/stop transitions, collapse/downed/death and moving death/respawn. The crouched transition inspection stays low, reverses torso lean and settles into one-knee idle; it does not add crouched sprinting. Drag/scroll orbit controls, per-actor focus, pause, restart and slow playback work without pointer lock. The downed actor uses three seconds of full ragdoll physics, then one second of connected recovery onto hands and knees. Its ten-second cycle downs at second one and dies at second seven unless Revive Downed is explicitly pressed during the downed interval; revival only overrides that preview cycle. Moving actors reset at bounded lane edges. Preview bodies are not gameplay targets and do not enter multiplayer state. Leaving the tab or disabling Developer Mode disposes preview physics, rendering, controls and listeners; re-entry starts fresh. The gallery implementation is excluded from the production JavaScript build.
