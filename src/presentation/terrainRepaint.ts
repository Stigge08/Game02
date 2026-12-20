import { getMapTerrainMaterialWeights, MAP_TERRAIN_MATERIALS, type MapTerrainData } from "../../shared/mapTerrain.js";
import { BIOMES, BIOME_NAMES, type Biome } from "../../shared/terrainBiomes.js";
import { materialWeightAt } from "../../shared/mapTerrainDecoration.js";
import type { CustomMapData } from "./mapEditorData.js";
import { paintRoads } from "./proceduralLayout.js";

const images = import.meta.glob("../../art/environment/terrain-materials/textures/*_albedo.png", {
  eager: true, query: "?url", import: "default",
});
export const materialBrowser = `<details class="terrain-swatches">
  <summary>Material browser</summary>
  <div>${MAP_TERRAIN_MATERIALS.map(id => `<button type="button" data-swatch="${id}">
    <img loading="lazy" alt="" src="${images["../../art/environment/terrain-materials/textures/" + id + "_albedo.png"]}">${id}</button>`).join("")}</div>
  <label>Brush opacity <input type="range" min="1" max="100" value="100" data-opacity></label>
  <details data-family-shades><summary>Whole-map shades</summary>
    <p>Each row changes one material everywhere. Full repaint resets shades. Activate a biome by repainting first.</p>
    ${MAP_TERRAIN_MATERIALS.map((id, i) => `<strong>${id}</strong><div class="shade-row">${BIOME_NAMES.map(name =>
      `<button type="button" data-family="${i}" data-shade="${name}" title="${name} ${id}" aria-label="${name} ${id}"
        style="background:#${BIOMES[name].colors[i].toString(16).padStart(6,"0")}"></button>`).join("")}</div>`).join("")}
  </details>
  <button type="button" data-pick>Sample surface</button>
  <label>Repaint biome<select data-repaint-biome>${BIOME_NAMES.map(name => `<option>${name}</option>`).join("")}</select></label>
  <label><input type="checkbox" checked data-protect> Preserve manual weights</label>
  <button type="button" data-repaint>Repaint entire terrain</button>
  <button type="button" data-area>Repaint circle · current biome</button>
  <p>Click the terrain to sample or repaint within the brush radius. Changing biome changes the whole palette.</p>
</details>`;

export function pickSurface(terrain: MapTerrainData, x: number, z: number) {
  return MAP_TERRAIN_MATERIALS.reduce((a,b) =>
    materialWeightAt(terrain, x, z, a) >= materialWeightAt(terrain, x, z, b) ? a : b);
}

export function repaint(map: CustomMapData, biome: Biome, protect: boolean,
  area?: { x: number; z: number; radius: number }): MapTerrainData {
  const source = map.terrain!;
  const draft = { ...map };
  paintRoads(draft, source.width / 2, { ...map.generation?.settings.paint, biome, painting: "on" });
  const result = draft.terrain!;
  const weights = [...result.materialWeights!];
  const manual = [...(source.manualPaint ?? new Array<number>(source.heights.length).fill(0))];
  const shore = result.appearance?.shore && [...result.appearance.shore];
  for (let i = 0; i < manual.length; i++) {
    const x = source.originX + (i % source.resolutionX) * source.width / (source.resolutionX - 1);
    const z = source.originZ + Math.floor(i / source.resolutionX) * source.depth / (source.resolutionZ - 1);
    if ((area && Math.hypot(x - area.x, z - area.z) > area.radius) || (protect && manual[i])) {
      const old = getMapTerrainMaterialWeights(source, i);
      old.forEach((v, j) => weights[i * old.length + j] = v);
      if (shore) shore[i] = source.appearance?.shore?.[i] ?? 0;
    } else manual[i] = 0;
  }
  if (shore && result.appearance) result.appearance.shore = shore;
  return { ...result, materialWeights: weights, manualPaint: manual,
    appearance: area ? (source.appearance && { ...source.appearance, ...(shore && { shore }) }) : result.appearance };
}
