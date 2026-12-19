# Water System — First Playable Milestone Plan

## Status and scope

This document is the implementation contract for the first playable Game02 water milestone. See Implementation progress for delivered behaviour and outstanding verification.

Target branch: `feature/procedural-map-generation`.

The first milestone is deliberately a complete vertical slice: author a water body in the Map Editor, save/reopen it, render animated terrain-aware water in the editor and runtime, and support basic player water entry, floating and swimming with consistent server/client water-state rules.

It is not the complete long-term water feature. Advanced breaking waves, river simulation, vehicles, rain, explosions, underwater audio/breathing, and complex fluid simulation are later milestones.

## Goals

1. Water is native map data, not a hard-coded scene decoration.
2. The same water definition is used by Map Editor previews, imported custom maps and runtime maps.
3. Water can be authored as a polygonal lake/pond area with an explicit world-space surface elevation.
4. The water surface has continuous multi-scale movement: broad slow swells plus smaller wind-driven waves/ripples.
5. The visible shoreline responds to the existing editable heightfield terrain.
6. Basic water entry, surface detection, buoyancy/floating and swimming are coherent in a server-backed session.
7. Gameplay state is deterministic and server-authoritative; visual shader detail may be client-only but must not decide gameplay outcomes.
8. Maps without water and all existing official maps retain current behaviour.

## Existing architecture to reuse

- Map Editor document and parser: `src/presentation/mapEditorData.ts`.
- Map Editor UI/scene/history/save lifecycle: `src/presentation/mapEditor.ts`.
- Existing optional heightfield contract and bilinear sampling: `shared/mapTerrain.ts`.
- Editor terrain mesh/material: `createMapTerrainGeometry` in `src/presentation/mapEditor.ts` and the shared terrain material adapter under `src/adapters/rendering/three/`.
- Runtime custom-map contract/conversion: `shared/runtimeMap.ts` and `src/adapters/runtimeMapConversion.ts`.
- Runtime terrain rendering: `src/adapters/rendering/three/runtimeMapScene.ts`.
- Server room authority and player pose validation: `server/rooms/GameRoom.ts` and the existing pose validation modules.
- Client gameplay orchestration and movement: `src/main.ts` and the existing player movement/physics modules.
- Shared wire contracts: `shared/protocol.ts` and `shared/gameState.ts`.

Do not introduce a second map catalogue, a second terrain representation, a separate official-map-only water path, or a broad rewrite of `src/main.ts`.

## Data contract

Add an optional `waterBodies` collection to the versioned Map Editor document and runtime-map definition. Existing maps with no field must parse as having no water and preserve their existing ground behaviour.

Initial engine-neutral data shape (final names may follow existing local naming conventions):

- `id`: stable unique map-entity ID.
- `name`: optional editor label.
- `kind`: initially `lake` or `pond`; river/sea presets can be added later without changing the polygon contract.
- `polygon`: ordered X/Z vertices in world metres, closed implicitly (do not duplicate the first vertex).
- `surfaceY`: world-space water level in metres.
- `waveProfile`: bounded preset/settings for amplitude, wavelength, speed and direction; defaults must be safe and deterministic.
- `appearance`: bounded preset values for base tint, shallow/deep tint, opacity and foam intensity. Do not store arbitrary shader code, asset URLs or unbounded user values.

Validation requirements:

- Require a simple, non-self-intersecting polygon with at least three distinct vertices and non-zero area.
- Reject non-finite coordinates, duplicate IDs, excessive vertex counts, out-of-range elevations and polygons outside supported world limits.
- Reject malformed wave/appearance values and clamp nothing silently at the trust boundary.
- Define whether polygons may overlap. For the first milestone, reject overlapping water bodies unless the runtime has an explicit, deterministic precedence rule.
- Keep shared validation engine-neutral: no Three.js, DOM, Rapier or Colyseus imports in `shared/`.
- Preserve old map versions through explicit migration/defaulting. Avoid a format bump if the current versioned parser supports a safe optional-field addition without changing the version contract; otherwise add a deliberate migration and tests.

## Editor workflow

Add a dedicated Water tool/panel to the full-screen Map Editor.

- Create a water body by placing polygon vertices in the top-down editor view; close/confirm the polygon to finish.
- Provide cancel/undo while drawing, and clear visual feedback for the active polygon.
- Select an existing water body from the viewport or hierarchy.
- Edit name, type/preset, surface elevation, wave strength/direction/speed and appearance.
- Move/rotate/duplicate/delete water bodies using editor conventions where sensible. Polygon vertex editing can be a follow-up if it cannot be delivered safely in the first slice; do not make a polygon immutable without documenting the limitation.
- Water creation/edit/delete must participate in undo/redo, dirty-state tracking, reset, save/open and JSON export/import.
- Terrain remains intact beneath water. The editor must show both terrain and water without adding duplicate terrain colliders or altering terrain height samples.
- Keep all water editing local to the Map Editor; it must not mutate an active multiplayer room.

