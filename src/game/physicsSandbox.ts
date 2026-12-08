import RAPIER from "@dimforge/rapier3d-compat";
import type { BoxCollider } from "./collision";

export const PHYSICS_TIMESTEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

export const SANDBOX_BOX_SIZE = 1;
const BOX_POSITIONS = [
  { x: -4.5, y: 1, z: 4.5 },
  { x: -4.5, y: 2.2, z: 4.5 },
  { x: -4.5, y: 3.4, z: 4.5 },
];

export class PhysicsSandbox {
  private accumulator = 0;
  readonly bodies: RAPIER.RigidBody[];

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
    this.bodies = BOX_POSITIONS.map((position) => {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(
          position.x,
          position.y,
          position.z,
        ),
      );
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(
          SANDBOX_BOX_SIZE / 2,
          SANDBOX_BOX_SIZE / 2,
          SANDBOX_BOX_SIZE / 2,
        )
          .setMass(1)
          .setFriction(0.7)
          .setRestitution(0.05),
        body,
      );
      return body;
    });
  }

  step(
    delta: number,
    beforeStep?: () => void,
    afterStep?: () => void,
    events?: RAPIER.EventQueue,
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
      this.world.step(events);
      afterStep?.();
      this.accumulator -= PHYSICS_TIMESTEP;
    }
  }
}

export async function createPhysicsSandbox(
  colliders: readonly BoxCollider[],
): Promise<PhysicsSandbox> {
  await RAPIER.init();
  return new PhysicsSandbox(new RAPIER.World({ x: 0, y: -21, z: 0 }), colliders);
}
