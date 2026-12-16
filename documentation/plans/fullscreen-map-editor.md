# Full-screen Map Editor

## Goal

Provide a map-authoring workspace that opens full-screen from Settings > Tools. It is available to every player, but edits are local files only. It must not mutate a running multiplayer world or publish maps automatically.

The first use case is creating new maps from existing Game02 assets. Editing the authored Training Range, Checkpoint and Base Destruction maps is a later phase.

## Current implementation

- Full-screen Three.js workspace, independent from the gameplay scene and physics.
- Asset library sourced from the existing `ASSET_CATALOG` and its Vite-discovered authored GLB URLs.
- Place authored GLB assets plus typed player/team/bot spawn, ammo crate, medical crate and objective markers.
- Navigate with WASD, right mouse look, mouse-wheel camera zoom, and Space/Shift vertical movement.
- Click an object to select it; dragging begins only after pointer movement, avoiding accidental movement on selection.
- Newly placed assets fall vertically under editor gravity and land on the ground or the top surface of existing objects. Dragged objects settle onto the surface beneath them.
- Move/Rotate transform gizmos are attached to the selected object; W selects Move and R selects Rotate.
- Optional snapping applies 0.5 m translation increments and 15° rotation increments. Disabling Snap restores free gizmo movement; moved objects settle onto the ground or the highest supporting object when the gizmo drag ends.
- Q/E rotate the selection.
- Edit position, rotation and scale numerically.
- Hierarchy, duplicate and delete.
- Save a versioned JSON map file locally and open a previously exported file.
- Show live, derived compatibility checks for Training Range, Checkpoint and Base Destruction. A map can qualify for multiple modes; the list is recalculated from its gameplay markers rather than manually assigned.
- Keep Base Destruction incomplete until the map format can represent team-owned destructible HQ structures.
- No server upload, multiplayer editing, or official-map mutation.

### Placement workflow progress

The first placement-workflow increment adds Move/Rotate gizmos, optional translation/rotation snapping and support settling after gizmo drags. Undo/redo and multi-selection remain outstanding. Automated tests, type-check, build and browser interaction have not been run for this increment; owner review is required for gizmo axis interaction, snap increments, stacked-object settling and save/reopen transform fidelity.

## Map file contract

Version 1 stores map metadata and an object list. Each placed object has a stable per-map ID, either an authored asset ID or spawn marker type, and position/rotation/scale tuples. Asset models are referenced by catalog ID; model binaries are not copied into map files.

The parser rejects unsupported versions, malformed metadata, unknown object kinds and non-finite transforms. Mode compatibility is derived from the marker list and is not serialized as a manually editable flag. Training Range requires a player spawn; Checkpoint requires both team spawns and an objective point. Base Destruction also requires team-owned destructible HQ structure data, which version 1 cannot represent, so it remains unavailable. These checks describe map-content readiness only: a future server loader must validate asset IDs and gameplay marker semantics independently before creating a session.

## Next phases

1. **Owner UX review:** verify fullscreen layout, camera controls, selection/drag behavior, asset coverage and local save/load in a browser.
2. **Placement workflow:** add move/rotate gizmos, grid/ground snapping, undo/redo and multi-selection.
3. **Gameplay entities:** add typed ammo/medical supply placements, bot spawns, objective/capture-zone configuration and team-owned destructible structure groups. Keep mode requirements beside their canonical mode rules rather than creating a second mode registry.
4. **Runtime map construction:** define a shared engine-neutral map schema and build the same map on client presentation and authoritative server gameplay. Keep Three.js/Rapier/Colyseus types out of `shared/`.
5. **Custom-map test sessions:** load validated local map data into a new local server session; running maps remain immutable to connected clients. Only modes whose complete runtime requirements are met may be selected.
6. **Existing-map variants:** import authored maps and save edits as separate custom files without overwriting official definitions.
7. **Publishing:** design an explicit server upload/review flow separately; never infer publication from local save.

## Non-goals

Terrain sculpting, custom model import, material/lighting authoring, scripting, collaborative editing and automatic server publication are not part of the initial editor.

## Verification

Automated data-contract tests cover empty map creation, asset/spawn transform round-tripping, unsupported versions, invalid transforms and derived mode compatibility. Test execution, type-check, build and browser interaction have not been run for the compatibility update. File picker/download behavior, asset load coverage and gameplay integration still require owner playtesting and later implementation.