## Rendering

Implement one reusable Three.js water-surface renderer used by both the Map Editor and custom-map runtime.

### Geometry and shoreline

- Triangulate the authored polygon into a bounded surface mesh; do not use a rectangular plane that visibly spills outside the polygon.
- Use the authored `surfaceY` as the mean water level.
- Sample the existing heightfield to derive depth and shoreline distance where terrain is present.
- For maps without explicit terrain, use the existing flat-ground convention as the depth reference.
- Avoid z-fighting and visible gaps at the shore. Document and test the chosen surface offset/depth convention.
- Water rendering must be disposed cleanly when maps change or editor previews are destroyed.

### Animated surface

Use a custom shader/material with multiple directional wave layers:

- Broad, slow swells provide the large-scale motion.
- Medium waves add directional surface variation.
- Fine ripples add small-scale normal movement.
- Wind direction and intensity control wave direction and speed.
- Use continuous time-based animation with no visible looping seam.
- The initial visual wave displacement must be bounded and conservative; gameplay sampling must use a deterministic, bounded low-frequency wave model rather than GPU-only shader details.

The shader should provide:

- Fresnel response that increases reflection at grazing angles.
- Sky/environment reflection using the project's available scene/environment path; avoid an expensive full-scene reflection pass as the default.
- Moving specular highlights.
- Depth-based shallow/deep colour and opacity.
- Terrain-aware shoreline foam using depth/distance information.
- Correct transparency/depth-write handling so submerged terrain remains legible without sorting artefacts.

Keep the implementation compatible with the project's current Three.js version and renderer configuration. Do not add a large third-party water dependency without a documented performance and maintenance review.

## Shared water sampling and gameplay

Add a small pure shared water module for validated definitions and deterministic queries:

- Point-in-polygon membership.
- Water-body lookup at an X/Z position with deterministic tie-breaking.
- Mean surface elevation and bounded low-frequency wave-height sampling from simulation time and authored wave settings.
- Water depth at a point when terrain data is available.
- Surface/underwater classification using the player's relevant body/camera sample points.

The server owns the authoritative water state and movement rules. The client may predict/interpolate presentation but cannot grant itself swimming movement or choose a different water surface.

### Initial player behaviour

- Detect entry/exit from water using the validated water polygon and depth.
- Shallow water may slow movement but should not trigger swimming until a defined depth threshold is crossed.
- In swim mode, apply bounded buoyancy/support so the player can float near the surface without being hard-locked to one fixed Y.
- WASD moves in the intended swim direction with lower acceleration/top speed and water resistance.
- Looking controls remain unchanged.
- Space moves upward/surfaces; Ctrl moves downward/dives, subject to depth and movement limits.
- On leaving sufficiently shallow water, transition back to normal grounded movement without snapping or retaining swim forces.
- Avoid instant drowning/death in this milestone; survival/breathing rules are not part of the first slice.
- Define a stable player reference point (feet/body centre) and head-above-water tolerance. Do not use the camera alone as the authoritative body state.
- Server pose validation must account for water-supported vertical movement without weakening validation globally or accepting arbitrary client Y positions.
- Client and server must use the same water definitions, wave sampling constants and movement limits. If time-based wave sampling is used, define a synchronized simulation-time source; do not use unrelated client wall clocks.

### Multiplayer and lifecycle

- Include water definitions in the immutable validated runtime map/session payload and map identity/fingerprint.
- Validate untrusted custom-map water data on the server before room/world allocation.
- Clear water state and visual resources on room/map switch, failed load, disconnect and scene disposal.
- Keep water absent from legacy official maps unless explicitly authored; do not retrofit their content automatically.
- Add integration coverage proving an imported custom map can enter water and that a fresh map/session without water retains its old movement path.
- Keep the server authoritative for swimming state and accepted movement. Client visuals interpolate replicated state smoothly.

## Performance constraints

- No per-frame allocations in water sampling or the render update loop.
- Bound polygon vertex count, water-body count and triangulated vertex count.
- Avoid per-ripple physics bodies. First-milestone ripples are shader/render effects only.
- Avoid full-resolution scene reflection rendering per water body by default.
- Dispose geometries, materials and any textures/render targets on map changes.
- Profile representative maps with multiple water bodies. Target the project's existing 60 FPS expectation on the owner's M1 MacBook, but report measured evidence rather than claiming the target from code inspection.

