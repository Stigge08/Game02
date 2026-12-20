import { BIOMES, BEACHES } from "../../../../shared/terrainBiomes.js";
import * as THREE from "three";
import { MAP_TERRAIN_MATERIALS, type MapTerrainData } from "../../../../shared/mapTerrain.js";
import { loadTerrainMaterialTextures, TERRAIN_ALBEDO_TILE_SIZE_METERS } from "./terrainMaterialLibrary.js";

const TERRAIN_PALETTE = [0x788b55, 0x806447, 0x777a78, 0xb9a477, 0xd7e0e5] as const;
type TerrainMaterial = THREE.MeshToonMaterial | THREE.MeshStandardMaterial;

function writeSplatBytes(terrain: MapTerrainData, primary: Uint8Array<ArrayBuffer>, extra: Uint8Array<ArrayBuffer>): void {
  primary.fill(0);
  extra.fill(0);
  const sampleCount = terrain.resolutionX * terrain.resolutionZ;
  const baseChannel = MAP_TERRAIN_MATERIALS.indexOf(terrain.materialId);
  const look = terrain.appearance;
  const phase = (look?.seed ?? 0) / 2 ** 32 * Math.PI * 2;
  for (let sample = 0; sample < sampleCount; sample += 1) {
    if (look) {
      // Reuse spare splat channels for broad, smoothly interpolated colour patches.
      const x = sample % terrain.resolutionX * terrain.width / (terrain.resolutionX - 1);
      const z = Math.floor(sample / terrain.resolutionX) * terrain.depth / (terrain.resolutionZ - 1);
      const patch = Math.sin(x / 14 + phase + Math.cos(z / 18)) * Math.cos(z / 11 - phase);
      extra[sample * 4 + 1] = Math.round(128 + look.variation * patch);
      extra[sample * 4 + 2] = look.shore?.[sample] ?? 0;
      extra[sample * 4 + 3] = Math.round(128 + look.variation * Math.sin(x / 7 + z / 9 + phase));
    }
    for (let channel = 0; channel < MAP_TERRAIN_MATERIALS.length; channel += 1) {
      const weight = terrain.materialWeights
        ? terrain.materialWeights[sample * MAP_TERRAIN_MATERIALS.length + channel]
        : channel === baseChannel ? 255 : 0;
      if (channel < 4) primary[sample * 4 + channel] = weight;
      else extra[sample * 4] = weight;
    }
  }
}

function createDataTexture(data: Uint8Array<ArrayBuffer>, width: number, height: number): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

function updatePalette(material: TerrainMaterial, uniforms: Record<string, { value: unknown }>) {
  const look = material.userData.terrainAppearance as MapTerrainData["appearance"];
  uniforms.terrainBiome = { value: look ? 1 : 0 };
  uniforms.terrainBeach = { value: new THREE.Color(look && look.beach !== "auto" ? BEACHES[look.beach] : 0xffffff) };
  TERRAIN_PALETTE.forEach((hex, i) => {
    uniforms["terrainTint" + i] = { value: new THREE.Color(look ? BIOMES[look.shades?.[i] ?? look.biome].colors[i] : hex) };
  });
}

/** Updates a terrain material's compact GPU splat textures without reallocating on each brush stamp. */
export function updateTerrainSplatMaterial(material: TerrainMaterial, terrain: MapTerrainData): void {
  material.userData.terrainAppearance = terrain.appearance;
  const width = terrain.resolutionX;
  const height = terrain.resolutionZ;
  let splat = material.userData.terrainSplatMap as THREE.DataTexture | undefined;
  let splatExtra = material.userData.terrainSplatExtra as THREE.DataTexture | undefined;
  if (!splat || !splatExtra || splat.image.width !== width || splat.image.height !== height) {
    splat?.dispose();
    splatExtra?.dispose();
    const primary = new Uint8Array(new ArrayBuffer(width * height * 4));
    const extra = new Uint8Array(new ArrayBuffer(width * height * 4));
    writeSplatBytes(terrain, primary, extra);
    splat = createDataTexture(primary, width, height);
    splatExtra = createDataTexture(extra, width, height);
    material.userData.terrainSplatMap = splat;
    material.userData.terrainSplatExtra = splatExtra;
    material.userData.terrainSplatTextures = [splat, splatExtra];
  } else {
    writeSplatBytes(terrain, splat.image.data as Uint8Array<ArrayBuffer>, splatExtra.image.data as Uint8Array<ArrayBuffer>);
    splat.needsUpdate = true;
    splatExtra.needsUpdate = true;
  }
  const shader = material.userData.terrainSplatShader as { uniforms: Record<string, { value: unknown }> } | undefined;
  if (shader) {
    updatePalette(material, shader.uniforms);
    shader.uniforms.terrainSplatMap.value = splat;
    shader.uniforms.terrainSplatExtra.value = splatExtra;
  }
}

