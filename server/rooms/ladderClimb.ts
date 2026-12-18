import { ladderDepth, nearMapLadder, type MapLadder } from "../../shared/mapLadders.js";
import type { HqLadderIntent } from "../../shared/protocol.js";
import type { Vec3 } from "./hitscan.js";

const CLIMB_SPEED = 2.15;
const ALIGN_SPEED = 3.4;
const FLOOR_GAP = 0.025;
const ARRIVAL = 0.015;

export type LadderClimb = { ladder: MapLadder; hasLanding: boolean; phase: "align" | "climb" | "exit" };

function hasLadderLanding(ladder: MapLadder, isIntact: (index: number) => boolean): boolean {
  return ladder.landingSupports === undefined ||
    (ladder.landingSupports.length > 0 && ladder.landingSupports.every(isIntact));
}

export function ladderClimbSupported(climb: LadderClimb, isIntact: (index: number) => boolean): boolean {
  return climb.ladder.supports.every(isIntact) && (!climb.hasLanding || hasLadderLanding(climb.ladder, isIntact));
}

export function startLadderClimb(ladders: readonly MapLadder[], feet: Vec3, yaw: number, intent: HqLadderIntent | undefined,
  isIntact: (index: number) => boolean): LadderClimb | undefined {
  if (intent !== "up" && intent !== "down") return;
  const ladder = ladders.find((candidate) => {
    const facing = Math.sin(yaw) * candidate.outward.x - Math.cos(yaw) * candidate.outward.z;
    if (facing > -0.65 || !nearMapLadder(candidate, feet) || !candidate.supports.every(isIntact)) return false;
    const depth = ladderDepth(candidate, feet);
    return intent === "up"
      ? feet.y >= candidate.mount.y - 0.12 && feet.y <= candidate.mount.y + 0.18 && depth >= -0.08
      : hasLadderLanding(candidate, isIntact) &&
        Math.abs(feet.y - candidate.exit.y) < 0.12 && depth <= candidate.edgeDistance + 0.12;
  });
  if (ladder) return { ladder, phase: "align", hasLanding: hasLadderLanding(ladder, isIntact) };
}

export function moveOnLadder(state: LadderClimb, feet: Vec3, intent: HqLadderIntent,
  seconds: number, move: (delta: Vec3) => Vec3 | undefined): { feet: Vec3; mounted: boolean } {
  const { ladder } = state;
  const floor = ladder.mount.y + FLOOR_GAP;
  const height = ladder.exit.y + FLOOR_GAP;
  if (state.hasLanding && state.phase === "climb" && intent === "up" && feet.y >= height - ARRIVAL) state.phase = "exit";
  const delta = Math.min(Math.max(seconds, 0), 0.1);
  const limit = ALIGN_SPEED * delta;
  const clampStep = (value: number) => Math.max(-limit, Math.min(limit, value));
  const target = state.phase === "exit" ? ladder.exit : ladder.mount;
  const climbDelta = (intent === "up" ? 1 : intent === "down" ? -1 : 0) * CLIMB_SPEED * delta;
  const toY = state.phase === "climb"
    ? Math.max(floor, Math.min(height, feet.y + climbDelta))
    : feet.y >= ladder.exit.y - 0.12 ? height : Math.max(feet.y, floor);
  const next = move({
    x: clampStep(target.x - feet.x),
    y: clampStep(toY - feet.y),
    z: clampStep(target.z - feet.z),
  });
  if (!next) return { feet, mounted: false };
  const aligned = Math.abs(next.x - target.x) <= ARRIVAL && Math.abs(next.z - target.z) <= ARRIVAL;
  if (state.phase === "align" && aligned) state.phase = "climb";
  const mounted = !(state.phase === "exit" && aligned) && !(intent === "down" && next.y < floor + ARRIVAL);
  return { feet: next, mounted };
}
