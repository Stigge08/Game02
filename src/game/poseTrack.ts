import { POSE_SEND_RATE, type PoseMessage } from "../../shared/protocol";

const MAX_SNAPSHOTS = 32;
// Clients only send changed poses, so a long gap means the player stood still
// and then moved: hold the old pose and blend only over the last send interval.
const MAX_BLEND_SECONDS = 1 / POSE_SEND_RATE;

type Snapshot = { time: number; pose: PoseMessage };

function lerpAngle(from: number, to: number, t: number): number {
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + delta * t;
}

/** Buffers timestamped poses and samples them slightly in the past so motion stays smooth. */
export class PoseTrack {
  private readonly snapshots: Snapshot[] = [];

  constructor(private readonly delaySeconds = 0.1) {}

  get size(): number {
    return this.snapshots.length;
  }

  clear(): void {
    this.snapshots.length = 0;
  }

  push(pose: PoseMessage, time: number): void {
    const last = this.snapshots.at(-1);
    if (last && time <= last.time) return;
    this.snapshots.push({ time, pose: { ...pose } });
    if (this.snapshots.length > MAX_SNAPSHOTS) this.snapshots.shift();
  }

  sample(time: number): PoseMessage | undefined {
    const first = this.snapshots[0];
    if (!first) return undefined;
    const renderTime = time - this.delaySeconds;
    if (renderTime <= first.time) return { ...first.pose };

    let index = 1;
    while (index < this.snapshots.length && this.snapshots[index].time < renderTime) {
      index += 1;
    }
    const after = this.snapshots[index];
    if (!after) return { ...this.snapshots[this.snapshots.length - 1].pose };
    const before = this.snapshots[index - 1];
    const blendStart = Math.max(before.time, after.time - MAX_BLEND_SECONDS);
    if (renderTime <= blendStart) return { ...before.pose };
    const t = (renderTime - blendStart) / (after.time - blendStart);
    return {
      x: before.pose.x + (after.pose.x - before.pose.x) * t,
      y: before.pose.y + (after.pose.y - before.pose.y) * t,
      z: before.pose.z + (after.pose.z - before.pose.z) * t,
      yaw: lerpAngle(before.pose.yaw, after.pose.yaw, t),
      pitch: before.pose.pitch + (after.pose.pitch - before.pose.pitch) * t,
      crouching: t < 0.5
        ? before.pose.crouching ?? false
        : after.pose.crouching ?? false,
      aiming: t < 0.5 ? before.pose.aiming ?? false : after.pose.aiming ?? false,
      ...((t < 0.5 ? before : after).pose.climbing ? { climbing: true } : {}),
      ...((t < 0.5 ? before : after).pose.reloadDuration ? { reloadDuration: (t < 0.5 ? before : after).pose.reloadDuration } : {}),
      equippedWeapon: t < 0.5 ? before.pose.equippedWeapon ?? 0 : after.pose.equippedWeapon ?? 0,
      ...(before.pose.grounded === undefined && after.pose.grounded === undefined
        ? {}
        : { grounded: t < 0.5 ? before.pose.grounded ?? false : after.pose.grounded ?? false }),
      ...(before.pose.verticalVelocity === undefined && after.pose.verticalVelocity === undefined
        ? {}
        : {
            verticalVelocity:
              (before.pose.verticalVelocity ?? 0) +
              ((after.pose.verticalVelocity ?? 0) - (before.pose.verticalVelocity ?? 0)) * t,
          }),
    };
  }
}
