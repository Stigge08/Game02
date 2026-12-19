# Menu, HUD and Developer Tools

This page describes the current in-game interface. The UI presents gameplay state; it does not own authoritative gameplay rules.

## Player menu

The Nebulizer menu is shared by initial deployment and pausing. It has:

- **Deploy:** a persistent vertical mode sidebar for Training Range, Checkpoint and Base Destruction, followed by progressive map → class → loadout selection. The initial Deploy state has no selected map and presents the current mode's map gallery as the main focus. Each mode has one official authored map. Its card shows a cached still image of the 3D map, plus its name, description and grounded map facts. Official and imported custom maps use the same full-card selection interaction and hover/focus highlight; there is no separate Select Map button. Clicking the whole thumbnail opens the official or imported map’s interactive 3D preview; hover and keyboard focus highlight that surface. Open previews remain draggable to orbit without selecting the map. Imported cards also show compatibility, dimensions and player/bot spawn counts. Each imported card has a Remove action with confirmation, positioned at the bottom-right of the card; removing a map deletes only that entry from this browser’s local library and returns to the official map if the removed map was selected. Incompatible imported maps retain the same card layout, explain why they cannot be selected in the current mode, and are not interactive. They do not replace the official entry. Selecting the map collapses the gallery to a row with the map name, **Change Map**, and **View Match Scoreboard**, and reveals class selection. **Change Map** returns to the gallery. Class and class-specific loadout details remain hidden until a map is selected. Automatic orbit continues while the player drags, and preview rendering remains isolated from gameplay physics and pauses while the page is hidden. Mode changes continue through the existing safe session transition. Class, equipment, weapon and launcher preferences remain persisted by the class picker.
- Class, equipment, weapon and launcher preferences are already persisted by the class picker.
- **Settings:** categorized into **Controls**, **Gameplay** and **Tools**. Settings > Controls holds the grouped controls reference. Keyboard and mouse labels derive from the same binding constants used by gameplay input routing. The reference is read-only; key remapping is not implemented. Video, Audio and Interface categories are intentionally omitted until real settings exist. Gameplay contains the existing camera preference, mouse sensitivity and bot difficulty controls; Tools remains always visible. A persistent **Map Editor** action sits immediately beside Settings in the main menu navigation, so the editor can be opened without navigating into Tools.

Browsing modes updates the map preview without disconnecting and clears any previous map-gallery notice. A selected custom map remains selected when it is compatible with the destination mode; otherwise the destination gallery opens with no map selected and without a compatibility warning. Compatibility warnings are reserved for an actual selected map that fails validation. Deploying a different map in the current mode keeps the current room alive until confirmation, then creates a fresh room. Deploying to a different mode reloads the page after disconnecting and shows **Joining game…** instead of briefly reopening Deploy. The imported map JSON is kept in browser local storage, so the destination page can restore the selected custom map from its ID. It enters the destination once its world and session are ready. If joining fails, Deploy opens with recovery controls. A persistent main-menu action is always available: it reads **Cancel Connection** during a pending connection/reconnection and **Return to Deploy** otherwise. During a pending attempt it invalidates that attempt immediately and returns to the map gallery; a late room response is discarded. The joining overlay also provides **Cancel Connection**. Click the game to capture the mouse; no second Deploy press is required. The page loads its stylesheet directly from the document head so styling does not depend on JavaScript initialization.

The map gallery bounds the live preview to a compact pane beside the map details on desktop and a short strip above them on narrow screens.

Class changes after initial deployment are queued for the next respawn in objective modes. The standard Training Range applies living players' changes immediately and refills their ammo. Respawn itself returns directly to gameplay. Deploy is disabled until a map is selected, the game world is loaded, and the server session is synchronized. It is also disabled after a round ends until the round is restarted. The primary button shows the connection state or restart wait as a subtitle; recovery guidance remains near Retry and Start New Session.

The Deploy and Settings panel fills the viewport inside a 12 px gutter, expanded where device safe areas require it. The panel scrolls internally so its sticky header remains accessible on short screens.

