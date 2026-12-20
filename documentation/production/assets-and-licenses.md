# Asset Sources, Licenses and Provenance

## Field soldier reference

Original Game02 geometry and vertex colours created in Blender 5.3.1 with [the builder](../../scripts/blender/build_field_soldier.py). No downloaded models, textures or motion data. [Editable scene](../../art/characters/field-soldier/field-soldier.blend) · [GLB](../../art/characters/field-soldier/field-soldier.glb) · [Front](../../art/characters/field-soldier/front.png) · [Portrait](../../art/characters/field-soldier/portrait.png) · [Articulation](../../art/characters/field-soldier/pose.png) · [Back](../../art/characters/field-soldier/back.png).

From the repository root, `blender -b --factory-startup --python-exit-code 1 -P scripts/blender/build_field_soldier.py` rebuilds and overwrites all six files. Preserve any manual edits before rebuilding. The saved scene uses Cycles Toon for review. For a manual glTF export, connect the existing Principled node to Material Output, select only FieldSoldier and its seven child meshes, include vertex colours and all bones including non-deforming sockets, and disable animations and leaf bones. The script exports before adding the review lights, floor or camera and saves before applying the temporary test pose.

### Field soldier motion library

The original [class kits](../../art/characters/field-soldier/field-soldier-kits.blend) use the reference rig. Run `blender -b -t 4 --python-exit-code 1 -P scripts/blender/build_field_soldier.py -- --kits` to rebuild the editable scene, [equipment GLB](../../art/characters/field-soldier/field-soldier-kits.glb) and five rear views. The [kit builder](../../scripts/blender/field_soldier_kits.py) uses the base builder's Blender geometry and colour tools. The scene opens on Medic. Toggle the kit meshes for other roles and hide PlateCarrier when displaying Recon. Rebuilding overwrites manual edits to the kit scene.

Run `blender -b --python-exit-code 1 -P scripts/blender/build_soldier_lods.py` from the repository root to regenerate the medium and low GLBs from the editable bind scene. Blender decimation retains seven source sections and the original bone order. The three exports contain 23,744, 10,151 and 3,189 triangles respectively. The gameplay loader combines five gear sections while retaining separate fatigues and helmet geometry.

The 26 actions include 18 locomotion clips, six combat clips and two ladder cycles. Combat and ladder poses use original wrist targets baked into the same skeleton. The export contains the soldier only.

The original [Blender actions](../../art/characters/field-soldier/field-soldier-motion.blend) and [animated GLB](../../art/characters/field-soldier/field-soldier-motion.glb) use the reference rig above. No external motion capture or third-party assets. Run `blender -b -t 4 --python-exit-code 1 -P scripts/blender/animate_field_soldier.py` from the repository root to regenerate both from the bind scene. Save manual action edits separately first. The [animation script](../../scripts/blender/animate_field_soldier.py) bakes 30 samples per second. Inspect individual actions in Blender’s Action Editor. [Sprint](../../art/characters/field-soldier/sprint.png) and [crouch walk](../../art/characters/field-soldier/crouch-walk.png) are separate review renders.

This document defines the 3D asset authoring workflow and records asset provenance and third-party runtime dependencies. Keep source, license and usage status explicit when adding or replacing assets.

## Field buildings

[Blender contact sheet](field-buildings.jpg) shows Signal HQ from both sides, then Relay Outpost, Orchard Farmhouse, Garrison Barracks and Courtyard House.

| Building | Access and features |
| --- | --- |
| [Signal HQ](../../art/environment/signal-hq/signal-hq.blend) | Rear stairs to the second floor, rear ladder to the communications terrace, two operations desks, 17 panes |
| [Relay Outpost](../../art/environment/relay-outpost/relay-outpost.blend) | Ladder to the covered observation deck, radio mast, 5 panes |
| [Orchard Farmhouse](../../art/environment/orchard-farmhouse/orchard-farmhouse.blend) | Dual entrances, timber porch, tiled roof and chimney, 6 panes |
| [Garrison Barracks](../../art/environment/garrison-barracks/garrison-barracks.blend) | Ladder to the service deck, six bunks, 11 panes |
| [Courtyard House](../../art/environment/courtyard-house/courtyard-house.blend) | Rear stairs to the second floor, timber upper walls and tiled roof, 17 panes |

