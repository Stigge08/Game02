import { areAllies } from "./playSession.js";

type ActorPosition = { id: string; team: number; x: number; y: number; z: number };
type HorizontalStep = { x: number; z: number };

export type SeparationNeighbor = ActorPosition & { alive: boolean; downed?: boolean };

const CONTACT_DISTANCE = 0.78;
const HEIGHT_RANGE = 1.05;
const MAX_PUSH_SPEED = 1.05;

/** Adjusts a movement step before the world's normal wall and prop collision sweep. */
export function separateFromHostiles(
  self: ActorPosition, desired: HorizontalStep, delta: number, neighbors: Iterable<SeparationNeighbor>,
): HorizontalStep {
  let contact = 0;
  let nx = 0, nz = 0;
  for (const other of neighbors) {
    if (other.id === self.id || !other.alive || other.downed || areAllies(self.team, other.team)) continue;
    const vertical = Math.abs(self.y - other.y);
    if (vertical >= HEIGHT_RANGE) continue;
    const x = self.x - other.x, z = self.z - other.z;
    const distance = Math.hypot(x, z);
    if (distance >= CONTACT_DISTANCE) continue;
    const overlap = (1 - distance / CONTACT_DISTANCE) * (1 - vertical / HEIGHT_RANGE);
    if (overlap <= contact) continue;
    contact = overlap;
    if (distance > 1e-6) {
      nx = x / distance;
      nz = z / distance;
    } else {
      nx = self.id < other.id ? -1 : 1;
      nz = 0;
    }
  }
  if (contact === 0) return desired;

  const normalTravel = desired.x * nx + desired.z * nz;
  const inward = Math.max(0, -normalTravel);
  const resistance = Math.min(1, contact / 0.58);
  const push = inward * resistance * (2 - resistance) + contact * MAX_PUSH_SPEED * delta;
  return { x: desired.x + nx * push, z: desired.z + nz * push };
}