Settings > Tools uses the available width and lets the Asset Browser and Character Rig previews grow vertically. The menu scrolls when the controls and minimum preview heights do not fit.

While the downed prompt is visible, Space and Enter can select early respawn once the three-second wait is over, even without button focus. The server still authorizes the request. Space remains jump during live gameplay.

Press the mouse wheel during live play to switch between first- and third-person without opening Settings. The switch uses the same camera setting and is inactive during downed or artillery views. Scrolling still switches weapons.

**Start New Session** deliberately leaves the current session; browser reload instead attempts recovery. Neither action promises to reset a shared room occupied by others. Opening the menu pauses input, not the authoritative world.

The shared Deploy / Settings surface is exposed as a modal dialog while open: keyboard focus stays within the menu, opening it focuses the primary Deploy action, and Escape from Settings returns to Deploy. Escape on Deploy keeps the menu open and returns focus to the primary action; the player explicitly resumes through Deploy / Resume. Acquiring pointer lock hides the menu from assistive technology and restores gameplay presentation.

Deploying to a different mode while connected requires confirmation before disconnecting. Cancel keeps the current connection and the pending map selection. Starting a fresh session, including the Tools reset action, also requires confirmation. These confirmations use a shared native dialog, so keyboard focus is contained and Escape cancels without performing the action. Round results continue to use a native modal dialog; Escape returns to Deploy, and the server remains authoritative for restart and round state.

The [Training Range](../modes/training-range.md), including imported custom Training Range maps, uses T for its loadout and host-controls panel. Tab is reserved for the cross-mode hold-to-view scoreboard.

## Shared responsive UI foundation\n\nThe shared interface tokens and baseline responsive rules live at the end of `src/style.css`. They define semantic surface/text/accent tokens, consistent focus rings, touch-sized navigation/actions, safe-area-aware menu and dialog bounds, and responsive navigation/layout behavior.\n\nThe initial viewport review matrix for this milestone is 320×568 (narrow portrait), 390×844 (phone portrait), 844×390 (phone landscape), 768×1024 (tablet portrait), 1024×768 (tablet/compact desktop), and 1440×900 (desktop). Automated layout assertions and actual browser screenshots remain pending; this matrix is the acceptance target, not a claim of verified rendering.\n\n## HUD and feedback

The HUD presents health, ammunition (including carried hand grenades), active class, crosshair/hit feedback, incoming-damage direction, objective state where applicable, and compact equipment/interaction feedback. The active-class badge follows the accepted current-life class, not the queued selection. Use existing gameplay state as the source; do not create UI-only copies of health, ammo, team or objective state.

Checkpoint and Base Destruction show a results dialog at the end of a round. Checkpoint includes the frozen final score and kills/deaths. While results are open, the dialog takes keyboard input instead of gameplay or respawn shortcuts. The host can restart through the existing server action; **Return to Deploy** only closes results and opens Deploy.

## Developer tools

Tools are always visible under Settings > Tools. Their presence does not grant privileged server access. Gameplay testing uses repeatable server-owned scenarios rather than a second client simulation.

