# Procedural Map Generation — Implementation Plan

## Goal

Add a **Generate Map** workflow to the full-screen Map Editor. A generated result is an ordinary editable custom map, not a separate runtime map type. It must use the existing authored asset catalogue, map-file contract, marker configuration, mode eligibility checks, and server-validated custom-map deployment path.

## Current baseline

- Map Editor data format is version 7, with optional authored terrain.
- Map bounds are supported and can be saved as automatic or manual bounds.
- Existing gameplay markers are unified spawn points, ammo crates, medical crates and objectives.
- Team ownership is explicit or inherited through groups.
- Base Destruction eligibility requires team-owned Blender-authored structural buildings on both teams and a team spawn for each side.
- Checkpoint eligibility requires team spawns for both teams and an objective.
- Editable heightmap terrain and matching authoritative runtime terrain collision are not implemented. See the [Editable Heightmap Terrain plan](editable-heightmap-terrain.md); terrain is now a prerequisite for non-flat procedural generation.
- Current playable mode capacities are smaller than the proposed 64-player generation ceiling. Generation player count is a layout-planning input, not a promise that every mode currently supports that many connected players.

## User-facing settings

- Game mode: Training Range, Checkpoint, Base Destruction.
- Planned players: 2–64.
- Map size: Tiny (160 m), Small (180 m), Medium (280 m), Large (420 m), Huge (600 m).
- Building density: Low, Medium, High.
- Cover density: Low, Medium, High.
- Team layout: Balanced/Mirrored, Semi-random, Fully random.
- Terrain style: Flat, Rolling, Hilly, Mountainous. Until terrain data and runtime collision exist, this setting must be clearly disabled or marked as a future phase; do not silently pretend to generate terrain.

The seed is generated automatically and can be replaced by a user-entered seed. The UI must show the seed and allow regeneration from the same seed and settings.

## Generation contract

Implement a pure, deterministic generator that accepts validated settings, a seed and the available Map Editor asset catalogue. It returns a valid version-7 custom map plus generation metadata for the editor UI. Do not use Math.random, wall-clock time or crypto-generated object IDs inside the generation algorithm.

The generator must:

1. Derive map dimensions and playable bounds from size and planned player count.
2. Place structures and props in intentional clusters rather than uniform scatter.
3. Reserve clear routes and spacing between clusters.
4. Place spawn markers with safe clearance from structures and map edges.
5. For Checkpoint, place team spawns on opposing approaches and an objective near the centre.
6. For Base Destruction, place team spawns and at least one supported Blender-authored structural building per team. Prefer mirrored placement for balanced layouts.
7. For Training Range, create a useful open practice area with targets/cover and a player-usable spawn.
8. Add supply markers only where they are useful and not overlapping structures.
9. Use stable IDs and a deterministic PRNG so the same seed and settings produce byte-for-byte equivalent map data (apart from any explicitly excluded display metadata).
10. Run the existing parser and mode eligibility/runtime conversion checks before accepting the result. If validation fails, return a useful error rather than a partially valid map.

## Validation

- No duplicate IDs.
- No non-finite transforms.
- No objects outside playable bounds.
- No overlapping building footprints or spawn markers inside structure footprints.
- Team ownership and spawn assignments satisfy the selected mode.
- Checkpoint objective is reachable from both sides with reasonable approach spacing.
- Base Destruction has a valid structural asset assigned to each team.
- Generated map opens in the editor, remains editable, saves as JSON, reloads, imports in Deploy and starts a fresh server-backed session.

## Implementation sequence

1. **Generator core:** deterministic PRNG, settings validation, dimensions, layout primitives and map-object generation. Unit-test determinism, each mode's requirements, density/size effects, spacing and invalid settings.
2. **Editor workflow:** add a compact Generate Map dialog with the settings above, seed display/input, Generate, Regenerate and Cancel. Keep the existing map untouched until generation and validation succeed. Generated content becomes the active editable map and is recorded as one undoable history operation.
3. **Map metadata:** persist seed and generation settings in the versioned map document so reopening a generated map retains its provenance and can reproduce the layout. This requires a deliberate map-format migration; do not hide metadata in the map name.
4. **Terrain foundation (prerequisite):** complete the data, editor, runtime and server-collision phases in [Editable Heightmap Terrain](editable-heightmap-terrain.md). Keep non-flat terrain settings disabled until the full terrain acceptance gate passes.
5. **Terrain-aware generation:** generate seeded heightmaps, flatten gameplay pads/routes, and place assets using sampled elevation/slope. Persist generation settings and seed in the map format.
6. **Playtest and parity:** verify generated maps in Training Range, Checkpoint and Base Destruction as applicable, with official-map behavior unchanged. Confirm client and server use the same validated runtime definition.

