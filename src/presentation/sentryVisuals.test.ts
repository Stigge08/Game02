// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { SentryVisuals } from "./sentryVisuals.js";
import { SENTRY, type SentrySnapshot, type SentryVariant } from "../../shared/sentry.js";

const snapshot = (variant: SentryVariant): SentrySnapshot => ({
  id: "sentry", variant, ownerId: "owner", holder: "", x: 0, y: 0.5, z: 0,
  qx: 0, qy: 0, qz: 0, qw: 1, aimYaw: 0, aimPitch: 0,
  health: SENTRY.health, rounds: SENTRY.variants[variant].rounds, age: 0, state: "active",
});

describe("sentry presentation", () => {
  it("shows only the placement preview to the carrier and restores the placed model", () => {
    const scene = new THREE.Scene(), blockers: THREE.Object3D[] = [];
    const visuals = new SentryVisuals(scene, blockers);
    const held = { ...snapshot("standard"), holder: "carrier", state: "held" };
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 0.9, 3);
    camera.lookAt(0, 0.9, 0);
    camera.updateMatrixWorld(true);
    try {
      visuals.sync([held], "carrier");
      visuals.showPreview("standard", { x: 0, y: 0, z: 0 }, 0, true);
      scene.updateMatrixWorld(true);
      expect(scene.children.filter((child) => child.visible)).toHaveLength(1);
      expect(blockers[0].visible).toBe(false);
      expect(visuals.pick(camera, 3.5)).toBeUndefined();
      visuals.sync([held], "observer");
      expect(blockers[0].visible).toBe(true);
      visuals.hidePreview();
      visuals.sync([snapshot("standard")], "carrier");
      expect(scene.children).toHaveLength(1);
      expect(blockers[0].visible).toBe(true);
      expect(visuals.pick(camera, 3.5)).toBe("sentry");
    } finally { visuals.clear(); }
  });

  it("provides distinct silhouettes without leaking models or preview blockers", () => {
    const sizes: number[] = [];
    for (const variant of ["light", "standard", "heavy"] as const) {
      const scene = new THREE.Scene();
      const blockers: THREE.Object3D[] = [];
      const visuals = new SentryVisuals(scene, blockers);
      visuals.sync([snapshot(variant)]);
      scene.updateMatrixWorld(true);
      sizes.push(new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).z);
      visuals.showPreview(variant, { x: 2, y: 0, z: 0 }, 0, false);
      expect(blockers).toHaveLength(1);
      visuals.fire("sentry");
      visuals.step(1);
      visuals.clear();
      expect(scene.children).toHaveLength(0);
      expect(blockers).toHaveLength(0);
    }
    expect(sizes[0]).toBeLessThan(sizes[1]);
    expect(sizes[1]).toBeLessThan(sizes[2]);
  });

  it("does not select a sentry behind the supply crate or wall under the crosshair", () => {
    const scene = new THREE.Scene(), blockers: THREE.Object3D[] = [];
    const visuals = new SentryVisuals(scene, blockers);
    visuals.sync([snapshot("standard")]);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 0.9, 3);
    camera.lookAt(0, 0.9, 0);
    const cover = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.2), new THREE.MeshBasicMaterial());
    cover.position.set(0, 0.9, 2);
    blockers.push(cover);
    scene.updateMatrixWorld(true);
    cover.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    expect(visuals.pick(camera, 3.5)).toBeUndefined();
    blockers.splice(blockers.indexOf(cover), 1);
    expect(visuals.pick(camera, 3.5)).toBe("sentry");
    visuals.clear();
    cover.geometry.dispose();
    cover.material.dispose();
  });

  it("turns the head right and elevates the bore without rotating the chassis, then fires along the shot", () => {
    const scene = new THREE.Scene();
    const visuals = new SentryVisuals(scene);
    const baseYaw = Math.PI * 0.9, aimYaw = Math.PI / 3, aimPitch = Math.PI / 6;
    const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -baseYaw);
    const base = { ...snapshot("heavy"), qy: rotation.y, qw: rotation.w };
    visuals.sync([base]);
    const root = scene.children[0], bore = root.getObjectByName("sentry-elevation")!;
    const localForward = () => new THREE.Vector3(0, 0, -1).applyQuaternion(bore.quaternion)
      .applyQuaternion(bore.parent!.quaternion);
    visuals.sync([{ ...base, aimYaw, aimPitch }]);
    visuals.step(1 / 60);
    expect(localForward().x).toBeGreaterThan(0);
    expect(localForward().x).toBeLessThan(Math.sin(aimYaw) * Math.cos(aimPitch));
    expect(localForward().y).toBeGreaterThan(0);
    expect(localForward().y).toBeLessThan(Math.sin(aimPitch));
    const direction = new THREE.Vector3(Math.sin(baseYaw + aimYaw) * Math.cos(aimPitch), Math.sin(aimPitch),
      -Math.cos(baseYaw + aimYaw) * Math.cos(aimPitch));
    visuals.fire(base.id, direction);
    expect(localForward().applyQuaternion(root.quaternion).distanceTo(direction)).toBeLessThan(1e-8);
    expect(root.quaternion.angleTo(rotation)).toBeCloseTo(0);
    const pivot = bore.getWorldPosition(new THREE.Vector3());
    visuals.remove(base.id);
    const muzzle = visuals.takeRoundMuzzle(base.id);
    expect(muzzle?.distanceTo(pivot.clone().addScaledVector(direction, 0.83 - 0.11))).toBeLessThan(1e-8);
    expect(visuals.takeRoundMuzzle(base.id)).toBeUndefined();
    visuals.clear();
  });
});
