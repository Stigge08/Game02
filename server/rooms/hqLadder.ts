import { BASE_HQ_LADDERS, nearHqLadder, type HqLadder } from "../../shared/baseHqLadders.js";
import type { HqLadderIntent } from "../../shared/protocol.js";
import type { Vec3 } from "./hitscan.js";

const CLIMB_SPEED = 2.15;
const ALIGN_SPEED = 3.4;
const FLOOR_GAP = 0.025;
const ARRIVAL = 0.015;

export type HqClimb = { ladder: HqLadder; phase: "align" | "climb" | "exit" };

export function startHqClimb(feet: Vec3, yaw: number, intent: HqLadderIntent | undefined,
  isIntact: (index: number) => boolean): HqClimb | undefined {
  if ((intent !== "up" && intent !== "down") || Math.sin(yaw) > -0.65) return;
  const ladder = BASE_HQ_LADDERS.find((candidate) => {
    if (!nearHqLadder(candidate, feet)) return false;
    return intent === "up"
      ? feet.y <= 0.18 && feet.x >= candidate.x - 0.08
      : Math.abs(feet.y - candidate.top) < 0.12 && feet.x <= candidate.deckEdge + 0.12;
  });
  if (ladder && ladder.supports.every(isIntact)) return { ladder, phase: "align" };
}

export function moveOnHqLadder(state: HqClimb, feet: Vec3, intent: HqLadderIntent,
  seconds: number, move: (delta: Vec3) => Vec3 | undefined): { feet: Vec3; mounted: boolean } {
  const { ladder } = state;
  const height = ladder.top + FLOOR_GAP;
  if (state.phase === "climb" && intent === "up" && feet.y >= height - ARRIVAL) state.phase = "exit";
  const delta = Math.min(Math.max(seconds, 0), 0.1);
  const limit = ALIGN_SPEED * delta;
  const clampStep = (value: number) => Math.max(-limit, Math.min(limit, value));
  const toX = state.phase === "exit" ? ladder.exitX : ladder.x;
  const climbDelta = (intent === "up" ? 1 : intent === "down" ? -1 : 0) * CLIMB_SPEED * delta;
  const toY = state.phase === "climb"
    ? Math.max(FLOOR_GAP, Math.min(height, feet.y + climbDelta))
    : feet.y >= ladder.top - 0.12 ? height : Math.max(feet.y, FLOOR_GAP);
  const next = move({
    x: clampStep(toX - feet.x),
    y: clampStep(toY - feet.y),
    z: clampStep(ladder.z - feet.z),
  });
  if (!next) return { feet, mounted: false };
  const aligned = Math.abs(next.x - toX) <= ARRIVAL && Math.abs(next.z - ladder.z) <= ARRIVAL;
  if (state.phase === "align" && aligned) state.phase = "climb";
  const mounted = !(state.phase === "exit" && aligned) && !(intent === "down" && next.y < FLOOR_GAP + ARRIVAL);
  return { feet: next, mounted };
}
