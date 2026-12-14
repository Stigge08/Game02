import RAPIER from "@dimforge/rapier3d-compat";
import { BOMB_BODY } from "../../shared/explosives.js";
import { add, conjugate, multiply, rotate, scale, subtract, type Quaternion, type Vector } from "./characterPose.js";

export type BombAttachment = {
  support: RAPIER.Collider;
  position: Vector;
  rotation: Quaternion;
};

export function attachBomb(body: RAPIER.RigidBody, support: RAPIER.Collider): BombAttachment | undefined {
  if (!support.isValid() || !support.isEnabled()) return undefined;
  const contact = body.collider(0).contactCollider(support, BOMB_BODY.contactPrediction);
  if (!contact) return undefined;
  const n = contact.normal2;
  const axisLength = Math.hypot(n.x, n.y);
  const halfAngle = Math.atan2(axisLength, n.z) / 2;
  const axisScale = axisLength > 1e-6 ? Math.sin(halfAngle) / axisLength : 0;
  const rotation = axisLength <= 1e-6
    ? n.z < 0 ? { x: 0, y: 1, z: 0, w: 0 } : { x: 0, y: 0, z: 0, w: 1 }
    : { x: -n.y * axisScale, y: n.x * axisScale, z: 0, w: Math.cos(halfAngle) };
  const center = body.translation(), offset = subtract(center, contact.point2);
  const distance = offset.x * n.x + offset.y * n.y + offset.z * n.z;
  const position = add(center, scale(n, BOMB_BODY.backOffset + BOMB_BODY.surfaceGap - distance));
  body.setTranslation(position, true);
  body.setRotation(rotation, true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  body.setGravityScale(0, true);
  body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  body.collider(0).setActiveEvents(RAPIER.ActiveEvents.NONE);
  const inverse = conjugate(support.rotation());
  return { support, position: rotate(inverse, subtract(position, support.translation())), rotation: multiply(inverse, rotation) };
}

export function followBombAttachment(body: RAPIER.RigidBody, attachment: BombAttachment,
  enabled: (handle: number) => boolean): boolean {
  const support = attachment.support;
  if (!support.isValid() || !support.isEnabled() || !enabled(support.handle) || support.parent()?.isEnabled() === false) return false;
  const rotation = support.rotation();
  body.setTranslation(add(support.translation(), rotate(rotation, attachment.position)), true);
  body.setRotation(multiply(rotation, attachment.rotation), true);
  return true;
}

export function releaseBombAttachment(body: RAPIER.RigidBody): void {
  body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  body.setGravityScale(1, true);
  body.collider(0).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
}
