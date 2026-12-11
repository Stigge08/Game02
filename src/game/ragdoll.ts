import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import {
  RAGDOLL_BUDGET,
  RAGDOLL_LIFETIME_SECONDS,
  type RagdollKind,
  type RagdollSnapshot,
} from "../../shared/ragdolls.js";

type Vector = { x: number; y: number; z: number };

type RagdollPart = {
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
};

type RagdollEntry = {
  kind: RagdollKind;
  weaponSlot: 0 | 1 | 2;
  pelvis: RagdollPart;
  parts: RagdollPart[];
  joints: RAPIER.ImpulseJoint[];
  remaining: number;
};

export class RagdollSystem {
  private readonly rigs = new Map<string, RagdollEntry>();

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
  ) {}

  get size(): number {
    return this.rigs.size;
  }

  spawn(
    id: string,
    kind: RagdollKind,
    position: Vector,
    velocity: Vector = { x: 0, y: 0, z: 0 },
    weaponSlot: 0 | 1 | 2 = 0,
  ): boolean {
    if (this.rigs.has(id)) return true;
    if (this.rigs.size >= RAGDOLL_BUDGET) return false;

    const material = new THREE.MeshToonMaterial({
      color: kind === "target" ? 0xcf7955 : 0x4aa3df,
      gradientMap: undefined,
    });
    const createPart = (
      size: [number, number, number],
      center: Vector,
    ): RagdollPart => {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(center.x, center.y, center.z)
          .setLinvel(velocity.x, velocity.y, velocity.z)
          .setCcdEnabled(true)
          .setCanSleep(true),
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(size[0], size[1], size[2])
          .setMass(size[0] * size[1] * size[2] * 8)
          .setFriction(0.65)
          .setRestitution(0.02)
          .setActiveHooks(RAPIER.ActiveHooks.NONE),
        body,
      );
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(size[0] * 2, size[1] * 2, size[2] * 2),
        material,
      );
      mesh.castShadow = true;
      this.scene.add(mesh);
      return { body, mesh };
    };

    const pelvis = createPart(
      [0.28, 0.22, 0.18],
      { x: position.x, y: position.y + 0.85, z: position.z },
    );
    const chest = createPart(
      [0.32, 0.32, 0.18],
      { x: position.x, y: position.y + 1.35, z: position.z },
    );
    const head = createPart(
      [0.22, 0.22, 0.22],
      { x: position.x, y: position.y + 1.88, z: position.z },
    );
    const leftUpperArm = createPart([0.075, 0.19, 0.075], { x: position.x - 0.44, y: position.y + 1.48, z: position.z });
    const rightUpperArm = createPart([0.075, 0.19, 0.075], { x: position.x + 0.44, y: position.y + 1.48, z: position.z });
    const leftLowerArm = createPart([0.065, 0.17, 0.065], { x: position.x - 0.48, y: position.y + 1.05, z: position.z });
    const rightLowerArm = createPart([0.065, 0.17, 0.065], { x: position.x + 0.48, y: position.y + 1.05, z: position.z + 0.2 });
    const leftHand = createPart([0.09, 0.09, 0.09], { x: position.x - 0.49, y: position.y + 0.78, z: position.z });
    const rightHand = createPart([0.09, 0.09, 0.09], { x: position.x + 0.49, y: position.y + 0.78, z: position.z + 0.28 });
    rightHand.mesh.add(this.buildHeldWeapon(weaponSlot));
    const leftUpperLeg = createPart([0.09, 0.24, 0.09], { x: position.x - 0.18, y: position.y + 0.62, z: position.z });
    const rightUpperLeg = createPart([0.09, 0.24, 0.09], { x: position.x + 0.18, y: position.y + 0.62, z: position.z });
    const leftLowerLeg = createPart([0.075, 0.22, 0.075], { x: position.x - 0.18, y: position.y + 0.2, z: position.z });
    const rightLowerLeg = createPart([0.075, 0.22, 0.075], { x: position.x + 0.18, y: position.y + 0.2, z: position.z });
    const leftFoot = createPart([0.09, 0.06, 0.17], { x: position.x - 0.18, y: position.y - 0.05, z: position.z - 0.08 });
    const rightFoot = createPart([0.09, 0.06, 0.17], { x: position.x + 0.18, y: position.y - 0.05, z: position.z - 0.08 });

    const joints = [
      this.world.createImpulseJoint(
        RAPIER.JointData.spherical(
          { x: 0, y: 0.32, z: 0 },
          { x: 0, y: -0.25, z: 0 },
        ),
        chest.body,
        pelvis.body,
        true,
      ),
      this.world.createImpulseJoint(
        RAPIER.JointData.spherical(
          { x: 0, y: -0.22, z: 0 },
          { x: 0, y: 0.32, z: 0 },
        ),
        chest.body,
        head.body,
        true,
      ),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: -0.32, y: 0.22, z: 0 }, { x: 0, y: 0.19, z: 0 }), chest.body, leftUpperArm.body, true),
      this.world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: -0.19, z: 0 }, { x: 0, y: 0.17, z: 0 }, { x: 1, y: 0, z: 0 }), leftUpperArm.body, leftLowerArm.body, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: -0.17, z: 0 }, { x: 0, y: 0.09, z: 0 }), leftLowerArm.body, leftHand.body, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0.32, y: 0.22, z: 0 }, { x: 0, y: 0.19, z: 0 }), chest.body, rightUpperArm.body, true),
      this.world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: -0.19, z: 0 }, { x: 0, y: 0.17, z: 0 }, { x: 1, y: 0, z: 0 }), rightUpperArm.body, rightLowerArm.body, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: -0.17, z: 0 }, { x: 0, y: 0.09, z: 0 }), rightLowerArm.body, rightHand.body, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: -0.18, y: -0.22, z: 0 }, { x: 0, y: 0.24, z: 0 }), pelvis.body, leftUpperLeg.body, true),
      this.world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: -0.24, z: 0 }, { x: 0, y: 0.22, z: 0 }, { x: 1, y: 0, z: 0 }), leftUpperLeg.body, leftLowerLeg.body, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: -0.22, z: 0 }, { x: 0, y: 0.06, z: 0 }), leftLowerLeg.body, leftFoot.body, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0.18, y: -0.22, z: 0 }, { x: 0, y: 0.24, z: 0 }), pelvis.body, rightUpperLeg.body, true),
      this.world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: -0.24, z: 0 }, { x: 0, y: 0.22, z: 0 }, { x: 1, y: 0, z: 0 }), rightUpperLeg.body, rightLowerLeg.body, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: -0.22, z: 0 }, { x: 0, y: 0.06, z: 0 }), rightLowerLeg.body, rightFoot.body, true),
    ];
    for (const joint of joints) {
      if (joint instanceof RAPIER.RevoluteImpulseJoint) {
        joint.setLimits(-0.15, 2.2);
        joint.configureMotorVelocity(0, 1.5);
      }
      if (joint instanceof RAPIER.SphericalImpulseJoint) {
        joint.configureMotorVelocity(RAPIER.JointAxis.AngX, 0, 1.2);
        joint.configureMotorVelocity(RAPIER.JointAxis.AngY, 0, 1.2);
        joint.configureMotorVelocity(RAPIER.JointAxis.AngZ, 0, 1.2);
      }
    }

    this.rigs.set(id, {
      kind,
      weaponSlot,
      pelvis,
      parts: [pelvis, chest, head, leftUpperArm, rightUpperArm, leftLowerArm, rightLowerArm, leftHand, rightHand, leftUpperLeg, rightUpperLeg, leftLowerLeg, rightLowerLeg, leftFoot, rightFoot],
      joints,
      remaining: RAGDOLL_LIFETIME_SECONDS,
    });
    return true;
  }

  private buildHeldWeapon(slot: 0 | 1 | 2): THREE.Group {
    const weapon = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x28332f });
    const accent = new THREE.MeshStandardMaterial({
      color: slot === 2 ? 0xe7a16d : slot === 1 ? 0x927057 : 0x75876d,
    });
    const bodySize: [number, number, number] =
      slot === 0 ? [0.12, 0.1, 0.5] :
      slot === 1 ? [0.11, 0.09, 0.34] :
      [0.14, 0.12, 0.48];
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(...bodySize),
      dark,
    );
    body.position.z = slot === 2 ? 0.12 : 0.18;
    weapon.add(body);
    if (slot === 2) {
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.42, 10),
        accent,
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = 0.42;
      weapon.add(barrel);
    } else {
      const grip = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.14, 0.1),
        accent,
      );
      grip.position.set(0, -0.1, bodySize[2] * 0.35);
      weapon.add(grip);
    }
    weapon.scale.setScalar(0.9);
    weapon.position.set(0.03, 0, 0.12);
    return weapon;
  }

  update(delta: number): string[] {
    const removed: string[] = [];
    for (const [id, rig] of this.rigs) {
      rig.remaining -= delta;
      for (const part of rig.parts) {
        const position = part.body.translation();
        const rotation = part.body.rotation();
        part.mesh.position.set(position.x, position.y, position.z);
        part.mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
      }
      if (rig.remaining <= 0) {
        this.remove(id);
        removed.push(id);
      }
    }
    return removed;
  }

  snapshot(id: string): RagdollSnapshot | undefined {
    const rig = this.rigs.get(id);
    if (!rig) return undefined;
    const position = rig.pelvis.body.translation();
    const rotation = rig.pelvis.body.rotation();
    return {
      id,
      kind: rig.kind,
      weaponSlot: rig.weaponSlot,
      x: position.x,
      y: position.y,
      z: position.z,
      qx: rotation.x,
      qy: rotation.y,
      qz: rotation.z,
      qw: rotation.w,
      remaining: rig.remaining,
    };
  }

  remove(id: string): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    for (const joint of rig.joints) this.world.removeImpulseJoint(joint, true);
    for (const part of rig.parts) {
      this.scene.remove(part.mesh);
      part.mesh.geometry.dispose();
      if (Array.isArray(part.mesh.material)) {
        for (const material of part.mesh.material) material.dispose();
      } else {
        part.mesh.material.dispose();
      }
      this.world.removeRigidBody(part.body);
    }
    this.rigs.delete(id);
  }
}
