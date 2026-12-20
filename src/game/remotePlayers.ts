import { soldierTeamColor } from "../presentation/soldierPalette";
import type { PoseMessage } from "../../shared/protocol";
import { PUNCH } from "../../shared/melee";
import type { RagdollSystem } from "./ragdoll";
import { PoseTrack } from "./poseTrack";

const COLORS = [0x4aa3df, 0xe0a030, 0x8f6fd6, 0x3fbf8f, 0xd6586f, 0xc9d34a, 0x56c7c7, 0xd98c5f];
type Avatar = { track: PoseTrack; alive: boolean; downed: boolean; lastPose?: PoseMessage; weapon?: number; team: number; bot: boolean; punchAt?: number };
type RigStart = { position: { x: number; y: number; z: number }; yaw: number; powered: true };

export function avatarColor(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}

/** Network pose smoothing and lifecycle bridge for the shared powered player rig. */
export class RemotePlayers {
  private readonly avatars = new Map<string, Avatar>();

  constructor(private readonly getRagdolls: () => RagdollSystem | undefined) {}

  get count(): number {
    return this.avatars.size;
  }

  has(id: string): boolean {
    return this.avatars.has(id);
  }

  livingPose(id: string, time: number): PoseMessage | undefined {
    const avatar = this.avatars.get(id);
    if (avatar?.alive && !avatar.downed) return avatar.track.sample(time);
  }

  add(id: string, pose: PoseMessage, time: number, team = 0, bot = false): void {
    if (this.avatars.has(id)) {
      this.setTeam(id, team);
      return;
    }
    const track = new PoseTrack();
    track.push(pose, time);
    this.avatars.set(id, { track, alive: true, downed: false, team, bot });
    this.ensureRig(id, pose);
  }

  pushPose(id: string, pose: PoseMessage, time: number): void {
    this.avatars.get(id)?.track.push(pose, time);
  }

  setTeam(id: string, team: number): void {
    const avatar = this.avatars.get(id);
    if (!avatar || avatar.team === team) return;
    avatar.team = team;
    this.getRagdolls()?.setBodyColor(id, soldierTeamColor(team, avatarColor(id)));
  }

  setAlive(id: string, alive: boolean): void {
    const avatar = this.avatars.get(id);
    if (!avatar) return;
    if (avatar.alive === alive) return;
    avatar.alive = alive;
    if (!alive) avatar.punchAt = undefined;
    const pose = avatar.track.sample(Number.POSITIVE_INFINITY);
    if (!alive) this.getRagdolls()?.kill(id);
    else if (pose) this.reviveRig(id, pose);
  }

  setDowned(id: string, downed: boolean): void {
    const avatar = this.avatars.get(id);
    if (avatar) {
      avatar.downed = downed;
      if (downed) avatar.punchAt = undefined;
    }
  }

  punch(id: string, time: number): void {
    const avatar = this.avatars.get(id);
    if (avatar?.alive && !avatar.downed) avatar.punchAt = time;
  }

  setWeapon(id: string, slot: 0 | 1 | 2): void {
    const avatar = this.avatars.get(id);
    if (!avatar?.alive) return;
    this.getRagdolls()?.setHeldWeapon(id, slot);
    avatar.weapon = slot;
  }

  /** Snaps a player to the server respawn pose and restores the powered shared rig. */
  snap(id: string, pose: PoseMessage, time: number): void {
    const avatar = this.avatars.get(id);
    if (!avatar) {
      this.add(id, pose, time);
      return;
    }
    avatar.track.clear();
    avatar.track.push(pose, time);
    avatar.lastPose = pose;
    avatar.alive = true;
    avatar.downed = false;
    avatar.punchAt = undefined;
    this.reviveRig(id, pose);
  }

  remove(id: string): void {
    this.avatars.delete(id);
    this.getRagdolls()?.remove(id);
  }

  /** Removes the timed death body while retaining the remote player's network pose track. */
  removeRagdoll(id: string): void {
    this.getRagdolls()?.remove(id);
  }

  ensureRig(id: string, pose = this.avatars.get(id)?.track.sample(Number.POSITIVE_INFINITY)): boolean {
    const ragdolls = this.getRagdolls();
    if (!ragdolls || !pose || !this.avatars.get(id)?.alive) return false;
    if (ragdolls.has(id)) return true;
    const start: RigStart = {
      position: { x: pose.x, y: pose.y, z: pose.z },
      yaw: pose.yaw,
      powered: true,
    };
    const team = this.avatars.get(id)?.team ?? 0;
    return ragdolls.spawn(id, "player", start, pose.equippedWeapon ?? 0,
      soldierTeamColor(team, avatarColor(id)));
  }

  update(time: number, delta = 1 / 60, freezeBots = false): void {
    if (delta <= 0 || !Number.isFinite(delta)) return;
    const elapsed = delta;
    for (const [id, avatar] of this.avatars) {
      const pose = avatar.track.sample(time);
      if (!pose || !avatar.alive) continue;
      if (this.ensureRig(id, pose)) {
        const paused = avatar.bot && freezeBots;
        this.getRagdolls()?.pauseMotion(id, paused);
        if (paused && avatar.lastPose && !avatar.downed) continue;
        const previous = avatar.lastPose;
        const velocity = previous
          ? {
              x: (pose.x - previous.x) / elapsed,
              y: (pose.y - previous.y) / elapsed,
              z: (pose.z - previous.z) / elapsed,
            }
          : { x: 0, y: 0, z: 0 };
        const verticalVelocity = pose.verticalVelocity ?? velocity.y;
        const grounded = pose.grounded ?? (pose.y <= 0.08 && verticalVelocity <= 0.75);
        const punchElapsed = avatar.punchAt === undefined ? undefined : Math.max(0, time - avatar.punchAt);
        const punching = punchElapsed !== undefined && punchElapsed < PUNCH.durationSeconds;
        if (!punching) avatar.punchAt = undefined;
        const weapon = punching ? -1 : pose.equippedWeapon ?? 0;
        if (avatar.weapon !== weapon) {
          this.getRagdolls()?.setHeldWeapon(id, weapon);
          avatar.weapon = weapon;
        }
        this.getRagdolls()?.setRootPose(id, { x: pose.x, y: pose.y, z: pose.z }, pose.yaw);
        this.getRagdolls()?.setMovement(id, {
          velocity: { ...velocity, y: verticalVelocity },
          yaw: pose.yaw,
          grounded,
          crouching: pose.crouching ?? false,
          pitch: pose.pitch,
          aiming: pose.aiming ?? false,
          armed: weapon !== -1,
          climbing: pose.climbing,
          playerControlled: !avatar.bot,
          reloadDuration: pose.reloadDuration,
          downed: avatar.downed,
          punchElapsed: punching ? punchElapsed : undefined,
        }, delta);
        avatar.lastPose = pose;
      }
    }
  }

  private reviveRig(id: string, pose: PoseMessage): void {
    const ragdolls = this.getRagdolls();
    if (!ragdolls) return;
    const avatar = this.avatars.get(id);
    if (avatar) avatar.lastPose = pose;
    if (!ragdolls.has(id)) this.ensureRig(id, pose);
    else ragdolls.revive(id, { x: pose.x, y: pose.y, z: pose.z }, pose.yaw);
  }
}