- **Options:** choose an authored scenario and start a deliberately fresh session; export existing legacy tuning data. The **Legacy target test fixture** keeps its target roster but starts without the standard Training Range physics boxes or barrels.
- **Asset Browser:** dynamically discovers authored GLB files, previews models and embedded clips, filters canonical class default loadouts, and previews runtime explosion presets/fire effects. Selecting the procedural soldier rig exposes an **Open Character Rig** action.
- **Character Rig:** opens the isolated procedural locomotion, animation and ragdoll showcase with focus, speed, pause, restart and downed-revive controls.
- **Map Editor:** opens a full-screen, isolated Three.js workspace for creating local custom maps. It reuses the authored GLB asset catalogue, supports asset placement, unified Spawn Point markers (inherit from parent, Team 1, Team 2 or Bot-only; team spawns are shared by players and bots, while dedicated bot spawns retain bot team/class settings), ammo/medical supply markers and objective markers, standard/upgraded supply marker settings, grouped standard/upgraded authored pack assets and standard/light/heavy sentry assets with a Properties variant selector, configurable objective radius/occupancy height with a ground ring and vertical wireframe capture volume, pointer-positioned manual asset and marker placement previews (click to confirm, Escape to cancel), click-to-select and drag movement, Shift-click multi-selection in the viewport and hierarchy, gravity-based asset drops onto ground/object surfaces, mouse-wheel camera zoom, Move/Rotate transform gizmos with optional 0.5 m / 15° snapping, optional Force Gravity grounding (prevents selected geometry from extending below ground and settles new placements), numeric transforms, editable per-object names while retaining the catalogue asset name in Object Details, rotation, duplicate/delete, automatic/manual playable bounds, and versioned JSON import/export. Its Available Modes panel derives Training Range, Checkpoint and Base Destruction content readiness from required Spawn Points, objectives and team-owned buildings, and reports missing requirements; one map can qualify for multiple modes. Marker configuration and mode compatibility are checked again during runtime conversion and by the server. Imported JSON files are stored in the browser’s local custom-map library and appear as separate Deploy options alongside the official map. A map is selectable only in modes whose runtime requirements it satisfies. The editor is available to all players, but saves only local files; it does not edit an active game room, overwrite official maps or upload anything to the server. Its Asset Library, Gameplay Markers, asset preview, Hierarchy, Available Modes, Transform Tools, Properties, Playable Bounds and Gameplay Settings sections can be collapsed independently. All newly introduced editor panels and tool groups must include their own minimize/expand control. New editor panels and tool groups must include their own minimize control.

The standard range is always allowed. Nonstandard fixtures require `GAME02_DEVELOPMENT_SCENARIOS=1` on the server (`npm start` sets it for the local server). Objective modes accept only their standard fixtures. Unsupported scenarios are rejected; there is no unrestricted browser admin-mutation endpoint.

Mouse sensitivity and difficulty preferences remain browser-persisted. Saved browser weapon tuning is never applied to gameplay. **Export Legacy Presets** preserves the original stored preset strings for review, including named presets and promoted defaults, without changing server balance. Superseded live editor ideas are retained in [the archive](../archive/legacy-local-developer-tools.md).

The animation gallery creates an isolated preview world and is excluded from production builds. Its actors and physics do not enter gameplay or multiplayer state.

### World inspector

Hold **I** while aiming at a world object to inspect it. The report uses a consistent ordered layout:

1. **Identity** — readable name, stable ID and material.
2. **Ownership** — team, including inherited team ownership from a parent group.
3. **Relationships** — parent, group, child objects and attached props.
4. **Transform** — position, rotation and scale.
5. **Physics** — available body, collider and runtime motion information.
6. **Damage** — health/integrity rules and live state where available.
7. **Interaction** — supported pickup, movement and gameplay interactions.
8. **Structure** — profile, component count and current intact structural colliders where applicable.
9. **Ragdoll** — actor kind, body part, connected rig parts, lifetime and physics state.

Custom-map group names are retained in the runtime map contract. Custom structures, assets, supplies and objectives are registered as logical objects; shared structure/asset visuals resolve to one selectable structure. Parent/group ownership and attached supplies are shown where authored.

Official structure bricks are labelled **Structure** while retaining the aggregate renderer ID; the report explains that individual instanced bricks are not separately selectable. Base Destruction reports the renderer's mixed Team 1 / Team 2 ownership.

Barrels use a registered invisible fallback surface for inspection because their authored GLB meshes intentionally disable raycasting. The inspector allows that proxy surface without changing pickup or shooting behavior. Barrel diagnostics show the client kinematic mirror and server-owned dynamic body distinction, collider, mass, friction, restitution, motion, holder, explosive tuning and burn fuse. Current explosive-barrel HP is server-owned and is not replicated to clients, so it remains explicitly unavailable.

Live soldier rigs, downed rigs, death ragdolls and target rigs are inspectable by body part. Each part reports its connected joints, physics shape/body state, mass, friction, restitution, velocity and ragdoll lifetime. Ragdolls are cosmetic physics and do not have an independent health/damage simulation.