const terrainShaderUniforms = [
  "uniform float terrainBiome;",
  "uniform vec3 terrainBeach;",
  "uniform sampler2D terrainSplatMap;",
  "uniform sampler2D terrainSplatExtra;",
  "varying vec2 vTerrainMaterialUv;",
  "varying vec3 vTerrainWorldPosition;",
  ...TERRAIN_PALETTE.flatMap((_hex, index) => [
    `uniform vec3 terrainTint${index};`,
    `uniform vec3 terrainMaterialColor${index};`,
    `uniform sampler2D terrainAlbedo${index};`,
    `uniform float terrainAlbedoReady${index};`,
    `uniform sampler2D terrainNormal${index};`,
    `uniform float terrainNormalReady${index};`,
    `uniform sampler2D terrainRoughness${index};`,
    `uniform float terrainRoughnessReady${index};`,
    `uniform float terrainAlbedoTileSize${index};`,
  ]),
].join("\n");

const terrainColorBlend = `
  vec4 terrainWeights = texture2D(terrainSplatMap, vTerrainMaterialUv);
  vec4 terrainDetail = texture2D(terrainSplatExtra, vTerrainMaterialUv);
  float terrainWeight4 = terrainDetail.r;
  float terrainWeightSum = dot(terrainWeights, vec4(1.0)) + terrainWeight4;
  vec2 terrainWorldUv = vTerrainWorldPosition.xz;
  vec3 terrainColor0 = terrainAlbedoReady0 > 0.5 ? texture2D(terrainAlbedo0, terrainWorldUv / terrainAlbedoTileSize0).rgb : terrainMaterialColor0;
  vec3 terrainColor1 = terrainAlbedoReady1 > 0.5 ? texture2D(terrainAlbedo1, terrainWorldUv / terrainAlbedoTileSize1).rgb : terrainMaterialColor1;
  vec3 terrainColor2 = terrainAlbedoReady2 > 0.5 ? texture2D(terrainAlbedo2, terrainWorldUv / terrainAlbedoTileSize2).rgb : terrainMaterialColor2;
  vec3 terrainColor3 = terrainAlbedoReady3 > 0.5 ? texture2D(terrainAlbedo3, terrainWorldUv / terrainAlbedoTileSize3).rgb : terrainMaterialColor3;
  vec3 terrainColor4 = terrainAlbedoReady4 > 0.5 ? texture2D(terrainAlbedo4, terrainWorldUv / terrainAlbedoTileSize4).rgb : terrainMaterialColor4;
  if (terrainBiome > 0.5) {
    // Preserve albedo detail while shifting each surface toward its biome colour.
    ${TERRAIN_PALETTE.map((_, i) => {
      const tint = i === 3 ? "mix(terrainTint3, terrainBeach, terrainDetail.b)" : "terrainTint" + i;
      return `terrainColor${i} = ${tint} * clamp(0.35 + 0.65 * dot(terrainColor${i}, vec3(0.2126, 0.7152, 0.0722))
        / dot(terrainMaterialColor${i}, vec3(0.2126, 0.7152, 0.0722)), 0.36, 1.8) + 0.06 * (terrainColor${i} - terrainMaterialColor${i});`;
    }).join("\n")}
  }
  vec3 terrainBlendedColor =
    terrainColor0 * terrainWeights.r +
    terrainColor1 * terrainWeights.g +
    terrainColor2 * terrainWeights.b +
    terrainColor3 * terrainWeights.a +
    terrainColor4 * terrainWeight4;
  vec2 variation = terrainDetail.ga - vec2(128.0 / 255.0);
  terrainBlendedColor *= vec3(1.0) + terrainBiome * (vec3(0.62, 0.51, 0.4) * variation.x + vec3(0.21, 0.04, -0.23) * variation.y);
  diffuseColor.rgb = terrainWeightSum > 0.0001 ? terrainBlendedColor / terrainWeightSum : terrainColor0;
  float soil = sin(terrainWorldUv.x*.69 + sin(terrainWorldUv.y*.53)) * cos(terrainWorldUv.y*.47);
  float value = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
  diffuseColor.rgb = mix(vec3(value), diffuseColor.rgb, .86) * (.84 + .105*soil);
  diffuseColor.rgb *= mix(vec3(.77,.79,.72), vec3(1.), terrainBiome);
`;

