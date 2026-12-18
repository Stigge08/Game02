# Terrain material library

The terrain material library uses five professionally authored, tileable PBR ground textures from Poly Haven. The current source set is **CC0 1.0** and is bundled locally; the game does not request textures from the internet at runtime.

## Download the production texture set

Run from the repository root:

```sh
npm run terrain:materials:download
```

The downloader retrieves the 2K PNG diffuse/albedo, OpenGL tangent-space normal and roughness maps for all five materials. It validates the PNG signature and exact 2048×2048 dimensions before replacing each destination file. It uses only Node's built-in `fetch` and filesystem APIs.

| Terrain channel | Poly Haven asset | Authored by | Source |
|---|---|---|---|
| Grass | Leafy Grass | Charlotte Baglioni | https://polyhaven.com/a/leafy_grass |
| Dirt | Dirt | Charlotte Baglioni | https://polyhaven.com/a/dirt |
| Rock | Rock Ground | Rob Tuytel | https://polyhaven.com/a/rock_ground |
| Sand | Sand 03 | Charlotte Baglioni | https://polyhaven.com/a/sand_03 |
| Snow | Snow 02 | Rob Tuytel | https://polyhaven.com/a/snow_02 |

Each asset page identifies the asset as CC0. See [Asset Sources, Licenses and Provenance](assets-and-licenses.md#bundled-third-party-art-assets) for the provenance record and fallback policy.

## Runtime integration contract

The IDs and order remain aligned with `shared/mapTerrain.ts`: `grass`, `dirt`, `rock`, `sand`, `snow`. Map files continue to store only their existing per-sample blend weights. Texture paths and world-space tile sizes come from this manifest and are not map-authored data.

The shared editor/runtime material adapter loads all three texture types through a Vite-backed asset module. Texture promises are cached by manifest path and reused across material instances. Albedo uses sRGB sampling; normal and roughness maps use linear data sampling. All maps repeat in world space using each material's manifest tile size.

The GPU shader blends albedo and tangent-space normal maps per pixel using the existing splat weights. The normal blend is transformed through a derivative-built tangent frame so it follows the actual terrain surface rather than assuming a flat plane. Both the Map Editor and gameplay use the shared toon terrain material so their terrain rendering paths stay visually consistent. The standard material variant remains available for other rendering contexts and blends roughness maps, but is not used by the terrain editor or gameplay. Palette colours remain available when albedo assets fail to load, and missing normal/roughness maps leave their corresponding base shading unchanged.

Shared library textures are not disposed with individual map scenes; per-map splat textures and materials retain their existing disposal path. The asset swap does not change geometry, saved maps, shader sampling count or runtime draw calls. The 2K maps are a deliberate quality/size compromise; measure M1 frame time and inspect tiling at both close and normal gameplay distances before considering higher resolutions.

## Legacy procedural generator

`scripts/blender/build_terrain_materials.py` remains in the repository as an experimental authoring tool. It is no longer the production source of the five runtime textures. Do not run `npm run terrain:materials` after downloading the CC0 set: the legacy generator writes its own manifest and generated PNGs over the selected files. The production download command is `npm run terrain:materials:download`.


## 3D terrain surface decoration

Terrain-bearing maps receive a deterministic layer of Blender-authored grass clumps, rounded low-poly boulder clusters and branching shrubs. Rocks use subtly irregular, smooth rounded forms with mottled charcoal, slate, medium-grey and pale-grey material patches rather than bright crystal-like facets. Bush prototypes use visible woody stems, forked twigs and separated pointed leaflets rather than joined spherical clumps, avoiding a mushroom-like canopy. Placement is derived from the saved heightfield and per-sample material blend weights, with slope limits and clearance around authored assets, structures, spawns, supplies and objectives. The same engine-neutral layout generator is used by the Map Editor preview and custom-map runtime, so saving/importing does not change the arrangement. Instances are batched into three `InstancedMesh` draws. Rock clusters and bushes cast and receive the scene's existing shadows; grass blades remain shadowless to keep dense foliage inexpensive. Geometry overlaps naturally with depth-buffer occlusion, while shadowing adds ground contact and shape definition. The pass never creates physics bodies or map-file entities. This is not a dedicated screen-space ambient-occlusion effect.

Generate the editable source scene and runtime GLB with:

```sh
npm run terrain:foliage
```

This uses the configured Blender executable (or the standard macOS app path) and writes `art/environment/terrain-foliage/terrain-foliage.blend` plus `terrain-foliage.glb`. The GLB contains the named nodes `terrain-grass`, `terrain-rock` and `terrain-bush`. A named node may contain multiple child meshes when Blender exports multiple material primitives; the runtime preserves and instances every child mesh. Restart Vite after generation so its asset catalogue includes the new GLB. The foliage GLB is an internal instancing source and is intentionally hidden from the placeable Map Editor library.

Legacy official maps without authored heightfields keep their existing ground presentation; this terrain decoration pass applies when a map uses the shared heightfield terrain system. No terrain map data, collision, player movement or server authority changes.