Inspector registrations are cleaned up when actors or maps are removed. The inspector is diagnostic presentation only; it does not grant authority or mutate gameplay state.


## Source ownership

- Menu and settings composition: `src/presentation/menu.ts` and `src/main.ts`. Canonical input codes/buttons: `src/application/controlBindings.ts`; controls reference data and rendering: `src/presentation/controlBindings.ts`.
- Mode-specific map metadata and geometry: `shared/arena.ts`, `shared/checkpoint.ts`, `shared/baseDestruction.ts`; 3D preview composition: `src/presentation/mapPreview.ts`; selector and selected-map presentation: `src/presentation/playSession.ts`.
- Client Deploy, restart request routing and post-reset respawn presentation: [`roundTransitions.ts`](../../src/presentation/roundTransitions.ts). The server still authorizes starts, restarts and respawns.
- Shared downed prompt, countdown and early-respawn requests: [`downedPresentation.ts`](../../src/presentation/downedPresentation.ts). It uses the same timing constants as the server and displays the mode's authoritative respawn lockout.
- Camera behavior/tuning: `src/presentation/playerView.ts`, `src/presentation/playerViewTuning.ts`.
- Class/loadout panel: `src/presentation/classSelection.ts`.
- HUD and equipment feedback: modules under `src/presentation/`.
- Authored development fixtures: `shared/developmentScenarios.ts`, loaded by `GameRoom` and client scene composition.
- Character Rig subtab showcase: `src/presentation/animationGallery.ts` (reused without replacing its isolated simulation).
- Unified model catalog/class mapping: `src/presentation/assetBrowserCatalog.ts`.
- Isolated authored-asset viewer: `src/presentation/assetBrowser.ts`.
- Full-screen local map authoring: `src/presentation/mapEditor.ts`, `src/presentation/mapEditorData.ts` and `src/presentation/mapEditor.css`; file contract tests: `src/presentation/mapEditorData.test.ts`.

Read only the affected presentation module and its tests for a focused UI task.

## Live scoreboard controls

- Tab is reserved for the non-pausing live scoreboard during gameplay. The browser's default focus traversal is prevented only while the gameplay canvas/session is active and Tab is held; menu and dialog Tab navigation remains available.
- The Training Range host/loadout panel uses T instead. The canonical key is owned by `src/application/controlBindings.ts` and displayed through `src/presentation/controlBindings.ts`.
- On touch layouts, a visible hold control opens the same scoreboard while pressed. Pointer release, cancellation, leaving the control, focus loss and menu transitions dismiss it. Deploy also provides an explicit scoreboard route for accessibility.
- The scoreboard reads its roster and round snapshot from the live network client. It is presentation-only: it does not change server state, pause the room or acquire pointer lock.


## Accessibility and responsive review

- The Deploy/Settings navigation is a labelled button group: Deploy and Settings expose pressed state and only the active section is in the sequential keyboard tab order. Settings categories and Tools subtabs are tablists with one sequential tab stop and arrow/Home/End navigation.
- The live scoreboard exposes a labelled region for each team/range and a semantic table with row, column-header and cell roles. Class emblems have accessible class labels and are not keyboard-focusable.
- The phone scoreboard keeps the full roster columns while increasing the smallest labels and statistics to improve legibility. The panel remains internally scrollable on short viewports.
- The current replicated player schema does not carry display names. Scoreboard rows therefore use generic labels; long-name truncation cannot be meaningfully validated until display names are added to the protocol.


The Deploy flow is intentionally progressive: the mode sidebar remains visible throughout Deploy; only map information is shown before a map is selected; after selection, the map becomes a compact summary and class/loadout configuration is revealed. On narrow screens the mode navigation becomes a compact horizontal strip and stays sticky while the Deploy content scrolls. The primary Deploy action remains disabled until a map has been selected and the server session is ready. The current map metadata summary supplies factual tags (such as player capacity); no unsupported map details are fabricated.


## Global online-player counter

