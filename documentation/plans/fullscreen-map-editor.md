# Full-screen Map Editor

## Atmosphere

Choose **Playable Bounds → Playtest Atmosphere** to set the map's gameplay fog and background colour. Daylight fades from 60–165 m, Clear sky from 120–320 m, Warm haze from 45–130 m and Morning mist from 27–62 m. The camera clips ten metres beyond full fog. The editor workspace stays clear for authoring. Playtest and Deploy apply the saved preset. Optional `atmosphere` values are `daylight`, `clear`, `haze` and `mist`. Older exports default to daylight. Regeneration retains the selection and history restores it.

## Goal

Provide a map-authoring workspace that opens full-screen from Settings > Tools. It is available to every player, but edits are local files only. It must not mutate a running multiplayer world or publish maps automatically.

The first use case is creating new maps from existing Game02 assets. Editing the authored Training Range, Checkpoint and Base Destruction maps is a later phase.

## Current implementation

- Full-screen Three.js workspace, independent from the gameplay scene and physics.
- Asset library sourced from the existing `ASSET_CATALOG` and its Vite-discovered authored GLB URLs.
- Place authored GLB assets plus one unified **Spawn Point** marker, ammo crate, medical crate and objective markers. Spawn points default to **Inherit from parent** and can be assigned to Team 1, Team 2 or Bot-only. Team spawn points are shared by human players and bots on that team; Bot-only points are an optional dedicated bot spawn, with configurable bot team and class. There is no Player Spawn marker. Ammo/medical supplies configure standard or upgraded variants; objective markers configure capture radius and occupancy height. Objective radius is shown by the marker ring. Manual asset and marker placement uses a translucent preview that follows the pointer over the map; click to confirm or Escape to cancel.
- Navigate with WASD, right mouse look, middle-mouse hold-and-drag pan across the map, mouse-wheel camera zoom, and Space/Shift vertical movement.
- Click an object to select it; hold Shift while clicking to add or remove objects from the selection. The hierarchy supports the same Shift-click behavior and displays nested groups with independent expand/collapse controls. The **Box Select** tool lets the user drag a screen-space rectangle to select every object whose projected bounds intersect it; Shift-drag adds to the current selection. The box tool works in the Top and Side camera presets as well as Free view. A shared selection outline and transform gizmo operate on the group; dragging any selected member moves the group together.
- Organize objects into nested groups such as **Outpost_1 → buildings and equipment**. There are no Team 1/Team 2 root-group placement buttons: select any object or group and set its **Team Ownership** directly in Object Details to inherit, Team 1, Team 2 or unassigned. A group controls hierarchy and shared transforms; team ownership is a separate property. Children inherit their parent group's team unless explicitly overridden. Create groups by selecting multiple existing objects and choosing **Create Group from Selection**; move selected objects into an existing selected group. No empty child-group or team-group markers are placed in the world.
- Every newly placed asset, gameplay marker and HQ structure receives a unique sequential name based on its type (for example **Outpost_1**, **Outpost_2**, **Ammo_Crate_1**, **Ammo_Crate_2**). New groups use **Group_1**, **Group_2**, etc. Duplicated objects and unnamed legacy objects also receive unique names.
- The workspace places **Available Modes** in a strip below the main toolbar and keeps the **Hierarchy** on the right. The left panel is contextual: with no placed object selected it shows the Asset Library and Gameplay Markers; when an object or group is selected, those sections are replaced by Object Details. Clearing the selection restores the library and markers.
- Newly placed assets fall vertically under editor gravity and land on the nearest supporting surface below their current placement height. The support ray starts at the object rather than above the entire scene, so overhead roofs do not catch objects being placed below them. Top view placement can look through overhead geometry to lower support surfaces; Free/Side view can target visible surfaces. The support ray also detects sloped surfaces. Objective markers are the exception: they always snap to the ground plane, independent of Force Gravity and intervening geometry. The optional **Force Gravity** toggle keeps placed/transformed objects above the ground; when disabled, placement and transforms can intentionally move objects below ground and ongoing editor drops stop.
- Q/E rotate the selection in 15° steps.
- Move/Rotate transform gizmos attach to the selected object or the combined group pivot. Use G for Move and R for Rotate; the inspector buttons provide the same controls. Optional snapping applies 0.5 m translation and 15° rotation increments. Disabling Snap restores free gizmo movement. Objects settle onto the ground or highest supporting object after a gizmo drag.
- Building assets, legacy structure groups and groups containing buildings remain upright: their Rotate gizmo exposes only the vertical Y axis and Object Details exposes only Rotation Y. Q/E continue to rotate in 15° yaw steps. Loading older map files normalizes building/group tilt to zero while preserving heading; non-building assets retain full three-axis rotation.
- Edit position, rotation and scale numerically. Rename placed assets independently from their catalogue identity; Object Details keeps the original asset name visible alongside the editable object name.
- Mirror selected authored assets across their local X or Z axis. Mirroring is stored as a signed scale in the existing version 1 transform data; gameplay markers are not mirrorable.
- Multi-selection with Shift-click in the viewport or hierarchy; grouped manual dragging, Move/Rotate gizmos, Q/E rotation, mirroring of selected authored assets, duplication and deletion.
- Save a versioned JSON map file locally and open a previously exported file. Where the browser supports the File System Access API, saving uses a native file picker that prompts before overwriting an existing file and reuses the chosen file for subsequent saves of the same map. Browsers without that API fall back to downloads and cannot guarantee overwrite behavior. Loading a map updates the Map Name field after all its assets finish loading. Closing with unsaved map changes prompts for confirmation from either the Close Editor button or Escape.
- **Available Modes** checks the current export for Training Range, Checkpoint and Base Destruction. It shows missing gameplay requirements and file or runtime conversion errors before you leave the editor. **Ready to Playtest** means the export passes those checks, not that the layout or gameplay has been playtested. Drafts can still be saved even if no mode is ready.
- Base Destruction requires a player-usable Spawn Point and at least one integrity-bearing Blender-authored building assigned to each team, directly or through ownership inheritance. The HQ is not required.
- Save the JSON and use **Import Custom Map JSON** in Deploy to playtest it. Place an owner-approved export in the [official map folder](../../maps/official/README.md), restart the game server, then reload Deploy. Saving in the editor does not publish a map.
- No server upload, multiplayer editing, or official-map mutation.

