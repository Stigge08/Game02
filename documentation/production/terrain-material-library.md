# Terrain material library

The terrain material library is an original Blender-authored asset set for the five
canonical Map Editor terrain channels: grass, dirt, rock, sand and snow.

## Generate the source and textures

From the repository root, with Blender available on `PATH`:

```sh
blender --background --python-exit-code 1 --python scripts/blender/build_terrain_materials.py
```

For higher-resolution source maps:

```sh
blender --background --python-exit-code 1 --python scripts/blender/build_terrain_materials.py -- --resolution 2048
```

The generator writes:

- `terrain-material-library.blend` — editable Blender material/preview scene.
- `manifest.json` — stable IDs, texture paths, colour-space declarations and world-space tile sizes.
- `textures/<material>_albedo.png` — sRGB base colour.
- `textures/<material>_normal.png` — tangent-space normal, stored as linear data.
- `textures/<material>_roughness.png` — linear roughness data.

All five sets are generated from deterministic periodic procedural fields, so the maps
repeat at their UV boundaries. The script creates no dependency on external texture
packs. Re-run it to regenerate the complete library; do not hand-edit generated PNGs
without also preserving the editable source and regeneration path.

## Runtime integration contract

The IDs and order remain aligned with `shared/mapTerrain.ts`:
`grass`, `dirt`, `rock`, `sand`, `snow`. Map files continue to store only their
existing per-sample blend weights. Texture paths and material appearance are an asset
library concern, not map-authored data, so changing a texture set will not invalidate
or rewrite saved maps.

The manifest is intentionally independent of the current palette shader. The palette
renderer remains the fallback until a later implementation adds shared browser loading,
PBR texture blending and explicit disposal on map/session changes. That integration
must preserve the editor/runtime shared adapter, official/custom map parity, and the
M1 60 FPS target. No terrain rendering behavior changes in this asset-authoring step.
