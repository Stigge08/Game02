# Editable Heightmap Terrain — Implementation Plan

## Goal

Add a native, editable terrain surface to custom maps. Terrain is map data, not a Blender-only ground mesh and not a decorative client effect. The same saved terrain must render in the Map Editor and live custom-map sessions, and the server must enforce matching collision for every supported mode.

Use Blender for authored terrain features (cliffs, rocks, bridges, caves, roads and set dressing). Use the in-game editor heightmap for the continuous ground surface and routine sculpting.

## Current baseline

- Map Editor files use format version 7. The optional `terrain` field stores a validated engine-neutral heightfield; versions 1–6 migrate without terrain and retain the existing flat ground. Terrain round-trips through parsing, export/save snapshots and editor undo/redo state.
- The Map Editor renders authored heightfields as indexed Three.js meshes using the shared Z-major sample layout. For terrain maps it hides the legacy flat plane and editor grid; legacy maps still use the original 500 × 500 flat plane.
- Terrain-aware editor placement now raycasts the actual mesh; object drop/support and objective-marker elevation use the terrain surface/shared bilinear sampler. Height sculpting and per-sample material painting are implemented; layered PBR texture blending remains future work.
- Runtime custom maps carry validated optional terrain alongside bounds and entities. A shared Three.js terrain material adapter now packs authored weights into GPU splat textures and blends the five terrain palette channels per pixel in the terrain shader; the same adapter is used by editor and runtime.
- The physics sandbox now accepts an optional authored heightfield, creates a Rapier static heightfield collider, and splits its legacy floor into four non-overlapping strips outside the terrain footprint. Maps without terrain retain the original single flat floor. Runtime conversion, server/client physics and terrain rendering are integrated. Owner playtesting on an M1 MacBook confirmed authored hills and slopes work in gameplay at a stable 60 FPS; separate two-client multiplayer parity verification remains outstanding.
- Existing maps and official maps must retain their current ground behavior unless they explicitly opt into authored terrain.
- The Map Editor stores terrain in history, dirty-state snapshots, new/open/save and undo/redo.
- The project requires official/custom map parity and server-authoritative online outcomes.

## Terrain data contract

Use a regular heightfield grid with a rectangular X/Z footprint independent of playable bounds.

Proposed authoring data:
- originX, originZ, width, depth in world metres.
- resolutionX, resolutionZ sample counts, not cell counts.
- Row-major heights with X changing fastest (index = z * resolutionX + x).
- Heights are world-space Y metres, not normalized values.
- A small enumerated base material ID plus optional per-sample 8-bit blend weights in the canonical material order; no arbitrary URLs or embedded textures in map files.

Initial limits:
- Minimum 2 × 2 samples.
- Maximum 257 × 257 samples (bounded to 66,049 values per terrain).
- Positive footprint dimensions, each no larger than the existing runtime map bounds limit.
- Finite height samples with a conservative bounded elevation range.
- Reject malformed dimensions, wrong sample counts, non-finite values and out-of-range values before rendering or physics allocation.

Keep the contract engine-neutral in shared/. Add shared helpers for validation, flat-terrain creation, deterministic bilinear height sampling, radial sculpting and normalized per-vertex material painting. Do not put Three.js, DOM or Rapier types in shared code.

## Implementation phases

### 1. Data and compatibility foundation

- Bump the Map Editor file format once, with explicit migration of versions 1–6. Legacy maps migrate with no explicit terrain and keep the existing flat ground.
- Add terrain to the editor document, runtime map definition and server validation with strict sample-count/size limits.
- Preserve terrain through JSON save/load, runtime conversion, room identity and map switching.
- Keep terrain optional so existing custom maps and every official map retain the old floor path.
- Runtime conversion and client/server terrain collision are integrated. Owner playtesting confirmed hill/slope movement and stable 60 FPS on the M1 MacBook. Two-client multiplayer parity and wider placement/edge-case checks remain release verification.

### 2. Editor terrain authoring

- [x] Replace the fixed editor ground plane with a terrain mesh generated from saved height samples; flat maps still render identically.
- [x] Make object placement, drag-plane intersection, drop/support rays and objective-marker placement terrain-aware.
- [x] Add a dedicated Terrain panel with editable footprint dimensions and grid resolution before creation, material selection, brush radius/strength, and raise/lower/smooth/flatten modes.
- [x] Add deterministic radial brush operations with bounded elevations, smooth falloff, immutable input data and one undo step per stroke.
- [x] Include terrain in undo/redo, dirty-state checks, map reset, save/open and generated-map replacement.
- [x] Keep object placement/support rays aware of the terrain surface; markers and assets settle on the actual terrain surface rather than Y=0.
- [x] Add per-sample normalized material blend weights and a radial material paint brush with undo/redo and save/export persistence.
- [x] Pack terrain material weights into a GPU splat map and blend material channels in the shared editor/runtime terrain shader.
- [x] Replace the temporary palette-color shader inputs with bundled CC0 Poly Haven seamless PBR texture sets (albedo, normal and roughness), retaining the same splat-map contract.
- [ ] Add visual grid/contour and slope feedback without adding colliders to the editor's independent scene.