## Map file contract

Version 6 stores map metadata and a flat object list with stable IDs. Group objects carry a name, optional parent-group ID and optional team-ownership override; assets, markers and destructible structure groups can also reference a parent group. Nested groups are reconstructed from those parent references. Team ownership is inherited through the hierarchy unless a child explicitly selects Team 1, Team 2 or unassigned. Asset models are referenced by catalog ID; model binaries are not copied into map files. Configurable markers store typed settings: spawn assignment (inherit, Team 1, Team 2 or Bot-only, with bot team/class when dedicated), supply variant and objective capture-zone dimensions. Legacy Player/Team 1/Team 2/Bot spawn marker types migrate to the unified Spawn Point type while preserving their assignment intent. A structure-group object stores the canonical radar-hq structural profile, explicit structural components and optional typed supply-locker attachments with stable IDs and local transforms. Versions 1, 2, 3, 4 and 5 migrate to version 6 in memory, preserving existing objects and applying canonical defaults to markers that did not previously store configuration.

The parser rejects unsupported versions, malformed metadata, unknown object kinds, invalid parent references, cyclic group hierarchies and non-finite transforms. Mode compatibility is derived from the map's gameplay objects and effective team ownership; it is not serialized as a manually editable flag. Training Range requires at least one player-usable Spawn Point (inherit, Team 1 or Team 2); Checkpoint requires a Team 1 Spawn Point, a Team 2 Spawn Point and one capture objective. A spawn point assigned to a team is available to both players and bots on that team. An inherited spawn resolves its team through parent Team Ownership; a Bot-only spawn does not satisfy a team spawn requirement. Attached ammo/medical lockers are optional and do not affect mode compatibility. The editor runs the same runtime conversion as Deploy and the official catalog; the server still validates map admission and owns the live session.

## Next phases

1. **Owner UX review:** verify fullscreen layout, camera controls, selection/drag behavior, asset coverage and local save/load in a browser.
   - Final review must explicitly revisit the unresolved selected-object Split View width issue: the current browser screenshot still shows Object Details and Transform Tools occupying only part of the left pane. Do not close the editor UX review until this is verified fixed in-browser.
