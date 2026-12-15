import type { Vec3 } from "./hitscan.js";

export const SPARRING_BRAIN_TUNING = {
  maxBots: 3,
  updateIntervalSeconds: 0.09,
  maxTickSeconds: 0.1,
  visionRange: 22,
  visionHalfAngleRadians: Math.PI / 3,
  followDistance: 1.8,
  walkSpeedScale: 0.58,
  walkTurnRadiansPerSecond: 8,
  reactionSeconds: 1,
  reactionStaggerSeconds: 0.32,
  shotIntervalSeconds: 0.9,
  memorySeconds: 2,
  aimBiasRadians: 0.012,
  aimWobbleRadians: 0.05,
  aimWobblePeriodSeconds: 1.4,
  fireYawToleranceRadians: 0.12,
  goalRadius: 0.7,
  waypointRadius: 0.45,
  stuckProgress: 0.15,
  stuckSeconds: 1.2,
  patrolRetrySeconds: 2,
} as const;

export type SparringBrainInput = {
  /** Seconds since the previous step. Self position is at the actor's feet. */
  delta: number;
  self: Vec3 & { yaw: number };
  /** Current enemy eye position, already filtered for team, sight and FOV. */
  visible: { id: string; point: Vec3 } | undefined;
  goal: Vec3 | undefined;
  advanceWhileEngaging?: boolean;
};

export type SparringBrainIntent = {
  /** World-space destination (steer in X/Z) and aim point, not direction vectors. */
  move: Vec3 | undefined;
  aim: Vec3 | undefined;
  /** Request only; the weapon and line of fire still require validation. */
  fire: boolean;
  state: "engage" | "investigate" | "goal" | "patrol" | "patrol-blocked" | "idle";
};

const tuning = SPARRING_BRAIN_TUNING;
const flatDistance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);
const moveToward = (self: Vec3, point: Vec3, radius: number) =>
  flatDistance(self, point) > radius ? { ...point } : undefined;

export class SparringBrain {
  private targetId?: string;
  private visibleFor = 0;
  private shotCooldown = 0;
  private lastSeen: { point: Vec3; remaining: number } | undefined;
  private waypointIndex = 0;
  private patrolProgress: { distance: number; seconds: number } | undefined;
  private stalledWaypoints = 0;
  private patrolRetry = 0;
  private goalProgress?: { point: Vec3; distance: number; seconds: number };

  constructor(private readonly waypoints: readonly Vec3[], private readonly reactionOffset = 0,
    private readonly waypointRadius: number = tuning.waypointRadius) {}

  step({ delta, self, visible, goal, advanceWhileEngaging = false }: SparringBrainInput): SparringBrainIntent {
    const elapsed = Number.isFinite(delta) ? Math.max(0, delta) : 0;
    this.shotCooldown = Math.max(0, this.shotCooldown - elapsed);
    if (visible) {
      // The first observation cannot count time before the target was seen.
      this.visibleFor = this.targetId === visible.id ? this.visibleFor + elapsed : 0;
      this.targetId = visible.id;
      const { point } = visible;
      this.lastSeen = { point: { ...point }, remaining: tuning.memorySeconds };
      if (!advanceWhileEngaging) this.patrolProgress = undefined;

      const distance = flatDistance(self, point);
      const bearing = distance > 0 ? Math.atan2(point.x - self.x, self.z - point.z) : self.yaw;
      const phase = (this.visibleFor % tuning.aimWobblePeriodSeconds) / tuning.aimWobblePeriodSeconds;
      const yaw = bearing + tuning.aimBiasRadians + tuning.aimWobbleRadians * Math.sin(2 * Math.PI * phase);
      const fire = this.shotCooldown <= 0 && this.visibleFor >= tuning.reactionSeconds + this.reactionOffset &&
        Math.cos(yaw - self.yaw) >= Math.cos(tuning.fireYawToleranceRadians);
      if (fire) this.shotCooldown = tuning.shotIntervalSeconds;
      return {
        move: !advanceWhileEngaging ? undefined : goal
          ? moveToward(self, goal, tuning.goalRadius) : this.patrol(self, elapsed).move,
        aim: { x: self.x + distance * Math.sin(yaw), y: point.y, z: self.z - distance * Math.cos(yaw) },
        fire,
        state: "engage",
      };
    }

    this.targetId = undefined;
    if (this.lastSeen) {
      this.lastSeen.remaining -= elapsed;
      if (this.lastSeen.remaining > 0) {
        const point = this.lastSeen.point;
        if (!advanceWhileEngaging) {
          this.patrolProgress = undefined;
          return { move: moveToward(self, point, tuning.goalRadius), aim: { ...point }, fire: false, state: "investigate" };
        }
      }
      this.lastSeen = undefined;
    }
    if (goal) {
      const move = moveToward(self, goal, tuning.goalRadius);
      if (!move) {
        this.goalProgress = undefined;
        return { move, aim: undefined, fire: false, state: "goal" };
      }
      const distance = flatDistance(self, move);
      if (!this.goalProgress || flatDistance(this.goalProgress.point, move) > tuning.goalRadius ||
        this.goalProgress.distance - distance >= tuning.stuckProgress) {
        this.goalProgress = { point: move, distance, seconds: 0 };
      } else {
        this.goalProgress.seconds += elapsed;
      }
      if (this.goalProgress.seconds >= tuning.stuckSeconds) {
        return { ...this.patrol(self, elapsed), aim: undefined, fire: false };
      }
      this.patrolProgress = undefined;
      return { move, aim: undefined, fire: false, state: "goal" };
    }
    this.goalProgress = undefined;
    const { move, state } = this.patrol(self, elapsed);
    return { move, aim: undefined, fire: false, state };
  }

  private patrol(self: Vec3, elapsed: number): Pick<SparringBrainIntent, "move" | "state"> {
    const count = this.waypoints.length;
    if (this.patrolRetry > 0) {
      this.patrolRetry = Math.max(0, this.patrolRetry - elapsed);
      if (this.patrolRetry > 0) return { move: undefined, state: "patrol-blocked" };
    }

    for (let checked = 0; checked < count; checked++) {
      const point = this.waypoints[this.waypointIndex];
      const distance = flatDistance(self, point);
      if (distance <= this.waypointRadius) {
        if (this.patrolProgress) this.stalledWaypoints = 0;
      } else {
        if (!this.patrolProgress || this.patrolProgress.distance - distance >= tuning.stuckProgress) {
          this.patrolProgress = { distance, seconds: 0 };
        } else {
          this.patrolProgress.seconds += elapsed;
        }
        if (this.patrolProgress.seconds < tuning.stuckSeconds) return { move: { ...point }, state: "patrol" };
        this.stalledWaypoints++;
      }

      this.waypointIndex = (this.waypointIndex + 1) % count;
      this.patrolProgress = undefined;
      // Pause after a full circuit of failed attempts rather than chase blocked points indefinitely.
      if (this.stalledWaypoints >= count) {
        this.stalledWaypoints = 0;
        this.patrolRetry = tuning.patrolRetrySeconds;
        return { move: undefined, state: "patrol-blocked" };
      }
    }
    return { move: undefined, state: "idle" };
  }
}
