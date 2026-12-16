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
- Q/E rotate the selection.
- Edit position, rotation and scale numerically.
- Hierarchy, duplicate and delete.
- Save a versioned JSON map file locally and open a previously exported file.
- No server upload, multiplayer editing, or official-map mutation.

## Map file contract

Version 1 stores map metadata and an object list. Each placed object has a stable per-map ID, either an authored asset ID or spawn marker type, and position/rotation/scale tuples. Asset models are referenced by catalog ID; model binaries are not copied into map files.

The parser rejects unsupported versions, malformed metadata, unknown object kinds and non-finite transforms. A future server loader must validate asset IDs and gameplay marker semantics independently before creating a session.

## Next phases

1. **Owner UX review:** verify fullscreen layout, camera controls, selection/drag behavior, asset coverage and local save/load in a browser.
2. **Placement workflow:** add move/rotate gizmos, grid/ground snapping, undo/redo and multi-selection.
3. **Gameplay entities:** add ammo/medical supply placements, bot spawns, objective points and capture zones with typed properties.
4. **Runtime map construction:** define a shared engine-neutral map schema and build the same map on client presentation and authoritative server gameplay. Keep Three.js/Rapier/Colyseus types out of `shared/`.
5. **Custom-map test sessions:** load validated local map data into a new local server session; running maps remain immutable to connected clients.
6. **Existing-map variants:** import authored maps and save edits as separate custom files without overwriting official definitions.
7. **Publishing:** design an explicit server upload/review flow separately; never infer publication from local save.

## Non-goals

Terrain sculpting, custom model import, material/lighting authoring, scripting, collaborative editing and automatic server publication are not part of the initial editor.

## Verification

Automated data-contract tests cover empty map creation, asset/spawn transform round-tripping, unsupported versions and invalid transforms. Browser interaction, file picker/download behavior, asset load coverage and gameplay integration require owner playtesting and later implementation.