2. **Placement workflow:** move/rotate gizmos, optional snapping, undo/redo and grouped multi-selection are implemented; owner browser review remains.
3. **Gameplay entities:** typed marker configuration and editable Team Ownership on every object/group are implemented. Any object/group can carry Team 1/Team 2 ownership. Base Destruction readiness requires a Blender-authored asset with an integrity-bearing structural profile for each team, plus a Spawn Point for each team. Legacy Radar HQ structure-group data remains importable, but there is no special HQ placement action or HQ-only mode requirement. Keep mode requirements beside their canonical mode rules rather than creating a second mode registry.
4. **Automatic map boundaries:** initial editor implementation added. Without terrain, bounds are calculated from the world-space X/Z extents of placed assets and gameplay markers, with configurable padding and a 40 m minimum footprint; an empty map starts at 50 × 50 m. The viewport displays a visible boundary outline. Users can edit min/max X/Z numerically to set manual bounds or return to Auto Fit. Bounds and padding are stored in map format v6; v1-v5 files migrate. The authoritative server clamps custom-session player positions to the saved X/Z bounds. Terrain-footprint integration, direct viewport resize handles and browser verification remain outstanding. Keep the playable limit separate from optional physical perimeter walls; no perimeter wall geometry is created.
5. **Editable terrain:** add an editor-owned terrain surface stored as heightmap data with configurable footprint/resolution, sculpt/flatten tools and terrain material assignment. Render it in the Three.js editor and save it in the local map format. Use Blender for authored terrain props and bespoke features such as cliffs, rocks, bridges and caves, not for routine sculpting of the main ground surface. Define a later runtime representation that can provide matching authoritative server collision; keep engine-specific types out of `shared/`.
6. **Configurable procedural map generation:** add a Generate Map workflow that creates an ordinary editable map file using a reproducible random seed. Inputs should include game mode, planned player count, map size, building/cover density, team layout (balanced/mirrored, semi-random or fully random) and terrain style. Generate mode-appropriate dimensions, boundaries, terrain, building placement, spawn positions, objectives and approach routes using existing authored assets and canonical mode requirements. Validate overlaps, spawn clearance, team ownership, spacing and mode compatibility. Generated maps must remain fully editable and regenerable from the seed.
7. **Runtime map construction:** extend the shared engine-neutral map schema/runtime so supported team-owned building assets, terrain and their structural components construct consistently in client presentation and authoritative server gameplay. Aggregate all structural loss by effective team ownership, preserving the existing team-wide Base Destruction calculation and threshold. Preserve server ownership of integrity, collapse, terrain collision and attached-equipment lifecycle. Keep Three.js/Rapier/Colyseus types out of `shared/`.

- **Runtime Map Construction — implemented for current supported entities:** the shared versioned runtime contract validates bounds, transforms, hierarchy, assets, structural profiles, spawn assignments, supplies and objectives. It keeps Three.js/Rapier/Colyseus out of shared code.
- Blender-authored GLBs with generated `.structure.ts` profiles become structural runtime entities automatically. The generated authored-asset and structure catalogs are refreshed by the Blender export workflow. Building transforms remain upright with unrestricted Y-axis heading; X/Z tilt is intentionally unsupported.
- The authoritative server now constructs per-room structural geometry and Rapier colliders, applies damage, disables destroyed colliders, aggregates non-pane integrity by effective team ownership, and applies the existing Base Destruction 75% collapse/respawn rule. All team-owned buildings contribute to the same team total; attached supply equipment follows parent structure destruction but is excluded from integrity.
- Training Range, Checkpoint and Base Destruction use the runtime map's spawn points. Checkpoint uses its authored capture-zone geometry. Authored ammo/medical supplies, team restrictions, bot-only spawn locations, dynamic Base Destruction totals and authored playable bounds are connected to server gameplay.
- The client receives the immutable runtime definition in the session snapshot, builds Blender GLB/objective/supply visuals, installs structural colliders and synchronizes structural component and attached-supply visibility from replicated integrity.
- Deploy now imports local Map Editor JSON files and starts a server-backed custom-map session. The server validates the payload and mode requirements again, and matchmaking separates different map contents by a deterministic room key. A running session cannot be edited by connected clients.
- Structural yaw is preserved through oriented collision, fracture, rendering and rubble. Support stability for rotated components still uses AABB footprint approximations and needs focused playtesting.
- The deprecated `base-hq-facade` Blender/GLB prototype and catalog entry were deleted. Existing tower/depot cladding now uses runtime-generated templates.
- **Remaining runtime limitations:** editable terrain/terrain collision, procedural generation, publishing, collision profiles for non-structural decorative props and advanced bot navigation remain future work. Ordinary visual-only GLBs do not automatically become colliders; only authored structural profiles provide structural gameplay geometry.
- **Verification pending:** tests were added/updated, but this environment could not run `npm test`, `npm run check`, `npm run build` or browser/two-client playtests.
8. **Custom-map test sessions — implemented:** import validated local map JSON from Deploy into a new server-backed room. Running maps remain immutable to connected clients; the server validates mode requirements and content identity before room creation.
9. **Existing-map variants — local workflow implemented:** import an authored map file and save/export edits as a separate custom JSON file without overwriting official definitions. Terrain-specific migration remains future work.
10. **Publishing — future:** design an explicit server upload/review flow separately; never infer publication from local save. so supported team-owned building assets, terrain and their structural components construct consistently in client presentation and authoritative server gameplay. Aggregate all structural loss by effective team ownership, preserving the existing team-wide Base Destruction calculation and threshold. Preserve server ownership of integrity, collapse, terrain collision and attached-equipment lifecycle. Keep Three.js/Rapier/Colyseus types out of `shared/`.

