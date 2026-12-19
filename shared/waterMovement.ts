import { sampleMapTerrainHeight, type MapTerrainData } from "./mapTerrain.js";
import { findWaterBodyAtPoint, sampleWaterSurfaceHeight, type MapWaterBody } from "./mapWater.js";

export const WATER_MOVEMENT = Object.freeze({
  swimDepth: 1.35, floatDraft: 1.23, swimSpeed: 3.2, wadeSpeed: 4.1,
  acceleration: 4.5, rise: 2.6, dive: 2.2, bottomGap: 0.06,
});

type WaterMap = { terrain?: MapTerrainData; waterBodies?: readonly MapWaterBody[] };
type Feet = { x: number; y: number; z: number };
export type SwimInput = -1 | 0 | 1;

/** Scratch sample. Retain one per simulation loop, never share across asynchronous work. */
export class WaterContact {
  surface = 0;
  bottom = 0;
  swimming = false;
  wet = false;

  sample(map: WaterMap | undefined, feet: Feet, seconds: number): void {
    this.wet = this.swimming = false;
    const body = map?.waterBodies && findWaterBodyAtPoint(map.waterBodies, feet.x, feet.z);
    if (!body) return;
    this.bottom = map?.terrain ? sampleMapTerrainHeight(map.terrain, feet.x, feet.z) ?? 0 : 0;
    this.surface = sampleWaterSurfaceHeight(body, feet.x, feet.z, seconds);
    this.wet = this.surface > Math.max(this.bottom, feet.y) + 0.03;
    // Mean depth keeps the shoreline transition stable across ordinary swells.
    this.swimming = this.wet && body.surfaceY - this.bottom >= WATER_MOVEMENT.swimDepth
      && this.surface - feet.y > 0.55;
  }

  submerged(eyeY: number): boolean {
    return this.wet && eyeY < this.surface - 0.03;
  }

  velocity(y: number, previous: number, input: SwimInput, dt: number): number {
    const { bottomGap, rise, dive, floatDraft } = WATER_MOVEMENT;
    const floor = this.bottom + bottomGap;
    const target = Math.max(floor, this.surface - (input === 1 ? 0.87 : floatDraft));
    const desired = input === -1 ? -dive : (target - y) * (input === 1 ? 6 : 3.6);
    const speed = previous + (Math.max(-dive, Math.min(rise, desired)) - previous) * (1 - Math.exp(-7 * dt));
    const bottomLimit = dt > 0 ? Math.min(0, (floor - y) / dt) : 0;
    return Math.max(bottomLimit, -dive, Math.min(rise, speed));
  }
}
