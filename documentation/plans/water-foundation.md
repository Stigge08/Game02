# Water Foundation — First Playable Milestone

## Status and scope

This document is the implementation plan and acceptance contract for the first playable Game02 water milestone. It is intentionally limited to a reusable water foundation: editable water bodies, terrain-aware shorelines, animated surface rendering, basic reflections/depth colouring, and basic water entry/floating/swimming with multiplayer-consistent state.

This is not a claim that the milestone is implemented. Code changes must follow the repository's PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT workflow and be recorded in `IMPLEMENTATION.md` only after evidence exists.

**Target branch:** `feature/water-foundation` (created from `main`). Do not commit directly to `main`.

## Product outcome

A map author can create a lake or river-shaped water body in the Map Editor, set its surface elevation and basic appearance/motion, save/export/reopen it, and deploy the same map. In runtime, the water is visibly animated, follows the authored footprint, meets the existing heightmap terrain without obvious gaps, and supports a basic playable swim/floating state. Official maps without authored water must remain unchanged; imported custom maps with water and without water must both remain supported.

## First-milestone scope

### Included

1. A versioned, validated water-body data contract in the Map Editor map format.
2. Polygonal water footprints, stable IDs, surface elevation, water preset/type, and bounded wave parameters.
3. Map Editor authoring: create/draw polygon, select, edit, move/reshape vertices, duplicate if supported by existing editor patterns, delete, undo/redo, dirty-state tracking, save/open/export/import.
4. Terrain-aware water rendering using the existing v7 heightfield where present; preserve legacy flat maps.
5. Animated surface using a custom Three.js shader with layered low-amplitude swell and ripples, time-based wave motion, directional wind, depth tinting and Fresnel-style reflection response.
6. Lightweight environment/sky reflection approximation appropriate to current renderer; no expensive per-frame full-scene reflection pass in this milestone.
7. Basic runtime water state detection, entry/exit transitions, surface floating and slow swimming movement.
8. Shared deterministic water sampling rules usable by client and server. Server validates water state and movement constraints; clients may smooth visual presentation but cannot authoritatively invent water state.
9. Official/custom map compatibility and map/session lifecycle cleanup.
10. Focused automated tests and documentation.

### Explicitly deferred

- Full swimming animation set, hand/arm first-person swimming animation and advanced camera bob.
- Diving, breath/drowning systems, underwater caustics, volumetric light shafts, bubbles and detailed underwater audio.
- Physical breaking waves, shore wash simulation and dynamic foam particles.
- Bullet, grenade, explosion, rain and vehicle interactions.
- Floating physics for arbitrary props.
- Advanced planar/cubemap reflections and screen-space refraction.
- Procedural rivers/lakes and automatic water placement during map generation. The data model must be suitable for later seeded generation, but the generator is not changed in this milestone.

## Design and data contract

Use the existing map-file versioning/migration conventions. Prefer an optional top-level `waterBodies` collection so old maps remain valid and maps without water incur no runtime setup. Each body should contain:

- `id`: stable unique identifier.
- `name`: editable author-facing label.
- `type`: initially `lake`, `river`, or `pond`.
- `boundary`: ordered polygon vertices in map world X/Z coordinates.
- `surfaceHeight`: world-space Y elevation.
- `depth` or a clearly defined depth mode where needed; do not infer arbitrary bottom geometry from water itself.
- `wave`: bounded amplitude, wavelength, speed and direction values, with safe defaults.
- `current`: optional normalized X/Z direction and bounded strength; first milestone may use it only for river swimming drift.
- `appearance`: restrained preset/material controls such as tint, opacity and roughness only where the current renderer can support them.

Exact field names and units must be reconciled with current map schema before implementation. Do not duplicate terrain elevation or invent a second coordinate convention. Reject non-finite values, self-intersecting/degenerate polygons, duplicate IDs, invalid winding if winding is required, out-of-bounds vertices, unreasonable vertex counts and unsupported parameter ranges. Establish deterministic point-in-polygon and nearest-surface sampling in an engine-neutral shared module.

A water surface is a horizontal body at its authored base elevation for this milestone. Wave displacement is a bounded visual/gameplay surface offset sampled from the same deterministic function. Do not attempt arbitrary 3D river channels or fluid volume simulation.