## Acceptance criteria

- Same settings + same seed always produce the same map.
- Different seeds produce meaningfully different layouts.
- A generated map is a normal editable Map Editor document.
- Existing maps and official maps are not modified.
- All selected-mode requirements pass existing eligibility and runtime validation.
- Save/reopen/import/deploy works through the existing workflow.
- Automated tests cover the pure generator and mode-specific validation.
- Browser gameplay verification remains an explicit owner playtest; automated tests alone do not claim visual or gameplay quality.

## Optional lake terrain — 2026-12-19

Choose **Generate Map → Terrain Style → Lake with sloping banks**. A dedicated seed stream carves a mirrored depression on one flank beyond the central placements and adds one editable water body. The terrain and water export normally. Flat remains the default. The terrain style does not change object placement. Check the banks, swimming and the route around the lake on a deployed map.

## Seeded relief — 2026-12-19

Generate Map provides Flat, Rolling, Hilly and Mountainous terrain. Water is now a separate selector so any style can include a lake. A 97 × 97 mirrored heightfield reserves level object pads and central approaches. Grade limits apply to generated hills, with the lake carved separately. Objects stay at zero elevation. Pad sizes are estimates, so check large building footprints during playtests. Server pose limits account for local ground elevation.

The optional version 1 generation record inside the version 7 map stores the normalized seed and original settings. Older documents without this record still load. Generate Map restores the settings and offers a fresh editable seed each time. Choose **Reuse previous seed** to restore the saved seed. Generating with the original settings and seed rebuilds the original layout and discards manual changes after the existing unsaved-changes check.

## Organic geography

New Auto, Village, Urban and Military recipes set `organic: true`. Classic grid and older recipes without the flag keep the earlier layout algorithm. Opening a saved map retains its exported terrain and objects. Generating again from the editor uses the currently selected layout.

- A common seeded heightfield drives route costs, valley tracing, building placement and terrain painting. Road controls relax toward low ground and away from water and steep slopes. Cubic interpolation creates variable-width approaches, optional loops, spurs and service trails. Buildings try sites along the network before searching other dry lots.
- **River network** cuts one or two channels with varying headwaters, widths and tributaries. The generator compares shared and independent approaches, scores crossings near settlement hubs and reserves banks for 24 m Field Bridges. Far-bank trails lead to ammunition stops. Small tributaries can remain uncrossed. The riverbed deepens downstream. The existing water system uses a level surface and does not simulate currents.
- **Archipelago** combines warped coastlines, scattered landmasses, inlets and optional cuts with bridges. The main gameplay area stays connected. Outlying islands without objectives may require swimming. **Single island** omits the satellite landmasses and channels. **Lake** creates a lake and a separate pond catchment.
- Terrain grading preserves deck clearance. A metre-grid access check includes crossings, supplies, spawns, objectives and building approaches. It approximates walkability. Manually check sightlines, bridge clearance, travel times, coastlines and bot navigation after import.

The following dated layout notes describe earlier recipes.

## Legacy island layouts — 2026-12-19

Choose **Generate Map → Water → Island + smaller island** for a main island and an unoccupied islet across a swimming channel. **Single island** leaves the islet out. Both work with each terrain style and preserve the original object layout. The seed sets the outline, wind and which end of the team centreline gets the islet. The existing polygon lake renderer covers the map bounds, with the heightfield defining both shores. Water ends at the playable boundary. These layouts are alternatives to the inland lake. The optional islands setting is saved in generation metadata.

## Gameplay layout — 2026-12-19

