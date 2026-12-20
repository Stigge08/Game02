// Each row follows the saved grass, dirt, rock, sand, snow channel order.
// Colours are sRGB targets. Texture relief and fine colour detail come from the PBR set.
export const BIOMES = {
  temperate: { colors: [0x819553, 0x896445, 0x85827b, 0xd6bc88, 0xe7eff4], grass: 80, rock: 45, moisture: 52, snow: 100 },
  alpine:    { colors: [0x738a49, 0x806950, 0x737880, 0xb9ae95, 0xf3f8ff], grass: 84, rock: 70, moisture: 45, snow: 64 },
  tropical:  { colors: [0x67a637, 0x986039, 0x73796a, 0xfff6df, 0xe5faff], grass: 91, rock: 34, moisture: 73, snow: 100 },
  jungle:    { colors: [0x42762d, 0x593824, 0x556044, 0xe2c890, 0xd6eae9], grass: 94, rock: 26, moisture: 94, snow: 100 },
  desert:    { colors: [0xb9a358, 0xb36a37, 0xb78056, 0xedc47c, 0xfff1de], grass: 4, rock: 44, moisture: 6, snow: 100 },
  arctic:    { colors: [0x859079, 0x655b54, 0x4e5662, 0xb5b7b2, 0xd8ebff], grass: 10, rock: 56, moisture: 36, snow: 0 },
  savanna:   { colors: [0xc3ac52, 0xa15330, 0x94684c, 0xd4a15b, 0xf6ede5], grass: 67, rock: 32, moisture: 24, snow: 100 },
  volcanic:  { colors: [0x70763e, 0x594941, 0x39383d, 0x373538, 0xcacbd0], grass: 15, rock: 90, moisture: 20, snow: 100 },
} as const;
export type Biome = keyof typeof BIOMES;
export const BIOME_NAMES = Object.keys(BIOMES) as Biome[];
export const BEACHES = { white: 0xfff9ed, golden: 0xeab965, black: 0x292831, pebbles: 0x95918b };
export type TerrainAppearance = {
  biome: Biome;
  beach: "auto" | keyof typeof BEACHES;
  variation: number;
  seed: number;
  shore?: readonly number[];
  shades?: readonly Biome[];
};

export function parseTerrainAppearance(value: unknown, samples: number): TerrainAppearance {
  const a = value as TerrainAppearance;
  if (!a || !BIOME_NAMES.includes(a.biome) ||
      (a.beach !== "auto" && !Object.keys(BEACHES).includes(a.beach)) ||
      !Number.isInteger(a.variation) || a.variation < 0 || a.variation > 100 ||
      !Number.isInteger(a.seed) || a.seed < 0 || a.seed > 0xffffffff) {
    throw new Error("Invalid terrain appearance.");
  }
  if (a.shades !== undefined && (!Array.isArray(a.shades) || a.shades.length !== BIOMES[a.biome].colors.length ||
      a.shades.some(name => !BIOME_NAMES.includes(name)))) throw new Error("Invalid surface shades.");
  if (a.shore !== undefined && (!Array.isArray(a.shore) || a.shore.length !== samples ||
      a.shore.some(v => !Number.isInteger(v) || v < 0 || v > 255))) throw new Error("Invalid shoreline mask.");
  return { biome: a.biome, beach: a.beach, variation: a.variation, seed: a.seed,
    ...(a.shades && { shades: [...a.shades] }),
    ...(a.shore && { shore: [...a.shore] }) };
}