Choose **Buildings** in the editor to place any of the five prefabs manually, or use **Generate Map** to place all five automatically. Assign team ownership for manual Base Destruction placements. The generator assigns ownership in Base Destruction and places mirrored pairs on balanced layouts.

The original Blender sources and packed textures use no downloaded art. Edit the saved scenes and use the structural export workflow below. The reusable Blender functions in [field_architecture.py](../../scripts/blender/field_architecture.py) build facades, roof tiles, stairs and rear ladders. [build_field_buildings.py](../../scripts/blender/build_field_buildings.py) recreates the source scenes. Running it overwrites hand edits. Pass `-- signal-hq` after the script path to rebuild just the HQ.

Stairs use a sloped structural collider beneath separate treads. Rear ladders use exported mount, deck-edge and exit empties with two load-bearing rails. Register each new ladder profile in `shared/fieldBuildings.ts` and keep the two rail IDs and relative standoff from the standalone Field Ladder. Both map sources use the same ladder logic. In a playtest, check the top exit and dismount, destroy a rail and a window, and verify a round reset restores the details.

## Blender-first asset authoring

**Start every new or replacement 3D game asset in Blender, including its first prototype.** This applies to buildings, weapons, structures and cover, vehicles, props, equipment, characters, and other modeled assets. A prototype can be a few primitive shapes, but build and save those shapes in an editable `.blend` before integrating the asset into the game. Do not build a throwaway visual model in runtime code and plan to replace it with a Blender asset later.

1. **Build the blockout in Blender.** Set scale, orientation, origins, and major moving parts early. Keep the editable `.blend` with the asset in `art/`. Blender Python may help construct the scene, but the first in-game version must come from a Blender export.
2. **Author what needs to match the model in the same scene.** Use named structural pieces and collision proxies where needed. Place weapon grip, muzzle, and attachment sockets there; for future vehicles, place wheel, seat, and articulation points there too. Author visual clips in Blender where applicable.
3. **Export and integrate.** Use the relevant Blender exporter for the GLB and any geometry metadata the game needs. Save and re-export after edits; don't hand-edit generated files or recreate the asset shape in TypeScript. Keep shared gameplay tuning, simulation and damage rules in their existing owners, with the server authoritative for gameplay.
4. **Verify the integrated blockout.** Check scale, alignment, collision, and sockets or destruction as applicable. Refine the same source scene rather than maintaining separate prototype and production models.