### 3. Shared client/server runtime and collision

- [x] Add an optional Rapier heightfield to the physics sandbox and mask the legacy floor only within its footprint; preserve the original floor for maps without terrain.
- [x] Add server runtime heightfield collision and client runtime terrain rendering using the shared samples.
- [x] Carry terrain through editor-to-runtime conversion and enable client physics/map switching with the same heightfield; restore the legacy floor when clearing or reverting to a legacy map.
- [x] Keep editor-authored world-space elevations unchanged during runtime conversion; the Map Editor terrain-aware placement and support/drop tools author the correct ground height.
- [x] Use Rapier's static heightfield collider with verified grid dimensions, sample order, scale and origin offset.
- [x] Avoid duplicate coplanar collision by masking the old flat floor only within the terrain footprint.
- [x] Keep the server authoritative; client collision is a movement/presentation mirror only.
- [x] Bound collider memory, terrain samples and per-room construction cost. Do not create per-cell box colliders.
- [ ] Verify two-client multiplayer collision parity and remaining raycast/support edge cases.

### 4. Terrain-aware editor/runtime systems

- Make automatic playable bounds include or validate the terrain footprint according to an explicit rule; manual bounds must not silently truncate the walkable terrain.
- Use sampled terrain elevation for asset placement, marker placement, spawn validation and supply/objective positions.
- Preserve authored building upright rotation and keep structural destruction independent of the ground mesh.
- Define safe slope/step limits for player spawns, bots, objectives and building foundations. Flag invalid placements in Available Modes instead of guessing.

### 5. Procedural terrain and map generation

- Enable Flat, Rolling, Hilly and Mountainous styles only after phases 1–4 pass.
- Generate height samples from the same deterministic seed as the rest of the map.
- Use broad low-frequency forms first; keep spawn/objective/building pads intentionally flatter and preserve routes between clusters.
- Place assets by sampling terrain height and slope; avoid placing structural buildings on unsafe slopes unless a later foundation/flattening tool is implemented.
- Keep generated maps as ordinary editable Map Editor documents and persist generation settings/seed.

### 6. Terrain surface decoration

- [x] Generate deterministic, terrain-derived placement points for grass clumps, rock clusters and bushes. Placement follows local terrain normals, respects material blend weights and slope limits, and avoids authored object/marker clearance zones.
- [x] Render the same generated layout in the Map Editor preview and custom-map runtime using instanced meshes; decorations are client-side presentation only and do not create physics colliders or saved map entities.
- [ ] Generate and commit the editable Blender source scene and runtime GLB using `npm run terrain:foliage`; inspect the exported silhouettes and materials in-game.
- [ ] Profile instance counts and frame time on the M1 MacBook at close and normal gameplay distances; tune density only from measured results.

## Acceptance criteria

- Versions 1–6 load and preserve current flat-ground behavior.
- Terrain data validates deterministically and survives save/open/undo/redo.
- Editor terrain mesh uses the shared heightfield layout and winding; focused geometry tests verify coordinates, upward-facing normals and maximum supported resolution.
- Editor terrain mesh and shared height sampling agree at grid vertices and between them.
- Server and client use the same heightfield dimensions, sample order, footprint and vertical scale.
- A server-backed player and dynamic props stand and move correctly across flat, sloped and uneven terrain; no hidden Y=0 floor interferes inside the terrain footprint.
- Shot/interaction/support raycasts, spawns, objectives, supplies, ladders and authored buildings behave consistently on terrain.
- Official maps remain unchanged; imported custom maps with and without terrain both work.
- Focused tests cover validation, migration, sampling, conversion, collision construction, map switching and official/custom compatibility.
- Deterministic terrain decorations use the same material/slope-aware layout in editor and runtime, with clearance around authored entities and no physics or map-data side effects.
- [x] Owner confirmed manually sculpted hills and slopes work in gameplay at 60 FPS on the M1 MacBook.
- [ ] Verify two-client multiplayer collision parity and remaining spawn/object/support edge cases before broad release.

## Non-goals for the first terrain milestone

- Voxel caves or overhangs; heightfields cannot represent multiple surfaces at one X/Z coordinate.
- Destructible terrain.
- Water simulation or runtime biome painting.
- Arbitrary imported heightmap image files.
- Runtime terrain editing or multiplayer terrain mutation.