## Test plan

### Shared contract tests
- Valid/invalid polygon validation, including self-intersection, degeneracy and bounds.
- Stable point-in-polygon edge behaviour.
- Deterministic water-body lookup and tie-breaking.
- Deterministic wave sampling for the same settings/time/position.
- Depth sampling against flat terrain and authored heightfields.
- Legacy map migration/defaulting with no water.

### Editor tests
- Water body create/select/edit/delete.
- Undo/redo and dirty-state behaviour.
- Save/open/export/import round-trip.
- Invalid polygon and settings rejection.
- Terrain remains unchanged when water is authored.

### Runtime/rendering tests
- Polygon triangulation stays within polygon bounds.
- Water mesh uses the authored elevation and terrain depth samples.
- Resource disposal on map switch.
- Runtime conversion and server validation preserve the exact validated water definition.
- Official map path and imported custom map path remain compatible.

### Gameplay/network tests
- Shallow-water movement transition.
- Entering deep water enables swimming.
- Buoyancy is bounded and deterministic.
- Swim movement and dive/surface controls obey server limits.
- Leaving water restores ordinary movement.
- Malformed client movement cannot bypass server pose validation.
- Two-client integration verifies consistent water-state transitions and replicated movement.
- Maps without water behave exactly as before.

Run focused Vitest suites first, then `npm test`, `npm run check` and `npm run build` where the local environment permits. Record exact commands/results in `IMPLEMENTATION.md`. Browser and two-client gameplay remain owner playtests unless explicitly approved.

## Delivery sequence

1. **Contract and tests:** add shared water types, validation, polygon helpers, deterministic surface sampling and tests.
2. **Map persistence:** wire optional water data through editor document parsing, runtime conversion, server validation and session identity; cover legacy maps.
3. **Editor authoring:** polygon drawing, selection/inspector, history and save/open/export/import.
4. **Shared renderer:** triangulated polygon surface, animated layered swells/ripples, Fresnel/reflection, depth tint and shoreline foam; use in editor and runtime.
5. **Gameplay foundation:** server-side water lookup/state, bounded buoyancy, swim movement and dive/surface controls; client prediction/interpolation only where consistent with authority.
6. **Integration and verification:** official/custom compatibility, map switching, lifecycle cleanup, focused/full tests, build and owner playtests.
7. **Document evidence:** update this plan's checkboxes only when implemented, update the relevant system documentation and add an evidence-based entry to `IMPLEMENTATION.md`.

## Acceptance criteria

The first playable milestone is complete only when all of the following are true:

- A user can create a polygonal lake/pond in Map Editor, set its level and wave settings, save it, reopen it and export/import it.
- The polygon remains bounded to its authored shape and meets terrain without obvious gaps.
- Water continuously displays broad swells and smaller ripples, depth-based colour and shoreline foam.
- Editor preview and deployed custom-map runtime use the same validated water data and shared rendering implementation.
- A server-backed player can enter deep water, float, swim, dive and leave water with predictable transitions.
- Server and client agree on water membership and authoritative movement; two-client parity is verified.
- Official maps and custom maps without water retain existing behaviour.
- Automated tests, type-check and production build pass; owner browser and two-client playtests are recorded separately.
- Performance is measured on representative scenes; no unsupported 60 FPS claim is made.

## Explicitly deferred

- Full ocean/sea simulation and breaking waves.
- Rivers with directional current and flow simulation.
- Boats, vehicles and buoyant physics props.
- Bullet, grenade, explosion and rain interaction effects.
- Foam spray particles and advanced shoreline wave run-up.
- Underwater post-processing, caustics, particles, sound muffling, bubbles and breathing/drowning.
- Runtime or multiplayer editing of water.
- Procedural generation of rivers, lakes and coastlines (the water data contract should make this possible later).


## Implementation progress

Updated 2026-12-19.

### Implemented in the first code slice