const terrainNormalBlend = `
  if (terrainWeightSum > 0.0001 && (terrainNormalReady0 + terrainNormalReady1 + terrainNormalReady2 + terrainNormalReady3 + terrainNormalReady4) > 0.5) {
    vec3 terrainMapNormal0 = terrainNormalReady0 > 0.5 ? texture2D(terrainNormal0, terrainWorldUv / terrainAlbedoTileSize0).xyz * 2.0 - 1.0 : vec3(0.0, 0.0, 1.0);
    vec3 terrainMapNormal1 = terrainNormalReady1 > 0.5 ? texture2D(terrainNormal1, terrainWorldUv / terrainAlbedoTileSize1).xyz * 2.0 - 1.0 : vec3(0.0, 0.0, 1.0);
    vec3 terrainMapNormal2 = terrainNormalReady2 > 0.5 ? texture2D(terrainNormal2, terrainWorldUv / terrainAlbedoTileSize2).xyz * 2.0 - 1.0 : vec3(0.0, 0.0, 1.0);
    vec3 terrainMapNormal3 = terrainNormalReady3 > 0.5 ? texture2D(terrainNormal3, terrainWorldUv / terrainAlbedoTileSize3).xyz * 2.0 - 1.0 : vec3(0.0, 0.0, 1.0);
    vec3 terrainMapNormal4 = terrainNormalReady4 > 0.5 ? texture2D(terrainNormal4, terrainWorldUv / terrainAlbedoTileSize4).xyz * 2.0 - 1.0 : vec3(0.0, 0.0, 1.0);
    vec3 terrainTangentNormal = normalize(
      terrainMapNormal0 * terrainWeights.r +
      terrainMapNormal1 * terrainWeights.g +
      terrainMapNormal2 * terrainWeights.b +
      terrainMapNormal3 * terrainWeights.a +
      terrainMapNormal4 * terrainWeight4
    );
    terrainTangentNormal.xy *= 0.65;
    vec3 terrainPositionDx = dFdx(-vViewPosition);
    vec3 terrainPositionDy = dFdy(-vViewPosition);
    vec2 terrainUvDx = dFdx(terrainWorldUv);
    vec2 terrainUvDy = dFdy(terrainWorldUv);
    vec3 terrainTangent = normalize(terrainPositionDx * terrainUvDy.y - terrainPositionDy * terrainUvDx.y);
    vec3 terrainBitangent = normalize(-terrainPositionDx * terrainUvDy.x + terrainPositionDy * terrainUvDx.x);
    mat3 terrainTbn = mat3(terrainTangent, terrainBitangent, normal);
    normal = normalize(terrainTbn * terrainTangentNormal);
  }
`;