The Deploy/Settings menu displays connected human clients across active game rooms on the same game-server process. The count is server-originated and updates on join, leave and reconnect; bots are excluded. It is process-wide for this single-server prototype, not a cross-region or multi-server aggregate, and does not include players connected to other deployments.


### Map Editor object mirroring

- Selected authored assets expose **Mirror X** and **Mirror Z** controls. Each action flips the root scale sign on that local axis without changing the object position or rotation. Gameplay markers are not mirrorable.
- Mirroring uses the existing signed scale tuple in map format version 1, so no file-format migration is required. Verify asymmetric assets, material faces/normals, and save/reopen behavior in the browser.


### Persistent Map Editor navigation action

- The **Map Editor** button is shown beside **Settings** in the main menu navigation at all times. It opens the same local-only full-screen editor without requiring the Tools settings panel to be opened first.
- The action temporarily disables while the editor is open and is re-enabled/focused when the editor closes. The Tools panel no longer owns a duplicate launcher.


### Map Editor unsaved-change protection

- Closing the Map Editor through **Close Editor** or Escape checks the current map name and placed-object transforms against the last saved/loaded/reset snapshot. If they differ, a confirmation dialog asks whether to discard the unsaved edits; cancelling keeps the editor open.
- Successful local save, successful map load and starting a fresh map establish a new clean snapshot. Cancelling an in-progress placement with Escape does not close the editor or prompt.


- Styled the persistent **Map Editor** action with the same shared `.menu-tabs button` rules as **Deploy** and **Settings**, removing its separate bright filled-button treatment.

### Map Editor undo and redo

- Added bounded, in-memory undo/redo history (50 states) for completed map edits: placement, deletion, duplication, object transforms, mirroring and map-name changes.
- Toolbar controls and Ctrl/Cmd+Z, Ctrl/Cmd+Y, and Ctrl/Cmd+Shift+Z provide undo/redo. Opening a map or starting a new map resets the history baseline; saving does not discard history.
- History is local to the editor session and does not alter the custom map JSON schema. Automated tests, type-check, build and browser interaction have not yet been run.


### Map Editor multi-selection

- Added Shift-click multi-selection in both the viewport and hierarchy, combined selection bounds, and a shared Move/Rotate gizmo pivot.
- Group dragging, gizmo transforms, duplication, deletion, Q/E rotation and asset mirroring operate on the selected set. Relative spacing is preserved during group transforms; numeric properties remain single-object only.
- Automated verification and browser interaction review are pending for selection toggling, group movement/rotation, mixed marker/asset selections, duplication/deletion and save/reopen fidelity.


Map Editor input note: Shift is reserved for additive/toggle selection and does not move the camera vertically.


The Map Editor's **Force Gravity** option is enabled by default. It settles new asset placements onto supporting surfaces and prevents selected objects from extending below ground after transforms. Disabling it stops active editor drops and permits deliberate underground placement; this setting affects only the editor.


### World inspector JSON export

- While holding **I** on an object, press either **Ctrl** key to download a timestamped `inspection-<object>-<timestamp>.json` file. Ctrl+I also works when Ctrl is pressed first.
- The export is schema-versioned and contains the same ordered report text shown in the inspector, plus structured identity, material, ownership, parent/group, child/attached-prop and diagnostic fields. Live diagnostic lines are captured at export time.
- Ctrl is intercepted only for the inspection shortcut; its normal crouch behavior is unchanged outside inspection. Export is client-side and does not change game state.
- Focused serialization tests cover JSON round-tripping, ordered report parity and unavailable metadata. Browser download behavior still requires owner verification.


### Deploy preview performance

Gallery maps use a bounded in-memory cache of 320 × 180 snapshots rendered from their 3D preview scenes. Interactive previews are explicitly opened and limited to one renderer, 30 FPS, pixel ratio 1 and 640 × 360 maximum render resolution. Clicking any compatible map thumbnail opens its 3D preview; the whole thumbnail highlights on hover or keyboard focus. Map selection does not automatically start a renderer. Gameplay rendering is unchanged. Routine tests, type-check, build and owner visual/performance acceptance remain unverified; no browser playtest was performed.