Use the [field outpost](#blender-first-destructible-buildings) for the structural export and the [Arc Carbine](#arc-carbine-blender-prototype) for weapon art, sockets, and clips. Runtime physics primitives, generated debris, and debug drawing remain runtime systems, not source art. Existing assets described below retain their current implementation until replaced or remodeled.

## Bundled third-party art assets

The terrain PBR textures are the CC0 Poly Haven assets documented in the terrain material library. There are no third-party model, image, audio or animation packs retained in the repository. The Kenney Blaster Kit files were temporary evaluation assets and have been removed; they are not part of the game or its runtime.

## Original Blender-authored terrain foliage

The terrain decoration system uses repository-authored grass, reed, wildflower, pine, broadleaf, rock and bush meshes. Ground plants use the Color vertex channel for baked variation. Keep roots at ground level for wind animation. Grass is built from narrow, individually tapered blades in a low, open tuft (not a rounded cap); rocks use a cluster of exactly three separate, squat, weathered boulders in a medium-dark natural grey palette (not pale or near-white), with restrained low-contrast mineral variation carried by vertex colours. The stones have asymmetrical rounded silhouettes and flattened grounded bases; avoid pale crystal-like patches and sphere-like uniformity. The bush is a compact, rounded, densely leafed shrub rather than an open branching plant: overlapping faceted leaves form a full crown, with subtle dark woody stems inside and layered deep-green, natural-green, olive, yellow-green and muted bronze tones. It has no flowers or flower-like clusters. Their editable source scene and runtime export are generated by `scripts/blender/build_terrain_foliage.py` using Blender; run `npm run terrain:foliage`. Keep `art/environment/terrain-foliage/terrain-foliage.blend` and `terrain-foliage.glb` together. The GLB is an internal instancing source, not a placeable Map Editor prefab. These are original project assets and introduce no third-party model licence.

## Reviewed but not included

- Kenney Blaster Kit, Prototype Kit and Prototype Textures were temporary tests and are not project dependencies or game assets.
- `cannon-es` was reviewed as an alternative physics engine but is not a project dependency. Rapier is the current physics engine.

## Runtime libraries and technical references

- [Three.js](https://threejs.org/) provides rendering; the installed version is recorded in `package.json`.
- [Rapier JavaScript](https://rapier.rs/docs/user_guides/javascript/) provides the fixed-step physics implementation. The installed version is recorded in `package.json`; its repository license is [Apache-2.0](https://github.com/dimforge/rapier.js/blob/master/LICENSE).
- [Colyseus](https://colyseus.io/) provides the Node.js room and state synchronization stack. Installed package versions are recorded in `package.json`.

Before distribution, verify the license and notice requirements for every runtime dependency against the exact installed package versions. This page is not a complete third-party dependency-license audit.

## Original repository-authored procedural content

The Base Destruction building kit extends the original HQ façade: [editable Blender scene](../../art/environment/base-hq-facade/base-hq-facade.blend) and [runtime GLB](../../art/environment/base-hq-facade/base-hq-facade.glb). Regenerate both with `blender --background --python-exit-code 1 --python scripts/blender/build_base_hq_facade.py`. The kit includes original roof seams, a concave radar dish, ladders and door hardware. The decorative broken-glass module remains in the source kit but is no longer placed; gameplay panes and shards use the shared fracture renderer. The kit applies the grounded construction, material variation and modularity principles in the [art reference board](art-reference-board.md), without importing external models, textures or artwork. The game instances the modules per structural brick, colors only the trim by team, and does not use asset geometry for collision.

- Targets, arena structures and fallback meshes are created in `src/main.ts` and related presentation modules. Soldier equipment uses the authored assets described below.
- Breach and proximity-bomb models are original procedural geometry in [bombModel.ts](../../src/presentation/bombModel.ts).
- The artillery model is original procedural geometry in [artilleryModel.ts](../../src/presentation/artilleryModel.ts).
- The character rig, authored movement keys, poses and foot planting are repository-authored code/data in [shared/ragdolls.ts](../../shared/ragdolls.ts), [characterAnimationClips.ts](../../src/game/characterAnimationClips.ts) and [characterFootPlant.ts](../../src/game/characterFootPlant.ts).
- Structural fracture chips are generated from brick data at runtime by [fractureDebris.ts](../../src/game/fractureDebris.ts).

No external model, image-generation service, texture pack, motion-capture data or purchased animation pack is used by these procedural systems.

## Blender-first destructible buildings

After saving in Blender, run `npm run assets:export` from the repository root **before committing**. It finds staged, unstaged, and untracked `.blend` edits under `art/environment/` and re-exports structural assets such as Radar HQ, Field Outpost and Field Ladder. Set `BLENDER_BIN` to your Blender executable if it isn't installed at the standard macOS location or on `PATH`. Review and commit the source and changed exports together; the command does not stage, commit, or push.

Use the [Field Outpost building identity](../GAME_DESIGN.md#building-identity) when planning and reviewing new or revised structures, starting with the Blender blockout.

The [field outpost](../../art/environment/field-outpost/field-outpost.blend) is an original Blender building with warm lime plaster, a low exposed clay-brick base, and dark timber posts and lintels. It retains the lit entry, the bolted rear observation frame, and the field hardware and markings. The plinth and the terracotta pantiles on the gable roof and side canopy are mounted in sections to their structural bricks. The rear observation window uses the shared breakable glass system.

The [Radar HQ](../../art/environment/radar-hq/radar-hq.blend) uses the same palette and export workflow for its radar bay, glazed two-story office, exterior stair, side ladder and masonry terrace. It reuses the original dish meshes from the kit. Each team uses mirrored placements of both authored buildings; the watchtowers and depots still use the modular kit. To re-export the HQ, use `art/environment/radar-hq/radar-hq.blend` in the command below. After structural edits to the stair, ladder rails, or terrace edge, rerun the movement checks: the ladder's mount points and required support bricks are derived from those exported components.

The original [Field Bridge Blender scene](../../art/environment/field-bridge/field-bridge.blend) uses a 24 m timber deck with steel curbs, edge markings and attached hardware. The origin lies at the centre of the walking surface. The source was created with `scripts/blender/build_field_bridge.py`. Edit the saved scene and run `npm run assets:export` to refresh the GLB and shared collision profile. Rerunning the creation script replaces manual scene edits. No third-party models or textures are used.

The original [Field Ladder Blender scene](../../art/environment/field-ladder/field-ladder.blend) exports its [GLB](../../art/environment/field-ladder/field-ladder.glb), two destructible rail profiles, and the `mount`, `deck-edge` and `exit` empties from `Ladder Anchors`. Rungs and brackets are authored details attached to rail bricks, not separate colliders. Edit the saved Blender source and re-export; do not rebuild or hand-edit the exports to tune a placement.

1. **Edit the `.blend` scene.** Use metres, put the building origin on the ground, and face the entry toward Blender +Y (game -Z before mirroring). Model real gaps for doors and windows.
2. **Author the breakable structure.** Put the main cuboids in the top-level `Structure` collection. Give them stable lowercase, hyphenated names and set their `kind` custom property to `wall`, `support`, `roof`, or `pane`. Set integer `integrity` on the solid parts; panes use the shared glass tuning. Use a single Principled material with a solid base color and a lowercase, hyphenated name per cuboid. Use unmodified cuboids, with slope around Blender Y only. Connect roofs and wall sections to grounded pieces rather than leaving visual-only contact.
3. **Attach decorative meshes.** Parent each detail mesh directly to its supporting cuboid. Keep details small and place their object origins at the attachment point. In game they follow the nearest brick of that cuboid, so don't use one detail mesh as a full wall skin or to provide cover. Use the `TeamTrim` material only on small identity markers, such as the outpost's front and rear unit plates. The game tints those meshes blue or red and preserves the authored colors everywhere else, including yellow safety paint.
4. **Save and export from the repository root** (verified with Blender 5.3.1):

   ```sh
   blender --background art/environment/field-outpost/field-outpost.blend \
     --python-exit-code 1 --python scripts/blender/export_destructible_building.py
   ```

   If `blender` isn't on your macOS PATH, use `/Applications/Blender.app/Contents/MacOS/Blender` in its place. The command writes the full [GLB](../../art/environment/field-outpost/field-outpost.glb) and [shared structure definitions](../../art/environment/field-outpost/field-outpost.structure.ts) next to the `.blend`. Keep both exports in sync and don't hand-edit them. For the GLB only, the exporter temporarily bakes structural scales into mesh copies and compensates attached details. This prevents glTF from distorting details on rotated, non-uniformly scaled supports without changing the saved scene or collision definitions.

The game renders each structural cuboid as its existing destructible brick grid, not as a second intact GLB shell. The same geometry drives player and shot collision, support loss, and the Deploy map preview. The GLB contributes the attached detail meshes during gameplay. Authored emissive color and strength make fixtures such as the entry lamp look lit without adding scene lights. Server authority, debris, and round reset are unchanged. Register a new prefab with the map and renderer once; further edits to that asset only need a Blender save and re-export. Restart the server and reload the client together when the shared structure definitions change. For GLB-only changes, reload the client.

## Arc Carbine Blender prototype

The equipment art direction is conventional modern firearms with cel shading, not futuristic weapon silhouettes or glowing energy parts. The original [editable Blender scene](../../art/equipment/arc-carbine/arc-carbine.blend) is authoring-only; the same [GLB export](../../art/equipment/arc-carbine/arc-carbine.glb) serves both first and third person. It uses authored geometry and materials, with no imported models, textures or animations. The export contains `fire`, `reload`, `empty` and `aim` clips and sockets for the muzzle, optic, hands and detachable magazine. Blender's forward axis is +Y, which exports as glTF −Z.

Open the Blender scene in Material Preview to see the three-band cel shader. The GLB carries the base colors without the Blender-only shader. [CarbineView](../../src/presentation/carbineView.ts) applies the game's existing toon palette, fits the first-person hands and optic to the sockets, and samples the reload clip from the current gameplay reload timer. Third person uses a rig-scaled copy in the rest pose, anchored at the primary grip, with the character rig reaching for the handguard and turning the rifle across the chest at a sprint. It does not play the first-person clips. The procedural model remains the fallback if loading fails. These visual poses do not change scoped zoom, hit detection, or the shot origin.

Both gloves are built in the first-person view, not baked into the export. The blue sleeves use the same base color as the local ragdoll. The thicker left glove cradles the handguard with a slight elbow bend, then turns toward the magazine socket during reload. The right glove wraps the pistol grip with its index finger alongside the trigger guard. During reload the rifle lifts slightly and turns farther inward than the Sidekick, presenting the magazine with only a small forward push and no movement of the shoulder anchor or extra chambering gesture.

Idle breathing and walking sway are also procedural. Grounded movement drives the step rhythm and direction relative to the player's facing. As speed rises above walking pace, the weapon tucks diagonally across the chest. Crouching instead draws it slightly closer without the sprint tilt. Aiming, firing, and reloading take priority over the carry poses. The motion fades as the player aims, keeping the optic centered at full aim without changing the camera or gameplay aim.

## Sidekick

The [editable scene](../../art/equipment/sidekick/sidekick.blend) and [animated GLB](../../art/equipment/sidekick/sidekick.glb) use near-black charcoal and muted dark olive to match the Arc Carbine. The pistol has iron sights, front and rear slide serrations, subtle markings, grip texture, and a ribbed magazine baseplate.

[SidekickView](../../src/presentation/sidekickView.ts) holds the pistol farther forward at idle and draws it closer with bent arms at full aim, turning it slightly inward while keeping the front sight centered. The left fingers curl around the magazine baseplate in the first-person ready and aim poses, with the palm supporting it from below. The last shot locks the slide open. Both reloads lift and turn the pistol inward like the Arc Carbine to present the magazine and slide, using the existing gameplay timer. A partial reload only swaps the magazine, while an empty reload moves the support hand from the seated magazine to the slide before returning under the magazine. Third person uses the resting mesh with the existing pistol pose. The procedural model remains the fallback if the GLB fails to load.

Build both files with `blender --background --python-exit-code 1 --python scripts/blender/build_sidekick.py` (append `-- /path/to/preview` to use another output directory). To inspect a clip in Blender, open Material Preview and unmute that clip's matching NLA tracks on `weapon_pose`, `magazine` and `slide` where present.

The scene's NLA tracks are muted so it opens in the resting pose. To preview one clip, unmute the matching tracks on the weapon and any animated child, leaving the other tracks muted.

To rebuild both files from the [generator](../../scripts/blender/build_arc_carbine.py), run from the repository root with Blender 5.3:

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --python-exit-code 1 --python scripts/blender/build_arc_carbine.py
```

The command regenerates both files. Append `-- /path/to/preview` to write elsewhere if you want to keep manual edits.

## Equipment art previews

The original assets in [art/equipment](../../art/equipment) use a dark charcoal and muted olive palette. Each model lives in a folder with an editable `.blend` and its matching runtime `.glb`; the Blender lineup is for review only. Blender files open in a rest pose; use Material Preview for the toon shader and unmute the matching NLA tracks to review an animation. GLBs export base colors, named sockets and clips, not the Blender-only toon shader.

| Collection | Asset folders | Review notes |
|---|---|---|
| Helmets | `helmet-{assault,medic,support,engineer,recon}` | Silhouettes distinguish the Assault covered shell, Medic open-face rescue shell with red-on-charcoal cross patches, Support cheek and neck guards, Engineer raised visor and work light, and Recon high-cut shell with an offset mount. Each helmet mounts at `socket_head`; `helmet_detachable` has a `socket_debris_origin` and `knock_off` preview. |
| Armor | `armor-assault-medium`, `armor-medic-light`, `armor-support-heavy`, `armor-engineer-medium`, `armor-recon-light` | Three plate carrier profiles with class-specific kit and replaceable team-panel materials. Mount at `socket_chest`; the single-item Blender sources include editor-only head/chest fit references. Compare all five sets in the [protection lineup](../../art/equipment/soldier-protection-lineup.blend). |
| Weapons | `assault-rifle`, `short-barrel-rifle`, `submachine-gun`, `light-machine-gun`, `bolt-action-rifle`, `designated-marksman-rifle`, `grenade-launcher`, `rocket-launcher`, `hand-grenade` | The grenade launcher has iron sights, a conventional stock and a ribbed fore-end; the rocket launcher has a shoulder saddle and a left-side Arc Optic. Long guns and launchers have ready, aim, recoil and reload previews. Rifles have an alternate empty reload, the bolt-action also has a cycle clip, and the grenade has draw/deploy previews. The Arc Carbine and Sidekick are reused without new exports. |
| Deployable mounts | `sentry-light`, `sentry-standard`, `sentry-heavy`, `compact-artillery` | Unfold, traverse, elevation, recoil, and `damage` previews. Damage swaps visible intact and damaged panels. |
| Tools and supply props | `breach-charge`, `breach-detonator`, `proximity-charge`, `binoculars`, `powered-repair-tool`, `medical-pack-standard`, `medical-pack-upgraded`, `ammo-crate-standard`, `ammo-crate-upgraded`, `supply-locker` | Carried props have draw and use or deploy previews. The supply locker is static. |
| Barrels | `barrel-wooden`, `barrel-explosive` | Both start intact. The explosive drum has satin oxide-red paint and bare rolled steel. While burning it stays opaque and sealed, with a dented side, scorched paint, and a fitted lid and bung. The hidden explosive-barrel variant uses a small nonzero scale to preserve child transforms in the Blender glTF export. The wooden barrel's damage clip is available for art review only; wooden barrels remain undamageable. |

Regenerate each batch with Blender 5.3 from the repository root:

```sh
blender --background --python-exit-code 1 --python scripts/blender/build_soldier_protection.py
blender --background --python-exit-code 1 --python scripts/blender/build_weapon_collection.py
blender --background --python-exit-code 1 --python scripts/blender/build_field_equipment.py
```

The Assault Rifle, Short-Barrel Rifle, DMR, Bolt-Action Rifle and Rocket Launcher export a `factory_sight` group and a `socket_optic_mount` on the animated weapon rig. The game mounts a copy of the actual Arc Carbine optic meshes and aim socket there, so no additional optic GLB is needed. The four rifles can select the factory sight in Deploy; the Rocket Launcher's offset optic is fixed. The Bolt-Action Rifle uses the Arc Carbine's charcoal and olive palette and defaults to its own hollow factory scope, with the aim socket at the rear aperture.

The Rocket Launcher GLB is the only asset that contains the `rocket_round` mesh. The Grenade Launcher exports a matching reload carrier for a runtime clone. Both launchers and the Heavy Sentry reuse the mesh in flight; artillery shells keep their existing visual. The hand-grenade draw/deploy clips remain in the asset for preview only; gameplay displays the thrown grenade without playing the clips.

Append `-- /path/to/preview` to export into a different directory.
For the in-repository armor fit pass, append `-- art/equipment recon support` to the soldier-protection command to regenerate just those armor sets and the lineup. The editor references still show the rig volumes; the shipped armor is checked against the visible chest in the runtime geometry tests.

## Adding or replacing an asset

1. Record the original source URL, creator, exact license and any attribution/notice requirements.
2. Keep the original license/notice alongside bundled files.
3. Record the exact repository path and whether the file is loaded at runtime, editor-only or unused.
4. Identify the code path that loads or generates the asset and any fallback behavior.
5. Check file size, loading/performance, visual consistency and redistribution rights before replacing blockout content.

### Official and custom map compatibility

Assets are shared game content, not content reserved for the official maps. When creating or replacing an asset, ensure it can be placed, saved/exported and loaded through the custom-map workflow as well as included in official authored maps, wherever the asset type is supported. Include the required metadata and companion definitions (such as structural profiles, team ownership, collision, interaction points, groups or attached props) so custom-map instances retain the same gameplay behavior. If an asset type is deliberately unavailable to custom maps, document that limitation and obtain approval rather than silently making it official-only.


## Bundled third-party art assets

### Terrain PBR textures — Poly Haven

The five production terrain material channels use the following Poly Haven texture assets. Each individual asset page identifies its licence as **CC0 1.0**. CC0 permits copying, modification, commercial use and redistribution without attribution; the project nevertheless records source and creator for provenance.

| Game channel | Asset | Creator | Asset page | Runtime files |
|---|---|---|---|---|
| Grass | Leafy Grass | Charlotte Baglioni | https://polyhaven.com/a/leafy_grass | `art/environment/terrain-materials/textures/grass_*.png` |
| Dirt | Dirt | Charlotte Baglioni | https://polyhaven.com/a/dirt | `art/environment/terrain-materials/textures/dirt_*.png` |
| Rock | Rock Ground | Rob Tuytel | https://polyhaven.com/a/rock_ground | `art/environment/terrain-materials/textures/rock_*.png` |
| Sand | Sand 03 | Charlotte Baglioni | https://polyhaven.com/a/sand_03 | `art/environment/terrain-materials/textures/sand_*.png` |
| Snow | Snow 02 | Rob Tuytel | https://polyhaven.com/a/snow_02 | `art/environment/terrain-materials/textures/snow_*.png` |

The repository downloader selects 2K PNG diffuse, OpenGL normal and roughness maps and validates their dimensions. The source assets are downloaded from Poly Haven's official delivery host by `npm run terrain:materials:download`. The game loads only the bundled files; no runtime network dependency or paid service is introduced.

**Fallback source:** ambientCG is the approved alternative provider. Its asset library is also published under CC0. If a Poly Haven asset is unavailable or unsuitable, choose a comparable tileable ambientCG ground material, verify its individual asset page and CC0 licence, then update the downloader and manifest provenance together. Do not silently substitute an asset with a different licence. Official licence references: https://polyhaven.com/license and https://docs.ambientcg.com/license/.

### Biome trees

The shared terrain foliage source also contains an original tapered pine with layered crowns and a broadleaf tree with overlapping irregular crowns. Both use vertex colours and a ground-level origin. Edit or regenerate them with the same Blender foliage workflow (`npm run terrain:foliage`). The named `terrain-pine` and `terrain-broadleaf` nodes in the exported GLB are internal decoration prototypes, with no new external assets or licences.

The foliage exporter explicitly selects the Blender attribute `Color` for glTF `COLOR_0`. The instanced terrain material reads this primary attribute. Exporting all unused colour attributes with Blender’s material default can place an all-white fallback first, hiding the painted bark and leaves. The GLB regression test loads both trees and checks for brown and green vertices.
