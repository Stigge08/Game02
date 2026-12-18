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

The generator writes an editable `.blend` preview scene, a manifest and three PNG maps per
material: sRGB albedo, linear tangent-space normal and linear roughness. The maps are
periodic and repeatable. Grass is being authored as a distinct temperate field surface:
continuous turf with broad noise-shaped density variation rather than cellular crown spots,
small areas of exposed warm thatch/soil, and soft non-directional fine-scale colour and height
variation. Individual blade strokes and parallel directional rhythms are deliberately omitted
because they read as drawn lines at gameplay distance. Its height field follows the same clump and blade
structure so the normal map describes the albedo features rather than unrelated noise.
The other four material profiles remain unchanged in this grass-only pass. Grass details are baked
into textures, not added terrain geometry, so runtime draw-call and collision costs do not increase.
Regenerate the maps after pulling the updated generator to inspect the new grass profile.

## Runtime integration contract

The IDs and order remain aligned with `shared/mapTerrain.ts`: `grass`, `dirt`, `rock`,
`sand`, `snow`. Map files continue to store only their existing per-sample blend weights.
Texture paths and world-space tile sizes come from this manifest and are not map-authored data.

The shared editor/runtime material adapter loads all three texture types through a Vite-backed
asset module. Texture promises are cached by manifest path and reused across material instances.
Albedo uses sRGB sampling; normal and roughness maps use linear data sampling. All maps repeat
in world space using each material's manifest tile size.

The GPU shader blends albedo and tangent-space normal maps per pixel using the existing splat
weights. The normal blend is transformed through a derivative-built tangent frame so it follows
the actual terrain surface rather than assuming a flat plane. Both the Map Editor and gameplay
use the shared toon terrain material so their terrain rendering paths stay visually consistent.
The standard material variant remains available for other rendering contexts and blends roughness
maps, but is not used by the terrain editor or gameplay. Palette colours remain available when albedo assets fail to
load, and missing normal/roughness maps leave their corresponding base shading unchanged.

Shared library textures are not disposed with individual map scenes; per-map splat textures
and materials retain their existing disposal path. This increment does not change saved maps
or add geometry. It adds shader sampling work, so M1 frame-time impact must be measured in
the browser before treating the 60 FPS target as verified.
