## Natural vegetation 1A–1E

- [Terrain vegetation](documentation/plans/procedural-map-generation-implementation.md#natural-forests-and-vegetation) now uses Blender ground plants, seeded biome patches, woodland edges and shared shader wind. Terrain detail adjusts grass density and range.
- Blender export and 30 focused tests passed, including real GLB loading, official and custom terrain batches, bank placement and stationary wind updates. Stage 1F browser and M1 review remains pending.

## On-demand soldier physics

- Living Blender soldiers use pose-based hit regions and directional reactions. Knockdown and death allocate 15 Rapier bodies per soldier. Recovery releases them. The procedural fallback retains powered bodies.
- Shared proxy geometry, constant track filtering and reduced off-camera sampling limit client work. Server damage and gameplay collision are unchanged.
- 97 focused tests passed across six suites, including animated limb hits, off-camera sampling, recovery and single death impulses. Type checks and production build passed. The owner’s ground benchmark recorded 48.5 FPS at 30 bots and 30 buildings and 22.8 FPS at 50 of each. See the [deferred polish and performance TODOs](documentation/systems/character-animation-ragdolls.md#follow-up-todos).

## Third-person player cadence

- Reduced sustained forward sprint cadence from 3.25 to 2.4 cycles per second for human players. The expanded set of 62 focused tests and production build passed. Sprint feel still needs browser review.

- Slowed sustained forward, backward and sideways footwork for local and replicated human players. Preserved short taps and bot timing. Gameplay speed is unchanged.
- All 61 focused tests passed, including first-step comparisons and foot lift counts in all four directions. Client and server type checks and production build passed. Browser review of player cadence remains pending.

## Team and class variants

- Added [five Blender equipment kits](documentation/systems/character-animation-ragdolls.md#team-and-class-equipment), red and blue uniform tints, and Class and Team controls in the field soldier inspector. Backpack meshes belong only to Medic and Support. Faces and gameplay tuning are unchanged.
- Reviewed the Blender rear views. All 57 focused tests passed, including assembly across three detail levels. Browser, multiplayer and performance verification remain pending for this step.

## Walking motion

- Rebuilt the Blender walk and its directional transitions with heel roll, toe-off, delayed arm swing and weight transfer. Adjusted the gameplay gait thresholds and armed shoulder movement. Movement speeds are unchanged.
- Checked exported boot positions across the stride. All 56 focused tests passed across the preview, gameplay, remote player and foot planting suites.

## Bot stride and ground contact

- Fixed repeated stride restarts when interpolated bot speeds crossed the walk/run threshold. The field soldier now shares a distance-driven phase across gaits and anchors each boot during stance.
- In headed Chromium on a temporary Checkpoint server, both feet lifted on all three bots. The browser check used simulated pointer lock and a side camera. All 52 focused runtime, remote player and foot planting tests passed. No benchmark or multiplayer playtest.

## Field soldier physics handoff and rendering

- Added skeletal pose transfer, physics-driven skinning and recovery blending. Added two Blender distance meshes, shared geometry and gear materials, weapon batching, distance-based sampling and a Soldier detail selector.
- Verified the three exports have matching bone order and compatible merged geometry. Added handoff coverage for the deferred test pass. Browser review, multiplayer checks and measured M1 performance remain pending.

## Field soldier gameplay integration

- Connected the [field soldier runtime](documentation/systems/character-animation-ragdolls.md#field-soldier-gameplay-presentation) to living actors. Added layered playback, velocity-based cadence, terrain adjustment, held weapons and ladder facing. The server replicates climbing and reload presentation state. Restart the server and client together for the updated schema.
- Client and server type checks and production build passed. Added runtime and remote pose coverage for the later verification pass. Tests, browser review, multiplayer checks and benchmarking remain deferred. Downed and dead actors use the prior presentation pending the physics handoff.

## Field soldier combat and ladder preview

- Extended the Blender source, animated GLB and Character Rig inspector with Raise, Aim, Fire, Reload, SwitchWeapon, Melee, ClimbUp and ClimbDown. Weapon props and gameplay integration remain pending.
- Reviewed Blender renders. All 17 focused tests passed, including action joins, wrist movement and ladder contact. No browser, multiplayer or benchmark run.

## Field soldier locomotion preview

- Added 18 [Blender actions](documentation/systems/character-animation-ragdolls.md#field-soldier-locomotion) and independent toon-shaded playback in Character Rig → Focus. Gameplay soldiers remain unchanged.
- Inspected Blender pose renders. All 15 focused soldier and showcase tests passed, including exported animation joins, foot placement, looping and replay. TypeScript checks and production build passed. Browser playback, multiplayer and performance remain unverified.

## Field soldier reference and skeleton

- Deferred [carried equipment and hand interactions](documentation/systems/character-animation-ragdolls.md#carried-equipment-and-hand-interactions-future-feature) until after locomotion and combat animation.

- Added the original [field soldier](documentation/production/assets-and-licenses.md#field-soldier-reference), its Blender builder, a rigged GLB and four review renders. The existing soldier remains active. Weapon fit, gameplay integration, physics handoff and LODs are future steps.
- Reopened the editable scene in bind pose and checked the exported model with Three.js. Fourteen focused tests passed across the soldier, protection and ragdoll suites. TypeScript checks and production build passed. No gameplay, multiplayer or performance run.

## Shorter routine benchmark

- The default local and PR ground benchmark schedules 75 seconds of measurement across four stages. The six-stage progressive and diagnostic modes remain available on demand.
- Ten benchmark helper tests, TypeScript checks, production build and local workflow configuration checks passed. No timed benchmark or hosted job was run.

## Ground-level benchmark default

- Local and automatic PR benchmarks default to the ground camera. Manual dispatch offers ground or orbit with optional diagnostics. Report uploads cover both directory layouts. Trigger and owner approval rules are unchanged.
- Seven benchmark helper tests, TypeScript, production build and local workflow configuration checks passed. No browser benchmark or hosted job was run.

## Building visibility, server queries and benchmark routes

- Added 40 m structural render cells and distance-based fitting visibility, including zoom and restoration after damage. Official and imported runtime maps share the renderer. The [Map Editor atmosphere selector](documentation/plans/fullscreen-map-editor.md#atmosphere) stores a validated preset. Default daylight fog spans 60–165 m.
- Empty sentry and artillery collections skip unnecessary queries. Firearms reuse player bounds, and slab tests avoid axis allocations. The benchmark now reads the scoreboard on demand, reports long frames and heap changes, and offers a separate [ground camera](documentation/plans/performance-benchmark.md#ground-camera) report.
- Routine verification passed with 102 GameRoom tests on an isolated rerun, 177 other focused tests, TypeScript checks and production build. One sentry targeting test failed once before passing on reruns. No full suite, visual playtest, two-client run or benchmark in this pass. Frame-rate impact and any connection between long frames and garbage collection remain unverified.

## Runtime building and soldier optimization

- Added indexed projectile and visibility queries, shared [adaptive building regions](documentation/systems/physics-destruction.md), localized support traversal and sleeping-first debris eviction. The existing component library, brick IDs, damage rules and server authority are retained.
- Added [remote soldier instancing, distance-based pose updates and sleep handling](documentation/systems/character-animation-ragdolls.md#runtime-performance).
- Routine verification passed with 102 GameRoom tests and 161 additional focused tests, including official and custom sessions, rotated collision openings, reset, repair queries, rig transitions and instance compaction. TypeScript and the production build passed. Full suite, two-client gameplay and visual review remain outstanding.

## Building and actor performance diagnostics

- Added [opt-in comparison stages and phase timings](documentation/plans/performance-benchmark.md#diagnostic-comparisons) to the isolated benchmark. Default CI workload and gameplay rules are unchanged.
- The approved Apple M1 Chromium run completed official smoke and 15 custom stages with 30-second targets. Without scripted damage, 5 bots / 50 buildings gave 16.5 FPS and 2.1 server Hz, while 50 bots / 5 buildings gave 20.6 FPS and 18.9 Hz.
- At 50/50 without scripted damage, visibility averaged 672 ms and firearm projectiles 627 ms of a 1,413 ms mean server tick. Omitting all client rigs raised 9.9 FPS to 16.8 and cut mean draw calls from 4,363 to 213. This includes living soldiers. Each peak scripted blast destroyed one brick. Large collapses remain unmeasured. Peak stages recorded only 21–28 ticks each and overran the timer under load.
- Routine checks passed (31 focused tests, TypeScript and production build). No full suite or two-client test in this pass.

## Organic map generation and tree colour correction

- New non-classic generator layouts use [organic geography](documentation/plans/procedural-map-generation-implementation.md#organic-geography) for terrain-aware routes, valleys, variable crossings, archipelagos and dry lots. The access check includes far-bank supplies and bridge decks. The existing water surfaces remain level.
- The Blender foliage export now uses authored bark and canopy colours in the primary vertex channel. Both tree meshes passed GLB colour checks.
- Routine verification passed with 118 focused tests in 11 files including a 60-seed sweep, official and custom map conversion, TypeScript checks and production build. Visual and gameplay checks remain pending. No new benchmark was run.

## Terrain editing, forests and detail presets

- The material browser adds five PBR thumbnails, whole-map family shades, opacity, sampling, circular and full repainting, and saved manual weight protection. See [terrain editing and vegetation](documentation/plans/procedural-map-generation-implementation.md#editing-materials-and-vegetation).
- The Blender foliage source includes pine and broadleaf trees. Biome groves share deterministic render-only placement. Performance, Balanced and High presets adjust decoration distance and shadow casting.
- 116 focused tests, all 1,101 branch tests across 138 files, TypeScript checks and the production build passed. A server-backed Chromium editor smoke generated Alpine terrain, changed the grass shade, painted and sampled snow, repainted a circle and the full terrain, then verified Alpine undo and Jungle redo. All five thumbnails loaded.
- The [terrain benchmark](documentation/plans/performance-benchmark.md#terrain-and-second-client-checks) ran on Apple M1 Metal at 1280 × 720, Balanced, with five bots and controlled destruction. The official map averaged 60.0 FPS with a 48.4 FPS 1% low over five seconds. The flat jungle custom fixture averaged 60.0 FPS with a 52.5 FPS 1% low over 30 seconds. Both maps passed the post-sample two-client join check. These averages allow frame dips. Large forested mountains, higher resolutions and sustained multiplayer load still need evaluation.

## Biome terrain painting

- The generator now offers eight biomes, seeded random selection and advanced paint controls. The editor and runtime render 44 colour variants from the same five PBR sets. See [biome painting](documentation/plans/procedural-map-generation-implementation.md#biome-painting).
- Routine verification passed with 103 focused tests across seven files, client and server type checks, production build and offline PNG checks on 15 textures. See the later editor and benchmark checks above.

## Generated map terrain and regeneration

- The generator grades rotated building footprints, paints terrain and checks foundations and access. Generate and Regenerate participate in editor undo and redo. See the [generator plan](documentation/plans/procedural-map-generation-implementation.md).
- 71 focused tests passed across generator, editor, map data and official loading. The production build and both TypeScript checks passed. See the later editor and benchmark checks above.

## Authoritative scoreboard and team contributions

- The server now records combat, actual teammate support, Checkpoint contribution and enemy structural damage, and calculates contribution points with one policy. Completed rounds replicate a frozen scoreboard. See the [scoreboard attribution rules](documentation/systems/match-scoreboard.md).
- Automated verification passed: 1,067 tests in the full suite, 32 focused tests, five targeted room tests, TypeScript checks and the production build.
- Training Range now shows the countdown for downed actors. The follow-up passed 14 focused model and lifecycle tests, three room tests including imported Training Range, and the production build.
- A hostile down now awards a kill immediately. A completed revive deducts 25% of that kill's point award and keeps the kill. Seven focused scoring and scoreboard tests, three Training Range room tests, and the production build passed.
- The Training Range roster groups by Blue, Red and Unassigned from replicated team assignments on both map paths. Its summary displays separate human and bot counts. Six scoreboard model tests and the production build passed.
- The Deploy scoreboard now lets standing Training Range hosts and guests switch teams in place. Seven scoreboard tests, four focused room tests and the production build passed.
- Replicated team changes recolor existing soldier rigs, the local third-person model and the Training Range mirror. Eighteen focused rig tests, the official/imported network test and the production build passed.
- Owner acceptance remains for two clients, reconnect, mobile layout and official/imported map switching.

## Player combat tuning

- Centralized firearm, launcher, carried explosive, ballistics and armor settings in `shared/playerCombatTuning.ts` with existing balance values. The repository owner approves changes to weapon tuning.
- Type checks and 15 focused weapon, explosive, class and loadout tests passed.

## Automatic field building placement

- Generate Map includes all five Blender field buildings in every mode, with mirrored pairs on balanced layouts. The existing editor export and server validation paths use the same authored structure profiles for official and imported maps.
- 39 focused tests passed across generation, official loading, runtime options and scene construction. The production build and type checks passed. A separate sweep generated 648 small, mountainous maps across game modes, street layouts, team layouts and water options with all five prefabs placed in each case.
- Owner playtest remaining: check building entrances and foundations, then deploy a generated map and measure frame rate with all five buildings present.

## Blender field buildings — 2026-12-19

- Added Signal HQ, Relay Outpost, Orchard Farmhouse, Garrison Barracks and Courtyard House for manual editor placement. Original Blender sources, packed texture images, GLBs, structural profiles and reusable authoring scripts are included. Repeated details use per-building instancing with damage visibility. Ladder supports use the authored rails and exported landing anchors.
- Rendered the five scenes and checked all 519 exported component positions against the GLBs. Tests cover imported and official map conversion, pane bricks, stair endpoints, ladder supports and damage visibility. Browser navigation, live destruction, networking and M1 frame rate still need playtesting.

## River crossings — 2026-12-19

- Added an optional seeded river, two Blender-authored Field Bridges, a centre ford and a supply road. The bridge exports 18 structural components and 18 attached details. Existing non-river maps exclude bridges from random building lots.
- Focused CI on d8bc621 passed 159 tests and 7 selected server tests, type-checking and build. Coverage includes editor JSON conversion, official folder loading, deck collision sampling and water contact. A local sweep checked 1,500 mountainous layouts for placement and road clearance using exported building dimensions. It excluded rendering and network sessions.
- Playtest walking, swimming, bot routes, destruction and frame rate on the target hardware. Water currents remain outside this implementation.

## Settlement layouts and road paint — 2026-12-19

- Added Auto, Village, Urban, Military compound and Classic Grid to Generate Map. Saved recipes retain the choice. Terrain weights carry roads through normal map export and Deploy conversion. Existing building and barrel assets now form style-specific lots and cover groups.
- Focused CI on 4378984 passed 155 tests plus 7 selected server tests, type-checking and the production build. A separate local sweep exercised site placement, mountainous relief, paired islands and street validation across 1,500 cases using exported building dimensions. The sweep excluded runtime eligibility and rendering. Visual checks, bot movement and M1 frame rate remain pending.

## Generator seed selection and barrel placement — 2026-12-19

- Generate Map offers a new seed on open and retains the previous seed for replay. Editor barrel clones align their lowest point with the saved base coordinate, matching runtime physics. Existing saved coordinates are unchanged. Visual playtesting remains pending.

## Generated gameplay layouts — 2026-12-19

- Added reserved approaches, conservative structure footprints, spawn screens, mirrored street-facing lots, cover groups, paired supplies and final terrain and Deploy checks. Corrected reflected component angles for mirrored structures. A local isolated layout sweep covered 300 seeds using exported component dimensions with stubbed runtime eligibility. In-game combat balance and rendering remain unverified.

## Island generation — 2026-12-19

- Added single and paired island layouts with editable coasts, one surrounding water body and a seeded channel crossing. Added generator coverage for dry placements, submerged perimeter, separation, save/open and runtime conversion. In-game shoreline and swimming checks remain pending.

## Seeded relief — 2026-12-19

- Added rolling, hilly and mountainous terrain with optional lakes, protected gameplay pads and a terrain-relative server pose ceiling. Generated editor exports retain their seed and settings. Added round-trip, route, pad and depth checks. Interactive collision and performance checks remain pending.

## Generated lakes — 2026-12-19

- Added optional seeded lake terrain in Generate Map. Coverage checks nine mode/size combinations for reproducibility, dry object origins, dry banks, swimming depth and conversion after save/open. Browser playtesting remains pending.

## Playable lakes and ponds — 2026-12-19

- See the [water milestone and playtest steps](documentation/plans/water-system-first-milestone.md). Map Editor water supports polygon and vertex edits, labels, transforms, palettes and directional waves. The shared renderer adds depth tint, bounded swell subdivision, foam and wakes. Room ticks own buoyancy and swim height, with client prediction, dive/rise controls and a replicated clock.
- [CI on 648ad34](https://github.com/Stigge08/Game02/actions/runs/50466305586) ran 148 focused tests, including Colyseus observer replication and forged swim Y rejection. [CI on 9d6cd69](https://github.com/Stigge08/Game02/actions/runs/50466529680) ran `npm test -- --maxWorkers=2` with 1,041 passing tests and `npm run build` including both TypeScript projects. These runs precede the remote wake, canonical direction and extra editor history checks.
- Standalone Mesa GLES 3.2 compiled and linked the GLSL ES 3.00 water shader bodies with standard matrix/position declarations and without the Three.js output chunks. A local Node 24 CPU exercise ran 100,000 samples per case with 32 vertices per polygon, two waves and the last body selected. Mean sample, velocity and assertion times were 0.43, 0.77 and 2.87 microseconds for 1, 8 and 32 bodies respectively. This excludes GPU rendering, physics and networking.
- Browser visuals, owner two-device play and the 60 FPS M1 target remain unverified. Restart both client and server for the schema change.

## Temperate field-grass material prototype — 2026-12-18

- Replaced the previous grass-only noise profile with a distinct temperate field-grass composition: separated turf crowns, exposed thatch/soil, dry organic flecks, broad coverage variation and individually stamped blades with varied lengths, widths and colours.
- The grass height field now follows the clump and blade structure so its tangent normal map is derived from the same physical forms represented in albedo. The grass remains a seamless 8 m tile; the other four material generators, material IDs, tile sizes, runtime shader and map data are unchanged.
- Updated the manifest profile contract and authoring documentation. Blender generation, texture inspection and gameplay-distance review have not been run in this environment. Regenerate with `npm run terrain:materials`; inspect the grass swatch and in-game terrain before accepting or tuning the result.

## Terrain material readability pass — 2026-12-18

- Revised the deterministic Blender texture generator to make physical surface features read at normal gameplay distance: grass tufts and blades are larger and denser, dirt clods and rock fragments are larger, and the sand/snow profiles are explicitly versioned as v2 while retaining their procedural ripple and crystal fields.
- The change affects only generated texture maps and the editable Blender preview scene. It does not add terrain geometry, alter map data, change material IDs/tile sizes, or add runtime shader work.
- Updated the generated manifest's detail-profile metadata and its contract test. The PNGs and Blender file must be regenerated locally with `npm run terrain:materials` after pulling. Blender generation and in-game visual review have not been run here; the owner should inspect the five swatches and terrain in gameplay before we tune another pass.



## Map Editor terrain rendering parity fix — 2026-12-18

- The Map Editor created terrain with the standard material variant while runtime gameplay used the toon variant. The editor now uses the same shared toon terrain material as runtime, avoiding the editor-only standard-shader path and keeping terrain visible and visually consistent across editing and gameplay.
- Terrain data, mesh geometry, collision and saved map format are unchanged. Roughness blending remains available in the standard material variant but is not part of the shared editor/gameplay toon path.
- GitHub Actions verification pending for this change; owner should reopen the affected map in the Map Editor and confirm terrain visibility, sculpting, painting and save/reload.


## Shared terrain PBR texture integration — 2026-12-18

- Extended the shared editor/runtime terrain material loader to read albedo, tangent-space normal and roughness texture paths and world-space tile sizes from the Blender-generated manifest. Texture promises are cached by asset path; albedo is sRGB while normal and roughness are linear data.
- The shared shader now blends tangent-space normal maps per pixel using terrain splat weights and transforms the result through a derivative-built tangent frame aligned to the actual terrain surface. The standard editor material also blends roughness; the runtime toon material uses normal detail for lighting and intentionally has no PBR roughness response.
- Missing individual maps fall back independently: albedo retains palette colours, while missing normal/roughness maps leave the base shader response intact. Saved map data and terrain geometry are unchanged.
- Added manifest tile-size source-of-truth coverage and shader-injection regression assertions. Automated checks and browser shader compilation/performance verification remain pending; do not claim the 60 FPS target is verified until profiled on the owner's M1 MacBook.
## Shared terrain albedo texture integration — 2026-12-18

- The manifest contract test now imports `manifest.json` through Vite's `?raw` asset handling instead of `node:fs`. This keeps the browser/client TypeScript configuration unchanged and avoids pulling Node ambient types into the client compilation. The owner-reported full test suite passed (130 files, 1,020 tests), while `npm run check` exposed this test-only typing issue; type-check and production build must be rerun after the fix.


- Added a Vite-backed browser asset loader for the five generated albedo PNGs. Each texture is loaded lazily, cached once per browser session, configured for sRGB sampling and repeat tiling, and shared across terrain material instances.
- Updated the shared editor/runtime terrain shader to blend the real albedo maps per pixel using the existing splat weights. Sampling uses world-space XZ coordinates and the manifest's per-material tile size, so terrain texture scale is stable across terrain resolutions and map dimensions.
- Preserved the palette colours as a fallback while assets load or if a texture is unavailable. Existing map files and painted material weights are unchanged.
- Shared albedo textures are not disposed with individual map scenes; per-material splat textures and materials continue to be disposed through the existing lifecycle.
- This is albedo integration only. Normal-map and roughness-map blending plus actual M1 frame-time profiling remain outstanding. Automated checks and owner browser verification have not yet been run for this increment.

## Map Editor terrain shader UV declaration fix — 2026-12-18

- Fixed terrain shader compilation by removing the duplicate `attribute vec2 uv;` declaration from the custom vertex-shader injection. Three.js already declares the geometry UV attribute for this material configuration; the terrain shader now only adds its own varying and copies the existing UV into it.
- Strengthened the runtime terrain rendering test to include the pre-existing UV attribute declaration and assert that shader injection leaves exactly one declaration. This protects both the shared editor/runtime material adapter and the terrain visibility path.
- Automated verification is pending for this commit. Owner browser verification is still required: create a new map, create flat terrain, confirm it renders, sculpt a hill/slope, then save and reopen the map.

# Implementation Status

## Runtime terrain rendering and server collision — 2026-12-18

- Runtime map definitions now carry optional validated terrain. Playable bounds must be fully covered by the terrain footprint, preventing maps from silently extending beyond the collision surface. Rapier heightfield dimensions now pass grid-cell counts (sample dimensions minus one), matching the installed WASM implementation.
- Runtime Three.js scenes render the shared Z-major samples as an indexed terrain mesh with computed normals and a material-ID base tint. The legacy flat plane is omitted for terrain maps; maps without terrain retain it.
- Server runtime physics installs the same samples as a Rapier static heightfield and omits runtime flat ground colliders for terrain maps. The sandbox legacy floor remains masked within the heightfield footprint.
- Editor-to-runtime conversion preserves the authored heightfield and entity world-space transforms. The Map Editor already authors terrain-aware object/spawn/objective elevations; conversion does not add terrain height a second time. Client map switching replaces the physics sandbox ground with the same Rapier heightfield and restores the legacy floor when clearing or reverting to a legacy map. Duplicate flat runtime ground colliders are skipped for terrain maps. Deployment remains blocked pending full in-game verification. Textures, splat painting and M1 performance validation remain future work.
- Focused tests added for mesh geometry/visibility and server heightfield raycasts. CI verification is pending.

## Map Editor terrain sculpting — 2026-12-18

- Added a Terrain panel for new heightmap creation with footprint width/depth, 65/129/257 grid resolution and grass/dirt/rock/sand/snow surface selection. Existing map footprint and resolution are displayed and locked after creation to avoid implying unsupported regridding.
- Added sculpt modes: Raise, Lower, Smooth and Flatten. Brush radius and strength are adjustable; flatten captures the initial stroke height. Brush input is raycast against the rendered terrain mesh and stamps are interpolated along pointer movement.
- Added deterministic shared brush operations with smooth radial falloff, elevation clamping, immutable source data and validation of brush parameters. Shared tests cover all four modes and invalid input.
- Terrain creation, material changes, reset and each completed sculpt stroke participate in Map Editor undo/redo and dirty-state snapshots. Creating a new map now warns before discarding terrain-only drafts too.
- Terrain mesh updates are batched per pointer movement rather than rebuilt for every interpolated brush stamp.
- Runtime terrain rendering and server-authoritative collision now consume the same validated heightfield when a runtime definition includes terrain. Editor-to-runtime conversion and client physics/map switching remain pending, so terrain maps are still blocked from Deploy.
- CI/type-check/build verification for this increment is pending.

## Map Editor authored heightmap rendering — 2026-12-18

- Added indexed Three.js terrain-mesh generation from the validated version-7 heightfield. Vertex coordinates use the authored world-space footprint and Z-major samples; triangle winding produces upward-facing terrain normals.
- Terrain maps now display the authored mesh instead of the legacy flat editor plane, and hide the flat editor grid. Maps without terrain retain the original flat plane and grid.
- Map Editor pointer placement, drag positioning, object support/drop rays and objective-marker elevation now use the terrain surface. Elevation lookup reuses the shared bilinear height sampler.
- Added focused geometry tests for sample placement, index winding, upward-facing normals and the maximum supported 257 × 257 grid.
- Terrain sculpting/material UI and runtime rendering/collision remain unimplemented. Terrain maps remain blocked from Deploy; this increment does not enable non-flat terrain gameplay.
- Automated CI, type-check and production build are pending for the current branch head. Browser verification of terrain-map open/save, object placement and legacy flat-map behavior remains required.

## Procedural map generation — initial implementation

- Created the `feature/procedural-map-generation` branch from `main`.
- Added a deterministic procedural map generator core using a seeded PRNG and the existing Map Editor asset catalogue.
- Added mode-aware map construction for Training Range, Checkpoint and Base Destruction. Generated documents use the version-7 Map Editor format, playable bounds, unified spawn/objective/supply markers and authored structural asset profiles.
- Added a Generate Map dialog to the Map Editor with mode, planned player count (2–64), map size, building/cover density, team layout and a seed. Generated maps are loaded as normal editable maps. The editor warns before replacing an unsaved layout.
- Terrain generation is deliberately limited to flat terrain. Heightmap data and authoritative terrain collision are not implemented.
- Generation seed/settings are currently retained only in the open editor session; durable generation metadata and regeneration after reopening require a map-format migration and remain outstanding.
- The first CI type-check caught a missing spawn-marker helper; it was restored. The CI test-list edits initially had missing shell line continuations, which caused the test file paths to be executed as commands. The workflow was corrected and the exact latest CI run passed on commit `c961d873`: 8 focused files / 61 tests passed, followed by 6 selected `GameRoom` integration tests (92 unrelated tests skipped by the name filter), then `npm run build` including client/server type-checking and production bundling. Vite still reports existing large-bundle warnings. Layout spacing/overlap quality and gameplay balance remain to be tested and improved. Browser playtesting has not been performed.
- Bumped the Map Editor JSON format to version 7. Versions 1–6 migrate without terrain and preserve their existing flat-ground behavior. Added optional validated heightfield data to the editor document; save/export snapshots and undo/redo history preserve it. Terrain-bearing maps are deliberately marked unplayable in Deploy until matching runtime rendering and authoritative collision exist. This is data-format groundwork only: there is no terrain sculpting UI, terrain mesh, or runtime collision yet.
- Added `shared/mapTerrain.ts` as an engine-neutral first terrain foundation: bounded heightfield data, footprint validation, flat-grid creation, bilinear world-height sampling and explicit conversion from editor Z-major samples to Rapier's documented column-major order. Five shared terrain contract tests are included in the focused CI suite. This is not yet connected to the map-file format, editor rendering, runtime conversion or collision; no non-flat terrain can be authored or deployed yet.
- Added `documentation/plans/editable-heightmap-terrain.md` and changed the procedural-generation plan so editable terrain and matching server collision are prerequisites for enabling rolling/hilly/mountainous generation.



## Shared map world pre-merge verification

- The owner passed the authored supply-collapse and restart playtest. The default parallel suite reported 29 failures, 935 passes, and 25 skips; the single-worker rerun passed all 989 tests. The network-client integration suite now binds an ephemeral port to remove the observed fixed-port collision. One two-worker run after that change failed the Training Range sentry test; it passed in a focused rerun, and its intermittent failure was not diagnosed. The final `npm test -- --maxWorkers=2 && npm run build` passed all 989 tests across 127 files, both type checks, and production bundling with Vite warnings.

## Benchmark JSON export

- Completed 10-second benchmarks download a local JSON report with map and mode context, render dimensions, and frame statistics. Cancelled runs do not export. Both focused benchmark tests and client/server type checks passed. The owner verified browser downloads and measured 46.9 FPS average on dense Base-Big vs. 60.1 FPS with fewer assets at the same bounds and resolution.

## Authored supply destruction on base collapse

- The owner confirmed the authored supply collision and ammo resupply fix. Base Destruction now disables remaining fixed supplies owned by a fallen team even if they are not attached to a building. The client reuses the non-damaging Legacy locker explosion on the live transition; loading a collapsed snapshot does not replay it. Neutral and opposing supplies are not disabled by that team's loss, and round restart restores the fallen team's supplies.
- Twelve focused server tests passed, including authored supply access and blockers before collapse, after collapse and on restart, plus Legacy depot coverage. The production build and both type checks passed with Vite bundling warnings. The cosmetic effect remains for the owner to verify in the browser.

## Authored supply collision and charging

- Placed Supply Locker assets now become fixed ammo stations while keeping their authored model and team ownership. Fixed authored ammo and medical supplies block movement, sight, and shots. Attached supply visuals and colliders follow their parent structure; standalone supplies remain independent. Authored stations use their own collider height for the server's visibility check.
- Fixed and portable ammo supplies refill after 0.5 seconds of valid proximity. Fixed and portable medical supplies wait 0.5 seconds before healing at the existing rate. Stock and revive rules are unchanged.
- Fifty focused tests passed across eight files, including authored and Legacy resupply, portable supplies, medical timing, and attached collision removal and restoration. The production build and both type checks passed with Vite bundling warnings. The original export still needs an owner browser retest in a fresh session. The editor attachment control remains limited to legacy HQ structure groups.

## Base Destruction results overview

- The owner passed imported Base Destruction deployment, team-specific damage and collapse, respawn lockout and results, and round restart.
- The victory camera now frames and orbits the active playable bounds rather than tracking an HQ or a surviving player. Draws and reduced-motion behavior are unchanged. Seventeen camera and session tests passed, including large offset-map framing. The production build and both type checks passed with Vite bundling warnings. The new camera still needs a browser retest.
- The owner's first overview retest showed a gray view. The camera now uses a lower orbit angle and disables fog only during the victory render; the scene's gameplay fog is restored immediately afterward. Eighteen focused tests passed, including fog restoration and large-map framing. The production build and both type checks passed with Vite bundling warnings. The owner accepted the corrected view for now and deferred closer framing.

## Custom map server bounds acceptance

- Two-client room tests submitted positions beyond both corners on an offset import and a built-in Legacy arena. The authoritative position and the position visible to the other client stayed at the correct map edges, including a further move reported from the edge. This closes the server movement-bounds item in Section 4 without changing gameplay code.
- Eight focused room and pose-validation tests passed. Both type checks passed.

## Checkpoint scoring requires standing teammates

- On built-in and authored maps, an uncontested point keeps its owner but scores only when at least one standing teammate is inside. The scoring rate is 1× with one, 1.5× with two, and 2× with three or more. Capture time and score limit are unchanged.
- The owner passed imported Checkpoint late join before this adjustment. After the adjustment, 15 focused tests passed, including pausing for empty and downed-only points, the capped bonus, imported two-client scoring, and Legacy scoring/restart. The production build and both type checks passed with Vite bundling warnings. The owner passed the imported two-tab retest for pausing on down and resuming on return without recapturing.

## Checkpoint capture in human-only rooms

- The server now updates capture and scoring independently of the bot decision loop. When two humans fill a map's only two spawn slots, capture, scoring, and result publication still use the same authoritative Checkpoint rules.
- The imported two-client regression reproduced the zero score before the fix. After the fix, 10 focused Checkpoint tests passed, including ownership and score replication with no bots and Legacy scoring/restart. The production build and both type checks passed with Vite bundling warnings. The owner confirmed scoring works in the two-tab browser retest on their original export.

## Training Range — placement on authored maps

- The owner passed imported Training Range checks for authored deployment and respawn, Bot-only draft save and Deploy rejection, and host bot/barrel spawning, freeze/unfreeze, and cleanup without removing authored objects.
- Spawn ahead and Place in world use the active authored bounds instead of the legacy arena limits. The client and server use the same placement rules, and the legacy fallback is unchanged. Starting another placement clears the previous panel notice.
- Verification: 16 focused tests passed, including host placement on an offset import, legacy room placement, and aimed preview bounds after switching back to legacy. The production build and both type checks passed. The owner confirmed the reported placement issue was resolved in their browser retest.

## Map Editor — readiness before playtesting

- Available Modes now checks the current JSON export and runtime conversion, including file size, bounds, and mode requirements. The editor explains how to playtest through Deploy and how approved exports become official. Saving an incomplete draft is still allowed.
- Verification: 85 focused tests passed across eight editor/Deploy, catalog, and runtime suites. A Base03 smoke check matched editor readiness, imported conversion and the official folder in Training Range and Base Destruction. The production build and both type checks passed. The owner confirmed the updated Checkpoint readiness panel and the save/reopen, import, and official-folder workflow in the browser. Saving an incomplete draft was not separately browser-tested.

## Shared world — official map folder pilot

- The game server loads [curated Map Editor exports](maps/official/README.md) into the same validated runtime world used by imports. Base03 is available in Training Range and Base Destruction. The built-in maps, HQ ladders, and browser imports remain unchanged.
- Deploy gets official preview data from the game server. Official joins send a server-issued key for the map revision, not a map payload. Room matching and recovery keep that revision separate from browser imports and built-in arenas.
- Verification: 78 catalog/map unit tests, 27 network tests and six focused ladder room tests passed. A real HTTP catalog smoke test returned Base03 in both compatible modes; world assembly found one ladder in each. The production build and both type checks passed with the existing Vite bundling warnings.
- Browser verification in Base Destruction: deployed to official Base03, switched to an identical imported copy in a separate room, then deployed to the built-in arena. Removing the browser import left the official entry listed. This browser pass did not exercise the canopy climb.
- Deploy now labels all three built-in arenas **Legacy** without changing their IDs, availability, or gameplay. New maps start in the Map Editor and owner-approved exports go in the official folder. After labeling, 19 Deploy/catalog tests and the production build with both type checks passed.
- The broader GameRoom run was stopped after a failure in the damage/death/respawn test. That test also failed when run separately in the original checkout without the pilot changes.

## Shared world — reusable Field Ladder

- Added the editable Blender Field Ladder and its exported GLB, destructible rails and climb anchors to the Asset Library. Official Base Destruction places one at each ammo depot; imported maps can place the same neutral asset. Legacy HQ ladders remain in place. The editor and runtime map formats are unchanged.
- Both map sources use server-owned climb, descent and release with collision sweeps. Field Ladders support gently sloped landings; without a landing, intact rails remain climbable but do not step the player off at the top. The editor warns about missing landings. Losing rail or landing support releases a climber; intact Field Ladder rails can still be climbed after a landing breaks.
- Verification: 185 tests passed across eight affected suites on the final rerun. Coverage includes legacy HQ and official Field Ladders, a rotated ladder in an offset imported Training Range room, damage release, malformed import rejection, and GLB rung dimensions and visibility. Blender export and `npm run build` (including both type checks) passed. An earlier ammunition-crate cleanup assertion failed in the broad run and passed on rerun.
- The owner confirmed the official ladder and reported that Base03's rails took damage but did not mount. The exact imported placement was reproduced against the Field Outpost's sloped canopy. After the fix, the same placement in a Base Destruction room passed automated climb, exit, descent and damage-release checks. The room tests cover staying on the rails when the landing is lost, and editor/conversion tests cover the missing-landing warning. All 100 selected tests and the production build, including both type checks, passed.
- The owner confirmed the imported Base03 browser retest passed. The editor warning has automated coverage but still needs browser verification. Bot climbing and migration of other legacy ladders are not included.

## Shared world — Base Destruction movement bounds

- Base Destruction uses the installed session's X/Z bounds for local movement: authored bounds on imports and the existing arena limits on official maps. Client movement and server pose validation share the X/Z clamp. The server still owns accepted poses; speed and vertical limits, physical ground and other modes are unchanged.
- Verification: 159 tests passed across six focused suites on rerun after an initial bot aim-warning timeout. Coverage includes movement inside and at the edge of an offset map, official bounds fallback, and session switching. `npm run check` and `npm run build` passed with Vite bundling warnings. The owner confirmed the offset Base Destruction browser retest passed on the bounds worktree. This does not close the broader ground, physics, and bounds checklist.
- Follow-up owner playtests confirmed barrel placement and detonation, projectile impacts, and settled rubble support on imported Training Range ground. Import-to-Legacy-to-import switching preserved the expected ground edge and prop physics, and old barrels and rubble did not carry over to a fresh session. The small negative-coordinate and large Base Destruction imports passed the browser movement-bounds and switch-back checks. The owner reported noticeable lag and about 40 FPS during the large-map and switch-back test; the cause is unverified. Separate server-authority verification remains open.

## Custom Maps — integrated playtest candidate

- The independent Deploy-readiness, objective-round reset, shared mode eligibility, and debris-visibility fixes are combined on the PR #100 baseline. Existing map formats and room capacity are unchanged.
- Verification on the combined worktree: 207 tests passed across 12 affected suites, including official/imported room paths, session transitions, reset, map admission, and fracture rendering. `npm run check` and `npm run build` passed, with Vite bundling warnings. The [go-live checklist](documentation/plans/custom-maps-go-live-checklist.md) distinguishes these results from remaining release checks.
- The owner confirmed Team 2-only Training Range deployment and restored debris visibility on the individual fixes. The owner also confirmed the combined browser playtest passed: official → imported → official switching, visible wall chips and roof collapse, and restart of an imported objective round with restored cover, supplies and authored barrels and no leftover rubble. This does not close the remaining glass or multiplayer acceptance checks. The current single-objective Checkpoint limit is not a permanent design rule; multi-objective gameplay is outside this candidate.

## Session world readiness before Deploy

- Deploy waits for the active session's scene and colliders in addition to the synchronized server snapshot. Imported assets load off-scene; authoritative brick updates can reach the incoming world while it loads. Cancellation or a room switch invalidates that load before it can activate gameplay.
- If world installation fails, Deploy shows the load error and leaves the failed room. Retry joins the selected map. Official maps use the same readiness gate and keep their existing world installation path.
- Local verification: 57 tests passed across seven focused world-load, room-switch, fracture, scene, Deploy and network suites. `npm run build` passed, including client and server type-checking, with Vite bundling warnings. The owner confirmed switching back to an official map on the combined branch. A slow or failed import load and cancellation/Retry still need browser verification on the combined branch.

## Custom Maps — local library removal and authoring/import acceptance

- Added a confirmed Remove action to each imported Deploy map card. It deletes only the selected map from the browser-local custom-map library; removing the currently selected map returns Deploy to the official map and clears a matching remembered-map reference.
- Owner confirmed that all Map Editor authoring and map-file save/load/import checks in Sections 1 and 2 of the Custom Maps Go-Live Checklist are complete. This is owner acceptance; no new automated test, type-check or build result is implied by that confirmation.


## Custom Maps — Deploy and runtime loading acceptance

- Owner browser acceptance is complete for Section 3 of the [Custom Maps Go-Live Checklist](documentation/plans/custom-maps-go-live-checklist.md): imported-map gallery presentation and compatibility, map/mode switching, session handoff and server validation, recoverable load/join failure handling, and unchanged official-map behavior.
- The final Deploy notice correction was confirmed by the owner: switching modes no longer revives an incompatible-map warning when no map is selected. The warning is limited to an actually selected map that is incompatible with the active mode.
- This acceptance closes Section 3 only. Runtime world, ground, bounds and physics verification continues under Section 4; automated test/check/build status is not changed by this browser acceptance.


## Custom Maps — shared mode eligibility

- The editor, Deploy conversion and server admission now apply one set of mode requirements. Training Range accepts any player-usable spawn, including Team 2; Bot-only markers do not qualify. Checkpoint requires exactly one capture objective. Objective modes require one assigned player spawn per team, with inherited assignments supported; unassigned spawns can be extras. Base Destruction still needs an integrity-bearing structural asset for each team; explicitly neutral structures stay neutral.
- No map format change, room capacity change or official-map migration. The server still validates the runtime payload before world creation.
- Verification: 57 focused tests and three room integration tests passed, including a Team 2-only imported Training Range and the official Checkpoint and Base Destruction paths. `npm run build` passed with client/server type-checking and Vite bundling warnings. The owner confirmed Team 2-only Training Range deployment in the browser. The current two-objective rejection is covered by automated mode eligibility tests.

## Runtime map construction foundation — implemented, verification pending

- Added `shared/runtimeMap.ts` as the engine-neutral, versioned runtime contract for map metadata, playable bounds, asset transforms, structural components, unified spawn points, supplies and objectives. Shared code contains no Three.js, Rapier or Colyseus types.
- Added bounded validation for serialized payload size, entity/component counts, IDs, asset allowlisting, finite transforms, yaw-only building rotation, parent references/cycles, spawn assignments/classes, structural geometry, supply variants and objective dimensions. Runtime map room keys include a deterministic content fingerprint so different map files cannot share a room by reusing an ID.
- Added `shared/authoredAssetIds.ts` and `shared/authoredStructures.ts`, generated by `scripts/blender/generate-structure-catalog.mjs`. New Blender GLBs are discovered from the authored art tree; any matching `.structure.ts` profile is registered automatically. `scripts/blender/export-assets.mjs` exports changed Blender environment buildings and regenerates both catalogs.
- Map Editor assets with authored structural profiles now convert into a visual GLB entity plus a structural runtime entity. Structural component IDs bind back to named Blender mesh nodes, so fully destroyed components disappear from the authored model. Assets without a structural profile remain visual-only; deprecated placeholder building assets are not automatically treated as destructible.
- Added `src/adapters/runtimeMapConversion.ts` for editor v6 to runtime conversion. It preserves asset transforms, effective team ownership, hierarchy, inherited/team/bot-only spawns, objective geometry, supply variants and attached-equipment references. Base Destruction requires integrity-bearing structural components owned by both teams.
- Added `shared/runtimeMapWorld.ts` for isolated per-room structural geometry, integrity, adjacency, component-to-brick indexes, team totals, spawns, objectives and supplies. Y-axis building heading is applied consistently to component positions, oriented brick bounds and collider rotations.
- Training Range custom-map deployment now treats every authored Inherit, Team 1 and Team 2 spawn as player-eligible, independent of team ownership, while excluding Bot-only locations. Checkpoint and Base Destruction retain team-aware spawn filtering.
- Added `server/rooms/runtimeMapPhysics.ts` and integrated it into `GameRoom`. Custom Training Range, Checkpoint and Base Destruction rooms now construct server-owned structural colliders and damage state from the validated map payload. Checkpoint scoring uses the authored objective position/radius/height; player and bot spawns use authored assignments; custom bots route toward authored objectives/team structures; medical and ammunition stations use authored positions and team ownership.
- Base Destruction aggregates all non-pane structural components across every team-owned building. It uses the existing centralized 75% collapse rule, detaches all remaining components (including panes), locks team respawns and reports dynamic per-team totals to the UI. Attached supply stations stop functioning and disappear when their parent structure is fully destroyed. Supply equipment does not contribute to structural integrity.
- Server pose validation enforces the map's authored X/Z playable bounds. Structural height extends the vertical pose limit without duplicating a separate map-height constant.
- Imported maps receive a default flat ground surface spanning their playable X/Z bounds at Y=0, matching the Map Editor ground plane. The client renders the surface and adds local collision; the server adds authoritative Rapier collision. Collision strips are generated only outside the existing 19 m sandbox floor to avoid overlapping coplanar colliders. Editable heightmap terrain remains separate future work; automated and browser verification for this addition is pending.
- Added a 20-second timeout for initial Colyseus room joins/reconnects. A stalled handshake exits the joining state into recovery UI, and late room responses are discarded. Added a visible Cancel Connection action in both the arrival overlay and Deploy menu; cancellation invalidates the pending join and publishes the disconnected state before awaiting transport shutdown. Focused timeout-helper tests exist; verification of this follow-up change is pending.
- Added local custom-map deployment: imported Map Editor JSON is persisted in a bounded browser-local library and appears as an additional Deploy option beside the official map. The selected custom map survives mode navigation/reload through its stable ID and stored source JSON; only modes that pass runtime conversion enable it. Selecting a map no longer disconnects the active room. Deploy explicitly starts a fresh room for a changed map, while the active room’s recovery token remains scoped to its actual map until that switch. Server-side validation is authoritative; matchmaking separates rooms by a content fingerprint; clients receive the immutable map in the session snapshot. Running maps cannot be edited by connected clients.
- Added `src/adapters/rendering/three/runtimeMapScene.ts` for client GLB, structural component, objective and supply presentation. Session snapshots and brick updates construct the map, hide official-map visuals/colliders, install local structural colliders and synchronize component/supply visibility with server integrity.
- Structural yaw is preserved through face adjacency, oriented collision, fracture, rendering and settled rubble. Building tilt on X/Z remains intentionally constrained; only 360° Y-axis heading is supported. Rotated-support stability still uses AABB footprint approximations and needs focused playtesting.
- Removed `base-hq-facade` completely from the asset tree and catalog. Existing tower/depot cladding now uses small procedural templates in `BaseBuildingArt`; the Base Destruction map no longer depends on the deprecated prototype.
- Remaining scope: editable terrain and terrain collision, procedural map generation, publishing, collision profiles for non-structural decorative/prop assets, and advanced bot navigation. Blender-authored structural assets have full structural collision; ordinary visual-only GLBs do not gain collision implicitly.
- Baseline verification before the current Deploy-flow correction: the owner reported `npm test` passing all 902 tests across 117 files, with `npm run check` and `npm run build` also passing. The custom-map library and deployment changes in this update still require local test execution and browser/two-client acceptance. Do not treat this correction as verified until those checks pass.

## Runtime-map destruction and prop collision — implemented in source, verification pending

- Runtime-map window panes now use the existing bounded fracture-debris system when an authoritative pane-destruction update arrives. Pane components still use their existing single gameplay collider; the client spawns the same small glass shard presentation used by Base Destruction. Late-join state restoration does not create duplicate shards.
- Fixed the state-first replication race for runtime-map fracture: the client now holds the resulting cosmetic transition briefly for the matching impact message, uses its impulse when available, and falls back to debris without impact if the message does not arrive. The wait respects configured network-simulation latency/jitter and pending transitions are cleared on world reset. The focused run passed 39 tests across five fracture/runtime-map suites plus five selected `GameRoom` integration tests, including the imported-map server path; type-check and production build passed. Browser verification of visible chips and physical collapse is still pending.
- Authored wooden and explosive barrels now enter the existing BoxSim path as scaled Rapier cylinders. The server owns their movement, impulses, grabs, firearm damage, explosive fuses and detonation; their snapshots are replicated through the existing box state.
- Clients create matching kinematic cylinder mirrors and use the standard barrel presentation, replacing the static authored GLB while the runtime session is active. The old fixed AABB barrel blockers have been removed.
- Added focused tests for dynamic server barrels, client kinematic mirrors, scaled collider dimensions and explosive detonation. Tests, type-check, build and browser playtesting have not yet been run. Keep the Section 4 dynamic-prop/destruction gate unchecked until owner verification.

### Objective round restart on imported maps

- Checkpoint and Base Destruction now restore imported structures on both server and client. Brick colliders, art, and attached supply visibility follow pristine integrity; settled and cosmetic debris clear without generating new debris. Delayed old-round damage is ignored on official and imported maps.
- Authored wooden and explosive barrels return to their starting positions and state through the existing server barrel reset. Official barrel placement and Training Range pool slots are unchanged.
- Verification: 131 tests passed across the fracture, runtime-map physics, network client, and game room suites. Coverage includes official and imported Checkpoint restarts with simulated delay, imported structural presentation reset, and moved/detonated authored barrels. `npm run build` passed with client/server type-checking and Vite bundling warnings. The owner confirmed an imported objective-round restart on the combined branch; browser acceptance of the same sequence in both objective modes was not established.

## Map Editor consolidated bounds, unified spawns and object naming

- Consolidated automatic playable bounds and unified Spawn Point authoring into one change set. Bounds support Auto Fit/manual X/Z values, configurable padding, a visible ground outline, undo/redo and local JSON save/load. The authoritative server enforces the saved X/Z bounds for custom runtime sessions. Bounds remain separate from optional physical perimeter walls; no perimeter wall geometry is created.
- Map format v6 combines bounds data and unified spawn assignment. Existing v1-v5 maps migrate in memory; legacy Player, Team 1, Team 2 and Bot spawn markers become Spawn Points while retaining their intended assignment.
- The editor exposes one Spawn Point placement option. Assignment defaults to Inherit from parent, with Team 1, Team 2 and optional Bot-only choices. Team-assigned points can serve both players and bots; Bot-only points are dedicated bot locations with team/class settings.
- Training Range authoring readiness uses only player-usable unified Spawn Points (inherit, Team 1 or Team 2); Bot-only is not sufficient. Checkpoint and Base Destruction require an effective Spawn Point for each team. This is custom-map authoring validation only; the live Training Range server spawn/host-control workflow remains separately owned by shared/trainingRange.ts and server/rooms/GameRoom.ts.
- Added editable object names for placed assets while keeping the original catalogue asset name visible in Object Details. Custom names are stored in the map file independently of the asset ID.
- Added independent minimize controls to the Playable Bounds overlay and Gameplay Settings section. All new editor panels/tool groups must include their own minimize/expand control.
- Preserved the latest main-branch Split View sizing rules while adding bounds styles; the selected Object Details / Transform Tools split still requires browser confirmation.
- Automated tests cover bounds parsing, v1-v5 migration, legacy spawn migration, spawn assignment compatibility and custom object-name round-tripping. Tests, type-check and build have not been run for this consolidated branch; owner browser review remains pending.


`npm run assets:export` exports uncommitted Radar HQ and Field Outpost Blender edits and reports unsupported scenes without overwriting them. The no-edit path and a mixed Radar HQ/unsupported run were verified with a temporary asset workspace.

This page records current implementation and executed verification evidence. Historical cleanup notes and earlier results are retained below and in [the archived implementation ledger](documentation/archive/implementation-history-2026-12-14.md); they are not substitutes for verification of later changes.

## Reusable building and map geometry validation

- Added shared test utilities that validate structural component data, grounded roof assemblies, generated brick data and player-sized spawn clearance.
- The same checks run against every Base Destruction building and the destructible geometry/spawns of Training Range, Checkpoint and Base Destruction. Asset tests no longer depend on individual Blender component names, exact window dimensions or incidental placement measurements.
- Mode-specific gameplay contracts remain in their owning tests (for example Base Destruction collapse, supplies and bot routes). Geometry validation is intentionally separate from visual quality and in-game navigation playtesting.
- Structural blast integration expectations now derive from `BRICK_BLAST_DAMAGE`, `STRUCTURAL_BLAST_MULTIPLIERS` and `structuralBlastDamage`; changing tuning should not require editing duplicated expected numbers.
- Tests have not yet been executed for this branch. See the PR verification status before treating the validators as passing.

## Map Editor

- Follow-up browser review identified that selected-object Split View could size its Object Details grid to its content instead of the full left sidebar. The selected-details grid now explicitly stretches to the full sidebar width and divides it into equal Object Details and Transform Tools columns. Browser verification remains pending.
 placement workflow correction

- Removed a duplicate `placeAsset` method that shadowed the manual-placement implementation and caused the Place Manually action to behave like an automatic drop.
- Increased Drop in Front placement distance from 12 metres to 20 metres.
- Gameplay Marker buttons now enter a visible placement-preview mode. The preview follows the pointer over the ground or placed objects; clicking confirms placement and Escape cancels it.
- Reused one marker-construction path for preview and saved-map loading. Automated tests, type-check, build and browser interaction have not been run for this correction; owner browser verification remains required.

## Map Editor mode compatibility

- Added a live, derived mode-content check to the local Map Editor. One map can qualify for Training Range and Checkpoint at the same time; requirements are recalculated from its spawn/objective markers and are not stored as a manually editable mode list.
- Training Range requires a player-usable unified Spawn Point. Checkpoint requires effective Team 1 and Team 2 Spawn Points plus an objective point. Base Destruction requires effective Team 1 and Team 2 Spawn Points plus one team-owned building per side.
- These checks indicate authoring-content readiness. Custom JSON files can now be imported from Deploy and loaded into immutable server-backed test sessions; the server validates them again before constructing gameplay.
- Added focused compatibility tests. Tests, type-check, build and browser review have not been run in this environment.

## Current playable experiences

| Experience | Current state | Main source |
|---|---|---|
| Training Range | Server-backed sandbox with a T-toggle panel for loadouts, bots, barrels and a non-combat mirror | `server/rooms/GameRoom.ts`, `shared/trainingRange.ts`, `src/presentation/trainingMenu.ts` |
| Checkpoint | Playable 2v2 round with bot replacement, capture point and first-to-60 scoring | `shared/checkpoint.ts`, `server/rooms/GameRoom.ts` |
| Base Destruction | Full six-building-per-team 2v2 with modular building art, destructible cover, team supplies, bot replacement, and collapse/lockout results | `shared/baseDestruction.ts`, `server/rooms/GameRoom.ts`, `src/presentation/playSession.ts` |

See [mode documentation](documentation/modes/README.md) for entry URLs, rules and source ownership.

## Implemented prototype systems

Player muzzle effects use shared explosion-style fire and smoke textures with weapon presets and a bounded pool. The focused effects, explosion, weapon-view and rig tests passed (46 tests); `npm run build` passed with a chunk-size warning. After tuning the faster forward flame cone, the focused muzzle and explosion tests passed (7 tests), as did `npm run check`. Owner visual and multiplayer verification of the revised effect remains pending.

| Area | Current implementation | Limits / notes |
|---|---|---|
| Browser client | TypeScript, Vite, Three.js; first-/third-person camera | Desktop-browser prototype; visuals remain blockout quality |
| Movement/combat | FPS movement, weapons, reload, health, death/respawn, HUD and hit feedback | Small weapon catalogue; balance is not final |
| Physics | Rapier fixed-step simulation, push/grab/throw objects, projectiles and explosive barrels | Performance must be measured as scale increases |
| Destruction | Brick-grid structure damage, support loss/collapse and client-local nonblocking fracture pieces | Not an engineering-grade structural solver |
| Characters | Shared animated character rigs, foot planting/IK, hit reactions and ragdoll death handoff ([system details](documentation/systems/character-animation-ragdolls.md)) | No first-person full body or final character animation/art |
| Multiplayer | Always-connected rooms, pose validation/interpolation, server-owned outcomes, bounded reconnect and same-tab reload recovery | No authentication, matchmaking, server-restart/cross-device persistence or production operations |
| Class/loadouts | Five class roles, configurable primary and launcher, class armor and helmets; immediate changes and full ammo in the standard Training Range, queued changes in objective modes | Initial weapon tuning and animated fit still need owner playtesting |
| Class equipment | Medical/ammo packs, breach/proximity bombs, binoculars, sentries, artillery and Engineer repair interactions | Medic's separate Q deployable and additional class options are not all defined |
| Bots | Basic server-owned Training Range, Checkpoint and Base Destruction bots | No advanced tactical navigation, dynamic cover or squad AI |
| Developer tools | Authorized server-owned fixtures, legacy-preset export, isolated animation rig showcase and unified authored-asset browser | Asset Browser is being introduced alongside the unchanged legacy Animations tab for parity/owner validation; arbitrary live map editing/tuning remains retired |

### LAN launcher

- `npm run start:lan` starts the game server and LAN-accessible Vite server together. A local HTTP check against the printed network address returned 200 on ports 5174 and 2567; phone access and gameplay remain untested.

### Unified Training Range verification

- The retired Sparring room is no longer registered. The standard range starts with three bots and three spawned barrels; the host controls placement, freeze and clear. The panel used Tab at the time of this verification; it now uses T, with Tab reserved for the live scoreboard.
- Targeted tests passed for the startup roster, host authority and transfer, direct and explicit placement, barrel cleanup and reuse, bot freeze/thaw, mirror collision and reconnect replay. The production build passed with the existing chunk-size warning.
- After adding repeated Spawn Ahead and the full Deploy picker with immediate ammo refills, all 702 tests across 96 files passed (`npm test -- --maxWorkers=2 --silent=true`), and the production build passed. Automated coverage includes repeat placement of six wooden barrels and an immediate guest loadout change without respawning.
- Owner playtest: check T, Close, click-to-recapture and placement with native mouse capture. In two clients, check the per-viewer mirror, the visual freeze pose and guest loadout selection.

## Production UI — Launch / Deploy phase

- The Deploy / Resume button shows connection status as a subtitle, with recovery guidance beside the recovery actions. Menu and play-session tests passed (29 tests), and the build passed with a chunk-size warning. Owner visual verification remains pending.
- Deploy now visibly indicates when it is disabled and remains unavailable after a round ends until it is restarted. Menu, play-session, Deploy-selection and round-transition tests passed (36 tests); the build passed with a chunk-size warning.
- Cross-mode Deploy restores the selected map during destination startup and enters gameplay after world and session readiness, without asking for another map selection. The four targeted menu and transition suites passed (36 tests), and the build passed with the existing chunk-size warning. Owner browser verification of the full room switch remains pending.
- A confirmed room switch shows a joining screen from the first render rather than exposing the destination menu while restoring the map. All 38 targeted menu and transition tests passed, including regular launch and deployment-handoff bootstrap cases. The build passed with the existing chunk-size warning; browser verification of the visual transition remains pending.
- Deploy and Settings now fill the safe-area-padded viewport and scroll within the panel. The menu and play-session test suites passed (28 tests), and `npm run build` passed with a chunk-size warning. Owner visual verification on desktop and short mobile screens remains pending.
- Settings > Tools now uses the full menu width and expands the Asset Browser and Character Rig previews into the available height. Menu, play-session and asset catalog tests passed (33 tests), as did `npm run build` with a chunk-size warning. Owner visual verification remains pending.
- Mode-navigation styling: the stylesheet is loaded from the document head rather than by the application module. `npm test -- src/presentation/playSession.test.ts` passed (7 tests), `npm run build` passed with a chunk-size warning, and local HTTP checks verified stylesheet delivery for all three mode URLs and the production HTML. Owner visual verification of mode switching remains pending.
- Added responsive mode cards for Training Range, Checkpoint and Base Destruction, with concise mode descriptions, current-mode highlighting and a locally remembered last-selected mode marker.
- The primary action now names the active objective mode and changes from Deploy to Resume after the first successful pointer-lock deployment. Existing synchronized-session readiness, explicit mode navigation, disconnect-before-navigation, reconnect and new-session controls remain the session authority.
- The class picker already persists class and equipment preferences; this phase reuses that existing behavior rather than adding duplicate state.
- Automated tests were updated for mode-aware Deploy/Resume labels. Execution evidence is pending. No browser/mobile rendering or gameplay playtest has been run.

## Unified Asset Browser (feature branch)

- Added a Vite-discovered catalog for authored GLB files, a procedural-soldier placeholder entry, category/search filters, a shared scissored WebGL renderer for rotating visible gallery tiles and a selected-asset inspector.
- Class filtering derives from canonical `getDefaultSoldierLoadout` and fixed armor profiles; alternative-only gear is not mislabeled as default. The current character body is procedural and is explicitly not represented as a standalone GLB.
- Authored clip dropdowns are populated from selected GLB animation tracks, with play/pause, loop and speed. First-/third-person modes currently change inspection framing and disclose that a shared export may be reused; they do not claim separate mesh assets.
- The former Animations tab is consolidated into Asset Browser; its procedural rig showcase and controls are retained as a section below the authored-asset gallery (the underlying `animationGallery.ts` implementation is reused). The art tree has no effect GLBs; the browser instead adds isolated preview entries for the existing runtime standard/launcher/barrel explosion presets and FireEffect renderer. These are live presentation previews, not standalone source art files.
- Catalog tests were added for discovery, categories, default class associations and filtering. Execution evidence is pending; this workspace could not run local npm commands. No browser/gameplay/two-client playtest was performed.

## Full-screen local Map Editor — initial implementation

- Added a full-screen editor launched from Settings > Tools. It is separate from the gameplay scene and uses the existing authored-asset catalogue rather than a second asset inventory.
- The initial workspace supports authored GLB placement, unified Spawn Point markers (inherit, Team 1, Team 2 or Bot-only), ammo/medical supply markers, objective markers, selection, ground-plane dragging, numeric position/rotation/scale editing, Q/E rotation, hierarchy, duplicate/delete and local JSON save/open.
- Added a versioned map-file parser and focused tests for empty-map creation, asset/spawn transform round-tripping, unsupported versions and invalid transforms.
- Local map files reference catalogue asset IDs; no model binaries are copied into the map. The editor does not upload maps, change official map definitions or mutate active server-owned worlds.
- Automated tests, type-check and production build have not been executed in this environment. Browser verification of full-screen layout, camera controls, model loading and save/open remains pending owner playtest. Runtime gameplay construction and map-server validation are future phases.

## Planned or not implemented

- Class-assigned helmets and three fixed armor profiles — see [class system](documentation/systems/soldier-classes-weapons.md).
- Advanced tactical AI and dynamic navigation.
- Full scoreboard, matchmaking, and human replacement of bots outside Checkpoint and Base Destruction.
- Vehicles and larger streamed environments.
- Production authentication, abuse prevention, durable server-restart/cross-device recovery, monitoring and deployment.
- Final art, full audio and polished character/weapon assets.

Unimplemented ideas that have not been approved for active development are kept in [the archive](documentation/archive/README.md).

## Test and verification

Run from the repository root:

```sh
npm test
npm run check
npm run build
```

The repository contains colocated unit and integration tests across `src/`, `server/` and `shared/`. Test presence is not proof of a passing run. Use the archived ledger for historical command results; record new results here only after executing them on the current code.

### 2026-12-14 room test timing fixes

- `npm test -- server/rooms/GameRoom.test.ts -t 'replicates bot patrol positions|queues .* until respawn'`: passed all three reported cases using default Vitest settings. The bot case also passed five separate repeated runs.
- `npm test`: passed all 575 tests in 74 files with default settings.
- `npm run build`: passed, including type-checks; Vite reported its existing chunk-size warning.
- Test-only changes compare bot replication with actual decisions, wait for early-respawn eligibility and budget for the configured respawn delay. No gameplay/browser/two-client playtest was run or is required for these test-only changes.

The user performs gameplay/browser/two-client playtests unless an agent first requests and receives explicit approval.

### 2026-12-14 unified gameplay Phase 0

- Completed the source-backed [parity inventory and migration recommendations](documentation/plans/unified-local-online-gameplay.md#phase-0-findings-and-parity-checklist), including offline branches, existing server owners, developer-tool replacements, URL/status references and recovery gaps.
- Audited clean `main` at `afa446f600d7d14c048726b2d9b113fea6612059`, matching remote `main`. On that unchanged revision, `npm test` passed 575 tests in 74 files, `npm run check` passed, and `npm run build` passed with Vite's large-chunk warning.
- That Phase 0 deliverable changed documentation only; at that point offline Training Range and opt-in online behavior remained. The subsequent whole-plan migration is recorded separately below.
- The owner confirmed server-owned scenario replacements, existing client movement/server pose validation, and automatic recovery including same-tab reloads. The world will continue during disconnection; the proposed reservation is 30 seconds. Recovery scope excludes server-restart persistence.
- No browser/gameplay/two-client playtest, tunnel or performance benchmark was run. Those migration verification cases remain listed in the plan for after implementation.

### Unified gameplay implementation

- Implemented on `feat/unified-server-gameplay`, created from the latest fetched `main` at `afa446f600d7d14c048726b2d9b113fea6612059`. No commits were created.
- All three modes now connect to their existing Colyseus rooms without an online opt-in. `npm start` starts the local server and Vite together; explicit server overrides and production `VITE_GAME_SERVER_URL` configuration use the same gameplay path.
- Removed browser gameplay outcomes and the unused `PhysicsCombat` engine/port/tests. Unique regression cases were migrated to authoritative tests, including attachment/support loss, pickup/expiry, impact, AI ownership/movement, sentry safety and cosmetic-cover behavior. Server-used physics helpers remain.
- Added synchronized readiness, actionable retry/ended controls, finite 30-second recovery reservations, same-tab reload tokens, authoritative inventory/current-life/pose/loadout reconstruction, exact brick restoration and stale-work/action-replay protection. Remembered weapon selection is separate from the unarmed menu pose. Drop releases held/continuous interactions without removing identity, bots or round progression.
- Added canonical shared development fixtures and matchmaking metadata/isolation. Server-owned physics fixtures retain explosive cuboids, barrels, stress batches, dummies and destructible cover. Legacy live-authoring ideas are archived; legacy preset strings remain exportable and untouched by separately stored personal preferences. Browser weapon overrides no longer change gameplay.
- Added production Node 20 WebSocket compatibility through the shared server bootstrap, preserving native implementations. Automated subprocess coverage exercises actual startup and recovery without a test-only shim.
- Final `npm test`: **580 tests passed in 77 files**. `npm run check` passed. `npm run build` passed with Vite's existing large-chunk warning.
- Bounded `npm start` smoke: Vite and game server both returned HTTP 200; an actual Node client synchronized `game/physics`, `practice/standard` and `checkpoint/standard`, including private inventory. Both launcher services were stopped afterward. Mocked sharing-launcher tests passed; no public tunnel was opened.
- Documentation checks: changed-file whitespace passed; local Markdown link-target validation passed. These checks do not establish browser or external-link behavior.

#### Owner acceptance still needed

No agent browser/gameplay/two-client playtest was run; those require explicit owner approval.

1. Use `npm start` with no online flag. Deploy in all three modes; check movement/camera, firing/reload, health/downing/revive/respawn, class changes and objective/bot behavior.
2. In two Training Range clients, compare boxes, packs, bombs, sentries, artillery and destructible cover; verify no divergent outcomes or ghost entities.
3. Drop transport while carrying/repairing/operating a device. Confirm the world continues, the player remains vulnerable, held/continuous actions stop, and recovery requires fresh input without replay.
4. Reload the same tab while injured, reloading or awaiting a queued class change. Check accepted pose, remembered weapon, resources, current life, bots/round and exact brick reconstruction. Test expiry/server restart leading to explicit new-session controls rather than silent replacement.
5. Inspect physics/stress fixtures, explosive cuboid versus barrel shape/behavior, non-firing dummies/cover and the isolated animation gallery. Confirm legacy weapon presets cannot override canonical balance.

Remaining limits: no durable server-restart/cross-device recovery, production authentication or fully server-simulated human movement. Rendered performance and real-network behavior remain owner verification work; no performance improvement is claimed.

### Gameplay regression fixes after unification

- Preserved the uncommitted migration on `fix/gameplay-spawn-revive-sentries`, based on the same fetched `main` revision. No commits were created.
- [Class/spawn and revival authority](server/rooms/GameRoom.ts): respawn events carry the accepted class/tools atomically. Ordinary class-state patches no longer overwrite active client equipment. Revival requires a live Medic holding E within 2.5 m of a downed teammate for three seconds; releasing E cancels. Non-Medics are rejected server-side and receive no revive prompt. Bots now retain the same 15-second bleedout window as humans, rather than dying exactly when a three-second revive could complete.
- [Sentry authority](src/game/sentryPhysics.ts): sentries acquire hostile soldiers as well as range targets, exclude owners/allies as candidates, and apply direct-bullet damage through authoritative first-impact resolution. Friendly soldiers still intercept direct bullets without friendly damage. Existing explosive blast behavior is unchanged.
- [Sentry presentation](src/presentation/sentryVisuals.ts): a carrier sees only the placement preview, while observers retain the held model; placed models become visible again.
- [Client movement/input](src/main.ts): camera position interpolates between fixed movement steps while look updates every render. Server health patches synchronize health directly rather than reapplying local damage/death inference. Incapacitation gates movement without clearing held movement keys; focus/menu/connection loss still clears input.
- [Character spawn collision](src/game/physicsPlayer.ts): construction and teleports include the existing 1 cm controller contact gap. A bounded cold-ground reproduction stalled on 27 of 60 steps without that margin and zero with it; this is collision evidence, not a frame-rate benchmark. Regression tests require horizontal progress at every step after both construction and session teleport. Collider shape and general movement tuning are unchanged.
- Final `npm test`: **591 tests passed in 77 files**. `npm run build` passed both client/server type checks and production bundling, with Vite's existing large-chunk warning. Changed-file whitespace checks passed.
- No browser/gameplay/two-client playtest was run. The reported nonlethal-shot movement interruption and original class-presentation race were not independently reproduced in a browser; their input/ordering paths were hardened and still require owner acceptance.

#### Owner regression checks

Restart the game server and reload clients together because the respawn/revive protocol changed. Start fresh sessions, rather than relying only on an already-warmed room.

1. In Training and Sparring Range, move immediately after joining, then respawn and check initial movement again.
2. Keep W held while taking nonlethal damage; confirm uninterrupted movement without releasing/repressing it.
3. Die, select each desired class before respawn and confirm the spawned tools match the selection.
4. In Checkpoint, hold E as Medic to revive a downed teammate; release partway and confirm cancellation. Check that proximity alone and other classes cannot revive.
5. Place a sentry against an enemy, verify friendly direct-bullet interception, then pick it up and re-place it using only the local preview.

No unresolved design decisions were introduced. Native input, visual behavior and rendered performance remain owner verification, not claims established by the automated suite.

#### Owner acceptance for merge

After the regression fixes, the owner reported "all is good now" and approved committing the feature branch, merging into `main` and pushing. This records general owner acceptance; it does not establish that every migration recovery/two-client check above was individually exercised. No additional agent browser playtest was run.

### Global gameplay rules

Implemented the [global gameplay rules plan](documentation/plans/global-gameplay-settings.md) on `feat/global-gameplay-rules`. All modes use the same authoritative room rules whether hosted locally or remotely.

- The launcher carries one loaded round plus one reserve, hand grenades are capped at two, and each eligible adhesive kit carries up to three charges. Static ammunition stations replenish eligible stock repeatedly after two seconds in visible proximity. Support crates use the same interaction but retain finite stock. Resupply does not fill magazines or recall deployed charges.
- V starts a quick punch. The server checks timing, reach and obstruction using the accepted actor pose; both camera views show the punch and restore equipped presentation afterward.
- The downed/death camera blends into an attacker orbit when available, otherwise it follows the victim. Mouse input takes over the orbit, left-click returns to the victim, and Esc remains available. Early respawn stays optional; revival and the prior gameplay camera preference are preserved.
- The HUD displays the active rather than queued class. Recon can keep multiple independent 30-second last-known markers; recovery respects viewer eligibility and remaining duration.
- Checkpoint freezes the final winner, score and actor kills/deaths for the results dialog. The host can restart; Return to Deploy remains available. The ranges have no new end condition.

`npm test -- --maxWorkers=2` passed **596 tests in 77 files**. The default `npm test` run passed 595 of 596; the animation showcase exceeded its existing five-second timeout. `npm run build` passed both type checks and the production bundle, with Vite's existing large-chunk warning.

No browser, gameplay or two-client playtest was run. Restart the server and reload clients together because the protocol and private snapshot version changed. Owner acceptance remains: check station discoverability and refill feel in each mode, punch animation and balance, native pointer-lock and camera behavior on down/revive/respawn, and Checkpoint results plus recovery and spot visibility over a real connection.

#### Supply presentation follow-up

- [Static station model](src/adapters/rendering/three/supplyStationModel.ts): an olive supply locker with amber ammo symbols and a floor ring. The follow-up moved the display pack from the clipping middle shelf to the lid and made the cabinet solid cover in every mode. Station positions, refill radius and timing are unchanged; visibility is checked above the lid.
- [Transfer animation](src/adapters/rendering/three/supplyTransferEffects.ts): nearby Medical Kit healing and successful station or crate refills send the recipient a source position in existing private feedback. Small, translucent copies of the existing pack models spin, drift toward the player's body and fade. No animation starts for full, blocked, or interrupted resupply. The owner's melee tuning is 45 damage.
- Targeted Vitest runs passed 9 animation and supply-physics tests and 5 room integration tests covering Medical Kit healing, both portable crate variants, static resupply and punch damage. `npm run build` passed both type checks and bundling, with the existing Vite chunk-size warning.
- No gameplay or browser playtest was run. Check the locker silhouette at range, and confirm the miniature packs are visible without obstructing aim while moving, in first and third person.
- For the solid-cover follow-up, all 15 selected room/map tests and 15 character-movement tests passed. These checks cover authoritative shot and physics obstruction in all modes, a successful refill from beside the locker, and the character controller stopping at its edge. `npm run build` passed with the existing chunk-size warning. The visual clipping fix still needs an in-browser look.

#### Early respawn keyboard shortcut

- Space and Enter now request early respawn from the visible downed prompt without depending on button focus or pointer lock. Removed T from both input and prompt text. The three-second eligibility, clickable button and normal jump binding are unchanged.
- The targeted menu and server respawn run passed 13 tests; `npm run build` passed with the existing Vite chunk-size warning. No browser playtest was run; verify Space in-game once the respawn button becomes available.

#### Middle-click camera switch and punch feedback

- Pressing the mouse wheel switches the existing camera mode during live gameplay without changing wheel-scroll weapon selection. This does not override the downed or artillery camera.
- First- and third-person punch animations share a timed wind-up, strike and recovery. The server still deals 45 damage on an eligible actor hit. It nudges the first exposed movable world prop without damaging it, and fixed surfaces stop the swing and show a small impact effect. Downed and limp cosmetic ragdolls react only within the unobstructed swing segment.
- `npm test -- --maxWorkers=2` passed all 609 tests in 78 files, including the middle-click input, punch timing, prop, cover and ragdoll checks. `npm run build` passed both type checks and bundling, with the existing Vite chunk-size warning.
- Restart the server and reload clients together for the updated punch impact event. No browser playtest was run; check the camera switch, punch feel in both views and the visibility of the impact effect in-game.

#### Limb-specific punch reactions

- Confirmed punch hits now find the struck limb on the local rig. Posed limbs recoil after the normal grip and foot placement solve; limp bodies receive a stronger point impulse rather than a whole-body shove. A brief neutral puff marks contact. The server still deals 45 damage to eligible opponents and sends only cosmetic feedback for teammate contact.
- 73 selected ragdoll animation, ragdoll physics and room tests passed, including a struck armed forearm recoiling independently and a teammate receiving the impact without a damage confirmation. Both type checks and the production build passed with the existing chunk-size warning.
- No gameplay or browser playtest was run. Restart the server and reload the client, then check arm, leg and torso contact and the relative recoil strength in-game.

#### Invincible practice dummy

- The stationary Training Range target `target-practice` stays at full health across damage sources while still showing punch and firearm reactions. Other targets remain damageable. The proximity-bomb tests retain a damageable fixture to verify blast damage.
- 22 selected target and punch tests passed. `npm run build` passed both type checks and bundling, with the existing Vite chunk-size warning. No browser playtest was run.

#### Own firearm tracers

- The first-person rifle and pistol tracers now start at the visible muzzle instead of projecting down the center of the camera as a dot. The shooter and observers receive the same accepted endpoint. The shot origin, damage and movement collision rules are unchanged.
- 15 selected camera, tracer and room tests passed. The checks include screen-space visibility, point-blank muzzle clamping and the same cover-limited endpoint for shooter and observer. Both type checks and the production build passed with the existing Vite chunk-size warning.
- Restart the server and reload the client, then check both weapons in first person. No browser playtest was run.

#### Soft enemy separation

- Human and bot movement share a short-range horizontal separation rule. Living opponents and Training Range targets, including the invincible dummy, resist direct movement and give a gentle outward nudge; teammates and downed/dead bodies remain pass-through. Existing world collision, hit detection and human pose validation are unchanged.
- 99 tests passed across the separation, character movement, ragdoll and room suites. Both type checks and the production build passed with the existing Vite chunk-size warning.
- No gameplay or browser playtest was run. After restarting the server and reloading the client, walk into and strafe around the practice dummy and a hostile bot, then verify teammates and downed bodies remain pass-through. Human separation uses replicated positions, so feel under network delay still needs owner verification.

#### Point-blank punches and firearm limb impacts

- Punches use the standing or crouching eye height and retain their aim at point-blank contact, even if the ray starts inside the target's gameplay hull. Actor bounds allow an 18 cm graze, with a cover check to the contact point and the same maximum reach and damage.
- Confirmed firearm contacts now identify the actor and ray for cosmetic recoil and a bright struck-limb flash with a quarter-strength body tint. The server still owns health and uses the existing firearm hitboxes and damage.
- 11 focused tests passed for crouched shin recoil, point-blank and grazing punches, cover, the invincible dummy, and firearm flash strength. The broader run passed 77 suites; an outdated effect assertion and timing failures in the remaining two suites were resolved on an isolated rerun (24 tests passed). The production build passed with the existing Vite chunk-size warning.
- Restart the server and reload the client together for the updated weapon effects. No browser playtest was run. Check crouched punches aimed at the dummy's legs from arm's length and point-blank, then shoot its arms and shins to check the contrast and recoil.

#### Cosmetic downed-limb impacts

- Downed ragdolls reuse the limb highlight and recoil on punches and along accepted firearm tracer segments. This is client-only: no new damage, hit confirmation, bleedout, or projectile blocking.
- Seven focused ragdoll and room tests passed, including hits bounded by the impact point and a firearm ray passing through a downed actor without changing their health or bleedout. No browser playtest was run.
- Merge verification: `npm test -- --maxWorkers=1` passed all 625 tests in 79 files, and `npm run build` passed both type checks and production bundling with the existing Vite chunk-size warning.

### Base Destruction graybox

- The [new mode](documentation/modes/base-destruction.md) uses the existing server-backed damage, fracture and lifecycle paths. Both sides start with two roster slots and can fill empty ones with basic bots; humans replace bots without bypassing respawn eligibility.
- The server uses attached structural brick counts for the balance board and triggers final collapse at 75% loss. Collapse clears remaining cover and locks respawns without damaging survivors. The winner/draw follows standing actors on locked teams.
- Fixed client debris using Training Range brick IDs to look up geometry in Base Destruction. The focused fracture and base tests passed (9 tests), including chip placement and a detached base roof shattering on landing.
- Fixed the shared objective results dialog being hidden by the downed overlay, and kept Deploy open after the round reset respawns players. All 70 room integration tests passed, including Base Destruction restart and starting the next round; the production build passed. Owner browser check: restart from the results and deploy again.
- Moved the results dialog outside the click-through HUD and stopped gameplay key handlers from intercepting its controls. Verified the markup, 16 menu/input tests, and the production build. Owner browser check: click **Return to Deploy** while downed and while standing.
- Polished the objective results dialog with a clearer outcome, final Base Destruction standings, and role-specific restart guidance. Markup checks, 18 focused menu/input/base-rule tests, and the production build passed. Rendered review remains with the owner.
- Added a presentation-only Base Destruction victory camera. It prioritizes the standing winning base, falls back to a standing winner, respects reduced motion, and keeps Deploy and the HUD out of the shot. All 29 focused camera/view/menu/base tests and the production build passed. In-browser framing and fallback are still for owner review.
- `npm test -- --maxWorkers=1` passed all 631 tests across 80 files, including the threshold, collapse, host transfer, replacement, reconnect, draw and restart checks. `npm run build` passed both type checks and production bundling with the existing Vite chunk-size warning.
- Controlled two-client browser check: a second human replaced a Red bot. Both clients showed Red at 26% with 27 of 104 bricks left, then 0% and respawn lockout on the next brick. Both showed the Blue win and the winning-base shot with Deploy hidden. The downed guest returned to Deploy, and the host restarted from results, restoring both bases and all actors in round 2. A local fixture drove damage and elimination; the integrated browser rejected pointer lock on redeploy.
- Owner playtest: both clients restarted and returned to combat without refreshing or rejoining. The owner reported that the collapsed-winner camera fallback appeared to work. The full map, dedicated team supplies, and structural bot tactics remain deferred.
- Merge verification: `npm test -- --maxWorkers=2` passed all 634 tests across 81 files on the isolated Base Destruction branch. `npm run build` passed both type checks and production bundling with the existing Vite chunk-size warning.
- Two-building map test: added a flanking shelter per team using the existing fracture grid and team brick counts. The room test and owner playtest confirmed that losing one building leaves 50% standing without locking respawns, crossing 75% total loss triggers collapse and respawn lockout, and restart restores both buildings. All 89 targeted room, recovery, base-rule, debris and victory-camera tests passed; the production build passed with the existing Vite chunk-size warning. The tactical value of the flank remains to be evaluated before expanding the map.
- The full mirrored map now has six buildings per team, team-only ammo and health depots, and explosive barrels. Buildings, cover, and perimeter walls use 1,496 destructible bricks, with 584 counted per team; neutral structures do not affect base standings. Team supplies shut off when their roofs or fixtures are lost. The 75% match threshold is unchanged. All 113 map, movement, fracture, room and recovery tests passed; these include reaching the HQ roof with the character controller and existing bots patrolling both ground approaches. The production build passed with the existing Vite chunk-size warning. Owner browser checks remain for combat readability, supply visibility and match pacing; advanced bot tactics were not changed.
- The mirrored HQ pilot adds original Blender-authored concrete panels and narrow team-colored steel trim. The façade follows authoritative brick visibility and adds no collision. The first stair flight on each HQ now uses 0.25 m destructible risers with shared player and server step assist. One bot per team patrols the landing and falls back to its ground route when the flight or landing breaks. The pilot changes the original graybox brick counts above without changing the collapse threshold, and leaves other buildings and flights unchanged.
- Asset, movement, fracture, bot brain and room regressions passed. The recovery test now uses shared explosive health tuning for its lethal hit; the final layout, recovery, barrel and box simulation rerun passed all 66 tests. Client and server type-checks passed, and the production build included the façade GLB with the existing Vite chunk-size warning. Owner playtesting remains for façade readability, breaches and stair feel; no browser playtest was run.

### Global fine structural breakage

- Range and Checkpoint now use destructible brick colliders for formerly static structural cover and perimeter walls. Finer grids apply across all three modes without adding another gameplay path. The current counts are 6,093 bricks in Range, 3,812 in Checkpoint, and 6,624 in Base Destruction. Terrain, movement limits, and standalone supply lockers are unchanged.
- The final production build and all 771 tests across 106 suites passed. A server physics regression verifies that a sub-half-metre HQ breach passes blast exposure while its neighbor still blocks it. Checkpoint coverage verifies that the east shortcut has no hidden blocker and that a converted spawn screen breaks and restores on restart. The first HQ stair flight still supports walking; a slightly lower first riser on each upper flight keeps the jump route to the roof usable on the finer grid.
- On the Apple M1, `npm run benchmark:m4 -- --breach` measured 12.33/9.34 ms p95 server simulation ticks for two/eight players. `npm run benchmark:fracture` measured 8.12 ms p95 physics steps with 256 debris pieces and eight ragdolls. These headless runs do not measure rendered frames or network traffic; owner playtesting remains for breach readability, large collapses and match pacing.

### Load-bearing structural collapse

- Destroying bricks now checks the affected foundations and upper sections for loss of ground connectivity, insufficient load capacity, and imbalance. The server detaches failing sections and removes their collision and cover using the same brick replication as direct hits. Clients tip or drop the resulting cosmetic islands; they do not simulate gameplay debris. Structural losses still count toward the Base Destruction round threshold.
- All 773 tests across 106 suites and the production build passed. Coverage includes a small intact breach, a building tipping off its last footing, an overloaded upper slab dropping onto a still-standing lower structure, and late-join replication. `npm run benchmark:m4 -- --breach` on Apple M1 measured 14.72/8.71 ms for a scripted 852-brick breach and 4.10/4.21 ms p95 simulation ticks with two/eight players. This headless benchmark excludes network and rendering costs. Owner playtesting remains for visible collapse direction, damage tuning and large debris events.

### Settled structural rubble

- Collapse weight and speed determine whether a detached section stays together or breaks apart on impact. Falling debris is still client-local and nonblocking. The room estimates the landing and places either an angled remnant or several smaller, scattered chunks on clear surfaces. These chunks are representative, not an exact replay of the falling structure.
- Settled chunks use the shared local/online gameplay path. They provide server-owned collision and cover, take firearm and blast damage, replicate to late joiners, and clear on round reset without restoring or deducting base integrity. Focused physics and room tests cover gentle and hard landings, occupied placement, rotated shot collision, blast damage, and replicated firearm removal. Owner playtesting remains for how noticeably the falling pieces transition to solid rubble, impact tuning, and large collapses.
- All 778 tests across 107 suites passed with one worker. Parallel runs encountered timing-sensitive room and network assertions. Client/server type checks and the production build passed.

### Base Destruction building art

- Extended the original Blender façade into a shared kit for all 12 buildings. Distinct cladding, weathering, depot markers and fascia follow the existing structural bricks; no map geometry, collision, supply rules, or bot routes changed. Team color remains on narrow trim rather than full walls.
- Eight focused art and map tests and the production build passed. The tests verify both trim colors, selective brick visibility and restoration, cladding coverage for both teams, roof and stair attachment, and a full-map art ceiling of 32 instance batches and 400,000 triangles. Owner visual playtesting remains for building recognition, trim readability, and the look of breaches.

### Base Destruction HQ silhouette (superseded)

- Both HQs now use a deep entry canopy, a low service wing and a recessed command room above a terrace. The second ground entrance connects through the service wing into the HQ. The new volumes, support posts, terrace screen and roof antenna use the same authoritative destructible bricks as the rest of the map; the guarded lamps and service box follow their mounting bricks. Other building layouts and the existing HQ stair approaches are unchanged.
- Sixteen focused tests and the production build passed. Coverage includes both ground entrances, the climb to the roof, bot fallback after stair damage, breach collision, and mounted art disappearing with its brick. Owner playtesting remains for how the new silhouette reads from the lane and how the service entrance plays in a match.

### Base Destruction radar HQ

- Replaced both box-stack HQs with a low maintenance bay, uneven pitched roof planes, a ground-floor office and an offset radar tower. The open door and wall openings are actual traversable routes or shot lines, not decorations over solid walls. Roof panels and diagonal braces use rotated bricks in the renderer, shared collider bounds, server ray tests and cosmetic compound debris. Door hardware, broken glazing, and the dish follow brick state. The old solid stair flights and their assist were removed; ladders are art-only and bots now patrol at ground level. The other building layouts were not redesigned in this pass.
- All 781 tests across 107 suites passed with one worker, and the production build passed. Tests cover traversing the actual office door, an open window shot line above its solid sill, agreement between hitscan and Rapier on sloped roof panels, roof support connectivity, and bot ground routes. No browser playtest was run; silhouette, wear readability, and the new combat sightlines still need owner review.

### Breakable HQ windows and structural blast tuning

- Both [radar HQs](documentation/modes/base-destruction.md) have translucent panes in the front and rear office windows. They use the existing server-owned brick state, collision, fracture cues and round reset. The first shot stops at the pane and shatters it; shots through the opening then pass. Panes do not block blast exposure, carry structural load, contribute to the base standing count, or leave solid rubble.
- [Structural blast tuning](documentation/systems/physics-destruction.md) is shared by local and online sessions: launcher impacts deal 75% more damage to intact structures and settled rubble, and hand grenades deal 50% more. Barrel tuning, blast radii, knockback and damage to players and props are unchanged.
- `npm test -- --maxWorkers=1 --silent=true` passed all 788 tests across 107 suites. Coverage includes first-shot blocking and follow-through, blast shattering, separate frame state, rendered pane removal, round restoration, source-specific structural damage, and unchanged player damage. `npm run build` passed both TypeScript checks and the production bundle, with the existing Vite chunk-size warning. No browser playtest was run. Restart the server and reload the client together for the updated map; glass and shard visibility and blast feel still need owner playtesting.

### Small destruction remnant cleanup

- One shared cutoff in [`rubble.ts`](shared/rubble.ts) clears isolated standing stubs of up to three connected bricks after damage and prevents small detached groups from becoming solid rubble in any mode. Small detached groups break into cosmetic chips. Scattered bricks from a hard landing also stay cosmetic and fade out. Larger sections that settle intact remain solid, shootable and replicated; unrelated cover is unchanged.
- The 41 focused tests and `npm run build` passed. The full run passed 791 tests across 106 suites; one target-simulation test in the remaining suite timed out at Vitest's default limit and passed on its isolated rerun with the same limit. Automated coverage checks the size boundary, standing collision removal, hard versus gentle rubble, and late-join replication. No browser playtest was run; walk through a breach after a collapse to check clearance in play.

### Base Destruction ammo lockers

- Each team has one static locker in the radar HQ maintenance bay and one replacing the ammo depot's green fixture. They use the existing server-owned team and line-of-sight resupply rules. Losing all host roof bricks removes the locker from resupply, collision and shot queries. The client hides it and plays a cosmetic explosion during live collapse; snapshots and restarts use the shared roof state without replaying the effect.
- The production build and focused tests passed, including room checks for team-only resupply, collider removal on collapse, and restoration on restart. The 62 map, physics, art and inspector regression tests also passed. No browser playtest was run; locker placement and the explosion's appearance remain for owner review.

### Base Destruction HQ layout adjustments

- Both HQ bays sit slightly closer to the center lane without larger roofs or arena bounds. The ladder tower meets the west eave, and the widened, centered rear office has a separate lower roof tied into the main pitches. Both office panes are twice as wide at the original height. The radar remains on the long pitch. The rotated L-shaped locker cover is tucked under the front-west roof corner, shielding the locker from the lane and east side while leaving rear access.
- The production build and 21 focused tests across six suites passed. Coverage includes physical roof connections on both HQs, bot and doorway clearance, pane dimensions and breakage, locker placement and rear resupply, round restoration, and brick-mounted art. No browser playtest was run; the updated silhouette and cover approach remain for owner review.

### Blender-first field outpost pilot

- Both [field outposts](documentation/production/assets-and-licenses.md#blender-first-destructible-buildings) now use one complete Blender scene instead of hand-authored TypeScript shapes with kit cladding. A single Blender export writes the full GLB and shared structural boxes. The client draws those boxes as existing bricks and hides the attached detail with its brick; the server still owns damage, collision and collapse. No HQ geometry, station placement, or destruction rules changed.
- A Blender-only edit to a copy moved the rear observation opening 0.18 m; the re-export moved both GLB geometry and collision definitions with the same IDs and no manual TypeScript changes. All 18 focused tests across four suites passed, covering asset/collider alignment on both teams, supported roofs, openings and breaches, brick-mounted detail and round reset. The production build passed with the existing Vite chunk-size warning. No browser playtest was run; the outpost silhouette, firing lanes and cover remain for owner review.
- Outpost detail pass: fixed the toon material cache so separate imported colors no longer share one material. Added larger yellow caution plates, blue/red unit markers at the front and rear, bolted guards, conduits, an intercom, a louver, concrete weathering and segmented roof seams. The shared structural export is byte-for-byte unchanged. All 18 targeted rendering, world and layout tests passed, including visibility and distinct colors of the marks on both teams. The production build passed with the existing Vite chunk-size warning. No browser playtest was run; check the markers at approach distance and under the canopy in play.
- The [Blender-first authoring rule](documentation/production/assets-and-licenses.md#blender-first-asset-authoring) now applies from the first prototype of every new or replacement 3D gameplay asset. This is a contributor workflow change, not a migration of existing assets or a vehicle implementation.
- Outpost refinement: removed the protruding sill pieces under the observation window and replaced them with door-style bolted trim around the opening. The caution stripes are vertical and centered on their wall panels, the conduit runs on the wider entry pier, and the entry lens retains its authored warm emission in the toon renderer. The structure export was byte-for-byte unchanged. All 19 targeted rendering, world and layout tests and the production build passed. No browser playtest was run.
- Outpost roof: the shallow metal main roof was replaced with a terracotta pantile gable and rounded ridge caps in Blender. The existing canopy keeps its dimensions and gets matching tiles. The two main slopes meet at the ridge and use the existing shared structural bricks; tiles hide with their supporting bricks. Export comparison confirmed that wall, opening and canopy geometry is unchanged. Twenty focused layout, art, collision and room tests passed, and the production build passed with the existing Vite chunk-size warning. The silhouette was checked in a Blender render; no browser playtest was run.
- Outpost roof export: the Blender exporter now bakes structural scales temporarily so the attached pantiles and ridge caps are not distorted in the GLB. All 172 re-exported meshes matched the Blender scene within 1 micrometre, and the editable scene and shared collision export stayed byte-for-byte unchanged. The new roof alignment regression failed on the old GLB; all 69 focused rendering, layout and collision tests and the production build passed with the corrected GLB. No browser playtest was run; check the roof in the Asset Browser and on both Base Destruction outposts after reloading the client.
- Outpost finish and glazing: warm lime plaster, a brick plinth, and dark timber carry the tiled roof's style through the building. All 172 existing meshes kept their geometry and attachments in the export, including the approved roof and the existing fixtures and markings. Each rear observation window now has one server-owned breakable pane using the HQ glass rules; all prior solid collision is unchanged. Blender review renders covered both faces. All 75 focused rendering, layout, collision, and room tests and the production build passed. No browser playtest was run; restart the server and reload the client, then check the finishes and shoot through the glass twice in Base Destruction.
- The owner selected the finished Field Outpost as the [visual benchmark for future building and structure work](documentation/GAME_DESIGN.md#building-identity). This documents the art direction; it does not remodel existing assets or change gameplay.

### Blender-first Radar HQ

- Both [Base Destruction HQs](documentation/modes/base-destruction.md#map-and-supplies) now use the same [editable Blender scene](art/environment/radar-hq/radar-hq.blend) and shared structural export. The open clay-tiled radar bay, west service tower, sheltered ground-floor entrance, and lane-facing ammo cover with rear access remain. The two-story office adds a rear stair and guarded landing, breakable upper glazing, and an east-side ladder to a low-walled terrace. The radar footing is clear of the upper front window's tested sightline.
- The stair uses ordinary player movement over a destructible sloped core. The server validates ladder mounting and sweeps the player while climbing; losing ladder or landing support releases the climber without waiting for another movement packet. Bots still patrol the ground. The watchtower ladders are unchanged.
- Reviewed front and rear Blender renders. All 47 focused layout, art, collision, and room checks passed, including traversal on both teams, the upper window's sightline and breakage, ladder release, and retained supplies. The production build passed with the existing Vite chunk-size warning. The broader run passed 203 of 207 tests; its four blast failures also reproduced with the original HQ geometry, so blast tuning was left unchanged. No browser playtest was run. Restart the server and reload the client together, then verify route readability, terrace duels, ladder feel at network latency, and frame rate around the more detailed HQs.

### Client round transitions

- Extracted client Deploy, restart request routing and post-reset respawn presentation into [`roundTransitions.ts`](src/presentation/roundTransitions.ts). Server authority, result rendering and world cleanup stay with their existing owners. A focused round/respawn run passed 30 tests; the client transition, menu and input run passed 20 tests. The production build passed with the existing Vite chunk-size warning. No browser playtest was run for this refactor.
- Centralized the downed prompt, countdown, and early-respawn requests in [`downedPresentation.ts`](src/presentation/downedPresentation.ts), with shared timing constants and unchanged server validation. The filtered lifecycle and room run passed 28 tests, the complete selected unit suites passed 27 tests, and the production build passed. No browser playtest was run.
- Owner smoke test: the Checkpoint and Base Destruction flows worked as intended. Checkpoint was tested as a solo room, not as a shared two-client match.
- Merge verification: `npm test -- --maxWorkers=1` passed all 641 tests after a bot-separation assertion failed in the parallel run and passed in isolation. The production build passed.

### Checkpoint bot replacement

- Checkpoint uses the same authoritative slot assignment, bot replacement, and host transfer as Base Destruction. Checkpoint's capture and scoring rules are unchanged. Ten targeted objective, room, and recovery tests passed, including joining through normal matchmaking, bot removal without kill credit, host transfer, and a late join that cannot restart the finished round but deploys after reset. The production build passed. Owner browser check: open Checkpoint twice against the same server, confirm the second human appears on Red, and test restart and redeploy together.
- Merge verification: the owner reported that the two-tab Checkpoint playtest worked. `npm test -- --maxWorkers=1` passed all 642 tests across 83 files, and `npm run build` passed both type checks and production bundling with the existing Vite chunk-size warning.

### Arc Carbine art prototype

- Generated an editable Blender scene and an animated GLB for visual review, with a modern silhouette, matte materials and a three-band cel shader in Blender. Blender 5.3.1 exported and reopened the source. Three.js loaded the revised GLB and verified five attachment sockets, four clips, no emissive surfaces, and the 1.35-second reload with magazine removal and reseating. No in-game integration or visual playtest has been done.
- Refined the carbine's exterior detail and rebuilt the receiver-to-handguard seam above the magazine. Three.js checks on the export verified that the receiver top faces are no longer coplanar, the handguard doesn't overlap either receiver section, and the magazine withdraws straight before it turns. Visual review of the revised seam is still pending.
- Integrated the GLB for the local first-person Arc Carbine only. The optics socket aligns with the camera center at full aim, the support hand follows the magazine during reload, and the visual reload follows the existing weapon timer. Three focused suites passed all 36 tests, including the shipped GLB's optic projection, reload interruption and firing/empty cues. The production build passed and bundled the GLB. Owner browser check: in Training Range, check hand clipping, optic framing, and magazine motion while aiming, firing, emptying and reloading.
- Owner reviewed the initial first-person view and reported that the left hand blended into the gun. Replaced that placeholder with a cel-shaded glove that wraps under the handguard and turns to follow the magazine during reload. `npm test -- --maxWorkers=2 src/presentation/carbineView.test.ts src/presentation/playerView.test.ts src/game/weapon.test.ts` passed all 37 tests, including the glove's clearance from the handguard core at hip and full aim, and grip orientation during and after an interrupted reload. `npm run build` passed with the existing chunk-size warning. Owner visual check for the revised glove: grip silhouette and any clipping while aiming and reloading.
- Matched the first-person sleeves to the local ragdoll's blue base color, thickened the support glove, added a bent sleeve at the left elbow, and replaced the right-hand placeholder with a glove that wraps the pistol grip. `npm test -- --maxWorkers=2 src/presentation/carbineView.test.ts src/presentation/playerView.test.ts src/game/weapon.test.ts src/game/ragdoll.test.ts` passed all 45 tests, including checks for a connected elbow bend and right glove clearance from the grip core. `npm run build` passed with the existing chunk-size warning. Visual fit and color under game lighting remain for owner review.
- Added idle breathing, speed-dependent step bob, and directional first-person Arc Carbine sway from grounded velocity. The sway fades out at full aim and does not change the camera or shot direction. `npm test -- --maxWorkers=2 src/presentation/carbineView.test.ts src/presentation/playerView.test.ts src/game/weapon.test.ts` passed all 40 tests, including directional motion with a rotated heading, settling after movement, and optic centering while moving. `npm run build` passed with the existing chunk-size warning. Owner visual check: walk, strafe, backpedal and transition into aim to assess the sway strength.
- Added a first-person sprint carry that blends in above walking pace, pulling the Arc Carbine toward the chest and turning it across the view. Aim, fire and reload take priority without changing gameplay. `npm test -- --maxWorkers=2 src/presentation/carbineView.test.ts src/presentation/playerView.test.ts src/game/weapon.test.ts` passed all 41 tests, including the sprint pose and its transitions. `npm run build` passed with the existing chunk-size warning. Owner visual check: sprint into aim and reload, and check hand placement and clipping.
- Added a smaller first-person crouch tuck that brings the Arc Carbine closer without the sprint rotation. `npm test -- --maxWorkers=2 src/presentation/carbineView.test.ts src/presentation/playerView.test.ts src/game/weapon.test.ts` passed all 42 tests, including the crouched grip offset and centered optic while aiming. `npm run build` passed with the existing chunk-size warning. Owner visual check: transition from sprint to crouch and aim while crouched.
- Added an in-place third-person mirror to the Training Range practice dummy. It reads the local player's movement and equipped third-person weapon without changing the server's target position, hitbox, or non-firing behavior. `npm test -- --maxWorkers=2 src/game/ragdollAnimation.test.ts src/game/ragdoll.test.ts server/rooms/targetSim.test.ts` passed all 79 tests, including a fixed-station gait test and the existing stationary non-firing target test. `npm run build` passed with the existing chunk-size warning. The owner still needs to visually check the pose copy and weapon switches.
- Reused the authored Arc Carbine mesh in third person for the practice mirror, players and bots. The character rig mounts the primary grip, reaches for the handguard, and turns the Carbine across the chest while sprinting. First-person animation clips, other weapons and shot rules are unchanged. `npm test -- --maxWorkers=2 src/presentation/carbineView.test.ts src/game/ragdoll.test.ts src/game/ragdollAnimation.test.ts src/game/remotePlayers.test.ts` passed all 81 tests, including grip reach in the sampled ready, aim, crouch and sprint poses and refreshing a loaded weapon without rebuilding the body. `npm run build` passed with the existing chunk-size warning. Owner visual check: inspect the dummy's hand placement, stock clearance and weapon switches.
- Adjusted the third-person Carbine shoulder pose inward. The same 81 focused tests and production build passed; the sampled poses keep the receiver within 13 cm of the chest centerline and the support hand within 5.5 cm of its handguard target. The in-game look remains for owner review.
- Lowered the third-person Carbine's relaxed carry and gated the rifle lift on aim input rather than look pitch. The same focused command passed 82 tests, including a near-right-angle relaxed elbow, stable carry while looking up, and the lift and return on aim. `npm run build` passed with the existing chunk-size warning. Owner visual check: compare relaxed and aiming poses on the practice mirror.
- Relaxed the third-person Carbine's right elbow toward the Sidekick baseline while keeping the rifle centered, supported and low until aiming. The same 82 focused tests and production build passed, including ready and aiming elbow comparisons against the Sidekick. Sidekick and first-person poses are unchanged. Owner visual check: switch between both weapons on the practice mirror.
- Lowered the third-person right arm slightly at low ready without changing the aiming or sprint targets. The same 82 focused tests passed, including a lower right-hand height check that failed before the adjustment. `npm run build` passed with the existing chunk-size warning.
- Followed up on owner screenshots by lowering the relaxed right arm further and extending the aiming arm to move the optic away from the face. The same 82 focused tests and production build passed. The pose test now checks for additional optic clearance and a lower relaxed grip height. Owner visual check: compare the relaxed and aimed poses on the mirror.

### Sidekick art prototype

- Generated an editable Blender scene and an animated GLB for the charcoal-and-olive Sidekick. Blender 5.3.1 built and reopened the source with the toon setup and a neutral display pose. Three.js loaded the exported GLB and verified all six clips and sockets, a slide that stays open after the last shot, both magazine animation paths, and slide motion after magazine seating only on the empty reload. The slide hand socket follows that motion; hand animation and in-game integration are not implemented. The current Arc Carbine asset and reload code were not changed.
- Darkened the Sidekick base and added slide markings and serrations, grip texture, frame details, and baseplate ribs. Blender reopened the toon scene. Three.js verified the exported palette and detail attachments, and the animation and socket data matched the previous export exactly. Both Arc Carbine assets were unchanged. Visual art review remains pending.
- Integrated the approved Sidekick GLB in both views. First person uses socket-fitted gloves, centered iron sights, and slide lockback; only the empty reload reaches for the slide. Both reload clips use the existing gameplay timer. Third person uses the authored resting mesh with the existing Sidekick posture, including on the practice mirror. The procedural model remains available as a fallback. The focused run passed 53 tests across the weapon views, player view, weapon system and ragdoll, and the production build passed. Owner visual check: compare first-person grip and both reloads, then switch between Sidekick and Arc Carbine on the practice mirror.
- Moved the first-person Sidekick's left palm under the seated magazine at ready and full aim. Both reload paths still use their original hand targets, and third person is unchanged. The 14 Sidekick and Carbine presentation tests and production build passed. In-game visual fit still needs owner review.
- Refined the first-person Sidekick with a 3-degree inward aim angle, a farther-forward idle pose, a larger right glove, and left fingers curled around the magazine baseplate. The 14 focused presentation tests and production build passed. Owner playtest: check grip contact and the sight picture.
- Pulled the first-person Sidekick closer at full aim to reduce arm reach, and raised and turned it inward during both reloads. The 14 focused tests and production build passed; reload key samples put the magazine baseplate within the test camera's frame. Owner playtest: check the arm bend and visibility throughout both reloads.
- Lowered the Sidekick's first-person reload pose slightly and increased the inward turn. Applied the same lift-and-turn framing to the Arc Carbine, without adding chambering or changing the authored clips or timers. The 14 focused tests and production build passed; the tests check magazine framing at key reload samples for both weapons. Owner playtest: check both reloads in first person.
- Lowered the Arc Carbine's first-person reload and moved the framing to the rifle mount so the lift and turn no longer move the support shoulder. All 14 focused tests and the production build passed; the reload test checks the shoulder anchor, elbow connection, and magazine framing. Owner visual check: watch the left sleeve at the shoulder through a reload.
- Increased the Arc Carbine's inward reload turn from 24 to 34 degrees without raising the reload pose or changing the Sidekick. All 14 focused tests and the production build passed, including magazine framing and the support shoulder anchor.
- Brought the Arc Carbine's reload pose closer without changing its height or inward angle. All 14 focused tests and the production build passed; the magazine socket remained inside the test camera at the sampled magazine exchange. Visual framing still needs an in-game check.

### Equipment art collection (editor and GLB previews)

- Exported five class helmets, five class variants across three armor profiles, six new rifle/SMG/LMG models, two launchers, and a hand grenade. Blender reopened the 19 sources and Three.js loaded all 19 GLBs. Sampled clips verified helmet detachment, firearm ready/aim/recoil and reload, bolt-action cycling, and grenade draw/deploy. Armor has chest attachments and Blender-only fit proxies. No game loading, protection behavior, damage rules, or physics changed. Appearance and fit against the animated soldier still need visual review.
- Exported 16 additional pairs for the three sentries, compact artillery, tools, supply props and two barrels. Blender reopened the sources and Three.js loaded the GLBs; playback checks confirmed that all six damage previews swap intact geometry for distinct damaged geometry. The standalone collection now has 35 new Blender/GLB pairs plus a Blender protection lineup. The existing Arc Carbine and Sidekick still passed their 14 focused presentation tests. No game integration or browser playtest was performed.
- Detailed all 35 previews after visual feedback. Helmets now differ more in silhouette and the Medic has red cross patches on charcoal; both launchers use grounded field silhouettes and iron sights. Armor, weapons, tools, sentries and barrels gained role-specific trim, hardware, textures modeled as geometry, or wear. Blender reopened all revised sources. Three.js verified added meshes, unchanged socket transforms and animation samples, and all six damage swaps. The approved Arc Carbine and Sidekick files were byte-identical. Fit on the animated soldier and game integration remain untested.

### Shared soldier silhouette and representative armor fit

- Shaped the shared visible chest and pelvis without changing rig anchors, colliders, hitboxes, local raycast volumes or weapon poses. Re-exported the Recon light and Support heavy carriers with closer plates and fitted straps and side bands; their chest socket and protection rules are unchanged. Other armor sets were not re-fitted.
- The focused run passed 86 tests across torso geometry, ragdoll presentation, physics and animation, including contact checks on both real armor GLBs. The full suite passed 695 tests across 93 files; the production build passed with the existing chunk-size warning. Owner visual review remains for both carriers in idle, aim, crouch and downed poses; no browser playtest was run.

### Physical firearm projectiles

- Every player and sparring-bot rifle or sidearm uses the server's swept bullet flight, with shared speed and drop tuning. Impacts reuse the existing armor, damage, props and structural rules. Removed the instant tracer lines. Visible rounds start at the held muzzle in first and third person; range targets and sentries also use their muzzle for the already-traveling bullet visuals. Explosive trajectory and blast rules are unchanged.
- `npm test -- --maxWorkers=2 --silent` passed all 698 tests across 96 files, and `npm run build` passed with the existing chunk-size warning. Checks cover deferred damage, a thin obstacle intercepting after launch, range expiry, a visual round beginning at the muzzle, and point-blank clipping. Owner playtest: check third-person muzzle departure for a primary and sidearm, moving-target lead and drop at range, and cover at point-blank range. No browser playtest was run.

### Soldier class gameplay integration

- Deploy now offers each class's recommended primary, all alternative primaries, both launchers, and weapon stats. The server applies active or queued loadouts in the existing fixed slots and restores both on reconnect. Regular firearms remain hitscan; both launchers use the same impact projectile rules, with higher launch speed for the rocket.
- Wired the authored weapon, protection and field-equipment GLBs into gameplay. The eight new weapon views use authored aim, recoil and reload clips with shared sway; the third-person rig and Training Range mirror use the same geometry. Class-specific armor reduces torso hits, and a fresh helmet reduces the first head hit, then detaches cosmetically. The next unhelmeted headshot downs rather than instantly killing.
- Detached helmets keep their authored kick, tumble onto the floor or an enabled fixed surface, and stay there until the existing despawn. The real-GLB test checks landing on both surfaces and ignoring a disabled platform. All 17 focused tests and the production build passed; no browser playtest was run.
- A confirmed shot can kick a detached helmet into another tumble, including during its final fade. The shot keeps its original endpoint and damage. All 17 focused tests and the production build passed; the real-GLB test covers shot reach, fade, and landing again. The merge candidate passed all 696 tests across 94 files with `npm test -- --maxWorkers=2` after an animation test timed out under default parallelism and passed in isolation. In-game feedback remains for owner review.
- All 672 automated tests passed across 87 files, including eight real-GLB weapon tests, server protection, loadout changes at respawn, and recovery of active and queued weapon choices. Both TypeScript checks and the production build passed with the existing chunk-size warning. Owner playtests remain for first- and third-person fit, class readability, equipment animation, balance and two-client visual replication.
- Deploy now saves each class's weapon and kit preferences in browser storage for new sessions. Reconnecting still restores the server's active and queued loadouts. All 16 focused preference, loadout and recovery tests passed; the production build passed with the existing chunk-size warning. A browser restart check remains for the owner.
- The four additional rifles default to the shared Arc Carbine optic and allow switching to factory sights in Deploy. Scope choice is saved per rifle, with no change to ADS zoom or gameplay stats. Blender re-exported the four rifles; the original Carbine and Sidekick GLBs were unchanged. All 25 focused tests passed, including real-GLB checks of aim centering, a clear Arc Optic sightline and held model switching. The production build passed with the existing chunk-size warning. In-game framing remains for owner playtesting.
- The Bolt-Action Rifle now matches the Arc Carbine palette, curls its left thumb onto the fore-end, and defaults to a hollow factory scope. First-person aiming raises it into a circular view with wheel-controlled 2×, 4×, and 6× zoom. Saved Arc Optic selections still work with ordinary ADS. No weapon stats or server rules changed. Only the Bolt-Action Rifle was re-exported. `npm test -- src/presentation/authoredWeaponView.test.ts src/presentation/carbineView.test.ts src/presentation/loadoutPreferences.test.ts src/presentation/boltActionScope.test.ts src/presentation/playerView.test.ts src/adapters/input/browserInput.test.ts` passed 44 tests, and `npm run build` passed with the existing chunk-size warning. In-game scope framing, wheel feel, and hand fit still need owner review.
- Added a saved Bolt-Action Rifle **Long Range** scope option with wheel-controlled 6×, 10×, and 14× levels. It reuses the factory scope view and does not change weapon stats or the factory default. `npm test -- src/presentation/boltActionScope.test.ts src/presentation/authoredWeaponView.test.ts src/presentation/loadoutPreferences.test.ts src/presentation/playerView.test.ts src/adapters/input/browserInput.test.ts` passed 35 tests; `npm run build` passed with the existing chunk-size warning. In-game framing at 14× still needs owner review.
- The Rocket Launcher now mounts the Arc Optic on a fixed left-side bracket. First-person ADS brings the tube up to the right shoulder and centers the scope at shorter eye relief, with no zoom or gameplay changes. The 22 focused weapon tests passed, including real-GLB checks for saddle lift, right-side tube placement and a clear centered sightline. The production build passed; in-game shoulder and scope framing still need owner review.
- Extended the Rocket Launcher's rear tube and slimmed its optic brackets without moving the optic or shoulder socket. The first-person reload opens wider and the left hand inserts a round; the in-flight model reuses that geometry, selected by the server-replicated launcher ID. Hand grenades no longer play a first-person throw overlay. Throw, blast and reload timing rules are unchanged. All 678 tests across 88 files and the production build passed. Owner playtesting still needs to check framing, hand contact and projectile visibility.
- The Grenade Launcher now uses the same left-hand round insertion as the Rocket Launcher. Its front sight and muzzle and support sockets move with the barrel instead of staying on the receiver during reload. Both launchers, launcher-equipped practice targets and the Heavy Sentry use the Rocket Launcher GLB's round in flight; artillery keeps its existing visual. Damage, speed, collision and reload timing are unchanged. The production build and 40 focused model, projectile, networking and room tests passed. Owner playtesting still needs to check reload framing and in-flight visibility.
- The Grenade Launcher stays at hip height when aimed in first person, with an 8-degree visual upward tilt and unchanged shot aim. The server applies 30% gravity to the Rocket Launcher round while keeping its 38 m/s launch speed. A one-second flight test verifies unchanged horizontal speed and 70% less drop than normal gravity; grenade-launcher ballistics are unchanged. The production build and 58 focused tests passed. Hip framing and long-distance feel still need owner playtesting.
- Reduced the Grenade Launcher's drop by 20% without changing its 25 m/s launch speed, and raised its support palm against the fore-end at rest and when aiming. Newly fired visible rounds start at the held launcher or Heavy Sentry muzzle, then follow the replicated trajectory without moving backward into the barrel. Recovered rounds start at their current server positions. Shot origin and collision rules remain server-owned and unchanged. The production build and 89 focused tests passed, including GLB palm-contact, flight, and reconnect checks. Muzzle framing, grip and long-distance feel still need owner playtesting.
- Ignited explosive barrels now render their opaque damaged shell. The Blender export no longer collapses that variant's child meshes to zero size. Only the explosive barrel was re-exported; weapons, ignition, fuse and blast rules are unchanged. The ignition regression reproduced the zero-height shell before the fix. All nine focused barrel tests and the production build passed. No in-game visual check was run.
- The authored explosive barrel now uses painted and bare steel; the burning model stays sealed with a full-height dented shell, scorched finish, complete lid, and bung. Only the explosive barrel assets were re-exported. Nine focused barrel tests passed, including measurements on the shipped GLB; the production build passed. Visual review in the Training Range remains pending.

### Shared explosion presentation

- Server-confirmed detonations use a single pooled client effect; actual barrel detonations select the wider, darker, longer-lived version without changing gameplay. Standard impacts and equipment-depletion puffs are unchanged.
- `npm test -- src/adapters/rendering/three/explosionEffects.test.ts server/rooms/GameRoom.test.ts -t 'explosion effects|Heavy sentry shells explode|detonates an explosive barrel'` passed four tests; `npm test -- server/rooms/boxSim.test.ts` passed 44. `npm run build` passed with the existing chunk-size warning. Owner visual review remains for a grenade, a launcher impact, and a barrel chain in the Training Range.
- Explosive barrels retain their original 10× push and now deal double structural damage without changing blast radius, cover checks, or damage to players and props. They have 225 HP and blast-triggered follow-ups remain at least 0.25 seconds apart. All 32 focused blast, barrel, launcher and fracture tests passed, including a room test where a barrel destroys cover that survives a launcher hit. The build passed with the existing chunk-size warning. Browser tuning review remains pending.
- Increased barrel flash size and particle count, with an immediate pale cloud followed by a longer dark plume. Launcher impacts now emit more smoke without increasing their flash. `npm test -- src/adapters/rendering/three/explosionEffects.test.ts server/rooms/GameRoom.test.ts server/rooms/boxSim.test.ts -t 'explosion effects|Heavy sentry shells explode|synchronizes brick damage in both buildings|target.s launcher round hits|detonates an explosive barrel|blocks blasts and launcher rounds'` passed nine focused tests. `npm run build` passed with the existing chunk-size warning. In-game brightness, smoke density, and chain-reaction readability remain for owner review.
- Launcher impacts now use the former single-stage barrel effect. Barrels start with that burst, then add a fire-and-smoke burst at triple visual scale after 0.25 seconds, with no second gameplay blast. `npm test -- src/adapters/rendering/three/explosionEffects.test.ts server/rooms/GameRoom.test.ts -t 'explosion effects|Heavy sentry shells explode|target.s launcher round hits|detonates an explosive barrel'` passed six focused tests. `npm run build` passed with the existing chunk-size warning. The visual timing and smoke coverage still need owner playtesting.
- Shortened the visual barrel follow-up delay to 0.18 seconds. Every detonation now opens with thicker white smoke, including the standard preset. `npm test -- src/adapters/rendering/three/explosionEffects.test.ts` passed three tests; `npm run build` passed with the existing chunk-size warning. No browser playtest was run.

### Reusable burning fire

- Replaced the placeholder flames on burning explosive props with a reusable fire emitter: flickering flame, lightweight heat shimmer, and rising embers. Replicated explosive health drives intensity; gameplay and fuse rules are unchanged.
- `npm test -- src/adapters/rendering/three/fireEffect.test.ts src/adapters/rendering/three/barrelModels.test.ts shared/barrels.test.ts server/rooms/boxSim.test.ts` passed 54 tests. `npm test -- server/rooms/GameRoom.test.ts server/networkClient.test.ts -t 'detonates an explosive barrel|applies full state and private session'` passed two integration tests, and `npm run build` passed with the existing chunk-size warning. Heat shimmer readability and growth under successive hits still need owner visual review.
- Tuned the fire to grow more in height than in width so successive nonlethal hits are easier to distinguish. `npm test -- src/adapters/rendering/three/fireEffect.test.ts` and `npm run build` passed. Damage and fuse behavior are unchanged; in-game readability still needs a check.
- Flame intensity now follows the server's remaining fuse (replicated in tenths of a second), rather than remaining health. `npm test -- shared/barrels.test.ts server/rooms/boxSim.test.ts src/adapters/rendering/three/fireEffect.test.ts` passed 52 tests, and `npm test -- server/rooms/GameRoom.test.ts server/networkClient.test.ts -t 'detonates an explosive barrel|applies full state and private session'` passed two integration tests, including a countdown without additional hits. `npm run build` passed; the visual ramp still needs owner review.


### Settings and developer-tools navigation follow-up

- Consolidated player preferences and development tools under the existing Settings menu tab. Developer Mode now reveals a Tools subsection; Options, Asset Browser and Character Rig are its subtabs. Removed the separate top-level Developer Settings tab.
- Moved the isolated procedural animation/ragdoll showcase into its own Character Rig subtab. Selecting the procedural soldier rig in Asset Browser now exposes an **Open Character Rig** action that switches directly to that inspector.
- The catalog entry remains explicit that the soldier rig is procedural and is not a standalone authored GLB. The Character Rig inspector reuses the existing isolated AnimationGallery simulation and controls.
- Automated checks and browser visual validation have not yet been run for this follow-up. Owner check remains for Settings navigation, Developer Mode visibility, selecting the procedural soldier entry, opening Character Rig, and using its controls.


### Production UI foundation — Phase 1

- Removed the Developer Mode toggle and its client-side visibility state. Settings > Tools is always available, and diagnostics update without requiring a mode toggle. Asset Browser and Character Rig visibility no longer depends on a Developer Mode flag or development-build check; server-side scenario authorization remains the authority for restricted scenarios.
- Updated the menu regression tests and canonical menu documentation for always-visible Tools. The code changes have not yet been executed locally; automated test, type-check, build and browser verification remain pending.
\n\n### Production UI — Phase 1 shared responsive foundation\n\n- Added semantic UI tokens for surfaces, borders, text, accent, spacing, radii, focus and touch-target sizing. Applied common focus behavior and touch-friendly minimum heights to primary navigation and results actions.\n- Added safe-area-aware, viewport-constrained menu/dialog layouts; narrow-screen navigation and class-detail stacking; compact-screen and short-landscape rules; and reduced-motion handling. Existing menu, settings, Tools, results, Training menu and asset/rig preview surfaces now share the responsive baseline.\n- Documented the target viewport matrix (320×568 through 1440×900). No browser screenshots or automated layout tests have been run; actual rendering at those viewports remains to be verified.\n

### Production UI — mode-specific map selection plan

- Extended the approved responsive UI milestone with a mode-scoped map-selection step between mode selection and class/loadout. Each current mode has one authored map, so the first UI must show that map as a selected preview rather than fabricate alternatives. The plan requires canonical map identifiers/metadata, remembered and validated mode/map/class choices, responsive touch interaction, and explicit safe session transitions. This is planning only; no gameplay or UI implementation changed and no tests were run.


### Production UI — Phase 3 mode-specific map selection

- Added stable map IDs and display metadata beside each mode's existing shared map definition: Training Range in `shared/arena.ts`, Checkpoint in `shared/checkpoint.ts`, and Base Destruction in `shared/baseDestruction.ts`. No new mode registry or duplicate gameplay geometry/rules were introduced.
- Deploy now presents a mode-scoped map selection panel before class/loadout. It displays the selected map name, grounded description, mode-specific facts, and a top-down schematic preview. The current one-map-per-mode constraint is explicit; no placeholder alternatives or fake carousel were added. Existing mode navigation and server URL preservation remain unchanged, and the last selected mode/map are persisted when browser storage is available.
- Added focused tests for mode-to-map compatibility, stable map IDs, invalid remembered-map fallback, and the existing mode URL contract. Tests, type checks, production build and browser viewport review have not yet been run. Owner review remains for all target viewports and switching modes from an active session.


### Production UI — shared-geometry 3D map previews

- Moved the match scoreboard action into the selected map row and removed the separate Deploy controls shortcut. Settings > Controls remains available. Menu, play-session, scoreboard and control binding tests passed (37 tests); `npm run build` passed with a chunk-size warning. Owner visual verification remains pending.
- Reduced the unselected live map preview to a compact pane (up to 260 × 166 px on desktop) and a 108–140 px strip on narrow screens. After selection, only the map name and Change Map button remain. Play-session and Deploy selection tests passed (11 tests); `npm run build` passed with a chunk-size warning. Owner visual verification remains pending.
- Replaced the hand-authored SVG schematics in Deploy with an isolated Three.js preview scene.
- The preview consumes each mode's actual shared arena boxes and destructible brick definitions (ARENA_BOXES / ARENA_BRICKS, CHECKPOINT_BOXES / CHECKPOINT_BRICKS, BASE_BOXES / BASE_BRICKS). Changes to those source layouts flow into the preview automatically; no separate preview layout needs editing.
- Added slow automatic camera orbit and pointer/touch drag rotation. Rendering is skipped while the document is hidden or the preview host has no visible size; no Rapier world or gameplay simulation is created.
- Visual material treatment is a lightweight preview palette derived from existing material IDs, not a full reuse of the in-game lighting/material pipeline. External visual assets that are not represented in the shared geometry are not shown.
- Automated tests, type-check, production build and browser/mobile rendering review have not yet been run for this revision.


### Production UI — live map preview interaction

- The 3D map preview continues rendering while the pointer or touch drag changes the camera. Automatic orbit pauses only while dragging; the preview resumes its orbit from the manually adjusted angle on release.
- This is a presentation-only animation-loop change. Automated tests, type-check, production build and browser interaction review have not yet been run.


### Production UI — Phase 4 Settings and Controls

- Reorganized Settings into Controls, Gameplay and Tools. Existing camera view, mouse sensitivity and bot difficulty remain functional under Gameplay; unsupported Video, Audio and Interface controls were not added.
- Added a grouped, read-only controls reference directly in Deploy and under Settings > Controls. Keyboard and mouse labels are derived from canonical binding constants shared with gameplay input routing and the browser input adapter; remapping is not implemented.
- At the time of Phase 4, the Training Range panel still used Tab; Phase 6 reassigns it to T and reserves Tab for the live scoreboard.
- Added focused tests for canonical binding coverage and settings/controls navigation. Tests, type-check, production build and browser/mobile review have not yet been run.


### Production UI — Phase 5 overlay and modal consistency

- The Deploy / Settings surface now exposes modal dialog semantics while open, keeps keyboard focus inside its interactive controls, focuses the primary Deploy action on entry, and uses Escape as back navigation from Settings to Deploy. Deploy remains open until the player explicitly resumes.
- Added a shared native confirmation dialog for leaving an active or recoverable session when switching modes and for creating a fresh session (including the Tools reset action). Escape and Cancel abort the action; mode preferences are persisted only after confirmation; network disconnect/navigation occurs only after acceptance.
- Applied shared responsive surface, focus and touch-target styling to confirmation and round-results dialogs. Confirmation keyboard input is isolated from gameplay handlers.
- Added focused tests for confirmation resolution and menu focus/back state. Test execution, type-check, production build and browser review have not yet been run. Owner review remains for keyboard-only navigation, Escape cancellation, mode switching, fresh-session confirmation, results dismissal and mobile dialog sizing.


### Production UI — Phase 6 live scoreboard implementation

Merged in PR #60. This entry describes the original scoreboard. See [current scoring and attribution](documentation/systems/match-scoreboard.md).

- Added a non-pausing live scoreboard overlay with separate Blue/Red rosters for Checkpoint and Base Destruction, and a non-competitive Training Range roster.
- Player rows use a canonical SVG emblem for Assault, Medic, Support, Engineer or Recon, plus player/bot identity, local-player highlighting, kills, deaths and K/D.
- Player roster, class, team, kills/deaths, Checkpoint scores and Base Destruction remaining base integrity are read from the current synchronized server state. Personal points are deterministic presentation-only simulated values (marked `PTS*`); no mock values are written to replicated state.
- Human display names are not part of the current replicated player schema, so rows use generic Player/Bot labels. Assists, revives and support totals are omitted rather than fabricated because those statistics are not currently tracked.
- Tab is the hold-to-view scoreboard key in every mode. The browser's default Tab focus traversal is prevented only during active gameplay; ordinary menu/dialog focus navigation is preserved. The Training Range panel moves to T.
- Added a mobile press-and-hold scoreboard control, cancellation/release handling and a Deploy-menu access route. The overlay does not pause gameplay or acquire pointer lock.
- Added model tests for mode-specific values, base integrity percentages, empty state and deterministic simulated points.

Verification not yet run on this branch: focused Vitest tests, `npm run check`, `npm run build`. No browser/mobile/two-client playtest was run. Owner review should verify Tab down/up, repeat, blur/focus loss, menu/dialog navigation, T panel access, scoreboard live updates, mode-specific data, mobile hold/release/cancel/leave and Deploy-menu close/focus behavior.


### Production UI — Phase 7 accessibility and responsive regression review

Implemented on `feature/ui-accessibility-regression-review-v3` (pending review/merge).

- Changed the Deploy/Settings navigation from an invalid tablist containing a primary action into a labelled button group with explicit pressed state. Only the active menu section remains in the sequential tab order.
- Added roving `tabIndex` to Settings categories and Tools subtabs, with shared arrow/Home/End navigation; only the selected tab in each group is in the sequential tab order.
- Added semantic team/range regions and table, row, column-header and cell roles to the live scoreboard. The scoreboard root is labelled by its visible title and explanatory note.
- Increased scoreboard column, player, name and class labels on phone layouts to improve readability while retaining the compact responsive grid.
- Added regression coverage for menu roving focus and accessible class-emblem labels/fallbacks.

Verification not run: focused Vitest tests, full `npm test`, `npm run check` and `npm run build`. No browser screenshots or viewport review were run. Owner review remains for 320×568, 390×844, 844×390, 768×1024, 1024×768 and 1440×900, including keyboard-only navigation, reduced motion, browser zoom/text scaling, full rosters, touch targets, empty/loading/error states and short landscape. The current network schema does not include player display names, so long-name behavior remains untestable until that data exists.


### Progressive Deploy map-to-class flow

Implemented on feature/progressive-deploy-map-flow-v2 (pending review/merge).

- Replaced the horizontal mode-card row with a persistent left-side mode sidebar. The current mode is highlighted and the existing confirmed session-navigation behavior is retained.
- Reworked Deploy into a mode-scoped map gallery. The map card uses the existing rotating 3D preview, authored map name/description and factual summary tags from canonical map metadata.
- No map is selected on entry. Selecting the map collapses the gallery to a compact preview/name/description summary and reveals class selection. Change Map returns to the gallery and hides class configuration.
- Added a validated presentation state model and tests for initial map-first state, compatible map selection, invalid map rejection and returning to map selection.
- Class details remain hidden until map selection. All five class choices show compact class artwork, role, strengths/trade-offs and weapon/equipment summaries; the selected class expands with larger artwork and grouped weapon/optic, class equipment and protection configuration.
- The Deploy action remains disabled until the player selects a map and the existing server session is ready.
- Preserves the stylesheet-in-head loading fix and regression test already merged to main; this change does not replace that fix.

Verification not run for this branch: focused Deploy selection tests, full npm test, npm run check and npm run build. Main already contains a successful stylesheet regression test and build result for the flash fix, but that is not verification of these new UI changes. No browser or viewport review was run. Owner review remains for the existing 320×568, 390×844, 844×390, 768×1024, 1024×768 and 1440×900 matrix, including mode switching, gallery collapse/expand, class/loadout selection and session confirmation.


### Global online-player counter (feature branch)

- Added a live human-player total to the persistent menu tab strip. The authoritative server aggregates connected session IDs across active Training Range, Checkpoint and Base Destruction rooms and broadcasts count changes; bots are excluded. Join, leave and reconnect refresh the aggregate.
- Scope is one running game-server process. A horizontally scaled deployment would require shared presence (e.g. Redis) before presenting this as a deployment-wide count.
- Automated tests/build and owner browser/two-client validation have not yet been run for this branch.

### Map Editor placement and camera controls

- Added mouse-wheel camera zoom. Clicking an object selects it; pointer movement beyond a small threshold starts dragging so a simple selection click does not move it.
- Newly placed assets fall vertically under editor gravity and land on the ground or the highest intersected surface of another placed object. Gameplay markers are placed directly on a support surface. Dragged objects recalculate their support height as they move, keeping them on the ground or on top of nearby objects. This is editor placement behavior only; it does not add runtime physics or server gameplay entities.
- No automated tests, type-check, build or browser playtest were run for this update. Owner browser review remains necessary for wheel direction/sensitivity, selecting without moving, drag placement on uneven/overlapping assets, and saved transforms.

### Map Editor marker access and horizontal workspace

- Separated the Gameplay Markers controls from the asset-results scroll area. Marker actions now remain visible in a dedicated bounded section while the asset catalogue scrolls independently.
- Reduced the desktop side-panel widths and made the central 3D viewport consume the remaining workspace width; added responsive sidebar sizing for smaller screens.
- This is a presentation-only correction. Automated tests, type-check, build and browser layout/marker interaction have not been run. Owner review remains necessary at desktop and narrow viewport sizes, including adding each marker type while the asset catalogue contains many entries.

### Map Editor split asset preview and building category

- Added an optional **Split Preview** mode to the Map Editor asset library. The searchable list remains alongside an isolated 3D preview; selecting an asset only previews it; **Drop in Front** places it automatically and **Place Manually** lets the user position and confirm it in the world. The compact library retains its existing one-click placement behavior.
- Added a Buildings catalog category for assets discovered under `art/environment/`. The former `base-hq-facade` modular prototype has since been retired and removed; Base Destruction's tower/depot cladding is generated from runtime templates instead.
- Added catalog classification regression assertions. Tests, type-check, build and browser preview/layout checks have not yet been run.
- Documented category ownership and the maintenance rule: every catalog asset must resolve to an intentional category. Add or adjust rules in `src/presentation/assetBrowserCatalog.ts` (`AssetCategory` and `getAssetCategory`), keep both UI filter lists in sync, and add catalog classification tests. **Other** is reserved for reviewed exceptions, not missing rules.


### Map Editor split-view placement workflow

- Split Preview now offers separate **Drop in Front** and **Place Manually** actions. Selecting an asset only previews it.
- Drop in Front positions the asset 12 metres along the editor camera's forward direction before editor gravity settles it onto a support surface.
- Place Manually shows a translucent world preview that follows the pointer over the ground or existing placed objects; a viewport click confirms placement and Escape cancels.
- Compact library selection retains automatic placement. Automated tests, type-check, build and browser interaction have not been run for this update.


### Map Editor transform gizmos and snapping (reviewed update)

- Added attached Move/Rotate gizmos, G/R shortcuts, optional 0.5 m translation and 15° rotation snapping, and support settling after gizmo drags. G selects Move because W is already the camera-forward key.
- Fixed the inspector HTML string concatenation issue found in the original PR #72 draft while porting the feature onto current main. Gizmo drag movement no longer runs the editor's ordinary pointer-drag handler; inspector values refresh after the gizmo drag completes.
- This is editor-only. Undo/redo and multi-selection remain outstanding. Automated tests, type-check, build and browser interaction have not been run.


### Map Editor object mirroring (PR #77 update)

- Added **Mirror X** and **Mirror Z** controls for selected authored assets. Each flips the selected asset across its local X or Z axis by negating that scale component; position and rotation are preserved. Gameplay markers are intentionally excluded.
- The existing version 1 map contract already accepts finite signed scale values, so mirrored transforms are saved without a schema migration.
- Automated tests, type-check, build and browser interaction have not been run for this addition. Owner review remains necessary for asymmetric assets, visual face/material behavior, and save/reopen fidelity.


## Persistent Map Editor menu action

- Moved the **Map Editor** launcher out of Settings > Tools and into the main menu navigation immediately beside **Settings**. It is now directly accessible whenever the Deploy/Settings menu is open.
- The button reuses the existing dynamic Map Editor import and close callback; it disables while the editor is active and is restored/focused when the editor closes. Added a focused menu regression test for its placement beside Settings.
- Test execution, type-check, build and browser review have not yet been run for this addition.


### Map Editor close confirmation

- Added dirty-state comparison using the current map name and live placed-object transforms. Both **Close Editor** and Escape request confirmation before discarding unsaved changes; declining the dialog leaves the editor open.
- Saving, successfully loading a map, or resetting to a new map updates the clean baseline. Escape still cancels an active placement first.
- Automated tests, type-check, build and browser verification have not been run for this change.


- Styled the persistent **Map Editor** action with the same shared `.menu-tabs button` rules as **Deploy** and **Settings**, removing its separate bright filled-button treatment.

### Map Editor undo and redo (feature branch)

- Added bounded (50-state), in-memory undo/redo for placement, deletion, duplication, completed transforms, mirroring and map-name edits. Added toolbar controls and Ctrl/Cmd+Z, Ctrl/Cmd+Y, and Ctrl/Cmd+Shift+Z shortcuts.
- Loading or creating a new map resets history. Saving retains history and the existing version 1 JSON map contract is unchanged.
- Verification not run: focused tests, full test suite, type-check and production build. Browser review remains necessary for undo/redo across all edit types, gravity-settled placement, save/undo dirty-state behavior and keyboard shortcuts.


### Map Editor multi-selection (feature branch)

- Added additive/toggle selection with Shift-click in the viewport and hierarchy, combined selection bounds, and a shared transform pivot for grouped Move/Rotate gizmos.
- Manual dragging, gizmo transforms, duplication, deletion and Q/E rotation operate on the selected group. Mirror X/Z applies only to selected authored assets; gameplay markers are skipped. Numeric properties remain available for a single selection.
- Added focused tests for the selection-state helper. Full tests, type-check, build and browser verification have not yet been run.


### Map Editor Shift-selection camera fix

- Removed Shift as the camera-descend input. Shift-click can now add/remove objects in the viewport and hierarchy without also moving the editor camera downward.
- No test/build/browser playtest has been run for this small input correction.


### Map Editor optional Force Gravity

- Added a default-enabled **Force Gravity** option in Transform Tools. It controls gravity-based asset drops and manual placement settling, and constrains selected geometry to remain above the ground during numeric, gizmo and manual group transforms.
- Disabling it stops active editor drops and permits deliberate underground placement. Re-enabling it lifts the current selection above ground when needed.
- The option is editor-only; map format and server gameplay physics are unchanged. Automated checks and browser playtesting have not yet been run for this increment.



### Map Editor configurable gameplay markers

Implemented on `feature/map-editor-gameplay-entity-config` (pending review).

- Advanced the local custom-map file format to version 2. Version 1 files remain importable and are migrated in memory, with defaults applied to markers that did not previously carry settings.
- Bot spawn markers now store a team and soldier class, using the canonical soldier class IDs.
- Ammo and medical supply markers store the canonical standard/upgraded pack variant.
- Objective markers store capture radius and occupancy height. The editor displays the configured radius as the objective ring; capture duration and scoring remain owned by the selected mode's canonical rules.
- Added parser validation and focused tests for legacy migration, marker settings round-tripping and invalid settings.
- Team-owned destructible structure groups and structural component authoring are not included in this increment. Base Destruction remains unavailable in map compatibility checks, and custom maps are still not loadable by the server.
- Verification not run: `npm test`, `npm run check`, `npm run build`, or browser interaction. Owner review remains necessary for marker settings, objective ring sizing, legacy JSON import and save/reopen fidelity.


### Map Editor asset variants and collapsible panels

- Grouped authored `*-standard` / `*-upgraded` model pairs, sentry variants, all armor models and all helmet models into single Map Editor library entries. Compact placement uses the first variant by default; Split Preview exposes a variant selector before Drop in Front or Place Manually. Properties continues to allow changing the placed model variant, and the exact selected asset ID is saved. The full catalog retains all source models for other tools and class-loadout references.
- Added a vertical wireframe capture-volume preview to objective markers. Its radius and height update with the configured values, alongside the existing ground ring.
- Added independent minimize/expand controls to Asset Library, Gameplay Markers, asset preview, Hierarchy, Available Modes, Transform Tools and Properties. Minimizing Asset Library expands Gameplay Markers into the freed vertical space; asset results and the right-side inspector have bounded independent scrolling.
- Added `documentation/map-editor-v1-example.json`, a legacy-format marker-only map that can be opened to verify version 1 migration to version 2.
- Automated tests, type-check, build and browser interaction have not yet been run for this revision. Owner review remains necessary for variant selection before placement, swapping/save/reopen/undo, objective volume dimensions, scrolling and collapsing/expanding sections at desktop and narrow widths.


### Map Editor sidebar scrolling and grouped asset defaults

- Reworked the left sidebar into bounded library and Gameplay Markers rows. Collapsing Asset Library gives the marker tools the remaining vertical space; the asset list and marker list scroll independently. The right inspector remains independently scrollable.
- Split Preview exposes a variant selector before Drop in Front or Place Manually. Compact one-click placement explicitly uses the first variant in each grouped family. Armor and Helmet each use one library entry with class-specific variants.
- Added catalog coverage that the default Armor and Helmet entry IDs match the first selectable variant. Automated checks and browser verification have not yet been run for this correction; owner verification of scrolling, collapse/expand, and variant selection remains required.


### Map Editor Split Preview sidebar regression

- Fixed Split Preview overriding the left sidebar's grid layout with flex. The sidebar now keeps its Asset Library and Gameplay Markers rows in both normal and split-preview modes, including the collapsed-library layout.
- Root cause was CSS display-mode override; this is a layout-only correction and does not change map data or asset selection behavior.
- Automated checks and browser verification have not yet been run. Owner should confirm both sidebar sections remain visible and scrollable with Split Preview enabled.


### Map Editor team-owned HQ structure groups

- Added version 3 map data for Team 1/Team 2 Radar HQ structure groups. Each group stores its exported structural component data and supports optional attached ammo/medical lockers with stable IDs and HQ-local transforms.
- Added Team 1/Team 2 HQ placement actions, editable team ownership, optional locker creation/removal and local X/Z positioning in Properties. Attached locker visuals are parented to the HQ; duplicating a group creates independent attachment IDs.
- Base Destruction authoring compatibility now requires both team spawns and both team-owned HQ groups. Attached lockers are optional; standalone supply markers are unchanged.
- Version 1 and version 2 maps migrate to version 3. Added data-contract tests for migration, group/attachment round-tripping, invalid component data, duplicate attachment IDs and Base Destruction compatibility.
- Scope boundary: custom HQ groups are not yet constructed by the authoritative server. Structural damage, collapse and server-side attached-locker lifecycle for custom maps remain part of runtime map construction. Tests, type-check, build and browser playtesting have not yet been run for this increment.


### Map Editor camera pan and authored HQ lockers

- Added middle-mouse hold-and-drag camera panning across the map. Right mouse remains camera look, the wheel remains zoom, and left mouse selection/object dragging is unchanged.
- Replaced the temporary geometry used for attached HQ lockers with clones of the existing authored `supply-locker` Blender/GLB asset. Ammo and medical attachment kinds remain separate data so their future runtime behavior can differ while sharing the current static locker model.
- Removed a duplicate HQ placement method discovered while reviewing the open HQ Structure Groups branch; the retained implementation includes Team 1's mirrored orientation and the disposed-editor guard.
- Verification not run for this update: `npm test`, `npm run check`, `npm run build`, or browser interaction. Owner review remains necessary for middle-mouse pan direction/sensitivity, interaction with pending placement and selection, and supply-locker model placement/orientation in both HQ orientations.


### Map Editor map-file loading and saving

- Loading a map now updates the Map Name field after all referenced assets and attached locker models have loaded successfully.
- Saving uses the browser File System Access save picker when available. The picker prompts before replacing an existing file; the selected handle is reused for subsequent saves of the same filename. Creating or loading another map clears that target, and renaming the map prompts for a new target.
- Browsers without the save picker fall back to downloads; those browsers may rename duplicate downloads and cannot guarantee overwrite behavior.
- Fixed the map parser to accept version 2 as well as versions 1 and 3. Version 2 maps migrate to version 3 in memory; the existing v2 migration test covers the legacy marker format.
- Verification not run for this update: `npm test`, `npm run check`, `npm run build`, or browser file-picker testing.


### Map Editor box selection, camera views and gravity placement

- Added a dedicated viewport Box Select tool with drag-rectangle selection based on projected object bounds. Shift-drag adds to the existing selection; a short click selects the object under the pointer. Added Top, Side (horizontal) and Free camera presets; box selection works in each view.
- Force Gravity now searches for the nearest support beneath the current object placement height instead of raycasting from above the entire scene. This allows objects below roofs to settle on interior floors and detects sloped support surfaces. Top view placement can click through overhead geometry to lower authored surfaces.
- Objective markers bypass obstruction raycasts and always snap to the ground plane, independent of the Force Gravity toggle.
- Added unit coverage for screen-rectangle intersection. Automated tests, type-check, build and browser interaction have not yet been run. Owner review remains necessary for box selection in all views, placing inside roofed structures, sloped supports, and objective placement through obstructions.


### Map Editor nested team hierarchy and workspace layout

- Advanced the custom map format to version 4. Added non-rendering group nodes with editable names, parent-group references and Team Ownership overrides (inherit, Team 1, Team 2 or explicitly unassigned). Versions 1–3 migrate to version 4 in memory.
- Added Team 1 and Team 2 group creation plus sequential unique Outpost_1, Outpost_2, Outpost_3 child groups and unique labels for repeated Outpost assets. Assets, gameplay markers and HQ structures placed while a group is selected are assigned beneath that group.
- Rebuilt the hierarchy as a nested, collapsible tree. Selecting and transforming a group applies the transform to its descendants; child objects remain independently selectable/editable. Existing multi-selections can be grouped or moved into a selected group while preserving effective ownership. Group deletion and duplication include nested contents.
- Team ownership resolves through parent groups and is used by Base Destruction authoring compatibility for HQ structures. Existing runtime Base Destruction aggregation (all six buildings per team and the 75% collapse threshold) is unchanged; custom-map runtime aggregation remains future work.
- Moved Available Modes to a top strip, moved selected-object details into the left split panel beside Asset Library/Gameplay Markers, and kept the hierarchy on the right.
- Added data-contract tests for nested-group round-tripping, inherited/overridden/unassigned ownership, invalid parent references/cycles, version 3 migration and inherited HQ team compatibility.
- Verification not run: npm test, npm run check, npm run build, or browser interaction. Owner browser review is needed for the split-panel layout, nested group transforms, child overrides, duplication/deletion and save/reopen behavior.


### Map Editor ownership and contextual left panel correction

- Removed Team 1 group, Team 2 group and Add Child Group from Gameplay Markers. Grouping is performed by selecting existing objects and choosing **Create Group from Selection**; selected objects can also be moved into an existing selected group. No empty team/group markers are placed in the map.
- Team Ownership remains a property on each selected object or group: inherit, Team 1, Team 2 or unassigned. Group membership controls nesting and shared transforms; team ownership is independent and inherited by children unless overridden.
- The left panel is now contextual: no placed-object selection shows Asset Library and Gameplay Markers; selecting an object or group replaces those sections with Object Details; clearing selection restores the library. Available Modes remains at the top and Hierarchy remains on the right.
- New assets, gameplay markers, HQ structures, groups and duplicated objects receive unique sequential names based on their type. Legacy unnamed objects receive names when loaded.
- Automated tests, type-check, build and browser interaction have not been run for this correction. Owner review remains necessary for panel switching, ownership inheritance/overrides, grouping and unique names after duplicate/save/reopen.

### Map Editor workspace layout refinement

- Moved Available Modes from above the workspace to a full-width horizontal footer below the viewport and side panels. The mode status cards stretch across the available width.
- Moved Transform Tools into the left contextual Object Details panel. Both Object Details and Transform Tools are shown only while a placed object/group is selected; the right panel remains dedicated to Hierarchy.
- With no selection, the left panel shows Asset Library and Gameplay Markers. Selecting an object hides those sections and gives Object Details the full left-panel width; clearing selection restores the library and markers.
- Restored the compact left sidebar width when Split Preview is closed. Split Preview widens the sidebar and displays the asset list and 3D preview side by side.
- Automated tests, type-check, build and browser interaction have not been run for this layout refinement. Owner review remains necessary at desktop and narrower viewport sizes.


### Map Editor panel fill and horizontal mode cards

- Kept all three Available Modes status cards side by side; narrow layouts use horizontal scrolling rather than a vertical stack.
- Widened the default left workspace column and explicitly stretched Asset Library, Gameplay Markers, Object Details, form controls and Split Preview content to fill the available panel width.
- Split Preview retains equal-width asset-list and preview columns. Automated tests, type-check, build and browser layout checks have not been run; owner review remains required at desktop and narrow widths.


### Map Editor generic team-owned buildings and split workspace

- Removed the Team 1/Team 2 HQ placement actions. Team Ownership remains available on every selected object/group; any authored asset catalog entry categorized as a building can satisfy one side's Base Destruction building requirement.
- Base Destruction authoring compatibility now requires the existing Team 1 and Team 2 spawn markers plus at least one building assigned (directly or through inherited group ownership) to each team. Legacy Radar HQ structure groups remain accepted for old map files; the HQ is no longer a special requirement.
- Added data tests for a generic non-HQ building assigned to each team, the one-building-per-team threshold, and inherited team ownership.
- Split View now has context-specific content: with no object selected it divides the Asset Library into a full-height asset list and 3D preview; with an object selected it divides Object Details and Transform Tools into two full-height columns. Both controls share the same state and update their labels when selection changes. The preview canvas grows to fill its pane rather than retaining a fixed partial-height canvas.
- This remains authoring-content validation only. Custom-map structural damage, team-wide server aggregation and collapse still belong to the later runtime map-construction phase. Existing official Base Destruction aggregation is unchanged.
- Verification not run: `npm test`, `npm run check`, `npm run build`, or browser layout interaction. Owner browser review remains required for both split-view contexts and Base Destruction mode readiness with ordinary building assets.


### Map Editor Split View parent width correction

- Confirmed the preview itself was present; the actual constraint was the outer workspace grid limiting the Asset Library parent to 42vw. Split View now allocates the parent library 1.75fr versus 1fr for the viewport on desktop, and 1.5fr versus 1fr at medium desktop widths. The right-side Hierarchy remains separate.
- Child asset-list and preview columns continue to fill the parent. Browser layout verification has not been run.


### Map Editor viewport space allocation and future terrain/generation plan

- Refined Split View workspace allocation: the left pane retains its established width, the central map viewport receives the remaining workspace width, and the Hierarchy remains in its right-side column on desktop. The viewport is the main editor canvas that renders the map scene; its canvas is sized to fill that central region.
- Expanded the Map Editor plan with future phases for automatic playable bounds, editable heightmap terrain, and seeded/configurable procedural map generation. Generation settings include mode, planned players, map size, building/cover density, team layout and terrain style; generated maps remain editable and must pass mode/spawn/overlap validation.
- No tests, type-check, build or browser layout verification have been run for this documentation/CSS update. Owner browser review remains required to confirm the central viewport expands as intended at desktop and medium widths.


### Global unified runtime spawn selection

Implemented on `feature/global-unified-spawn-system`.

- Added the engine-neutral `shared/spawnPoints.ts` contract with stable IDs, authored positions, Inherit, Team 1, Team 2 and Bot-only assignments, inherited team resolution, actor eligibility filtering and bounded random selection. The legacy `SPAWN_POINTS` export is now only a compatibility projection of the unified Training Range records.
- Training Range now places new players at server-selected Inherit spawn points and uses the same resolver for respawns. Its sandbox teammate/enemy bot and prop placement actions remain independent, host-controlled world-placement tools.
- Checkpoint and Base Destruction now adapt their existing authored team positions to the same spawn-point contract. Team slot replacement, bot filling and team-specific respawn locations remain server-authoritative and preserve their existing positions and occupancy behavior.
- Added focused tests for open points, team restrictions, mixed assignments, empty eligibility and random-index bounds.
- Custom Map Editor spawn markers are not yet loaded into live sessions; runtime custom-map construction remains a separate phase.
- Verification not run in this environment: `npm test`, `npm run check`, `npm run build`, or browser/multiplayer playtesting. Owner playtesting remains required for initial Training Range deployment, respawn, objective-mode bot replacement and two-client joins.


### Map Editor upright building rotation

- Constrained building assets, legacy structure groups and groups containing buildings to yaw-only rotation. The Rotate gizmo exposes only the vertical Y axis for those selections, and Object Details shows only Rotation Y; Q/E remain 15-degree yaw controls.
- Map loading normalizes X/Z tilt to zero for those objects while preserving Y heading. Non-building assets retain their existing three-axis rotation controls.
- Added parser coverage for legacy tilted buildings/groups and verified that non-building asset rotations remain unchanged in the data-contract test. Automated tests, type-check, build and browser interaction have not yet been run for this increment.

## Imported Training Range host controls

- Enabled the existing server-authoritative Training Range host actions in imported Training Range rooms. The first human player is host, non-host requests are rejected, and host ownership transfers when the host finally leaves.
- Imported Training Range physics now provisions the same disabled barrel pool used by the official range, so host-spawned wooden and explosive barrels work without adding those props to Checkpoint or Base Destruction maps.
- Freeze now pauses bot simulation in imported Training Range rooms as well as the official range. Automated verification and owner browser testing are pending.

### Legacy target fixture prop isolation

- The `legacy-targets` development fixture retains its target roster but explicitly uses an empty physics-box list instead of inheriting the standard Training Range boxes and barrels.
- Added a focused regression assertion. Automated tests, type-check and build have not yet been run for this increment.


### Imported custom-map starter prop isolation

- Fixed the client physics mirror so an imported runtime map hides standard Training Range boxes and barrels that have no matching server-owned box snapshot. Server-replicated host-spawned props remain visible; official Training Range defaults remain unchanged.
- Added focused tests for snapshot authority and missing-box behavior. Automated tests, type-check, build and browser playtesting have not yet been run for this increment.


### Custom map Deploy gallery cards

- Replaced the imported-map name-only buttons with full map cards matching the official map gallery layout. Compatible imported maps show an isolated runtime 3D preview, compatibility subtitle, playable dimensions, player spawn count, optional bot spawn count and Select Map action. Incompatible maps show the same card structure with the compatibility error and a disabled action.
- Custom preview instances are disposed when a map is selected, the gallery is rebuilt or the Deploy menu is disposed. Selecting an imported map also renders its runtime preview in the selected-map summary card.
- Automated tests, type-check, build and owner browser verification have not yet been run. Verify initial Deploy shows no selected map, all custom cards render correctly, selection/collapse/change-map works, and official-map preview remains unchanged.


### Custom map Deploy cards: full-card selection

- Removed the per-card Select Map button. Compatible imported-map cards are now selectable across the full card surface and support Enter/Space keyboard activation, with hover and focus highlighting.
- Kept the runtime 3D preview interactive: dragging within the preview orbits the camera and does not select the map; a simple click in the preview still selects it. Incompatible cards remain non-interactive.
- Automated tests, type-check, build and browser interaction have not yet been run. Owner verification is needed for full-card click/keyboard selection, hover/focus styling, preview click-to-select and drag-to-orbit, and disabled incompatible cards.


### Official map Deploy card uses full-card selection

- Removed the official map's separate Select Map button. The official card now uses the same full-card click, Enter/Space keyboard activation, hover highlight and focus highlight as compatible imported-map cards.
- The official 3D preview remains draggable to orbit; a drag does not select the map, while a simple click on the preview selects it. Change Map returns focus to the full card.
- Updated the gallery test to assert the separate Select Map button is absent. Automated tests, type-check, build and browser interaction have not yet been run; owner verification remains required.


### Custom map compatibility notice lifecycle

- Clear the map-gallery notice whenever the user browses or switches modes, so an old incompatibility warning cannot remain visible with no map selected or in a mode where the map is supported.
- If a previously selected custom map cannot be carried into the destination mode, show the compatibility notice again for that mode. Import-time and validation errors continue to use the same notice area.
- Added a regression assertion for notice clearing at the start of mode-gallery rebuilding. Automated tests, type-check, build and owner browser verification have not yet been run.


### Mode switching with an incompatible previous custom map

- Removed the warning that was shown when switching away from a selected custom map that is unavailable in the destination mode. The destination gallery now opens with no map selected and no compatibility warning; its map cards communicate availability. The previous notice is still cleared on every gallery rebuild.
- Strengthened the regression test to assert that rebuilding the mode gallery does not emit a notice. Automated tests, type-check, build and owner browser verification have not yet been run.


## World inspector coverage and diagnostics — 2026-12-18

- Extended world inspection to raycast registered object hierarchies and resolve nested visual hits to their logical object.
- Custom runtime-map objects now register with the inspector; authored names survive conversion into the shared runtime map contract. Shared asset/structure visuals resolve to the structural entity to avoid duplicate selectable entries.
- Official brick structures display a readable Structure label and report aggregate renderer limitations and current intact-brick count.
- Barrel inspection now exposes live rigid-body mass, cylinder collider, active/held/burning/fuse state and explosive tuning. Current explosive-barrel HP remains explicitly unavailable because it is not replicated to clients.
- Added focused tests for hierarchical inspection and authored-name conversion. CI and browser verification are pending for this commit.


## Ordered world inspector, ownership and ragdoll coverage — 2026-12-18

- Standardized the inspection report into numbered identity, ownership, relationships, transform, physics, damage, interaction, structure and ragdoll sections.
- Preserved authored group names in runtime-map entities and exposed inherited team, parent/group membership, child entities and attached supplies.
- Fixed barrel selection: the authored barrel GLB deliberately disables child raycasts and hides the fallback surface, so inspection now explicitly accepts the registered invisible fallback proxy. Pickup and shooting paths are unchanged.
- Registered live local/remote soldier rigs, downed rigs, death ragdolls and targets for per-body-part inspection, including connected joints, physics state and lifetime. Added cleanup on respawn, removal, expiry and map/session changes.
- Clarified that client barrel bodies are kinematic mirrors of server-owned dynamic bodies, and that explosive-barrel current HP is unavailable because it is not replicated.
- Added tests for invisible proxy inspection, ragdoll identity/lifetime metadata and custom group-name conversion. CI and owner browser verification are pending for the latest commit.


### World inspector JSON export — 2026-12-18

- Added a Ctrl export chord while inspecting: hold **I** and press Ctrl to download a timestamped JSON file. Ctrl+I also works if Ctrl is pressed first. The chord consumes Ctrl only during inspection, preserving its normal crouch behavior otherwise.
- Added a versioned JSON snapshot containing the exact ordered inspector report and structured object identity, material, team, hierarchy/relationships and live diagnostics. The UI and export share the same report formatter.
- Added focused tests for JSON round-trip, report parity, live diagnostics and explicit null/empty values for unavailable metadata. Browser download and in-game shortcut verification remain pending.

## Custom-map structural destruction presentation — implemented, verification pending

- Replaced whole-component-only structural visibility with the shared per-brick instanced renderer for imported maps. Profile-derived structural surfaces now respond to the same individual brick integrity updates as official maps; non-structural GLB detail remains visible.
- Earlier fracture fixes addressed an event-ordering race: state patches could disable bricks before the impact arrived. Fracture messages now carry authoritative brick transitions and the impact together; the state-first path queues the cosmetic transition and falls back without an impact if needed.
- **Visibility fix after owner reproduction:** the official arena's scene-object list also contained the map-independent fracture meshes, hiding them on imported maps even when physics created the debris. The visibility switch now excludes those meshes. No damage, spawn, or physics tuning changed.
- Verification of the visibility fix: nine fracture/scene tests and the authoritative imported-map wall/roof integration passed. The new scene regression checks visible instances through official → imported → official, not just instance counts. `npm run build` passed with client/server type-checking and Vite bundling warnings. The owner confirmed the missing debris was resolved in the imported-map browser retest. This does not cover glass shards or multiplayer acceptance.
- Added a server regression assertion that fracture events include the exact brick transition. Full suite, type-check/build and owner browser verification are pending for this fix.
- Added focused tests for translating runtime-map brick transitions into the shared fracture-debris index space. CI and owner browser verification are pending; verify single-shot brick damage, larger breaches, unsupported-section collapse, glass and multiplayer consistency before marking the custom-map destruction gate complete.


### Custom-map authored HQ/outpost visual parity (implementation pending verification)

- Custom structure groups now resolve to the existing authored GLB visual asset as well as their structural profile. Existing custom-map structure-group saves therefore retain the detailed official HQ model rather than falling back to plain boxes.
- Custom-map authored building details are cloned from the same GLB and attached to their corresponding runtime structural bricks, so detail visibility follows brick damage and repair.
- The existing `field-outpost` and `radar-hq` asset catalogue entries remain the placement path for outpost and HQ assets; their generated Blender profiles continue to drive server-authoritative structure physics.
- Automated CI and owner browser verification are pending. Do not treat debris, glass-shard, collapse or three-mode parity as verified until playtested.


## Custom-map procedural destruction test map — 2026-12-18

- Added two Map Editor Buildings entries for isolating destruction from Blender content: **TEST WALL ASSET** (single structural wall panel) and **TEST COLLAPSE ASSET** (two wall supports with a bridging roof). Both convert directly to structural runtime entities and deliberately have no GLB visual.
- Added `tests/fixtures/destruction-test-map.game02map.json`, a version-6 Map Editor export-format fixture containing a spawn, TEST WALL and TEST COLLAPSE ASSET.
- Fixed Map Editor reopen: saved procedural structural assets are rebuilt from their shared structural profiles instead of being rejected for having no GLB URL.
- Added a Map Editor preview reconstruction test for both fixtures.
- Added a real `GameRoom` integration test that reads the saved map JSON, parses it through `parseCustomMap`, converts it through `convertCustomMapToRuntime`, starts a server-backed Training Range room, damages the TEST WALL and destroys both TEST COLLAPSE supports. It verifies the wall's authoritative damage replication and that the roof is detached and included in the fracture message.
- The fixture uses the exact versioned data shape emitted by `MapEditor.saveMap()`; it has not yet been created and re-saved through a live browser editor session. Owner browser save/reopen and visual debris/collapse verification remain necessary.

### Runtime-map fracture impact ordering — 2026-12-18

- Both the authoritative brick-state patch and the fracture impact message apply updates through the same `BrickIntegrity.assign` gate, preventing duplicate debris.
- When state arrives first, the client briefly queues the cosmetic transition so the matching fracture message can supply its impact impulse. If the message never arrives within the configured network-delay window, it falls back to spawning debris without that impulse.
- Added tests for both callback orders, duplicate suppression and actual Rapier debris bodies/rendered instances using the TEST WALL structural profile.

**Verification:** Focused CI passed on commit `29928a1`: 40 tests across six destruction/runtime-map/Map Editor files, plus five selected `GameRoom` integration tests; type-check and production build passed. Browser verification of visible chips and physical collapse is still pending.


## Runtime-map destruction event-chain integration — 2026-12-18

- Extracted `RuntimeMapFractureClient`, the production bridge used by `main.ts` to consume NetworkClient brick-state and fracture callbacks, apply the integrity gate, update runtime-map visuals/colliders, and spawn client-local Rapier debris.
- Added a server/client integration test using the saved Map Editor test map. A real `NetworkClient` joins the server-backed Training Range room; the test fires actual player shot messages through the server projectile/hit path, receives Colyseus state/fracture events, and verifies that the production client bridge creates dynamic Rapier chip bodies and visible instanced pieces.
- The same test destroys both TEST COLLAPSE supports, receives the detached-roof transition through replication, verifies a compound dynamic island body is rendered, and steps Rapier to confirm the roof island physically falls.
- The focused CI workflow now includes this test explicitly. Automated results are pending; no browser playtest has been run. This test covers the networked client/server event chain but does not replace owner verification of actual rendered gameplay, glass, multiplayer timing, or other asset types.


## Runtime terrain collision foundation — 2026-12-18

- Added an optional terrain configuration to the shared Rapier physics sandbox.
- Terrain uses one static heightfield collider with the editor's Z-major samples converted to Rapier's column-major order; footprint dimensions and center translation are preserved.
- The legacy sandbox floor is replaced by up to four non-overlapping outside-footprint strips, avoiding a hidden coplanar floor beneath authored terrain. Maps without terrain retain the original floor collider.
- Added focused tests for heightfield creation, floor masking, outside-floor retention and legacy behavior.
- This is a reusable physics foundation only. Runtime map conversion, actual server/client map wiring, terrain rendering and deploy enablement remain outstanding.


## Editable terrain material painting — 2026-12-18

- Added optional normalized 8-bit material blend weights per terrain sample, ordered by the shared grass/dirt/rock/sand/snow material catalog. Legacy terrain data without weights continues to use its single base material.
- Added deterministic radial material painting with smooth falloff and normalized channel sums. Terrain validation rejects malformed, out-of-range or non-normalized blend data.
- Added a separate Map Editor material-paint mode using the existing radius/strength controls and selected material. Paint strokes participate in the existing terrain history, dirty-state, save and export flows.
- Editor and runtime terrain meshes render the same per-vertex blend colors. Mesh builders read packed weights directly to avoid per-vertex temporary array allocations. This is the data/rendering foundation for PBR splat-map texture blending; actual texture assets and GPU texture blending are not yet implemented.
- Focused shared and runtime mesh tests, type-check and production build passed on commit d04ef67dba882808cbda193eed263a2c9b535e93.
- Remaining owner checks: paint several materials on a custom map, save/reload/export/import, verify undo/redo and compare editor/runtime appearance. M1 performance and two-client terrain collision checks remain outstanding.


## GPU terrain splat-map foundation — 2026-12-18

- Added a shared Three.js terrain material adapter used by both the Map Editor and runtime terrain renderer.
- Authored per-sample weights are packed into two bounded RGBA DataTextures (four channels plus the fifth channel) and sampled in the terrain fragment shader. Weight interpolation now happens per pixel rather than being limited to terrain vertex-color interpolation.
- Splat textures are updated in place when brush painting changes the map, avoiding per-stamp texture allocation. The runtime keeps the existing toon material style; the editor uses its standard material style.
- This step still blends the existing five palette colors. Blender-authored PBR albedo/normal/roughness texture assets and their texture-library loading are the next step; this is not yet the final textured terrain.
- Focused tests cover splat packing, shader injection, texture reuse during paint updates, and runtime terrain geometry. 


## Terrain runtime and material milestone — owner playtest update

- Owner reports the authored hill and slope playtests work in gameplay and the M1 MacBook maintains 60 FPS. This closes the initial M1 terrain performance/playability check for the tested map and setup.
- Separate two-client multiplayer parity and broader spawn/object/support edge-case checks remain outstanding; do not generalize the playtest to every map size or maximum terrain resolution.
- Added the shared GPU splat-map material path: terrain weights are uploaded as compact textures and blended per pixel in the fragment shader. Both Map Editor and runtime use the same material adapter. Current output remains palette colors; imported Blender-authored PBR maps are the next art/material step.


## Blender terrain PBR material library — authoring pipeline added

- Added an original Blender generator for five deterministic, seamless terrain material sets: grass, dirt, rock, sand and snow.
- Each set exports sRGB albedo plus linear tangent-space normal and roughness PNGs. The generator also saves an editable `.blend` preview scene and a versioned manifest with stable IDs, texture paths and world-space tile sizes.
- The procedural fields use periodic lattice noise with wrapped neighbours for repeatable UV tiling; no third-party texture packs are introduced.
- Added a manifest contract test that checks channel order against `shared/mapTerrain.ts` and verifies all three map declarations and colour-space metadata.
- This is the Blender authoring/library step only. The generated binary assets have not yet been produced in this environment, and the runtime/editor renderer still uses the existing palette fallback. No map format or terrain shader changes are included. Run the Blender command in `documentation/production/terrain-material-library.md` to generate the source and PNGs; then proceed with shared texture loading and GPU PBR blending.


## Terrain material detail revision — 2026-12-18

- Reworked the Blender generator from one shared low-contrast noise recipe into five deterministic, material-specific profiles with broad, medium and fine detail.
- Added directional periodic noise for grass blades, rock strata, sand ripples and wind-packed snow; added soil clods/grit and weathered rock fracture variation.
- Rebuilt tangent normals from each material's multi-scale height field using world-scaled UV gradients, so high-frequency detail contributes visible surface relief.
- Added each profile name to the generated manifest. Existing generated PNGs and the editable Blender file must be regenerated locally before quality review; no runtime texture integration is included in this step.
- Automated checks and Blender generation have not been run in this environment. Owner visual review is required before proceeding to runtime integration.


## Temperate field-grass visual refinement — 2026-12-18

- Refined only the grass generator after the first in-game review: broad periodic density fields now create irregular dense and sparse turf patches instead of exposing a uniformly spaced cellular pattern.
- Warmed and lifted the exposed soil/thatch albedo so gaps read as natural ground rather than near-black holes. Individual blade fans are less numerous, slightly longer, more colour-muted, and use a curved centreline for a less flat, stamped-leaf silhouette.
- Updated the grass profile identifier and manifest contract test. The other four terrain materials, runtime shader, texture resolution, map data and geometry remain unchanged.
- Blender regeneration, automated tests, CI and a second in-game visual review have not been run for this refinement. Inspect the regenerated material at both close and normal gameplay distances before further tuning.


## Dense grass coverage correction — 2026-12-18

- Reduced the exposed-ground proportion in the grass material by increasing turf crown radius and raising the minimum coverage retained in sparse macro patches.
- Lifted the exposed thatch/soil albedo to a warmer mid-brown so remaining gaps do not read as black holes in the in-game view.
- Updated the grass profile identifier and manifest contract test only. Other terrain materials, runtime shader, geometry and map data are unchanged.
- Blender regeneration, automated tests, CI and owner visual review remain pending.


## Grass spot-pattern removal — 2026-12-18

- Removed the cellular distance-field turf crowns and their circular crown highlights, which created round green spots in the gameplay view.
- Replaced them with continuous turf coverage shaped by overlapping periodic noise fields. Blade fans are distributed across the grassy surface rather than concentrated at circular crown centres, increasing blade coverage while retaining warm, limited thatch gaps.
- Updated the grass profile identifier, manifest contract test and authoring documentation. Other materials, runtime shader, geometry and map data are unchanged.
- Blender regeneration, automated tests, CI and in-game verification are pending.


## Grass line-detail removal — 2026-12-18

- Removed individually stamped elongated blade strokes from the grass material and removed the directional sine-wave leaf rhythms that could read as parallel lines.
- Replaced those details with non-directional fine-scale noise in albedo, height and roughness, preserving continuous turf and broad colour variation without drawn line motifs.
- Other material profiles, runtime shader, geometry and map data remain unchanged. Updated grass profile identifier, manifest test and material documentation.
- Blender regeneration, automated tests, CI and in-game verification are pending.


## Grass layered micro-detail pass — 2026-12-18

- Preserved the accepted v7 continuous grass base and added two independent high-frequency periodic noise layers over it.
- The additive layer contributes subtle non-directional albedo grain plus matching low-amplitude height and roughness variation. It deliberately avoids circular masks, blade strokes and directional sine rhythms.
- Updated the grass profile identifier, manifest contract test and authoring documentation. Other material profiles, runtime shader, geometry, map data and material tile sizes are unchanged.
- Blender generation, automated tests, CI and in-game inspection are pending. Review close-up and normal gameplay distance to confirm the new micro-detail is visible without becoming visual noise.


## Layered micro-detail for remaining terrain materials — 2026-12-18

- Preserved the accepted grass v8 generator and profile unchanged.
- Added material-specific high-frequency detail over the existing broad forms: fine grit for packed earth, mineral chips for weathered rock, granular detail for sand, and subtle ice crystals for packed snow.
- Each layer contributes restrained albedo, height and roughness variation so the normal maps remain derived from the same surface detail. Existing clods, fractures, ripples and drifts remain the dominant forms.
- Updated the four non-grass profile identifiers, manifest and contract test. No geometry, map data, tile sizes or runtime shader changes.
- Blender generation, automated tests, CI and in-game inspection are pending.


## Replace procedural terrain textures with CC0 authored PBR assets — 2026-12-18

- Replaced the five terrain manifest sources with individually reviewed Poly Haven CC0 assets: Leafy Grass, Dirt, Rock Ground, Sand 03 and Snow 02.
- Added a repeatable Node downloader for the 2K PNG diffuse, OpenGL normal and roughness maps. Downloads are checked for PNG validity and exact dimensions before files are replaced.
- Kept the shared terrain material loader, editor/runtime shader blending, splat weights, world tile sizes and map format unchanged. The production runtime remains offline after assets are bundled.
- Recorded per-asset creator, source URL and CC0 licence; ambientCG is documented as the CC0 fallback provider.
- The binary texture files are generated locally by `npm run terrain:materials:download`; they are not included in this source-only change. Run the downloader, inspect the resulting files and commit the 15 PNGs with the generated asset set.
- Automated tests, build, Blender generation and in-game visual/performance verification have not been run in this environment. Verify texture appearance, visible tiling, map blending, missing-file fallback and M1 frame time after downloading.


## Deterministic 3D terrain surface decoration — 2026-12-18

- Added a pure, seeded terrain decoration layout derived from height samples and material blend weights. It places grass clumps on grass, rock clusters on rock/packed earth, and bushes on grass/earth; it rejects unsuitable slopes and respects clearance around authored map entities and markers.
- Integrated the same layout into Map Editor terrain previews and custom-map runtime terrain. Three batched instanced mesh layers avoid per-instance draw calls; decorations are visual-only and add no Rapier colliders, server state, or saved map entities.
- Added Blender-first source generation for the original grass, rock and bush prototypes and a `npm run terrain:foliage` command. Grass blades were refined into narrow, individually tapered forms to avoid the rounded mushroom-like tuft silhouette. Rock and bush instances cast and receive the existing scene shadows; grass remains shadowless for performance. The source scene and GLB are generated locally and are not yet committed in this change.
- Added deterministic placement, material eligibility, slope rejection and exclusion tests; kept legacy official maps without heightfields on their existing ground path.
- Verification pending: run `npm run terrain:foliage`, inspect/commit the generated `.blend` and GLB, restart Vite, then run focused tests, `npm run check` and `npm run build`. In-game density, visual quality and M1 frame-time profiling remain owner playtests.


## Terrain shrub silhouette refinement — 2026-12-18

- Replaced the rounded cluster-of-spheres bush prototype with an airy, low-poly branching shrub: seven outward-fanning woody stems, forked secondary twigs and individually pointed leaflets with visible gaps. This removes the mushroom-cap silhouette while retaining the existing `terrain-bush` mesh contract and deterministic Blender generation.
- The generated `.blend` and GLB must be regenerated with `npm run terrain:foliage`; no Blender execution or in-game visual verification was performed in this environment.


## Terrain rock silhouette and stone palette refinement — 2026-12-18

- Replaced the sharp, low-subdivision crystal-like rock pieces with overlapping subdivision-3 ico-sphere boulders. Each keeps a rounded silhouette with only restrained surface undulation and smooth shading.
- Added five authored neutral stone materials, from deep charcoal and slate through weathered grey to pale mineral highlights. Polygon patches receive deterministic spatial mottling so the cluster has visible tonal variation without reading as white crystals.
- Preserved the `terrain-rock` mesh name, foliage GLB contract, deterministic generation seed, instanced runtime path, placement, shadows and map data.
- Blender regeneration and visual inspection remain pending. Run `npm run terrain:foliage`, restart Vite, then review the rocks at close and normal gameplay distances; no Blender execution or automated tests were run for this art-only source change.


## Multi-part terrain foliage GLB loading — 2026-12-19

- Updated the terrain foliage loader to accept named glTF nodes containing multiple descendant meshes, preserving each mesh's geometry and material set as an instanced part. This supports Blender exports where a single named object (notably `terrain-rock`) becomes a Group because it contains multiple material primitives.
- Added a focused Three.js regression test covering child-mesh collection, accumulated world transforms and multi-material preservation.
- Automated verification and owner browser map-loading verification are pending; do not mark the runtime issue resolved until the test and build pass and the generated foliage GLB loads in-game.


## Terrain rock cluster art revision — 2026-12-19

- Reworked the Blender foliage source to create exactly three distinct boulders in one terrain-rock prototype: one larger rear stone and two smaller foreground stones. The forms use asymmetrical weathering and settled, flattened bases rather than four near-spherical pieces.
- Replaced five pale-to-dark material slots with one restrained natural base-grey material and subtle point-domain vertex-colour variation. The runtime already enables vertex colours when present, so the cluster keeps its tonal detail through the shared instanced toon-material path without adding draw calls or changing placement.
- The editable Blender source is the only file changed for the asset; regenerate the `.blend` and `.glb` with `npm run terrain:foliage`. Blender export, visual inspection, automated checks and in-game review have not been run here.


## Terrain rock colour correction — 2026-12-19

- Darkened the Blender-authored boulder material from light grey to a natural medium-dark stone grey and reduced the brightness/range of vertex-colour modulation. This prevents the three-rock cluster from reading as white under the runtime toon lighting while preserving its accepted silhouette, surface detail, placement and shadows.
- Regenerate the local editable source and runtime GLB with `npm run terrain:foliage`, then inspect the rocks in-game under daylight and shadow. Blender export and visual verification have not been run for this source-only change.

## Terrain bush silhouette and foliage colour revision — 2026-12-19

- Replaced the sparse, outward-fanning twig-and-leaf silhouette with a compact, rounded shrub crown made from 260 overlapping faceted leaves. A restrained woody framework remains mostly inside the foliage so the plant reads as a bush rather than a bare plant.
- Added separate Blender material slots for deep forest green, natural green, olive, yellow-green and muted bronze leaves, plus dark woody stems. Colour distribution is weighted toward natural greens, with smaller warm/earthy accents; no flowers or flower-like clusters are generated.
- Preserved the `terrain-bush` object name, GLB loader contract, instanced runtime path, deterministic placement, shadows, grass and rock source geometry. Regenerate the local editable source and runtime GLB with `npm run terrain:foliage`.
- Blender generation, automated checks and in-game appearance have not been verified here; inspect the shrub at close and normal gameplay distances after regeneration.


## 2026-12-19 — Water system first implementation slice

Started the first water milestone on `feature/procedural-map-generation`.

- Added shared validated water-body definitions and deterministic query helpers in `shared/mapWater.ts`.
- Added tests for polygon validation/containment, deterministic wave sampling and terrain depth.
- Added optional water data to Map Editor map parsing and runtime map validation/conversion.
- Added a reusable animated polygon water surface renderer and integrated it into custom-map runtime scene construction/disposal.
- Added parser, runtime conversion and renderer lifecycle tests.

**Verification status:** changes were written through GitHub repository operations. The repository test suite, TypeScript checks, production build and in-game visual/multiplayer checks have not been run in this session. Map Editor authoring UI, terrain-aware shoreline effects and swimming/gameplay authority remain outstanding.



## 2026-12-19 — Water shader follows authored wave profile

- Replaced the renderer's unrelated hard-coded vertex-wave parameters with the validated water body's authored wave directions, amplitudes, wavelengths and speeds.
- The shader supports the same bounded maximum of four wave components as the shared water contract; unused slots are zeroed. This aligns visible low-frequency displacement with the deterministic wave profile used by shared sampling.
- Extended the runtime water renderer test to assert the authored wave vector and speed are passed to shader uniforms.
- Updated the water milestone plan with this implementation slice.

**Verification status:** no Vitest, TypeScript check or production build was run. The test is added but not verified. Shader compilation and visual behaviour still require a browser run. Map Editor authoring, terrain-aware shoreline rendering and server-authoritative swimming remain outstanding.



## 2026-12-19 — Map Editor water authoring foundation

- Added a Water panel to the Map Editor. Users can enter polygon-drawing mode, click terrain points, see a live outline, finish or cancel, select authored water, adjust its surface elevation, choose calm/moderate/rough wave presets, and delete the selected body.
- Polygon creation is validated through the shared water-body contract. The editor uses the shared runtime water surface mesh for the visible water preview.
- Water data is included in map save/export and dirty-state snapshots, is restored on map load, and participates in the existing undo/redo history.
- Added cleanup for water meshes and in-progress polygon preview resources on editor disposal.

**Verification status:** implementation was committed to the existing feature branch, but no local test runner or browser is available in this session. TypeScript, focused Map Editor tests, full suite, production build and interactive authoring/save/reload checks remain unverified. The current draft preview is an outline only; terrain-aware shorelines, multi-wave visual verification and swimming remain outstanding.

## 2026-12-19 — Water owner verification update

- Owner verification completed for browser appearance, editor authoring/save/reload/import, two-device water play, and the water entry/exit, diving, observer, wake, respawn and dry-map switching checks.
- Remaining: measure sustained frame rate on the target M1 MacBook and review any remaining large/complex polygon geometry-budget or shoreline/triangulation edge cases.
- Later water features: breaking seas, currents, buoyant vehicles, rain, underwater audio, drowning and procedural rivers.

## 2026-12-19 — Weapon splashes

Added damage-scaled firearm splashes and proximity-scaled explosion presets with three quality levels. Blender reopened the editable source and Three.js loaded the GLB. The focused impact, projectile, official loader and custom conversion suites passed 21 tests. Type checks and production build passed. Browser appearance, multiplayer timing and M1 frame rate remain unverified.

The server now reports firearm and launcher water entry during flight. Launcher detonation remains independent. Five focused suites passed 70 tests including launcher entry before detonation. Type checks and production build passed. Visual timing still needs a playtest.

## Ground and solid weapon impacts

The visual refinement adds rising, fading smoke-textured dust, higher debris arcs and double the particle budget for wood hits. Seven focused tests, type checks and production build passed. Browser shader appearance and performance remain unverified.

Server firearm sweeps now report cosmetic surface contacts. Added nine dry material profiles, Blender meshes and ground bursts for nearby explosions. Blender reopened the source and Three.js loaded the export. 23 focused tests and two room tests passed, including built-in and imported structural hits. Type checks and production build passed. Owner review remains for appearance, timing and sustained M1 frame rate.
## Procedural generated map size expansion

Generate Map now offers Tiny (160 m), Small (180 m), Medium (280 m), Large (420 m) and Huge (600 m). The 160 m minimum is the smallest size that satisfies the current required building lots, spawn clearance and support-marker placement rules across the generated modes. Generation coverage now exercises all five sizes. Focused procedural generator and Map Editor tests passed 35 tests. Type checks and production build passed.

## Procedural Base Destruction team-building count

Generate Map now exposes a team-building count from 1 to 5. Base Destruction keeps the required mirrored outpost screen and adds the requested number of team-owned structures in the team-building set. Other generated buildings continue to use the ordinary density budget. Generation metadata preserves the setting and focused generator and Map Editor coverage passes.
## Generated building-adjacent barrel groups

Generated maps now reserve the cover budget for barrel packages near building clusters before distributing remaining barrels along lanes. Packages include an explosive barrel, a single wooden barrel and a paired wooden-barrel group. Balanced layouts mirror the package. Procedural generator and Map Editor tests passed 35 tests, and type checks passed.

## Base Destruction team-building correction

Fixed generated Base Destruction maps that could fail with “No clear building lots for both bases.” The generator now uses the shared `relay-outpost` identifier, applies the team-building count only to Base Destruction, creates one hierarchy group per team, and parents all team-owned buildings to the matching group. Non-Base-Destruction generation ignores the team-building setting. Focused generator and Map Editor tests passed 35 tests, and type checks passed.

## Procedural building density None

Generate Map now supports None for building density. It removes ordinary density-driven buildings and settlement extras while preserving required mode structures. Base Destruction team buildings remain controlled by the separate team-building count. Focused procedural generator and Map Editor tests passed 35 tests, and type checks passed.

## Base Destruction team spawn placement

Generated Base Destruction team spawns now anchor to their own team-building group and select a clear position just outside the base footprint. The generator checks candidate spawn positions against generated sites and map bounds. Focused procedural generator and Map Editor tests passed 35 tests, and type checks passed.


## Lightweight automated performance playtest

- Added `npm run benchmark`, a dedicated Playwright/Colyseus progressive load test, temporary normal-map import fixtures, a benchmark-only camera/capture hook and JSON/Actions summaries. The isolated benchmark server can create up to 50 genuine AI bots without changing normal authored-map limits or exposing a control endpoint.
- The workflow now targets newly opened PRs to `main` and owner-approved manual runs only; metrics are informational. Hosted FPS must not be used as evidence of M1 frame rate.
- Pinned the benchmark workflow to `ubuntu-24.04`. Chromium installation passed in GitHub Actions run 50550217347, which then stopped after the official stage on two browser 404s. The short local run reproduced both requests to `/favicon.ico`. With an inline favicon and source URLs in console errors, the official and imported five-bot stages passed in pinned headless Chromium on macOS, with structural damage and no runtime errors. Three scenario tests, type checks and the production build passed. Full-duration hosted verification remains pending.
- GitHub Actions run 50550844322 passed the official stage and imported stages through 30 bots/buildings, then hit the 90-second deployment deadline at 40 buildings before bots were added. Runtime scenes now decode each repeated GLB once per scene and clone its placements. The benchmark allows 180 seconds for deployment and records the browser connection and server join state on failure. The local five-second rollout reached 40 before the change, and a targeted rerun with GLB reuse passed the official and 40-bot custom stages with damage and no runtime errors. Twenty focused tests, type checks and the production build passed. The full hosted 50-bot workflow remains unverified.
- Focused fixture and existing performance monitor tests (5), client/server type checks and production build passed. A short browser run passed the official Training Range and 5-bot/5-building imported stage, with real structural damage and no runtime errors. Full-duration GitHub Actions execution and hardware M1 acceptance are pending.
- Shortened scale verification (8-second requested custom stages) completed all six custom stages through 50 bots / 50 buildings, plus the official-map smoke, with no benchmark runtime errors and successful structural damage. Server tick frequency degraded sharply as the workload increased. This run used software rendering and overlapped other verification, so its FPS/CPU numbers are not a calibrated baseline.
- Full Vitest run: 1,076 passed, 8 failed (six in networkClient timing/replication tests and two in Asset Browser catalog tests). All eight failures reproduced in isolated tests on unchanged main (21/27 network tests and 5/7 asset catalog tests passed). No network gameplay code was changed. Do not treat the branch as fully green.
