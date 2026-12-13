import { describe, expect, it } from "vitest";
import { EYE_HEIGHT } from "../../shared/protocol.js";
import { SparringBrain, SPARRING_BRAIN_TUNING as tuning, type SparringBrainInput } from "./sparringBrain.js";

const feet = { x: 0, y: 0, z: 0, yaw: 0 };
const enemy = { x: 0, y: EYE_HEIGHT, z: -6 };
const visible = { id: "enemy", point: enemy };
const first = { x: 8, y: 0, z: 0 };
const second = { x: 0, y: 0, z: 8 };

function step(brain: SparringBrain, input: Partial<SparringBrainInput> = {}) {
  return brain.step({ delta: 0, self: feet, visible: undefined, goal: undefined, ...input });
}

describe("sparring brain", () => {
  it("waits for continuous visibility and turns toward a repeatable, imperfect aim point before firing", () => {
    const brain = new SparringBrain([]);
    const twin = new SparringBrain([]);
    const acquire = { visible, delta: tuning.reactionSeconds };
    const firstLook = step(brain, acquire);
    expect(firstLook).toMatchObject({ move: undefined, fire: false, state: "engage" });
    expect(firstLook.aim).not.toEqual(enemy);
    expect(firstLook).toEqual(step(twin, acquire));

    const wrongYaw = { ...acquire, self: { ...feet, yaw: Math.PI } };
    const turning = step(brain, wrongYaw);
    expect(turning.fire).toBe(false);
    expect(turning).toEqual(step(twin, wrongYaw));
    expect(turning.aim).not.toEqual(firstLook.aim);
    expect(step(brain, { visible }).fire).toBe(true);

    expect(step(brain).fire).toBe(false);
    expect(step(brain, acquire).fire).toBe(false);
    expect(step(brain, { visible, delta: tuning.reactionSeconds / 2 }).fire).toBe(false);
    expect(step(brain, { visible, delta: tuning.reactionSeconds / 2 }).fire).toBe(true);
  });

  it("paces follow-up shots and requires fresh acquisition when the visible target changes", () => {
    const offset = tuning.reactionStaggerSeconds;
    const brain = new SparringBrain([], offset);
    step(brain, { visible });
    expect(step(brain, { visible, delta: tuning.reactionSeconds }).fire).toBe(false);
    expect(step(brain, { visible, delta: offset }).fire).toBe(true);
    expect(step(brain, { visible, delta: tuning.shotIntervalSeconds / 2 }).fire).toBe(false);
    expect(step(brain, { visible, delta: tuning.shotIntervalSeconds / 2 }).fire).toBe(true);
    const next = { ...visible, id: "other-enemy" };
    expect(step(brain, { visible: next, delta: tuning.shotIntervalSeconds }).fire).toBe(false);
    expect(step(brain, { visible: next, delta: tuning.reactionSeconds + offset }).fire).toBe(true);
  });

  it("investigates only the last received position, then resumes the provided goal", () => {
    const brain = new SparringBrain([first]);
    const position = { ...enemy };
    step(brain, { visible: { ...visible, point: position }, goal: second });
    position.x += 3;
    const halfMemory = tuning.memorySeconds / 2;
    expect(step(brain, { delta: halfMemory, goal: second })).toEqual({
      move: enemy, aim: enemy, fire: false, state: "investigate",
    });
    expect(step(brain, { delta: halfMemory, goal: second })).toEqual({
      move: second, aim: undefined, fire: false, state: "goal",
    });
    expect(step(brain, { self: { ...second, yaw: 0 }, goal: second })).toMatchObject({
      move: undefined, fire: false, state: "goal",
    });
    expect(step(brain).move).toEqual(first);
  });

  it("advances on arrival and ignores coincident waypoints without looping", () => {
    const brain = new SparringBrain([feet, feet, first, second]);
    expect(step(brain).move).toEqual(first);
    expect(step(brain, { self: { ...first, yaw: 0 } }).move).toEqual(second);
    expect(step(new SparringBrain([feet, feet]))).toMatchObject({ move: undefined, state: "idle" });
    expect(step(new SparringBrain([]))).toMatchObject({ move: undefined, state: "idle" });
  });

  it("keeps a waypoint while making progress, skips stalled waypoints, and pauses after a blocked circuit", () => {
    const brain = new SparringBrain([first, second]);
    expect(step(brain).move).toEqual(first);
    const progress = { ...feet, x: tuning.stuckProgress * 2 };
    expect(step(brain, { delta: tuning.stuckSeconds, self: progress }).move).toEqual(first);
    expect(step(brain, { delta: tuning.stuckSeconds, self: progress }).move).toEqual(second);
    expect(step(brain, { delta: tuning.stuckSeconds, self: progress })).toMatchObject({
      move: undefined, state: "patrol-blocked",
    });
    expect(step(brain, { delta: tuning.patrolRetrySeconds / 2, self: progress }).move).toBeUndefined();
    expect(step(brain, { delta: tuning.patrolRetrySeconds / 2, self: progress }).move).toEqual(first);
  });
});