- Reserve a central avenue, two flanking streets, the middle cross street and two spawn streets before placing assets. The five-metre-wide corridors are open ground. Street edges and centre lines are sampled at most one metre apart after terrain generation. No road meshes or navigation graph are required.
- Reserve six metres in each direction at spawns and the objective. Outposts screen opposing spawns. Buildings use conservative envelopes derived from exported structural components. Lots face streets and are skipped if occupied. Density is a target, with budgets of 24 buildings and 160 cover pieces.
- Balanced layouts reflect buildings, ownership, barrel groups and supplies across X. Semi-random layouts alternate block sides and fully random layouts choose sides independently. Both retain paired spawn screens and supply stops. The Training Range has an open practice lane.
- Place ammo and medical supplies off the routes on both sides. Stagger wooden barrel groups on lane edges, with explosives further from spawn. Verify foundations and routes before accepting the map through the Deploy eligibility and runtime conversion checks.
- Layout changes alter regeneration of older seeds. Opening an existing saved map retains its authored objects. Verify sightlines, travel times, moving cover, bot path choices and performance in game.

## Legacy settlement layouts and road paint

Choose **Generate Map → Layout**. Auto selects a style deterministically from the seed. Pick a specific style to keep it while rolling seeds. The map name and generation status display the resolved style. Classic Grid retains the old placement algorithm for recipes that omit settlement.

- Village favours small outposts with irregular setbacks, turns and winding dirt lanes.
- Urban adds two cross streets, denser aligned blocks and a rock-heavy road surface.
- Military compound adds paired service loops, inward-facing wings and gravel tracks.

The main avenue, spawn approaches and central crossing remain open. The flanks bend symmetrically in Village and Military compound. Cover can gather beside buildings or along road shoulders. Candidate placements must clear road reservations, other objects, spawns and objectives. Density is a target subject to available space.

Road paint uses ordinary terrain blend weights, even on flat ground. Road edges soften on large maps because the terrain uses 97 × 97 samples. The exported terrain and objects use the existing runtime path. Editing the terrain or moving buildings after generation does not reroute roads. No new building meshes or bot routing data are included.

For visual verification, hold the seed constant and compare the three layouts from above. Save and reopen each map and import it in Deploy. Check intersections, visibility from both spawns, foliage on road shoulders, and performance on the M1.

## Legacy river crossings

Choose **Generate Map → Water → River with bridges and ford**. This option works with all settlement layouts and terrain styles. It occupies the negative-Z flank and replaces the lake or coastal water option. The saved recipe stores `river: true`.

Two neutral, 24 m Field Bridges connect the outer approaches to the far-bank road and paired ammunition stops. The middle crossing is a wading route with 0.4 m of water at its deepest point at mean surface height. The generator aligns the bed to the terrain grid at each bridge and varies the banks from the seed between crossings. Bridge positions use deck height as their origin. The deck and curbs use the normal structural damage and collision system. The channel uses the existing lake polygon with calm waves and has no current.

To playtest, save and reopen the map, then import it in Deploy. Walk both sides of each bridge, swim under the deck, wade through the middle and check both bank exits. Check damage and collision after a blast, reconnect and restart. Inspect player and bot routes and measure frame rate on the M1.

## Automatic field building placement

**Generate Map** places Signal HQ, Relay Outpost, Orchard Farmhouse, Garrison Barracks and Courtyard House when the prefabs are available in the editor. Balanced layouts place one mirrored pair of each. Semi-random and fully random layouts place one of each. These placements set a minimum building count even at Low density. The generator uses the remaining density budget for ordinary lots.

The seed controls each placement. Larger buildings get first choice of the lots, including space beyond the spawn streets. The generator projects the authored structural components onto the ground to check roads, spawns, other buildings and terrain foundations. Previously saved maps retain their authored objects. Regenerating an older seed uses the new placement rules.

## Terrain, access and regeneration implementation

The generator plans lots before shaping relief. It levels each rotated building footprint with a two-metre apron and grades the surrounding terrain. After water carving it samples the lot and a one-metre perimeter for uneven or flooded ground. A one-metre grid checks that spawns, objectives and at least one exterior approach per building connect to the centre. Streets and river crossings have separate checks. This approximation cannot establish doorway clearance or bot navigation.

