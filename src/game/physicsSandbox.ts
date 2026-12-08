import RAPIER from "@dimforge/rapier3d-compat";
import type { BoxCollider } from "./collision";

export const PHYSICS_TIMESTEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

export const SANDBOX_BOX_SIZE = 1;
export const MAX_STRESS_BOXES = 500;
export const STRESS_BOX_SIZE = 0.5;
const STRESS_BOX_MASS = 0.5;
export const DEFAULT_BOX_MATERIAL = "material-physics-box";
export const DEFAULT_BOX_FRICTION = 0.7;
export const DEFAULT_BOX_RESTITUTION = 0.05;
type BoxMaterial = { friction?: number; restitution?: number };
const BOXES: {
  id: string;
  position: { x: number; y: number; z: number };
  mass: number;
  size: number;
  friction?: number;
  restitution?: number;
  materialId?: string;
}[] = [
  {
    id: "physics-stack-bottom",
    position: { x: -4.5, y: 1, z: 4.5 },
    mass: 1,
    size: SANDBOX_BOX_SIZE,
    friction: 0.9,
    restitution: 0.02,
  },
  {
    id: "physics-stack-middle",
    position: { x: -4.5, y: 2.2, z: 4.5 },
    mass: 1,
    size: SANDBOX_BOX_SIZE,
    friction: 0.9,
    restitution: 0.02,
  },
  {
    id: "physics-stack-top",
    position: { x: -4.5, y: 3.4, z: 4.5 },
    mass: 1,
    size: SANDBOX_BOX_SIZE,
    friction: 0.9,
    restitution: 0.02,
  },
  {
    id: "physics-target-box",
    position: { x: 0, y: 2.1, z: 1.6 },
    mass: 0.1,
    size: SANDBOX_BOX_SIZE,
  },
  {
    id: "physics-roof-left",
    position: { x: -13.2, y: 3.1, z: -9 },
    mass: 0.1,
    size: 0.5,
    friction: 0.4,
    restitution: 0.3,
  },
  {
    id: "physics-roof-middle",
    position: { x: -12, y: 3.1, z: -9 },
    mass: 0.1,
    size: 0.5,
    friction: 0.4,
    restitution: 0.3,
  },
  {
    id: "physics-roof-right",
    position: { x: -10.8, y: 3.1, z: -9 },
    mass: 0.1,
    size: 0.5,
    friction: 0.4,
    restitution: 0.3,
  },
  ...[-1.8, -0.6, 0.6, 1.8].map((x, index) => ({
    id: `physics-gate-box-${index + 1}`,
    position: { x, y: 2.05, z: 7.2 },
    mass: 0.1,
    size: 0.5,
    friction: 0.4,
    restitution: 0.3,
  })),
  {
    id: "physics-heavy-box",
    position: { x: -9.2, y: 3.2, z: -12.4 },
    mass: 8,
    size: 0.6,
    friction: 0.8,
    restitution: 0,
    materialId: "material-physics-heavy",
  },
];

export class PhysicsSandbox {
  private accumulator = 0;
  readonly bodies: RAPIER.RigidBody[];
  readonly boxSizes: number[] = BOXES.map((box) => box.size);
  readonly boxIds: string[] = BOXES.map((box) => box.id);
  readonly boxMaterials: string[] = BOXES.map((box) => box.materialId ?? DEFAULT_BOX_MATERIAL);
  readonly baseBoxCount = BOXES.length;
  private stressCounter = 0;
  private stepTotalMs = 0;
  private stepMaxMs = 0;
  private stepCount = 0;

  constructor(
    readonly world: RAPIER.World,
    colliders: readonly BoxCollider[],
  ) {
    world.timestep = PHYSICS_TIMESTEP;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(19, 0.1, 19).setTranslation(0, -0.1, 0),
    );
    for (const box of colliders) {
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(
          (box.maxX - box.minX) / 2,
          (box.maxY - box.minY) / 2,
          (box.maxZ - box.minZ) / 2,
        ).setTranslation(
          (box.minX + box.maxX) / 2,
          (box.minY + box.maxY) / 2,
          (box.minZ + box.maxZ) / 2,
        ),
      );
    }
    this.bodies = BOXES.map(({ position, mass, size, friction, restitution }) =>
      this.createBox(position, mass, size, { friction, restitution }),
    );
  }

  get stressBoxCount(): number {
    return this.bodies.length - this.baseBoxCount;
  }

  addStressBox(position: { x: number; y: number; z: number }): boolean {
    if (this.stressBoxCount >= MAX_STRESS_BOXES) return false;
    this.stressCounter += 1;
    this.bodies.push(this.createBox(position, STRESS_BOX_MASS, STRESS_BOX_SIZE));
    this.boxSizes.push(STRESS_BOX_SIZE);
    this.boxIds.push(`physics-stress-${this.stressCounter}`);
    this.boxMaterials.push(DEFAULT_BOX_MATERIAL);
    return true;
  }

  removeStressBoxes(): number {
    const removed = this.stressBoxCount;
    for (const body of this.bodies.splice(this.baseBoxCount)) {
      this.world.removeRigidBody(body);
    }
    this.boxSizes.length = this.baseBoxCount;
    this.boxIds.length = this.baseBoxCount;
    this.boxMaterials.length = this.baseBoxCount;
    return removed;
  }

  takeStepStats(): { averageMs: number; maxMs: number; steps: number } {
    const stats = {
      averageMs: this.stepCount ? this.stepTotalMs / this.stepCount : 0,
      maxMs: this.stepMaxMs,
      steps: this.stepCount,
    };
    this.stepTotalMs = 0;
    this.stepMaxMs = 0;
    this.stepCount = 0;
    return stats;
  }

  private createBox(
    position: { x: number; y: number; z: number },
    mass: number,
    size: number,
    material: BoxMaterial = {},
  ): RAPIER.RigidBody {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(
        position.x,
        position.y,
        position.z,
      ),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2)
        .setMass(mass)
        .setFriction(material.friction ?? DEFAULT_BOX_FRICTION)
        .setRestitution(material.restitution ?? DEFAULT_BOX_RESTITUTION)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    return body;
  }

  step(
    delta: number,
    beforeStep?: () => void,
    afterStep?: () => void,
    events?: RAPIER.EventQueue,
    hooks?: RAPIER.PhysicsHooks,
  ): void {
    if (!Number.isFinite(delta) || delta < 0) {
      throw new RangeError("Physics delta must be non-negative and finite");
    }
    this.accumulator = Math.min(
      this.accumulator + delta,
      PHYSICS_TIMESTEP * MAX_STEPS_PER_FRAME,
    );
    while (this.accumulator >= PHYSICS_TIMESTEP) {
      beforeStep?.();
      const startedAt = performance.now();
      this.world.step(events, hooks);
      const elapsed = performance.now() - startedAt;
      this.stepTotalMs += elapsed;
      this.stepMaxMs = Math.max(this.stepMaxMs, elapsed);
      this.stepCount += 1;
      afterStep?.();
      this.accumulator -= PHYSICS_TIMESTEP;
    }
  }
}

export async function createPhysicsSandbox(
  colliders: readonly BoxCollider[],
): Promise<PhysicsSandbox> {
  await RAPIER.init();
  return new PhysicsSandbox(
    new RAPIER.World({ x: 0, y: -21, z: 0 }),
    colliders,
  );
}
