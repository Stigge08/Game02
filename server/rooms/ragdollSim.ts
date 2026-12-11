import RAPIER from "@dimforge/rapier3d-compat";
import {
  RAGDOLL_BUDGET,
  RAGDOLL_LIFETIME_SECONDS,
  type RagdollKind,
  type RagdollSnapshot,
} from "../../shared/ragdolls.js";

type Vector = { x: number; y: number; z: number };
type RigEntry = {
  kind: RagdollKind;
  weaponSlot: 0 | 1 | 2;
  pelvis: RAPIER.RigidBody;
  parts: RAPIER.RigidBody[];
  joints: RAPIER.ImpulseJoint[];
  remaining: number;
};

export class RagdollSim {
  private readonly rigs = new Map<string, RigEntry>();

  constructor(private readonly world: RAPIER.World) {}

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

    const createPart = (
      name:
        | "pelvis"
        | "chest"
        | "head"
        | "upper-arm-left"
        | "upper-arm-right"
        | "lower-arm-left"
        | "lower-arm-right"
        | "hand-left"
        | "hand-right"
        | "upper-leg-left"
        | "upper-leg-right"
        | "lower-leg-left"
        | "lower-leg-right"
        | "foot-left"
        | "foot-right",
      center: Vector,
      size: [number, number, number],
    ): RAPIER.RigidBody => {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(center.x, center.y, center.z)
          .setLinvel(velocity.x, velocity.y, velocity.z)
          .setCcdEnabled(true)
          .setCanSleep(true),
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(size[0], size[1], size[2])
          .setMass(name === "head" ? 3 : 8)
          .setFriction(0.65)
          .setRestitution(0.02)
          .setActiveHooks(RAPIER.ActiveHooks.NONE),
        body,
      );
      return body;
    };

    const pelvis = createPart("pelvis", { x: position.x, y: position.y + 0.85, z: position.z }, [0.28, 0.22, 0.18]);
    const chest = createPart("chest", { x: position.x, y: position.y + 1.35, z: position.z }, [0.32, 0.32, 0.18]);
    const head = createPart("head", { x: position.x, y: position.y + 1.88, z: position.z }, [0.22, 0.22, 0.22]);
    const leftUpperArm = createPart("upper-arm-left", { x: position.x - 0.44, y: position.y + 1.48, z: position.z }, [0.075, 0.19, 0.075]);
    const rightUpperArm = createPart("upper-arm-right", { x: position.x + 0.44, y: position.y + 1.48, z: position.z }, [0.075, 0.19, 0.075]);
    const leftLowerArm = createPart("lower-arm-left", { x: position.x - 0.48, y: position.y + 1.05, z: position.z }, [0.065, 0.17, 0.065]);
    const rightLowerArm = createPart("lower-arm-right", { x: position.x + 0.48, y: position.y + 1.05, z: position.z }, [0.065, 0.17, 0.065]);
    const leftHand = createPart("hand-left", { x: position.x - 0.49, y: position.y + 0.78, z: position.z }, [0.09, 0.09, 0.09]);
    const rightHand = createPart("hand-right", { x: position.x + 0.49, y: position.y + 0.78, z: position.z + 0.28 }, [0.09, 0.09, 0.09]);
    const leftUpperLeg = createPart("upper-leg-left", { x: position.x - 0.18, y: position.y + 0.62, z: position.z }, [0.09, 0.24, 0.09]);
    const rightUpperLeg = createPart("upper-leg-right", { x: position.x + 0.18, y: position.y + 0.62, z: position.z }, [0.09, 0.24, 0.09]);
    const leftLowerLeg = createPart("lower-leg-left", { x: position.x - 0.18, y: position.y + 0.2, z: position.z }, [0.075, 0.22, 0.075]);
    const rightLowerLeg = createPart("lower-leg-right", { x: position.x + 0.18, y: position.y + 0.2, z: position.z }, [0.075, 0.22, 0.075]);
    const leftFoot = createPart("foot-left", { x: position.x - 0.18, y: position.y - 0.05, z: position.z - 0.08 }, [0.09, 0.06, 0.17]);
    const rightFoot = createPart("foot-right", { x: position.x + 0.18, y: position.y - 0.05, z: position.z - 0.08 }, [0.09, 0.06, 0.17]);

    const joints = [
      this.world.createImpulseJoint(
        RAPIER.JointData.spherical({ x: 0, y: 0.32, z: 0 }, { x: 0, y: -0.25, z: 0 }),
        chest,
        pelvis,
        true,
      ),
      this.world.createImpulseJoint(
        RAPIER.JointData.spherical({ x: 0, y: -0.22, z: 0 }, { x: 0, y: 0.32, z: 0 }),
        chest,
        head,
        true,
      ),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: -0.32, y: 0.22, z: 0 }, { x: 0, y: 0.19, z: 0 }), chest, leftUpperArm, true),
      this.world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: -0.19, z: 0 }, { x: 0, y: 0.17, z: 0 }, { x: 1, y: 0, z: 0 }), leftUpperArm, leftLowerArm, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: -0.17, z: 0 }, { x: 0, y: 0.09, z: 0 }), leftLowerArm, leftHand, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0.32, y: 0.22, z: 0 }, { x: 0, y: 0.19, z: 0 }), chest, rightUpperArm, true),
      this.world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: -0.19, z: 0 }, { x: 0, y: 0.17, z: 0 }, { x: 1, y: 0, z: 0 }), rightUpperArm, rightLowerArm, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: -0.17, z: 0 }, { x: 0, y: 0.09, z: 0 }), rightLowerArm, rightHand, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: -0.18, y: -0.22, z: 0 }, { x: 0, y: 0.24, z: 0 }), pelvis, leftUpperLeg, true),
      this.world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: -0.24, z: 0 }, { x: 0, y: 0.22, z: 0 }, { x: 1, y: 0, z: 0 }), leftUpperLeg, leftLowerLeg, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: -0.22, z: 0 }, { x: 0, y: 0.06, z: 0 }), leftLowerLeg, leftFoot, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0.18, y: -0.22, z: 0 }, { x: 0, y: 0.24, z: 0 }), pelvis, rightUpperLeg, true),
      this.world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: -0.24, z: 0 }, { x: 0, y: 0.22, z: 0 }, { x: 1, y: 0, z: 0 }), rightUpperLeg, rightLowerLeg, true),
      this.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: -0.22, z: 0 }, { x: 0, y: 0.06, z: 0 }), rightLowerLeg, rightFoot, true),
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
      pelvis,
      weaponSlot,
      parts: [pelvis, chest, head, leftUpperArm, rightUpperArm, leftLowerArm, rightLowerArm, leftHand, rightHand, leftUpperLeg, rightUpperLeg, leftLowerLeg, rightLowerLeg, leftFoot, rightFoot],
      joints,
      remaining: RAGDOLL_LIFETIME_SECONDS,
    });
    return true;
  }

  remove(id: string): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    for (const joint of rig.joints) this.world.removeImpulseJoint(joint, true);
    for (const body of rig.parts) this.world.removeRigidBody(body);
    this.rigs.delete(id);
  }

  snapshots(): RagdollSnapshot[] {
    return [...this.rigs].map(([id, rig]) => {
      const position = rig.pelvis.translation();
      const rotation = rig.pelvis.rotation();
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
    });
  }

  step(delta: number): string[] {
    const removed: string[] = [];
    for (const [id, rig] of this.rigs) {
      rig.remaining -= delta;
      if (rig.remaining <= 0) {
        this.remove(id);
        removed.push(id);
      }
    }
    return removed;
  }
}