### Field Ladder placement

- Add **Field Ladder** from the Buildings category. It stays upright and can rotate around Y. At its default size, the landing is 2.5 m above its base, and the deck edge should be 0.16 m behind the rail plane. The default approach is from +Z. Positive Y scale adjusts the landing height.
- Place it against a flat or gently sloped structural landing with room for a player to step onto it. The shared world resolves supporting bricks at the authored exit. If none are available, Object Details warns that the ladder is climbable but has no automatic exit at the top. Players can descend with **S** or let go with **Space**. Ladders remain destructible and neutral, and do not satisfy the team-building requirement for Base Destruction. There is no map-file format change.
- To try it in Training Range, place **TEST COLLAPSE ASSET** at `(0, 0, 0)` with default rotation and scale, put a **Field Ladder** at `(0, 0, 1.86)` with scale `(1, 1.29, 1)`, and place a player spawn on the +Z side. Save the map, import it in Deploy, and approach the rungs holding **W**. At the top, face onto the roof and hold **S** to descend.
8. **Custom-map test sessions:** load validated local map data into a new local server session; running maps remain immutable to connected clients. Only modes whose complete runtime requirements are met may be selected.
9. **Existing-map variants:** import authored maps and save edits as separate custom files without overwriting official definitions.
10. **Publishing:** design an explicit server upload/review flow separately; never infer publication from local save.

## Future authoring direction

Terrain sculpting, automatic bounds and procedural generation are planned extensions, not part of the current editor implementation. The main terrain should be editable heightmap data in the Map Editor; Blender remains the authoring tool for bespoke terrain meshes and reusable environmental assets. Custom model import, material/lighting authoring, scripting, collaborative editing and automatic server publication remain outside the planned terrain/generation scope.

## Automatic bounds, terrain and procedural generation direction

- **Automatic bounds:** calculate the initial playable footprint from the terrain when present, otherwise from the outermost placed objects. Add configurable padding, a visible boundary outline and manual resize handles. The boundary is a gameplay limit; optional perimeter walls are separate authored geometry.
- **Terrain authoring:** use editable heightmap data for the main ground surface, with sculpting, flattening, configurable size/resolution and terrain materials in the Map Editor. Use Blender for detailed terrain assets and special features (cliffs, rock formations, bridges, caves), rather than requiring the whole landscape to be modelled there. The future runtime loader must produce matching server-authoritative collision.
- **Procedural generation:** provide a configurable Generate Map workflow with mode, planned player count, map size, building/cover density, team symmetry and terrain style. Use existing assets and canonical mode requirements to place terrain, buildings, spawns, objectives and routes. Store a random seed so a layout can be reproduced. Generated maps are normal editable map files, not locked results.
- **Generation validation:** check bounds, overlaps, spawn clearance, team-owned building requirements, objective placement, route spacing and mode compatibility before accepting a generated map. Generation should be deterministic for a given seed and settings.

## Verification

Automated data-contract tests cover empty map creation, asset/spawn transform round-tripping, version 1/2/3 migrations, typed marker configuration, nested group ownership and hierarchy validation, invalid transforms/settings and derived mode compatibility. Tests, type-check, build and browser interaction have not yet been run for this increment; owner review remains necessary for layout, group transforms, save/reopen and placement behavior. File picker/download behavior, asset load coverage and gameplay integration still require owner playtesting and later implementation.

