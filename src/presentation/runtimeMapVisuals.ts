import type { ColorRepresentation } from "three";

/** Presentation-only palette and dimensions for the authored runtime map renderer. */
export const RUNTIME_MAP_VISUALS = Object.freeze({
  teamColors: { 1: 0x5b9fc5, 2: 0xc76c62 } satisfies Readonly<Record<1 | 2, ColorRepresentation>>,
  neutralStructureColor: 0x92979b as ColorRepresentation,
  componentColors: {
    support: 0x777b80, wall: 0x9b9b91, roof: 0x6d7478, pane: 0x9ccbd4,
  } satisfies Readonly<Record<"support" | "wall" | "roof" | "pane", ColorRepresentation>>,
  objective: { color: 0xb48ad5 as ColorRepresentation, ringWidth: 0.08, ringSegments: 48, ringTubeSegments: 8, floorOffset: 0.06, volumeOpacity: 0.08 },
  supply: { ammoColor: 0x718c55 as ColorRepresentation, medicalColor: 0x8c7aa7 as ColorRepresentation, width: 0.9, height: 0.65, depth: 0.65, baseOffset: 0.35 },
  paneOpacity: 0.38,
  componentTintMix: 0.35,
});
