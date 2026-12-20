// @vitest-environment node
import { readFile } from "node:fs/promises";
import { AnimationClip, AnimationMixer, Vector3 } from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { beforeAll, expect, it } from "vitest";
import { FieldSoldierPreview, soldierLoops, soldierTransitions } from "./fieldSoldierPreview.js";

let asset: GLTF;
beforeAll(async () => {
  const bytes = await readFile(new URL("../../art/characters/field-soldier/field-soldier-motion.glb", import.meta.url));
  asset = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, "");
});

function clip(name: string) {
  return AnimationClip.findByName(asset.animations, name);
}

function checkJoin(from: string, to: string) {
  const start = new Map(clip(to).tracks.map(track => [track.name, track.values]));
  let error = 0;
  for (const track of clip(from).tracks) {
    const next = start.get(track.name)!;
    track.values.slice(-track.getValueSize()).forEach((value, i) => {
      error = Math.max(error, Math.abs(value - next[i]));
    });
  }
  expect(error, from + " → " + to).toBeLessThan(.0001);
}

it("exports every inspector action and closes each loop on the same pose", () => {
  expect(asset.animations.map(c => c.name).sort()).toEqual([...soldierLoops, ...soldierTransitions].sort());
  for (const name of soldierLoops) checkJoin(name, name);
  for (const sequence of [
    ["Idle", "Raise", "Aim", "Fire", "Aim", "Reload", "Aim", "Melee", "Aim", "SwitchWeapon"],
    ["ClimbUp", "ClimbDown", "ClimbUp"],
    ["Idle", "Jump", "Fall", "Land", "Idle"],
    ["Idle", "Lower", "Crouch", "Rise", "Idle"],
    ["Walk", "WalkToLeft", "StrafeLeft"],
    ["Walk", "WalkToRight", "StrafeRight"],
  ]) {
    sequence.slice(1).forEach((name, i) => checkJoin(sequence[i], name));
  }
});

it("recoils, reaches for ammunition, draws a sidearm and strikes from aim", () => {
  const mixer = new AnimationMixer(asset.scene);
  function wrist(name: string, frame: number, side = "right") {
    mixer.stopAllAction();
    mixer.clipAction(clip(name)).play();
    mixer.setTime(frame / 30);
    return asset.scene.getObjectByName("hand-" + side)!.getWorldPosition(new Vector3());
  }
  const aim = wrist("Aim", 0);
  expect(wrist("Fire", 2).z).toBeGreaterThan(aim.z + .03);
  expect(wrist("Reload", 30, "left").y).toBeLessThan(1.16);
  expect(wrist("SwitchWeapon", 16).y).toBeLessThan(.95);
  expect(wrist("Melee", 12).z).toBeLessThan(aim.z - .2);
  mixer.stopAllAction();
});

it("keeps the supporting hand and opposite boot on their rungs during travel", () => {
  const mixer = new AnimationMixer(asset.scene);
  for (const [name, direction] of [["ClimbUp", 1], ["ClimbDown", -1]] as const) {
    const action = mixer.clipAction(clip(name)).play();
    for (const limb of ["hand-left", "foot-right"]) {
      const positions = [.08, .28, .48].map(phase => {
        mixer.setTime((direction === 1 ? phase : 1 - phase) * action.getClip().duration);
        const point = asset.scene.getObjectByName(limb)!.getWorldPosition(new Vector3());
        point.y += .56 * phase;
        return point;
      });
      for (const point of positions) expect(point.distanceTo(positions[0])).toBeLessThan(.003);
    }
    mixer.stopAllAction();
  }
});

it("keeps planted toes on the floor, holds transitions, restarts and loops", () => {
  const preview = new FieldSoldierPreview(asset.scene, asset.animations);
  try {
    for (const name of ["Idle", "Lower", "Crouch", "Rise", "Walk", "Sprint", "TurnLeft", "TurnRight"]) {
      preview.play(name);
      const stationary = ["Idle", "Lower", "Crouch", "Rise"].includes(name);
      for (let frame = 0; frame < Math.round(clip(name).duration * 30); frame++) {
        preview.update(1 / 30);
        for (const side of ["left", "right"]) {
          const toe = asset.scene.getObjectByName("toe-" + side)!.getWorldPosition(new Vector3());
          expect(toe.y, name).toBeGreaterThan(.036);
          if (stationary) expect(toe.y).toBeCloseTo(.037, 4);
        }
      }
    }
    expect(preview.update(2)).toBe(clip("TurnRight").duration);
    preview.restart();
    expect(preview.update(0)).toBe(0);
    preview.play("Walk");
    expect(preview.update(1.25)).toBeCloseTo(.25);
  } finally {
    preview.dispose();
  }
});