## Marker and workspace layout correction

- Keep the Gameplay Markers section in a dedicated, independently scrollable area at the bottom of the asset-library sidebar. The asset results scroll separately, so a large catalogue cannot push marker actions out of reach.
- Allocate the central 3D viewport the remaining horizontal width. Sidebars use narrower bounded widths on desktop and responsive widths on smaller screens.
- Selecting a Gameplay Marker button enters placement mode instead of creating it at a camera-relative offset. A translucent marker preview follows the pointer over the ground or placed surfaces; click in the viewport to confirm, or press Escape to cancel.

## Asset library split preview

- The asset library can expand into a split view with the searchable asset list beside an isolated, automatically framed and slowly rotating 3D preview.
- Selecting an item in split view previews it; **Drop in Front** and **Place Manually** provide separate placement actions. In the compact library view, selecting an asset continues to place it immediately.
- The preview uses the existing catalog loader and cached source assets, with its own presentation scene and renderer. It does not mutate placed objects or gameplay state.
- The catalog classifies assets under `art/environment/` as **Buildings**, separate from generic props and Other.
- Every asset shown in the library must have an intentional category. Maintain category rules in `src/presentation/assetBrowserCatalog.ts`, in `AssetCategory` and `getAssetCategory(id, source)`. Add an ID- or source-folder rule for each new asset/family; use **Other** only for reviewed assets that genuinely do not fit an existing category.
- When adding or changing a category, update the category filter labels in both `src/presentation/assetBrowser.ts` and `src/presentation/mapEditor.ts`, and cover the classification with tests in `src/presentation/assetBrowserCatalog.test.ts`.


### Split-view placement actions

- In Split Preview, selecting an asset only loads it into the preview; it does not place anything in the map.
- **Drop in Front** creates the asset 20 metres along the editor camera's forward direction and lets editor gravity settle it onto the ground or a supporting object.
- **Place Manually** creates a translucent placement preview in the world. Move the pointer in the main viewport to position it on the ground or visible placed surfaces, then click to confirm. Press Escape to cancel. **Drop in Front** now starts 20 metres ahead of the editor camera before gravity settles the asset.
- The compact library retains its existing one-click automatic placement behavior.
- The compact library retains one-click placement and always places the first listed variant for a grouped asset family. Split Preview allows choosing a specific variant before either placement action.
- Armor and Helmet each appear as one library entry with class-specific models in their variant selector.


### Transform gizmos and snapping

- Added Move and Rotate gizmos for the selected object, with inspector controls and G/R shortcuts. G is used for Move rather than W so it does not conflict with the editor camera's WASD navigation.
- Optional snapping applies 0.5 m translation and 15° rotation increments. Disabling Snap restores free gizmo movement. Objects settle onto the ground or highest supporting surface when a gizmo drag ends.
- This is editor-only presentation and does not change the version 1 map contract or server gameplay authority. Undo/redo and multi-selection are implemented; owner browser review remains.
- Automated tests, type-check, build and browser interaction have not been run for this increment. Owner review remains necessary for axis dragging, snap increments, stacked-object settling and save/reopen transform fidelity.


## Undo and redo

The Map Editor keeps a bounded, in-memory history of up to 50 completed edits. Undo/redo covers object placement, deletion, duplication, completed object transforms (including gizmo, numeric properties, rotation shortcuts and mirroring), and map-name changes. Use the toolbar buttons or Ctrl/Cmd+Z and Ctrl/Cmd+Y; Ctrl/Cmd+Shift+Z also redoes. Loading a map or starting a new map establishes a fresh history baseline. History is session-local and does not change the version 1 JSON map format.


## Multi-selection and grouped transforms

- Shift-click an object in the viewport or hierarchy to add it to the selection; Shift-click a selected object to remove it. A normal click replaces the selection, while clicking an already-selected object keeps the group intact for dragging.
- The combined selection bounds show the active group. Move/Rotate gizmos and manual dragging apply a shared world-space transform while preserving each object's relative offset. A single selected object retains support-surface settling after gizmo transforms; group transforms preserve relative spacing and do not independently snap members to different supports.
- Duplicate and Delete operate on the whole selection. Q/E rotates every selected object around its own center; Mirror X/Z mirrors selected authored assets and skips gameplay markers. Numeric properties remain available for one selected object only.
- Multi-selection is editor-only and keeps the existing version 1 map file contract unchanged.


