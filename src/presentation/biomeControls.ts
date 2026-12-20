import { PAINT_CONTROLS, PAINT_OPTIONS, parsePaint, type PaintSettings } from "./biomePainting.js";

const select = (name: keyof typeof PAINT_OPTIONS, label: string) =>
  `<label>${label}<select name="${name}">${PAINT_OPTIONS[name].map(option =>
    `<option value="${option}">${option[0].toUpperCase() + option.slice(1)}</option>`).join("")}</select></label>`;

export const biomeSelect = select("biome", "BIOME");
export const advancedTerrain = `<details class="generator-terrain">
  <summary>Advanced terrain</summary>
  <p>Leave percentages empty for biome defaults. Snowline is relative to the highest peak. Use 0 for snowfields or 100 to disable snow.</p>
  <div class="map-editor-generator-fields">
    ${select("painting", "AUTOMATIC PAINTING")}
    ${select("beach", "BEACH MATERIAL")}
    ${select("width", "BEACH WIDTH")}
    ${Object.entries(PAINT_CONTROLS).map(([name, label]) =>
      `<label>${label.toUpperCase()} (%)<input type="number" min="0" max="100" step="1" name="${name}" placeholder="Biome default"></label>`).join("")}
  </div>
</details>`;

const controls = [...Object.keys(PAINT_OPTIONS), ...Object.keys(PAINT_CONTROLS)];
export function restorePaintControls(form: HTMLFormElement, settings?: PaintSettings) {
  const values = { biome: "temperate", painting: "on", beach: "auto", width: "normal", ...settings };
  for (const key of controls) {
    const field = form.elements.namedItem(key) as HTMLInputElement | HTMLSelectElement;
    field.value = String(values[key as keyof PaintSettings] ?? "");
  }
}

export function readPaintControls(data: FormData) {
  const values: Record<string, unknown> = {};
  for (const key of controls) {
    const value = data.get(key);
    if (value) values[key] = Object.hasOwn(PAINT_CONTROLS, key) ? Number(value) : value;
  }
  return parsePaint(values);
}
