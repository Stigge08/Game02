import type RAPIER from "@dimforge/rapier3d-compat";
import type { PhysicsGrabPort } from "../application/ports/physics.js";

type Vector = { x: number; y: number; z: number };

const HOLD_SPEED = 8;
const HOLD_RESPONSE = 10;
const MAX_HOLD_DISTANCE = 4.5;
const THROW_SPEED = 10;

export class PhysicsGrab implements PhysicsGrabPort {
  private held:
    | { index: number; body: RAPIER.RigidBody; gravity: number; ccd: boolean }
    | undefined;

  constructor(private readonly bodies: readonly RAPIER.RigidBody[]) {}

  get heldIndex(): number | undefined {
    return this.held?.index;
  }

  pickup(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.bodies.length) {
      throw new RangeError("Invalid pickup body index");
    }
    if (this.held) throw new Error("Already holding an object");
    const body = this.bodies[index];
    this.held = {
      index,
      body,
      gravity: body.gravityScale(),
      ccd: body.isCcdEnabled(),
    };
    body.setGravityScale(0, true);
    body.enableCcd(true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  update(anchor: Vector, holder: Vector): boolean {
    if (!this.held) return false;
    const body = this.held.body;
    const position = body.translation();
    if (Math.hypot(position.x - holder.x, position.y - holder.y, position.z - holder.z) > MAX_HOLD_DISTANCE) {
      this.drop();
      return false;
    }
    const x = (anchor.x - position.x) * HOLD_RESPONSE;
    const y = (anchor.y - position.y) * HOLD_RESPONSE;
    const z = (anchor.z - position.z) * HOLD_RESPONSE;
    const scale = Math.min(1, HOLD_SPEED / (Math.hypot(x, y, z) || 1));
    body.setLinvel({ x: x * scale, y: y * scale, z: z * scale }, true);
    return true;
  }

  drop(): boolean {
    if (!this.held) return false;
    const { body, gravity, ccd } = this.held;
    this.held = undefined;
    body.setGravityScale(gravity, true);
    body.enableCcd(ccd);
    return true;
  }

  throw(direction: Vector): boolean {
    if (!this.held) return false;
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (!Number.isFinite(length) || length === 0) {
      throw new RangeError("Throw direction must be finite and non-zero");
    }
    const body = this.held.body;
    this.drop();
    body.enableCcd(true);
    const impulse = (body.mass() * THROW_SPEED) / length;
    body.applyImpulse(
      { x: direction.x * impulse, y: direction.y * impulse, z: direction.z * impulse },
      true,
    );
    return true;
  }
}
