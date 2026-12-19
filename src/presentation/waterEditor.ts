import type { MapWaterBody, MapWaterWave } from "../../shared/mapWater.js";

export function waterPreset(name: string, angle = 0): MapWaterWave[] {
  const [amplitude, wavelength, speed] = name === "calm" ? [0.08, 18, 0.35]
    : name === "rough" ? [0.52, 10, 1.5] : [0.24, 14, 0.8];
  return [0, 0.71, -0.43].map((offset, index) => ({
    direction: [Math.cos(angle + offset), Math.sin(angle + offset)],
    amplitude: amplitude * [1, 0.32, 0.12][index],
    wavelength: wavelength * [1, 0.48, 0.24][index],
    speed: speed * [1, 1.65, 2.3][index],
  }));
}

export function transformWater(body: MapWaterBody, dx: number, dz: number, degrees: number): MapWaterBody["polygon"] {
  const cx = body.polygon.reduce((n, p) => n + p[0], 0) / body.polygon.length;
  const cz = body.polygon.reduce((n, p) => n + p[1], 0) / body.polygon.length;
  const angle = degrees * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  return body.polygon.map(([x, z]) => [
    cx + dx + c * (x - cx) - s * (z - cz),
    cz + dz + s * (x - cx) + c * (z - cz),
  ]);
}
