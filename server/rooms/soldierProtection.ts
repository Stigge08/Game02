import { getSoldierClassDefinition } from "../../shared/soldierClasses.js";
import { getSoldierArmorProfile, HELMET_REDUCTION } from "../../shared/soldierProtection.js";
import { CROUCH_EYE_HEIGHT, EYE_HEIGHT } from "../../shared/protocol.js";
import type { PlayerState } from "../../shared/gameState.js";
import { PLAYER_HEIGHT, rayBoxDistance, rayPoint, type Vec3 } from "./hitscan.js";

export type FirearmContact = { point: Vec3; direction: Vec3; shooterId: string };

// Local-space zones within the existing broad soldier hit box. Side/limb hits
// outside these narrower zones retain ordinary, unprotected damage.
function zoneContact(actor: PlayerState, { point, direction }: FirearmContact) {
  const sin = Math.sin(actor.yaw), cos = Math.cos(actor.yaw);
  const x = point.x - actor.x, z = point.z - actor.z;
  const origin = { x: x * cos + z * sin, y: point.y - actor.y, z: z * cos - x * sin };
  const ray = { x: direction.x * cos + direction.z * sin, y: direction.y, z: direction.z * cos - direction.x * sin };
  const drop = actor.crouching ? EYE_HEIGHT - CROUCH_EYE_HEIGHT : 0;
  const headBase = actor.crouching ? CROUCH_EYE_HEIGHT - 0.14 : 1.485;
  const head = rayBoxDistance(origin, ray, {
    minX: -0.145, maxX: 0.145, minY: headBase, maxY: PLAYER_HEIGHT - drop, minZ: -0.145, maxZ: 0.145,
  });
  const torso = rayBoxDistance(origin, ray, {
    minX: -0.19, maxX: 0.19, minY: actor.crouching ? 0.60 : 1.06, maxY: headBase, minZ: -0.15, maxZ: 0.15,
  });
  if (head !== undefined && (torso === undefined || head <= torso)) return { zone: "head", distance: head } as const;
  return torso === undefined ? { zone: "other" } as const : { zone: "torso" } as const;
}

export class SoldierProtection {
  private readonly helmetReductions = new WeakMap<PlayerState, number>();

  equipHelmet(actor: PlayerState): void {
    const { min, max } = HELMET_REDUCTION;
    this.helmetReductions.set(actor, min + Math.random() * (max - min));
    actor.helmetEquipped = true;
  }

  resolve(actor: PlayerState, damage: number, contact: FirearmContact) {
    const hit = zoneContact(actor, contact);
    if (hit.zone === "other") return { damage };
    const definition = getSoldierClassDefinition(actor.classId);
    if (!definition) throw new Error(`Unknown protection class: ${actor.classId}`);
    if (hit.zone === "torso") {
      return { damage: damage * (1 - getSoldierArmorProfile(definition.id).torsoReduction) };
    }
    const reduction = this.helmetReductions.get(actor);
    if (reduction === undefined) return { damage: actor.health };
    this.helmetReductions.delete(actor);
    actor.helmetEquipped = false;
    return {
      damage: damage * (1 - reduction),
      knockoff: { classId: definition.id, point: rayPoint(contact.point, contact.direction, hit.distance) },
    };
  }
}
