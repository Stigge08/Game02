export const ATMOSPHERES = {
  daylight: { label: "Daylight", near: 60, far: 165, color: 0x9eafa2 },
  clear: { label: "Clear sky", near: 120, far: 320, color: 0xb4d5e7 },
  haze: { label: "Warm haze", near: 45, far: 130, color: 0xd2c3a6 },
  mist: { label: "Morning mist", near: 27, far: 62, color: 0x9eafa2 },
} as const;
export type Atmosphere = keyof typeof ATMOSPHERES;

export function parseAtmosphere(value: unknown): Atmosphere {
  if (typeof value !== "string" || !Object.hasOwn(ATMOSPHERES, value)) throw new Error("Invalid map atmosphere");
  return value as Atmosphere;
}