## Terrain and shoreline behaviour

- Reuse the current v7 terrain footprint and shared height sampler.
- The water polygon defines where the surface exists; terrain remains intact beneath it.
- Derive shallow/deep visual tint and shoreline fade from the difference between water surface height and sampled terrain elevation, clamped to authored/configured maximum depth.
- Where terrain is absent, use the existing flat-world ground convention.
- Do not create per-vertex or per-cell Rapier colliders for water.
- Define water entry depth and exit hysteresis to prevent rapid state flicker at shore edges.
- Where terrain rises above the water surface, fade/cull the water against the shoreline rather than rendering water through hills.
- Document and test behaviour for polygons partly outside terrain footprint; the preferred rule is reject or clip at authoring/validation time, never silently create unsupported water outside playable bounds.

## Rendering requirements

Implement a dedicated rendering adapter/material, not a generic animated texture plane:

- Use a tessellated polygon mesh with robust triangulation and normals.
- Vertex shader applies a small sum of directional wave functions (Gerstner-style or equivalent); fragment shader combines moving normal detail for small ripples.
- Use elapsed render time only for visual animation. Keep wave parameters and phase origin stable per water-body ID/seed; no random per-frame changes.
- Use Fresnel response and an environment/sky reflection approximation. Keep reflections stable and avoid rendering the entire scene to a reflection target every frame.
- Blend shallow/deep colour from terrain-relative depth and use opacity/refraction conservatively to avoid sorting artefacts.
- Include a debug/low-quality fallback material if shader compilation or optional reflection resources fail.
- Dispose geometry, material and any render resources on map switch/session teardown.

## Gameplay and multiplayer requirements

The current architecture uses client-simulated human movement with server validation; do not describe it as fully server-simulated movement. Keep the existing authority model and add only the smallest required water-state contract.

- Put water polygon queries, base surface sampling, wave sampling and entry/exit thresholds in `shared/` with no Three.js, Rapier, DOM or Colyseus imports.
- The client uses shared queries to determine local presentation and movement mode.
- Extend the existing pose/protocol/state contract only if necessary. Prefer a compact validated swimming flag/state over streaming raw wave samples or per-frame water transforms.
- The server independently checks whether a submitted swimming state is plausible at the accepted X/Z position and Y/depth, and clamps/rejects impossible movement/state transitions using existing pose-validation conventions.
- Do not trust a client-supplied water-body ID, surface height, current force or final velocity without server-side recomputation.
- Basic floating should use bounded vertical support/velocity logic consistent with the existing controller and Rapier declarations. Do not add a separate free-floating rigidbody for the player.
- Basic swimming uses reduced horizontal acceleration/speed and bounded vertical movement at/near the surface. Full dive controls are deferred.
- Rivers may apply a small, bounded downstream drift. Lakes and ponds do not create net horizontal drift merely because waves are visible.
- On exit, restore normal movement cleanly without a velocity spike. On map/session switch, clear water state and presentation resources.

## Map Editor UX

Add a contextual Water tool/panel following existing Map Editor patterns:

- Create water body, then click to add polygon vertices; close/finish explicitly.
- Show selected boundary and vertices with clear handles.
- Edit name, type, surface height, wave intensity/direction/speed and optional river current.
- Provide lake/river/pond presets as defaults, not locked behaviour.
- Validate and show useful errors for invalid polygons, out-of-bounds areas and invalid elevation.
- Water is selectable in hierarchy/viewport and can be moved/reshaped/deleted.
- All edits participate in undo/redo and dirty-state confirmation.
- Show water in editor preview using the same runtime material where feasible; a simplified editor preview is acceptable only if it represents the same footprint and elevation.
- Existing maps and editor workflows without water remain visually and functionally unchanged.

## Implementation sequence