- Shift is reserved for additive/toggle selection and no longer doubles as camera descent, preventing the camera from moving while Shift-clicking objects or hierarchy entries.


### Optional force gravity

- **Force Gravity** is enabled by default in Transform Tools. When enabled, new asset drops fall onto their supporting surface, manual placement previews settle onto the surface under the pointer, and transforms are constrained so the selected geometry cannot extend below ground level.
- Disable **Force Gravity** to stop active editor drops and allow intentional below-ground placement. Re-enable it to lift the current selection above ground if necessary; it applies to future placements and transforms as well.
- This is a local editor placement aid only. It does not change the map file format or runtime physics.


## Recent editor usability additions

- Upgradeable authored asset families are grouped into one Map Editor library entry: every `*-standard` / `*-upgraded` pair is grouped automatically; sentry models share one Sentry Gun entry; all armor models share one Armor entry; and all helmet models share one Helmet entry. In compact mode, placing a grouped entry uses its first (default) variant. Split Preview lets the user choose a variant before dropping or manually placing it. The placed asset also exposes a variant selector in Properties; the selected model ID is saved with the map.
- Objective markers show a vertical wireframe capture volume as well as the ground radius; both dimensions follow the marker settings.
- Asset Library, Gameplay Markers, asset preview, Hierarchy, Available Modes, Transform Tools and Properties can each be collapsed independently. Minimizing Asset Library gives the Gameplay Markers section the freed space. Asset results and the right-side inspector have independent vertical scrolling.
- A legacy version 1 example map is provided at [`documentation/map-editor-v1-example.json`](../map-editor-v1-example.json). Open it through the Map Editor to verify the in-memory migration to version 4.


## Nested team hierarchy and workspace layout

- The hierarchy is a true nested group tree, not a flat list with visual indentation. Group nodes can contain other groups and any authored map objects.
- There are no Team 1/Team 2 root-group creation actions and no Add Child Group marker. Team Ownership is assigned directly on any selected object or group in Object Details: inherit from parent, Team 1, Team 2 or unassigned. Inherited ownership flows down the hierarchy; explicit child overrides remain possible.
- Groups are created from a multi-selection and can be nested by grouping objects already inside a parent group. Group membership controls hierarchy and shared transforms; Team Ownership is a separate property.
- Selecting a group and moving or rotating it applies the same world-space transform to the group and all descendants. Selecting a child allows independent editing. Deleting or duplicating a group also deletes or duplicates its nested contents, preserving hierarchy and generating new IDs.
- The editor-side ownership model is authoring metadata only. When custom maps gain runtime support, every team-owned destructible structure must feed the same aggregate team-destruction calculation used by Base Destruction today. Preserve its six-building-per-team aggregation and existing 75% collapse threshold; grouping must not introduce per-building team-loss counters or replace the shared calculation.
- Available Modes is a full-width horizontal footer below the editor workspace. The Hierarchy remains on the right. With no world object selected, the left panel shows Asset Library and Gameplay Markers; selecting an object replaces them with full-width Object Details and Transform Tools in that same left panel, and clearing selection restores the library.
- The left sidebar uses its compact width when Split Preview is closed. Enabling Split Preview gives the asset list and 3D preview side-by-side space within the left pane, but does not keep expanding that pane at the expense of the central map viewport. The center viewport receives all remaining workspace width; the Hierarchy stays in its right-side column.

## Team-owned HQ structure groups

- The editor can place a Team 1 or Team 2 Radar HQ as a typed structure-group, not merely as a decorative asset. The map file carries the complete exported structural component profile in HQ-local coordinates, including integrity, material, component kind, anchoring and optional roll.
- A group can have zero or more attached ammo or medical lockers. Each attachment has a stable ID and local position/rotation/scale; the editor loads the authored `supply-locker` Blender/GLB asset and parents a clone to the HQ. Ammo versus medical behavior remains typed in the attachment data. Attachment positions are editable in the Properties inspector. Duplicating an HQ gives its attachments new IDs.
- Team ownership is editable in Properties. Both team-owned buildings and an effective Spawn Point for each team are required for Base Destruction authoring compatibility. Lockers are optional and are not a mode requirement.
- Standalone ammo/medical crate markers remain unchanged and independent.
- This is currently an authoring/file-format feature. It does not yet load custom structures into the authoritative game server, apply structural damage to custom HQs, or enforce locker disablement on collapse. Those lifecycle rules belong to the later runtime map-construction phase.


