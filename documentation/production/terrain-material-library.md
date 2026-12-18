# Terrain material library

The terrain material library is an original Blender-authored asset set for the five
canonical Map Editor terrain channels: grass, dirt, rock, sand and snow.

## Generate the source and textures

From the repository root, with Blender's command-line executable available on `PATH`:

```sh
npm run terrain:materials
```

For higher-resolution source maps:

```sh
npm run terrain:materials -- --resolution 2048
```

The generator writes:

- `terrain-material-library.blend` — editable Blender material/preview scene.
- `manifest.json` — stable IDs, texture paths, colour-space declarations and world-space tile sizes.
- `textures/<material>_albedo.png` — sRGB base colour.
- `textures/<material>_normal.png` — tangent-space normal, stored as linear data.
- `textures/<material>_roughness.png` — linear roughness data.

All five sets are generated from deterministic, material-specific periodic fields, so the maps
repeat at their UV boundaries. Each material combines broad colour breakup, medium-scale
surface forms and fine grain; the normal maps are derived from a world-scaled height field
rather than only the broad colour noise. Grass uses turf clumps and blade-like streaks,
dirt uses soil clods and grit, rock uses weathered strata and fractures, sand uses wind
ripples, and snow uses compressed drifts and crystalline grain. The script creates no
dependency on external texture packs. Re-run it to regenerate the complete library; do not
hand-edit generated PNGs without also preserving the editable source and regeneration path.

## Runtime integration contract

The IDs and order remain aligned with `shared/mapTerrain.ts`:
`grass`, `dirt`, `rock`, `sand`, `snow`. Map files continue to store only their
existing per-sample blend weights. Texture paths and material appearance are an asset
library concern, not map-authored data, so changing a texture set will not invalidate
or rewrite saved maps.

The browser now loads the five sRGB albedo maps through a shared Vite asset module. The
textures are cached once per browser session and reused by both the Map Editor and runtime
because both create their terrain material through the same adapter. The shader blends
albedo per pixel using the existing splat weights and samples each texture in world-space
metres using the manifest tile size. If an asset fails to load, the existing palette remains
visible. Shared albedo textures are intentionally not disposed by an individual map scene;
per-map splat textures and materials retain their existing disposal path.

This is the first runtime texture-integration slice, not the complete PBR pass: tangent-space
normal and roughness blending, anisotropy/device calibration and M1 frame-time profiling
remain outstanding. Saved maps are unchanged because material IDs, tile sizes and texture
paths remain asset-library concerns.
