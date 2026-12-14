import { ragdollPart } from "../../shared/ragdolls.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";
import type { FootSide } from "./characterAnimationClips.js";
import {
  add, subtract, rotate, conjugate, multiply, quaternion, angles, limitAngles, clamp, length,
  type Vector, type Quaternion, type JointPose, type CharacterPose,
} from "./characterPose.js";

export type FootSupport = { id: number; position: Vector; normal: Vector; rotation: Quaternion; origin: Vector };
export type FootSupportQueries = {
  probe(position: Vector): FootSupport | undefined;
  resolve(id: number, localPosition: Vector, localNormal: Vector): FootSupport | undefined;
};
export type FootContact = {
  weight: number;
  soleForward: number;
  soleSide: number;
  support?: FootSupport;
  localPosition?: Vector;
  localNormal?: Vector;
  yaw: number;
};
export const newFootContact = (): FootContact => ({ weight: 0, soleForward: 0, soleSide: 0, yaw: 0 });

export function releaseContact(contact: FootContact): void {
  contact.weight = 0;
  contact.support = undefined;
  contact.localPosition = undefined;
  contact.localNormal = undefined;
}

export function updateFootContact(
  contact: FootContact, desired: Vector, stance: boolean, yaw: number, delta: number,
  queries: FootSupportQueries,
): Vector {
  if (!stance || Math.abs(Math.atan2(Math.sin(yaw - contact.yaw), Math.cos(yaw - contact.yaw))) > T.turnReplantAngle) {
    releaseContact(contact);
  }
  if (!stance) return desired;
  if (contact.support && contact.localPosition && contact.localNormal) {
    contact.support = queries.resolve(contact.support.id, contact.localPosition, contact.localNormal);
    if (!contact.support) releaseContact(contact);
  }
  if (!contact.support) {
    const support = queries.probe(desired);
    if (!support) return desired;
    contact.support = support;
    contact.localPosition = rotate(conjugate(support.rotation), subtract(support.position, support.origin));
    contact.localNormal = rotate(conjugate(support.rotation), support.normal);
    contact.yaw = yaw;
  }
  contact.weight += (1 - contact.weight) * (1 - Math.exp(-delta * T.contactBlendRate));
  const target = contact.support.position;
  // Contact acquires softly, then its world/support-local point is never recaptured during stance.
  return {
    x: desired.x + (target.x - desired.x) * contact.weight,
    y: desired.y + (target.y - desired.y) * contact.weight,
    z: desired.z + (target.z - desired.z) * contact.weight,
  };
}

export function footSole(part: CharacterPose[keyof CharacterPose], soleForward = 0, soleSide = 0): Vector {
  const offset = rotate(part.rotation, { x: soleSide, y: -0.03, z: -soleForward });
  return add(part.position, offset);
}

/** Two rigid segments, a forward knee pole and the canonical hinge/hip/ankle limits. */
export function solveLeg(
  side: FootSide, pose: CharacterPose, targetSole: Vector, normal: Vector, yaw: number, soleForward = 0, soleSide = 0,
): { joints: JointPose; error: number } {
  const pelvis = pose.pelvis;
  const hip = add(pelvis.position, rotate(pelvis.rotation, { x: side === "left" ? -0.095 : 0.095, y: -0.11, z: 0 }));
  const thighLength = 0.84 - 0.43;
  const shinLength = 0.43 - 0.065;
  const invRoot = conjugate(pelvis.rotation);
  const footCenter = ragdollPart(`foot-${side}`).center;
  let footRotation = multiply(quaternion({ x: 0, y: -yaw, z: 0 }), quaternion({
    x: Math.atan2(normal.z, normal.y), y: 0, z: -Math.atan2(normal.x, normal.y),
  }));
  let hipAngles = { x: 0, y: 0, z: 0 }, knee = 0, ankleAngles = { x: 0, y: 0, z: 0 };
  let ankle = hip;
  let adjustedSole = targetSole;
  for (let iteration = 0; iteration < 5; iteration++) {
    const footForwardY = rotate(footRotation, { x: 0, y: 0, z: 1 }).y;
    const footRightY = rotate(footRotation, { x: 1, y: 0, z: 0 }).y;
    const tiltClearance = Math.max(0, T.footSidePlant * Math.abs(footRightY) +
      T.crouchToePlant * Math.abs(footForwardY) + soleSide * footRightY - soleForward * footForwardY);
    adjustedSole = { ...targetSole, y: targetSole.y + tiltClearance };
    const soleOffset = rotate(footRotation, { x: soleSide, y: -0.065, z: footCenter[2] - soleForward });
    const delta = rotate(invRoot, subtract(subtract(adjustedSole, soleOffset), hip));
    const distance = clamp(length(delta), Math.abs(thighLength - shinLength) + 0.001, thighLength + shinLength - 0.0001);
    const roll = Math.atan2(delta.x, -delta.y);
    const pitch = Math.atan2(-delta.z, Math.hypot(delta.x, delta.y));
    const bend = Math.acos(clamp((thighLength ** 2 + distance ** 2 - shinLength ** 2) / (2 * thighLength * distance), -1, 1));
    hipAngles = limitAngles(`upper-leg-${side}`, { x: pitch + bend, y: 0, z: roll });
    knee = -Math.acos(clamp((distance ** 2 - thighLength ** 2 - shinLength ** 2) / (2 * thighLength * shinLength), -1, 1));
    const thighRotation = multiply(pelvis.rotation, quaternion(hipAngles));
    const shinRotation = multiply(thighRotation, quaternion({ x: knee, y: 0, z: 0 }));
    ankle = add(add(hip, rotate(thighRotation, { x: 0, y: -thighLength, z: 0 })), rotate(shinRotation, { x: 0, y: -shinLength, z: 0 }));
    ankleAngles = limitAngles(`foot-${side}`, angles(multiply(conjugate(shinRotation), footRotation)));
    footRotation = multiply(shinRotation, quaternion(ankleAngles));
  }
  const actual = add(ankle, rotate(footRotation, { x: soleSide, y: -0.065, z: footCenter[2] - soleForward }));
  return {
    joints: {
      [`upper-leg-${side}`]: hipAngles,
      [`lower-leg-${side}`]: { x: knee, y: 0, z: 0 },
      [`foot-${side}`]: ankleAngles,
    },
    error: length(subtract(actual, soleForward > T.reachTolerance ? targetSole : adjustedSole)),
  };
}
