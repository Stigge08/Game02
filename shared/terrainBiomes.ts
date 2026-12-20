// Each row follows the saved grass, dirt, rock, sand, snow channel order.
// Colours are sRGB targets. Texture relief and fine colour detail come from the PBR set.
export const BIOMES = {
  temperate: { colors: [0x566139, 0x72543e, 0x66645d, 0xc0a77e, 0xd5ddde], grass: 80, rock: 45, moisture: 52, snow: 100 },
  alpine:    { colors: [0x49553d, 0x655343, 0x565d62, 0xa89c85, 0xe1e8ec], grass: 84, rock: 70, moisture: 45, snow: 64 },
  tropical:  { colors: [0x36623d, 0x78492f, 0x525953, 0xe0cfac, 0xdce8e7], grass: 91, rock: 34, moisture: 73, snow: 100 },
  jungle:    { colors: [0x284931, 0x513625, 0x424b40, 0xb7a079, 0xc8d7d5], grass: 94, rock: 26, moisture: 94, snow: 100 },
  desert:    { colors: [0x887443, 0x965c3c, 0x865e46, 0xcca66f, 0xe6ded0], grass: 4, rock: 44, moisture: 6, snow: 100 },
  arctic:    { colors: [0x666e60, 0x524b45, 0x454d56, 0x908c82, 0xc8d7df], grass: 10, rock: 56, moisture: 36, snow: 0 },
  savanna:   { colors: [0x937b3c, 0x854b2e, 0x735544, 0xbe925c, 0xe0d7ca], grass: 67, rock: 32, moisture: 24, snow: 100 },
  volcanic:  { colors: [0x4e5336, 0x483932, 0x323134, 0x393635, 0xb8bdc1], grass: 15, rock: 90, moisture: 20, snow: 100 },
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
