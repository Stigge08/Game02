import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { muzzleTracerStart, PlayerView } from "./playerView.js";
import { PLAYER_VIEW_TUNING as T } from "./playerViewTuning.js";
import { findPickupTarget } from "../game/pickupTarget.js";
import { SupplyPackVisuals } from "../adapters/rendering/three/supplyPackVisuals.js";
import { EYE_HEIGHT } from "../../shared/protocol.js";
import { BINOCULARS } from "../../shared/binoculars.js";
import { RepairToolView } from "./repairToolView.js";
import { LifecycleCamera } from "./lifecycleCamera.js";
import { SpotMarkers } from "./spotMarkers.js";

function box(x: number, y: number, z: number, width = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 3, 0.3), new THREE.MeshBasicMaterial());
  mesh.position.set(x, y, z);
  return mesh;
}

describe("player camera perspectives", () => {
  it("draws a first-person tracer across the screen rather than down a single projected point", () => {
    const camera = new THREE.PerspectiveCamera(T.normalFov, 16 / 9, 0.05, 100);
    camera.updateMatrixWorld();
    const origin = new THREE.Vector3();
    const end = new THREE.Vector3(0, 0, -20);
    const muzzle = new THREE.Vector3(0.42, -0.24, -1.4);
    const start = muzzleTracerStart(origin, end, muzzle).project(camera);
    const screenEnd = end.clone().project(camera);
    expect(Math.abs(start.x - screenEnd.x)).toBeGreaterThan(0.1);
    expect(Math.abs(start.y - screenEnd.y)).toBeGreaterThan(0.1);
    expect(Math.abs(start.x)).toBeLessThan(1);
    expect(Math.abs(start.y)).toBeLessThan(1);
  });

  it("keeps a tracer muzzle on the near side of a point-blank impact", () => {
    const origin = new THREE.Vector3();
    const end = new THREE.Vector3(0, 0, -0.2);
    const start = muzzleTracerStart(origin, end, new THREE.Vector3(0.42, -0.24, -1.4));
    expect(start.z).toBeGreaterThan(end.z);
    expect(start.z).toBeLessThan(origin.z);
    expect(start.x).toBeGreaterThan(0);
  });
  it("orbits the attacker without restarting on duplicate events and returns to the player on command", () => {
    const camera = new THREE.PerspectiveCamera(T.normalFov);
    const view = new LifecycleCamera(camera);
    const victim = new THREE.Vector3();
    const attacker = new THREE.Vector3(10, 0, 0);
    const lookup = (id: string) => id === "attacker" ? attacker : undefined;
    view.begin(0, "attacker");
    view.update(0.2, victim, lookup, []);
    expect(camera.position.x).toBeGreaterThan(3);
    expect(camera.position.x).toBeLessThan(8);
    view.begin(0, "attacker");
    view.update(0.2, victim, lookup, []);
    expect(camera.position.distanceTo(attacker)).toBeLessThan(5);
    const before = camera.position.clone();
    view.update(0.2, victim, lookup, []);
    expect(camera.position.distanceTo(before)).toBeGreaterThan(0.05);
    view.turn(10, 0, 0.01);
    view.update(0.2, victim, lookup, []);
    const manual = camera.position.clone();
    view.update(0.2, victim, lookup, []);
    expect(camera.position.distanceTo(manual)).toBeLessThan(1e-8);
    view.returnToPlayer();
    view.update(0.4, victim, lookup, []);
    expect(camera.position.distanceTo(victim)).toBeLessThan(5);
    view.end();
    view.update(1, attacker, lookup, []);
    expect(camera.position.distanceTo(victim)).toBeLessThan(5);
  });

  it("keeps last-known positions independent and expires spots on their remaining durations", () => {
    const scene = new THREE.Scene();
    const markers = new SpotMarkers(scene);
    markers.receive({ targetId: "a", position: { x: 1, y: 0, z: 2 }, remainingMs: 200 }, 1000);
    markers.receive({ targetId: "b", position: { x: 2, y: 0, z: 2 }, remainingMs: 400 }, 1000);
    markers.receive({ targetId: "a", position: { x: 3, y: 0, z: 2 }, remainingMs: 300 }, 1150);
    expect(scene.children.map((mesh) => mesh.position.x)).toEqual([3, 2]);
    markers.update(1400);
    expect(scene.children.map((mesh) => mesh.position.x)).toEqual([3]);
    markers.update(1450);
    expect(scene.children).toHaveLength(0);
  });

  it("renders between physics positions and updates look direction without another simulation step", () => {
    const camera = new THREE.PerspectiveCamera(T.normalFov);
    const view = new PlayerView(camera);
    const feet = new THREE.Vector3();
    view.capturePosition(feet);
    feet.x = 0.1;
    view.update(feet, 0, 0, EYE_HEIGHT, false, 1 / 120, [], 0, undefined, 0.25);
    expect(camera.position.x).toBeCloseTo(0.025);
    view.update(feet, 0.4, 0.2, EYE_HEIGHT, false, 1 / 120, [], 0, undefined, 0.75);
    expect(camera.position.x).toBeCloseTo(0.075);
    expect(camera.rotation.y).toBeCloseTo(-0.4);
    expect(camera.rotation.x).toBeCloseTo(0.2);
    expect(feet.x).toBe(0.1);
    feet.set(10, 0, 15);
    view.capturePosition(feet);
    view.update(feet, 0, 0, EYE_HEIGHT, false, 1 / 120, [], 0, undefined, 0);
    expect(camera.position.toArray()).toEqual([10, EYE_HEIGHT, 15]);
  });

  it("animates the repair tool only during visible repair and resets between uses", () => {
    const camera = new THREE.PerspectiveCamera(T.normalFov);
    const tool = new RepairToolView(camera);
    const model = camera.getObjectByName("engineer-repair-tool")!;
    tool.update(0.1, true);
    expect(model.visible).toBe(false);
    tool.active = true;
    tool.working = true;
    tool.update(0.1, true);
    const initialPose = model.position.clone();
    expect(model.visible).toBe(true);
    tool.update(0.04, true);
    expect(model.position.distanceTo(initialPose)).toBeGreaterThan(0.001);
    tool.update(0.1, false);
    expect(model.visible).toBe(false);
    tool.update(0.1, true);
    expect(model.position.distanceTo(initialPose)).toBeLessThan(1e-8);
    tool.active = false;
    tool.update(0.1, true);
    expect(model.visible).toBe(false);
  });

  it("uses eye-origin binocular zoom even from shoulder view, then restores the shoulder view", () => {
    const camera = new THREE.PerspectiveCamera(T.normalFov);
    const view = new PlayerView(camera);
    view.setMode("third-person");
    const feet = new THREE.Vector3(2, 0, 4);
    view.update(feet, 0, 0, EYE_HEIGHT, false, 1, [], 0, BINOCULARS.fieldOfView);
    expect(camera.position.toArray()).toEqual([2, EYE_HEIGHT, 4]);
    expect(camera.fov).toBe(BINOCULARS.fieldOfView);
    expect(view.bodyVisible).toBe(false);
    view.update(feet, 0, 0, EYE_HEIGHT, false, 1, []);
    expect(camera.position.z).toBeGreaterThan(feet.z);
    expect(camera.fov).toBe(T.normalFov);
  });

  it.each(["medical", "ammo"] as const)("keeps %s pack pickup anchored to the player eye in third person", (kind) => {
    const camera = new THREE.PerspectiveCamera(T.normalFov);
    const view = new PlayerView(camera);
    view.setMode("third-person");
    view.update(new THREE.Vector3(), 0, -0.9, EYE_HEIGHT, false, 1 / 60, []);
    const ray = new THREE.Ray(camera.position, camera.getWorldDirection(new THREE.Vector3()));
    const point = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.15), new THREE.Vector3())!;
    const scene = new THREE.Scene(), blockers: THREE.Object3D[] = [];
    const packs = new SupplyPackVisuals(scene, blockers, kind, () => "player", () => {});
    packs.update({
      id: "pack", ownerId: "owner", holder: "", x: point.x, y: point.y, z: point.z,
      qx: 0, qy: 0, qz: 0, qw: 1, remaining: 1, capacity: 1, supplyFraction: 1,
    });
    try {
      expect(packs.pick(camera)).toBeUndefined();
      expect(packs.pick(view.interactionCamera(view.eye, blockers))?.id).toBe("pack");
    } finally {
      packs.clear();
    }
  });

  it("preserves first-person eye, bob and aim and switches back without a camera offset", () => {
    const camera = new THREE.PerspectiveCamera(T.normalFov);
    const view = new PlayerView(camera);
    const feet = new THREE.Vector3(2, 0, 4);
    view.update(feet, 0.4, 0.2, 1.72, false, 1 / 60, [], 0.01);
    expect(camera.position.toArray()).toEqual([2, 1.73, 4]);
    expect(view.aimDirection(view.eye, []).distanceTo(camera.getWorldDirection(new THREE.Vector3()))).toBeLessThan(1e-6);
    view.setMode("third-person");
    view.update(feet, 0.4, 0.2, 1.72, false, 1 / 60, []);
    expect(view.bodyVisible).toBe(true);
    view.setMode("first-person");
    view.update(feet, 0.4, 0.2, 1.72, false, 0, []);
    expect(camera.position.toArray()).toEqual([2, 1.72, 4]);
    expect(view.bodyVisible).toBe(false);
  });

  it("shortens the boom before world cover, ignores hidden geometry and restores smoothly", () => {
    const camera = new THREE.PerspectiveCamera(T.normalFov);
    const view = new PlayerView(camera);
    view.setMode("third-person");
    const feet = new THREE.Vector3();
    const wall = box(0, 1.5, 1.5, 10);
    view.update(feet, 0, 0, 1.72, false, 1 / 60, [wall]);
    expect(camera.position.z).toBeLessThan(1.35);
    const shortened = camera.position.distanceTo(view.eye);
    const hidden = new THREE.Group();
    hidden.visible = false;
    hidden.add(wall);
    view.update(feet, 0, 0, 1.72, false, 1 / 60, [wall]);
    expect(camera.position.distanceTo(view.eye)).toBeGreaterThan(shortened);
    expect(camera.position.z).toBeLessThan(T.distance);
    for (let i = 0; i < 120; i++) view.update(feet, 0, 0, 1.72, false, 1 / 60, []);
    expect(camera.position.z).toBeCloseTo(T.distance, 3);
    view.update(feet, 0, 0, 1.72, false, 1 / 60, [box(0, 1.5, 0.4, 10)]);
    expect(view.bodyVisible).toBe(false);
  });

  it("converges eye-origin shots onto the third-person reticle without granting camera pickup reach", () => {
    const camera = new THREE.PerspectiveCamera(T.normalFov);
    const view = new PlayerView(camera);
    view.setMode("third-person");
    view.update(new THREE.Vector3(), 0, 0, 1.72, false, 1 / 60, []);
    const target = box(T.shoulder, 1.8, -8);
    const aim = view.aimDirection(view.eye, [target]);
    const ray = new THREE.Raycaster(view.eye, aim);
    const hit = ray.intersectObject(target)[0];
    expect(hit.point.x).toBeCloseTo(camera.position.x);
    expect(hit.point.y).toBeCloseTo(camera.position.y);
    expect(findPickupTarget(view.interactionCamera(view.eye, [target]), [target], [target], 2.8)).toBeUndefined();
    const cover = box(0, 1.5, -1, 0.25);
    expect(findPickupTarget(view.interactionCamera(view.eye, [target]), [cover, target], [target], 12)).toBeUndefined();
  });

  it("keeps the chase camera above the floor when looking upward", () => {
    const camera = new THREE.PerspectiveCamera(T.normalFov);
    const view = new PlayerView(camera);
    view.setMode("third-person");
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), new THREE.MeshBasicMaterial());
    floor.rotation.x = -Math.PI / 2;
    view.update(new THREE.Vector3(), 0, 1.4, 1.72, false, 1 / 60, [floor]);
    expect(camera.position.y).toBeGreaterThan(0);
  });
});