Editable material weights blend grass and seeded soil patches with rock on slopes and sand at water boundaries. Road coverage takes priority. Dry flat classic maps still omit terrain. Existing exports retain their stored heights and paint.

Generate uses the displayed seed. Regenerate with new seed uses the current controls. Each successful replacement is one history step, including map identity, recipe, bounds, terrain, water and placed objects. Opening a file still resets history. Check undo and redo with unsaved edits, inspect entrances and shoreline transitions, and test exported maps in Deploy before acceptance.

## Biome painting

Choose a biome independently of relief and water. Random resolves from the seed. Try Alpine with Mountainous relief for snowy peaks or Tropical with an island and Wide beaches. In Advanced terrain, blank percentages use preset values. Snowline is relative to the generated peak, with 0 for snowfields and 100 for no snow. Climate variation changes patch distribution, while material variation controls broad colour shifts. Disabling automatic painting skips both road and natural paint.

The generator retains five editable surface channels. Each of eight biomes supplies five colour targets, with four optional shoreline overrides. Pebbles blend sand and rock. The renderer reuses the existing Poly Haven detail textures and packs shade and shoreline information into spare blend texture channels. The 44 colour variants share the five source sets. Run `npm run terrain:materials:download -- --verify` to check local PNG signatures and dimensions against the expected 2K format without downloading.

Generation settings retain the recipe. Saved terrain retains the resolved appearance, optional shore mask and weight bytes. Opening older maps without appearance uses the original rendering. Regenerating from the dialog applies the selected biome. Changing water or sculpting after generation does not recalculate shoreline paint. Check colour balance at ground level, beach transitions, peak coverage and map switching in the editor and Deploy.

## Natural forests and vegetation

### 1A–1E. Grass, woodland edges and shared wind

Follow the [landscape art direction](../GAME_DESIGN.md#landscape-mood-and-motion). Editor previews, official terrain and imported terrain use the same seeded placement and instancing system.

- **1A.** Blade heights and colours vary within Blender clumps. Meadow patches vary in size, density and tint. Ground plants shrink over the last 32% of their range. Terrain detail keeps one in four grass clumps on low, half on medium and all on high. Batches of 256 or fewer retain every clump within range.
- **1B.** Temperate groves mix pines and broadleaf trees. Alpine forests use pines and jungle broadleaf trees grow taller.
- **1C.** Wildflowers cluster in open grass. Reeds require nearby water above the terrain surface. Bushes favour woodland edges on biome maps.
- **1D.** Open patches retain ground cover while dense canopy thins grass. Terrain paint, slope, authored buffers and water constrain placement.
- **1E.** A vertex shader moves grass, reeds, flowers, bushes and trees with shared world-space gusts. Roots stay fixed. Rocks stay still.

### 1F. Owner review pending

Compare all Terrain detail levels on official and imported maps. Inspect bank placement, canopy motion, transitions and sightlines from soldier height. Measure M1 frame cost before adjusting final densities.

## Editing materials and vegetation

In Terrain → Material browser, choose a thumbnail to activate the brush. Brush opacity scales strength. Sample surface selects the strongest interpolated channel at the clicked position. Whole-map shades changes one family's colour across the map. The original seed and generation recipe stay available for regeneration.

Repaint circle uses the current biome and brush radius. Repaint entire terrain applies the selected biome, resets shade overrides and preserves the terrain heights. Both operations record one undo step. Preserve manual weights skips samples touched by the material brush. Uncheck it to replace their weights and clear protection in the repainted area. Protection applies to channel weights, so a change to the whole palette still affects colour. Older exports lack brush history and cannot infer protection.

Biome maps use deterministic clearings and groves. Alpine areas use pines and warmer forests use broadleaf trees. The generator excludes submerged sites, steep ground, snow and authored object buffers. Desert and Arctic maps have no forests. Trees, rocks, shrubs, flowers, reeds and grass are visual decoration without collision or damage. The same renderer handles official and imported terrain.

Settings → Gameplay → Terrain detail controls grass distance (32, 62 or 110 m) and the rock and shrub range (1.8 times that distance). Performance disables decoration shadow casting. Trees keep their full placement across presets. The preference is local to the browser. The editor and gameplay refresh small detail batches after four metres of camera travel or a quality change.