1. **Review current source:** inspect map schema/migrations, editor entity model and tools, terrain sampling/rendering, runtime map conversion/loading, client movement controller, server pose validation/protocol, scene cleanup and focused tests. Confirm actual branch/source state before editing.
2. **Shared contract:** add water data types, validation, polygon geometry/query helpers and deterministic surface sampling; add focused unit tests.
3. **Map persistence:** add optional water bodies with migration/backward compatibility; test old versions, save/open, undo/redo and export/import.
4. **Editor authoring:** polygon drawing, selection, editing, validation, undo/redo and water preview; add editor interaction tests.
5. **Runtime rendering:** triangulated mesh, wave shader, depth/shoreline blend, Fresnel/sky response and lifecycle cleanup; add geometry/material tests and shader compilation coverage where available.
6. **Gameplay state:** add water entry/exit detection, basic float/swim movement and bounded river drift; use shared sampling on client and server validation on accepted poses.
7. **Map-source parity:** test at least one official map without water and one imported custom map with water, plus a custom map without water. Verify map switching/session teardown and legacy ground fallback.
8. **Verification and owner playtest:** run focused tests, `npm test`, `npm run check`, and `npm run build` as appropriate. Record exact outcomes. Owner performs browser and two-client playtests unless explicit approval is given for an agent to run them.

## Acceptance criteria

### Authoring and persistence
- [ ] Create a lake polygon and river polygon in the editor.
- [ ] Select, move, reshape and delete water bodies.
- [ ] Edit surface height and wave settings.
- [ ] Undo/redo all water edits correctly.
- [ ] Save, close, reopen, export and re-import water maps without data loss.
- [ ] Old map versions and maps without water still load unchanged.
- [ ] Invalid/self-intersecting/out-of-bounds polygons are rejected with actionable feedback.

### Visuals
- [ ] Surface has continuous layered swell and small ripples, not merely a scrolling texture.
- [ ] Wave direction/speed/intensity settings visibly affect the surface.
- [ ] Shallow/deep colour changes follow underlying terrain.
- [ ] Water terminates naturally where terrain rises above the water level.
- [ ] Reflection response changes with view angle and lighting.
- [ ] No major z-fighting, holes, triangulation artefacts or visible gaps at ordinary shoreline views.
- [ ] Resources are released when maps are switched.

### Gameplay and multiplayer
- [ ] Player enters water gradually and does not flicker between swimming and walking at the boundary.
- [ ] Basic surface floating and slow swimming work.
- [ ] River current creates bounded drift; lake waves do not push the player across the map.
- [ ] Exiting water restores normal movement without a launch/velocity spike.
- [ ] Server rejects implausible swimming state/position combinations.
- [ ] Two clients agree on whether a player is swimming and see consistent surface-relative movement.
- [ ] Map switching clears old water state.

### Compatibility and performance
- [ ] Official maps without water are unchanged.
- [ ] Imported custom maps with and without water work.
- [ ] Training Range, Checkpoint and Base Destruction admission/runtime paths remain compatible.
- [ ] No water colliders interfere with terrain or legacy ground collision.
- [ ] Profile on the owner's M1 Mac at representative map sizes; target 60 FPS remains a measured goal, not an assumed guarantee.

## Risks and open technical decisions

- **Polygon triangulation:** concave boundaries require robust triangulation; self-intersections must be rejected.
- **Terrain depth:** the existing heightfield sampler may need an efficient grid/depth lookup; avoid per-fragment expensive terrain queries.
- **Wave/server consistency:** deterministic sampling must use a shared fixed parameter model and stable phase origin. Visual high-frequency ripples should not affect movement.
- **Current movement:** existing client-simulated movement is only server-validated. Keep authority language accurate and make server checks robust without expanding scope into a full server-authoritative character controller.
- **Transparency/reflections:** Three.js transparent sorting and reflection techniques can become costly; prefer stable opaque/mostly opaque water with shader-driven depth tint and conservative transparency.
- **Rapier:** verify installed declarations and official documentation before any physics/controller changes.
- **Performance:** measure shader cost and mesh density; avoid per-frame CPU vertex updates and per-water-body full-scene reflection passes.

## Later milestones

1. Full swimming locomotion, animations, dive/surface controls and camera response.
2. Underwater rendering, audio, particles, bubbles, caustics and breathing.
3. Foam, breaking-wave effects, rain, bullet/grenade/explosion disturbances and floating props.
4. Advanced reflection/refraction quality tiers.
5. Procedural water generation integrated with seeded terrain/map generation (lakes, rivers, coastlines, bridges and crossings).
