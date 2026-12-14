import {
  RAGDOLL_JOINTS, RAGDOLL_PARTS, ragdollJointAnchors,
  type RagdollPartName,
} from "../../shared/ragdolls.js";

export type Vector = { x: number; y: number; z: number };
export type Quaternion = Vector & { w: number };
export type JointAngles = Vector;
export type JointPose = Partial<Record<RagdollPartName, JointAngles>>;
export type PartTransform = { position: Vector; rotation: Quaternion };
export type CharacterPose = Record<RagdollPartName, PartTransform>;
export const IDENTITY: Quaternion = { x: 0, y: 0, z: 0, w: 1 };
export const ZERO: Vector = { x: 0, y: 0, z: 0 };
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const add = (a: Vector, b: Vector): Vector => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const subtract = (a: Vector, b: Vector): Vector => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a: Vector, s: number): Vector => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const length = (a: Vector) => Math.hypot(a.x, a.y, a.z);
export const conjugate = (q: Quaternion): Quaternion => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });

export function multiply(a: Quaternion, b: Quaternion): Quaternion {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export function rotate(q: Quaternion, v: Vector): Vector {
  const t = {
    x: 2 * (q.y * v.z - q.z * v.y),
    y: 2 * (q.z * v.x - q.x * v.z),
    z: 2 * (q.x * v.y - q.y * v.x),
  };
  return {
    x: v.x + q.w * t.x + q.y * t.z - q.z * t.y,
    y: v.y + q.w * t.y + q.z * t.x - q.x * t.z,
    z: v.z + q.w * t.z + q.x * t.y - q.y * t.x,
  };
}

/** Z then Y then X keeps the knee's hinge axis in the hip's chosen leg plane. */
export function quaternion(a: JointAngles): Quaternion {
  const x = a.x / 2, y = a.y / 2, z = a.z / 2;
  return multiply(
    multiply({ x: 0, y: 0, z: Math.sin(z), w: Math.cos(z) },
      { x: 0, y: Math.sin(y), z: 0, w: Math.cos(y) }),
    { x: Math.sin(x), y: 0, z: 0, w: Math.cos(x) },
  );
}

export function angles(q: Quaternion): JointAngles {
  return {
    x: Math.atan2(2 * (q.w * q.x + q.y * q.z), 1 - 2 * (q.x * q.x + q.y * q.y)),
    y: Math.asin(clamp(2 * (q.w * q.y - q.z * q.x), -1, 1)),
    z: Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z)),
  };
}

export function slerp(a: Quaternion, b: Quaternion, t: number): Quaternion {
  let dot = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  if (dot < 0) { b = { x: -b.x, y: -b.y, z: -b.z, w: -b.w }; dot = -dot; }
  let u = 1 - t, v = t;
  if (dot < 0.9995) {
    const theta = Math.acos(clamp(dot, -1, 1)), sin = Math.sin(theta);
    u = Math.sin((1 - t) * theta) / sin;
    v = Math.sin(t * theta) / sin;
  }
  const q = { x: a.x * u + b.x * v, y: a.y * u + b.y * v, z: a.z * u + b.z * v, w: a.w * u + b.w * v };
  const norm = Math.hypot(q.x, q.y, q.z, q.w);
  return { x: q.x / norm, y: q.y / norm, z: q.z / norm, w: q.w / norm };
}

export function limitAngles(part: RagdollPartName, a: JointAngles): JointAngles {
  const joint = RAGDOLL_JOINTS.find(j => j.child === part);
  if (!joint) return a;
  if (joint.kind === "revolute") return { x: clamp(a.x, ...joint.limits), y: 0, z: 0 };
  return {
    x: clamp(a.x, ...joint.limits.x),
    y: clamp(a.y, ...joint.limits.y),
    z: clamp(a.z, ...joint.limits.z),
  };
}

export function forwardKinematics(root: Vector, yaw: number, pelvisOffset: number, joints: JointPose, pelvisBack = 0, pelvisPitch = 0): CharacterPose {
  const rootRotation = quaternion({ x: 0, y: -yaw, z: 0 });
  const pelvis = RAGDOLL_PARTS[0];
  const result = {
    pelvis: { position: add(root, rotate(rootRotation, { x: 0, y: pelvis.center[1] + pelvisOffset, z: pelvisBack })), rotation: multiply(rootRotation, quaternion({ x: pelvisPitch, y: 0, z: 0 })) },
  } as CharacterPose;
  for (const joint of RAGDOLL_JOINTS) {
    const parent = result[joint.parent];
    const anchor = ragdollJointAnchors(joint);
    const rotation = multiply(parent.rotation, quaternion(limitAngles(joint.child, joints[joint.child] ?? ZERO)));
    result[joint.child] = {
      position: subtract(add(parent.position, rotate(parent.rotation, anchor.parent)), rotate(rotation, anchor.child)),
      rotation,
    };
  }
  return result;
}

/** Blend joint-local rotations and rebuild anchors so a physics-to-animation recovery stays connected. */
export function blendCharacterPoses(from: CharacterPose, to: CharacterPose, weight: number): CharacterPose {
  const pelvis = {
    position: add(from.pelvis.position, scale(subtract(to.pelvis.position, from.pelvis.position), weight)),
    rotation: slerp(from.pelvis.rotation, to.pelvis.rotation, weight),
  };
  const result = { pelvis } as CharacterPose;
  for (const joint of RAGDOLL_JOINTS) {
    const source = multiply(conjugate(from[joint.parent].rotation), from[joint.child].rotation);
    const target = multiply(conjugate(to[joint.parent].rotation), to[joint.child].rotation);
    const parent = result[joint.parent], anchor = ragdollJointAnchors(joint);
    const rotation = multiply(parent.rotation, slerp(source, target, weight));
    result[joint.child] = {
      position: subtract(add(parent.position, rotate(parent.rotation, anchor.parent)), rotate(rotation, anchor.child)),
      rotation,
    };
  }
  return result;
}
