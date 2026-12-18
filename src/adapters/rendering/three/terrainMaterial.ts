import * as THREE from "three";
import { MAP_TERRAIN_MATERIALS, type MapTerrainData } from "../../../../shared/mapTerrain.js";

const TERRAIN_PALETTE = [0x788b55, 0x806447, 0x777a78, 0xb9a477, 0xd7e0e5] as const;
type TerrainMaterial = THREE.MeshToonMaterial | THREE.MeshStandardMaterial;

function writeSplatBytes(terrain: MapTerrainData, primary: Uint8Array<ArrayBuffer>, extra: Uint8Array<ArrayBuffer>): void {
  primary.fill(0);
  extra.fill(0);
  const sampleCount = terrain.resolutionX * terrain.resolutionZ;
  const baseChannel = MAP_TERRAIN_MATERIALS.indexOf(terrain.materialId);
  for (let sample = 0; sample < sampleCount; sample += 1) {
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

/** Updates a terrain material's compact GPU splat textures without reallocating on each brush stamp. */
export function updateTerrainSplatMaterial(material: TerrainMaterial, terrain: MapTerrainData): void {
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
    shader.uniforms.terrainSplatMap.value = splat;
    shader.uniforms.terrainSplatExtra.value = splatExtra;
  }
}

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
    shader.uniforms.terrainSplatMap = { value: material.userData.terrainSplatMap };
    shader.uniforms.terrainSplatExtra = { value: material.userData.terrainSplatExtra };
    TERRAIN_PALETTE.forEach((hex, index) => {
      shader.uniforms[`terrainMaterialColor${index}`] = { value: new THREE.Color(hex) };
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 uv;\nvarying vec2 vTerrainMaterialUv;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTerrainMaterialUv = uv;");
    const fragmentUniforms = [
      "uniform sampler2D terrainSplatMap;",
      "uniform sampler2D terrainSplatExtra;",
      "varying vec2 vTerrainMaterialUv;",
      ...TERRAIN_PALETTE.map((_hex, index) => `uniform vec3 terrainMaterialColor${index};`),
    ].join("\n");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + fragmentUniforms)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec4 terrainWeights = texture2D(terrainSplatMap, vTerrainMaterialUv);
        float terrainWeight4 = texture2D(terrainSplatExtra, vTerrainMaterialUv).r;
        float terrainWeightSum = dot(terrainWeights, vec4(1.0)) + terrainWeight4;
        vec3 terrainBlendedColor =
          terrainMaterialColor0 * terrainWeights.r +
          terrainMaterialColor1 * terrainWeights.g +
          terrainMaterialColor2 * terrainWeights.b +
          terrainMaterialColor3 * terrainWeights.a +
          terrainMaterialColor4 * terrainWeight4;
        diffuseColor.rgb = terrainWeightSum > 0.0001 ? terrainBlendedColor / terrainWeightSum : terrainMaterialColor0;`);
    material.userData.terrainSplatShader = shader as unknown as { uniforms: Record<string, { value: unknown }> };
  };
  material.customProgramCacheKey = () => "game02-terrain-splat-v1-" + style;
  return material;
}

/** Releases GPU resources owned by a terrain material. */
export function disposeTerrainSplatMaterial(material: THREE.Material): void {
  const textures = material.userData.terrainSplatTextures as THREE.Texture[] | undefined;
  textures?.forEach((texture) => texture.dispose());
  delete material.userData.terrainSplatTextures;
  delete material.userData.terrainSplatMap;
  delete material.userData.terrainSplatExtra;
  delete material.userData.terrainSplatShader;
  material.dispose();
}
