import { ARTILLERY, artilleryLaunch, validArtilleryAim, type ArtilleryAim, type ArtilleryLaunch } from "./artillery.js";
import { areAllies } from "./playSession.js";

export const FIELD_TOOLS = {
  mine: { lifetime: 60, armSeconds: 1.5, triggerRadius: 1.5, footprint: 0.5, height: 0.08 },
  artillery: { lifetime: 90, rounds: 3, cooldown: 4, warningSeconds: 1.25, footprint: 0.8, height: ARTILLERY.muzzleHeight + ARTILLERY.barrelLength },
} as const;

export type FieldToolKind = keyof typeof FIELD_TOOLS;
type Point = { x: number; y: number; z: number };
export type FieldToolSnapshot = Point & {
  kind: FieldToolKind; age: number; rounds: number; armed: boolean;
  operator: string; baseYaw: number; aimYaw: number; aimPitch: number; moving: boolean; health: number;
};
export type FieldToolView = Omit<FieldToolSnapshot, "age"> & { warning?: Point };
type Device = FieldToolSnapshot & { strike?: { point: Point; remaining: number }; carriedFrom?: Point & { baseYaw: number } };

export function mineCanTrigger(
  owner: { id: string; team: number },
  actor: Point & { id: string; team: number; alive: boolean; downed: boolean },
  mine: Point,
): boolean {
  return actor.id !== owner.id && actor.alive && !actor.downed &&
    !areAllies(owner.team, actor.team) &&
    Math.hypot(actor.x - mine.x, actor.y - mine.y, actor.z - mine.z) <= FIELD_TOOLS.mine.triggerRadius;
}

export class FieldTools {
  private readonly devices = new Map<string, Device>();
  private readonly deployed = new Set<string>();

  get(owner: string): FieldToolSnapshot | undefined { return this.devices.get(owner); }
  entries(): Iterable<readonly [string, FieldToolSnapshot]> { return this.devices.entries(); }
  warning(owner: string): Point | undefined { return this.devices.get(owner)?.strike?.point; }
  remove(owner: string): void { this.devices.delete(owner); this.deployed.delete(owner); }
  clear(): void { this.devices.clear(); this.deployed.clear(); }
  destroy(owner: string): void {
    if (this.devices.get(owner)?.kind === "artillery") this.deployed.delete(owner);
    this.devices.delete(owner);
  }
  damage(owner: string, amount: number): void {
    const device = this.devices.get(owner);
    if (!device || !Number.isFinite(amount) || amount <= 0) return;
    device.health = Math.max(0, device.health - amount);
    if (device.kind === "mine" || device.health === 0) this.destroy(owner);
  }