- Added `shared/mapWater.ts`: engine-neutral water-body types, bounded validation, polygon self-intersection checks, deterministic point containment/lookup, deterministic low-frequency wave-height sampling, and terrain-relative depth sampling.
- Added focused shared tests for validation, normalized wave directions, polygon containment, deterministic lookup/wave sampling and terrain depth.
- Added optional `waterBodies` to the Map Editor custom-map data contract. Existing maps without water remain unchanged; parser validates and preserves authored water data.
- Added optional water data to the runtime map contract and runtime validation.
- Custom-map conversion now carries water definitions into the runtime map.
- Added parser and conversion round-trip tests.
- Added a reusable Three.js polygon water surface with layered animated vertex swells, subtle moving normal variation, Fresnel response and specular highlights.
- Updated the shader to consume the validated, authored wave directions, amplitudes, wavelengths and speeds instead of using unrelated hard-coded wave parameters. Missing wave slots are explicitly zeroed, so visual surface displacement now follows the same wave profile used by shared gameplay sampling.
- Runtime custom-map scene now creates and disposes water surface meshes.
- Added runtime renderer/cleanup coverage, including assertions that authored wave settings reach the shader uniforms.

### Implemented in the next editor slice

- Added a Water panel to Map Editor with click-to-place polygon vertices, live outline preview, finish/cancel controls, water-body selection, surface elevation editing, calm/moderate/rough wave presets and delete.
- Water creation uses the shared polygon validator and the same runtime water surface renderer for its editor preview.
- Water body data is included in map save/export snapshots and Map Editor undo/redo history. Loading a map restores its water preview; removing the editor disposes water and draft-preview resources.

### Playable water implementation — 2026-12-19

Use **Water → Draw Water** and place three or more points. **Undo Point** removes the last point and **Escape** cancels the draft. Finish, then select the body by name or Alt-click its footprint. The initial level is 0.15 m above the first terrain sample. For a swim test on flat ground at Y = 0, set the surface to **3 m**. For a natural bank, lower the terrain inside the polygon and keep the perimeter above the waterline.

- Edit the body name, lake or pond designation, elevation, palette, wave preset, wind angle, primary swell amplitude and angular speed. The three presets use a main swell and two shorter waves. Move X/Z and rotation are relative to the current polygon. Apply moves the selection. Duplicate creates a new ID and offsets by one width plus a metre when both offsets are zero. Vertex X/Z changes are validated before they enter history.
- The editor and deployed map triangulate each polygon with shared midpoint subdivision up to 8,192 triangles per body. Vertex bed heights sample the terrain or zero on flat ground. The shader discards depth up to 3 mm and fades over the next 37 mm. It mixes shallow and deep colours, moving shoreline foam, a sky gradient, Fresnel glints and fine ripples. Translucent surfaces depth-test against terrain without writing depth. Local movement and up to four remote swimmers create cosmetic wakes. Overlapping polygons use the first containing body for gameplay. Avoid overlaps because both surfaces still render.
- Feet are the movement reference. Water shallower than 1.35 m at mean level slows walking. At greater depths the body must also be submerged by more than 0.55 m to swim. WASD swims, Space rises, Ctrl dives and releasing both returns to a floating draft of 1.23 m. The client tints the view when the camera is submerged. There is no oxygen timer.
- The room advances water time, validates movement speed, integrates vertical velocity and sweeps the existing soldier collider. A swimming client reports vertical intent. The server ignores claimed swim elevation and velocity, expires old input after 350 ms, and replicates accepted positions, swimming state and simulation time. Prediction uses the shared water queries and eases toward the replicated height. Bots use buoyancy on the same maps. Both server-catalogued and imported editor maps use the same path.
- [x] Reload the browser and restart the game server together after updating the replicated schema. Verify entry at a sloped bank, diving under a low obstruction, observer movement and wakes, leaving the water, respawn, then switching to a dry map.

### Remaining acceptance checks

- [x] Browser appearance and editor authoring/save/reload/import verified by owner.
- [x] Interactive two-device water play verified by owner.
- [ ] Measure sustained frame rate on the target M1 MacBook.
- [ ] Review remaining visual edge cases: large/complex polygon geometry budget and any shoreline/triangulation artefacts.

Breaking seas, currents, buoyant vehicles, rain, underwater audio, drowning and procedural rivers remain later features.

### Weapon splashes

The server checks each firearm sweep and launcher movement segment for first downward entry and broadcasts a cosmetic splash immediately. Launcher detonation independently triggers the blast effect. Server-reported damage scales the crown, spray and foam. Standard, launcher and barrel explosions project onto water below or above their centre and weaken with vertical distance. Both map sources use the same runtime water and terrain samples.

The editable source is `art/effects/impact.blend`. The client batches the three exported meshes. A future menu can set `SurfaceImpacts.level` to low, medium (default) or high for 8, 16 or 24 simultaneous bursts. Check rapid fire and explosions near banks on the M1 against the 60 FPS target. Rings approximate the surface with a flat plane and may clip through waves.