### Box selection and camera views

- Added a dedicated **Box Select** tool. Drag a rectangle over the viewport to select objects whose projected world bounds intersect it; Shift-drag adds to the current selection. A short click in this mode still selects the object under the pointer.
- Added **Top**, **Side** (horizontal) and **Free** camera presets. Box selection uses the active camera projection, so the same selection workflow works in all three views.
- Top view placement can select the lowest authored surface beneath the cursor rather than being blocked by an overhead roof. Use Free or Side view when intentionally placing an asset on a roof or other upper surface.

### Force Gravity support placement

- Gravity support rays now begin at the placed object current height and travel downward. This ignores ceilings above an object while preserving support from floors, props and sloped surfaces below it.
- Objective markers always use the ground plane for placement and settling, so walls, roofs and other placed assets cannot block objective-point placement.
- This remains editor-only placement behavior and does not change map-file data or runtime physics.


### Map Editor panel fill and mode-card alignment

- Keep Training Range, Checkpoint and Base Destruction compatibility cards in one horizontal row. At narrow widths the row scrolls horizontally rather than stacking the cards.
- Give the left workspace column enough width for both Asset Library and selected Object Details, and make their section bodies, controls and split-preview content stretch to the full available panel width.
- Split Preview continues to divide the widened Asset Library between the asset list and its preview.


### Split View parent width correction

- The Asset Library/preview child panes already render correctly and fill their parent. The remaining constraint was the parent workspace grid: its library column was capped at 42vw.
- In desktop Split View, the library parent now receives a 1.75:1 share against the 3D viewport, while the Hierarchy remains in its own right column. At medium desktop widths the ratio is 1.5:1; narrow layouts continue to stack.


### Playable bounds implementation

- Map format v6 stores bounds mode (auto/manual), min/max X/Z and padding. Parsing validates finite values, positive dimensions, supported mode, bounded padding and a maximum extent; formats v1-v5 receive automatic default bounds.
- Auto Fit uses the world-space bounding boxes of placed assets and gameplay markers. Group containers are ignored because their descendants provide the actual geometry. The minimum footprint is 40 m per axis, with 20 m default padding; an empty map uses a 50 m square.
- The editor draws a visible ground-plane outline and exposes numeric min/max X/Z controls, Apply and Auto Fit in the viewport. Manual bounds remain fixed as objects move; Auto bounds recalculate as the authored objects change.
- Bounds are included in undo/redo history and local map save/load. The outline is editor visualization only; runtime boundary enforcement and physical perimeter walls are not implemented.
- Remaining work: viewport drag handles for resizing, terrain-footprint support, responsive visual review and owner browser verification.


### Editor panel minimization rule

Every newly added editor tool group, settings group or viewport overlay panel must include its own minimize/expand control. Keep new additions independently collapsible so they do not permanently consume workspace space. The Playable Bounds overlay and Gameplay Settings section follow this rule.

### Unified spawn points

- Map format v6 has one marker type: `spawn-point`. Its assignment defaults to `inherit`, resolving Team Ownership through the parent group. Explicit assignments are Team 1, Team 2 or Bot-only.
- Team 1 and Team 2 spawn points are valid spawn locations for both human players and bots on that team. Bot-only is an optional dedicated location and retains bot team/class settings. Bots are not required to use Bot-only locations.
- Player-only spawn markers were removed. Legacy player/team/bot spawn markers migrate to the unified type: Player → inherit, Team 1/2 → corresponding team, Bot → Bot-only while preserving bot team/class.
- Training Range content readiness requires at least one player-usable unified Spawn Point (inherit, Team 1 or Team 2); Bot-only does not qualify. Legacy Player/Team 1/Team 2/Bot markers migrate to the unified Spawn Point type. Checkpoint and Base Destruction require at least one effective Team 1 and Team 2 spawn point; Bot-only points do not satisfy these requirements. An inherited spawn counts for a team only when its parent hierarchy resolves to that team.
- Spawn marker settings have an independent minimize control. The editor's new panel additions must remain independently minimizable. Asset object names are editable without changing their catalogue asset IDs; Object Details continues to display the original asset name.