  deploy(owner: string, kind: FieldToolKind, point: Point, yaw = 0): boolean {
    if (this.deployed.has(owner) || [...this.devices.values()].some((device) =>
      Math.hypot(device.x - point.x, device.y - point.y, device.z - point.z) <
        (FIELD_TOOLS[device.kind].footprint + FIELD_TOOLS[kind].footprint) / 2)) return false;
    this.devices.set(owner, { ...point, kind, age: 0, armed: kind === "artillery",
      rounds: kind === "artillery" ? FIELD_TOOLS.artillery.rounds : 1,
      operator: "", baseYaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), aimYaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)),
      aimPitch: ARTILLERY.initialPitch, moving: false, health: ARTILLERY.health });
    this.deployed.add(owner);
    return true;
  }

  controlledBy(actor: string): string | undefined {
    for (const [owner, device] of this.devices) if (device.operator === actor) return owner;
    return undefined;
  }
  operatedBy(actor: string): string | undefined {
    const owner = this.controlledBy(actor);
    return owner !== undefined && !this.devices.get(owner)?.moving ? owner : undefined;
  }

  mount(owner: string, actor: string): boolean {
    const device = this.devices.get(owner);
    if (!device || device.kind !== "artillery" || device.moving || device.operator || this.controlledBy(actor) || device.rounds <= 0) return false;
    device.operator = actor;
    return true;
  }

  release(actor: string): void {
    const owner = this.controlledBy(actor);
    const device = owner === undefined ? undefined : this.devices.get(owner);
    if (device) {
      device.operator = "";
      if (device.moving) {
        Object.assign(device, device.carriedFrom);
        device.carriedFrom = undefined;
        device.moving = false; device.armed = false;
      }
    }
  }

  aim(owner: string, actor: string, aim: ArtilleryAim): boolean {
    const device = this.devices.get(owner);
    if (!device || device.operator !== actor || device.strike || device.moving || !validArtilleryAim(aim)) return false;
    device.aimYaw = aim.yaw; device.aimPitch = aim.pitch;
    return true;
  }

  move(owner: string, actor: string): boolean {
    const device = this.devices.get(owner);
    if (!device || device.kind !== "artillery" || device.moving || (device.operator && device.operator !== actor) ||
      (this.controlledBy(actor) !== undefined && this.controlledBy(actor) !== owner)) return false;
    device.carriedFrom = { x: device.x, y: device.y, z: device.z, baseYaw: device.baseYaw };
    device.operator = actor; device.strike = undefined; device.moving = true; device.armed = false;
    return true;
  }

  moveHeld(actor: string, feet: Point, yaw: number): void {
    const owner = this.controlledBy(actor);
    const device = owner === undefined ? undefined : this.devices.get(owner);
    if (!device?.moving) return;
    device.x = feet.x + Math.sin(yaw) * ARTILLERY.carry.distance;
    device.y = feet.y + ARTILLERY.carry.lift;
    device.z = feet.z - Math.cos(yaw) * ARTILLERY.carry.distance;
    device.baseYaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    device.aimYaw = device.baseYaw;
  }

  reposition(owner: string, actor: string, point: Point, yaw = 0): boolean {
    const device = this.devices.get(owner);
    if (!device || device.operator !== actor || !device.moving ||
      [...this.devices].some(([id, other]) => id !== owner &&
        Math.hypot(other.x - point.x, other.y - point.y, other.z - point.z) <
        (FIELD_TOOLS[other.kind].footprint + FIELD_TOOLS.artillery.footprint) / 2)) return false;
    const facing = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    Object.assign(device, point, { moving: false, armed: true, baseYaw: facing, aimYaw: facing, aimPitch: ARTILLERY.initialPitch });
    device.carriedFrom = undefined;
    return true;
  }

  designate(owner: string, point: Point, actor?: string): boolean {
    const device = this.devices.get(owner);
    if (!device || device.kind !== "artillery" || !device.armed || device.moving || device.strike ||
      device.rounds <= 0 || (actor !== undefined && device.operator !== actor)) return false;
    device.armed = false;
    device.strike = { point: { ...point }, remaining: FIELD_TOOLS.artillery.warningSeconds };
    device.operator = "";
    return true;
  }

  step(delta: number, hostileInReach: (owner: string, device: FieldToolSnapshot) => boolean,
    blast: (owner: string, point: Point) => void,
    launch: (shell: ArtilleryLaunch) => boolean = () => false,
    depleted: (point: Point) => void = () => {}): void {
    if (!Number.isFinite(delta) || delta < 0) throw new RangeError("Invalid field-tool timestep");
    for (const [owner, device] of this.devices) {
      device.age += delta;
      if (device.age >= FIELD_TOOLS[device.kind].lifetime) {
        this.destroy(owner);
        continue;
      }
      if (device.kind === "mine") {
        device.armed = device.age >= FIELD_TOOLS.mine.armSeconds;
        if (device.armed && hostileInReach(owner, device)) {
          this.devices.delete(owner);
          blast(owner, device);
        }
      } else if (device.strike) {
        device.strike.remaining -= delta;
        if (device.strike.remaining <= 0 && delta > 0) {
          if (launch(artilleryLaunch(owner, device, { yaw: device.aimYaw, pitch: device.aimPitch }))) {
            device.rounds--;
            device.strike.remaining = FIELD_TOOLS.artillery.cooldown;
            if (device.rounds === 0) { this.destroy(owner); depleted(device); }
          }
        }
      } else {
        device.armed = !device.moving;
      }
    }
  }
}