const terrainRoughnessBlend = `
  if (terrainWeightSum > 0.0001) {
    float terrainRoughness0 = terrainRoughnessReady0 > 0.5 ? texture2D(terrainRoughness0, terrainWorldUv / terrainAlbedoTileSize0).r : roughnessFactor;
    float terrainRoughness1 = terrainRoughnessReady1 > 0.5 ? texture2D(terrainRoughness1, terrainWorldUv / terrainAlbedoTileSize1).r : roughnessFactor;
    float terrainRoughness2 = terrainRoughnessReady2 > 0.5 ? texture2D(terrainRoughness2, terrainWorldUv / terrainAlbedoTileSize2).r : roughnessFactor;
    float terrainRoughness3 = terrainRoughnessReady3 > 0.5 ? texture2D(terrainRoughness3, terrainWorldUv / terrainAlbedoTileSize3).r : roughnessFactor;
    float terrainRoughness4 = terrainRoughnessReady4 > 0.5 ? texture2D(terrainRoughness4, terrainWorldUv / terrainAlbedoTileSize4).r : roughnessFactor;
    float terrainBlendedRoughness = (
      terrainRoughness0 * terrainWeights.r +
      terrainRoughness1 * terrainWeights.g +
      terrainRoughness2 * terrainWeights.b +
      terrainRoughness3 * terrainWeights.a +
      terrainRoughness4 * terrainWeight4
    ) / terrainWeightSum;
    roughnessFactor = mix(roughnessFactor, terrainBlendedRoughness, max(terrainRoughnessReady0, max(terrainRoughnessReady1, max(terrainRoughnessReady2, max(terrainRoughnessReady3, terrainRoughnessReady4)))));
  }
`;

/** Creates a terrain shader material. Texture maps can replace the palette colors without changing map data. */
export function createTerrainSplatMaterial(
  terrain: MapTerrainData,
  style: "toon" | "standard",
): TerrainMaterial {
  const material: TerrainMaterial = style === "toon"
    ? new THREE.MeshToonMaterial({ color: 0xffffff })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  updateTerrainSplatMaterial(material, terrain);
  material.onBeforeCompile = (shader) => {
    updatePalette(material, shader.uniforms);
    shader.uniforms.terrainSplatMap = { value: material.userData.terrainSplatMap };
    shader.uniforms.terrainSplatExtra = { value: material.userData.terrainSplatExtra };
    TERRAIN_PALETTE.forEach((hex, index) => {
      shader.uniforms[`terrainMaterialColor${index}`] = { value: new THREE.Color(hex) };
      for (const mapType of ["Albedo", "Normal", "Roughness"]) {
        shader.uniforms[`terrain${mapType}${index}`] = { value: null };
        shader.uniforms[`terrain${mapType}Ready${index}`] = { value: 0 };
      }
      shader.uniforms[`terrainAlbedoTileSize${index}`] = { value: TERRAIN_ALBEDO_TILE_SIZE_METERS[MAP_TERRAIN_MATERIALS[index]!] };
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vTerrainMaterialUv;\nvarying vec3 vTerrainWorldPosition;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTerrainMaterialUv = uv;\nvTerrainWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + terrainShaderUniforms)
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + terrainColorBlend)
      .replace("#include <opaque_fragment>", "outgoingLight *= vec3(.91,.92,.89);\n#include <opaque_fragment>")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + terrainNormalBlend);
    if (style === "standard") {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\n" + terrainRoughnessBlend,
      );
    }
    material.userData.terrainSplatShader = shader as unknown as { uniforms: Record<string, { value: unknown }> };
    void loadTerrainMaterialTextures().then((sets) => {
      const activeShader = material.userData.terrainSplatShader as { uniforms: Record<string, { value: unknown }> } | undefined;
      if (!activeShader || material.userData.terrainDisposed) return;
      sets.forEach((set, index) => {
        for (const [type, texture] of [["Albedo", set.albedo], ["Normal", set.normal], ["Roughness", set.roughness]] as const) {
          if (!texture) continue;
          activeShader.uniforms[`terrain${type}${index}`].value = texture;
          activeShader.uniforms[`terrain${type}Ready${index}`].value = 1;
        }
      });
    }).catch((error: unknown) => {
      console.warn("Terrain material library unavailable; retaining palette terrain materials.", error);
    });
  };
  material.customProgramCacheKey = () => "game02-terrain-pbr-splat-v3-" + style;
  return material;
}

/** Releases GPU resources owned by a terrain material. */
export function disposeTerrainSplatMaterial(material: THREE.Material): void {
  material.userData.terrainDisposed = true;
  const textures = material.userData.terrainSplatTextures as THREE.Texture[] | undefined;
  textures?.forEach((texture) => texture.dispose());
  delete material.userData.terrainSplatTextures;
  delete material.userData.terrainSplatMap;
  delete material.userData.terrainSplatExtra;
  delete material.userData.terrainSplatShader;
  material.dispose();
}
