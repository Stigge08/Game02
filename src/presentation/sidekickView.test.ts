import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import assetUrl from "../../art/equipment/sidekick/sidekick.glb?url&inline";
import { WEAPON_CATALOGUE } from "../../shared/weapons";
import { SidekickView } from "./sidekickView";

const ready = {
  visible: true, aiming: false, ammo: 6, reloadTimer: 0, reloadDuration: WEAPON_CATALOGUE[1].reloadTime, flash: false,
};

async function setup() {
  const file = await fetch(assetUrl);
  const asset = await new GLTFLoader().parseAsync(await file.arrayBuffer(), "");
  const view = new SidekickView(asset, new THREE.Texture());
  const camera = new THREE.PerspectiveCamera(76, 16 / 9, 0.1, 90);
  camera.position.set(1, 2, 3);
  camera.rotation.set(-0.15, 0.65, 0);
  camera.add(view.root);
  camera.updateMatrixWorld();
  const find = (name: string, root: THREE.Object3D = view.root) => {
    const node = root.getObjectByName(name);
    if (!node) throw new Error(`Missing Sidekick node: ${name}`);
    return node;
  };
  const point = (object: THREE.Object3D) => object.getWorldPosition(new THREE.Vector3());
  const supportHand = find("hand", find("support_arm"));
  const expectPalmUnderMagazine = () => {
    const baseplate = find("Magazine_baseplate");
    const palm = baseplate.worldToLocal(point(find("palm", supportHand)));
    expect(Math.abs(palm.x)).toBeLessThan(0.015);
    expect(Math.abs(palm.z)).toBeLessThan(0.02);
    expect(palm.y).toBeLessThan(-0.028);
    expect(palm.y).toBeGreaterThan(-0.037);
  };
  return { view, camera, find, point, supportHand, expectPalmUnderMagazine };
}

describe("Sidekick presentation", () => {
  it("aligns the iron sight and mounts the world model without replacing the existing off-hand pose", async () => {
    const { view, camera, find, point, expectPalmUnderMagazine } = await setup();
    const sight = find("socket_aim");
    const primaryHand = find("hand", find("primary_arm"));
    view.update(0, ready);
    const idleReach = camera.worldToLocal(point(primaryHand)).z;
    expect(Math.abs(point(sight).project(camera).x)).toBeGreaterThan(0.1);
    expect(camera.worldToLocal(point(sight)).z).toBeLessThan(-0.64);
    expect(find("palm", find("primary_arm")).getWorldScale(new THREE.Vector3()).x).toBeGreaterThan(0.026);
    expectPalmUnderMagazine();
    view.update(0.1, { ...ready, aiming: true });
    const aimed = point(sight).project(camera);
    expect(aimed.x).toBeCloseTo(0, 5);
    expect(aimed.y).toBeCloseTo(0, 5);
    expect(camera.worldToLocal(point(primaryHand)).z - idleReach).toBeGreaterThan(0.07);
    const bore = camera.worldToLocal(point(view.muzzle)).sub(camera.worldToLocal(point(sight)));
    expect(THREE.MathUtils.radToDeg(Math.atan2(-bore.x, -bore.z))).toBeCloseTo(3, 1);
    expectPalmUnderMagazine();
    const template = view.heldWeaponTemplate;
    expect(point(find("socket_primary_hand", template)).length()).toBeLessThan(0.0001);
    expect(template.getObjectByName("weapon_support_grip")).toBeUndefined();
    expect(template.getObjectByName("support_arm")).toBeUndefined();
  });

  it("uses the same reload timer for both reloads but only moves the hand to the slide when empty", async () => {
    const { view, camera, find, point, supportHand, expectPalmUnderMagazine } = await setup();
    const slide = find("slide");
    const magazine = find("magazine");
    const magazineGrip = find("socket_magazine_hand");
    const slideGrip = find("socket_slide_hand");
    const baseplate = find("Magazine_baseplate");
    const sight = find("socket_aim");
    const cameraPoint = (object: THREE.Object3D) => camera.worldToLocal(point(object));
    const reload = (ammo: number, progress: number) => view.update(0, {
      ...ready, ammo, reloadTimer: ready.reloadDuration * (1 - progress),
    });

    view.update(0, ready);
    const idleSight = cameraPoint(sight);
    for (const [ammo, progress] of [[6, 0.45], [0, 0.35]]) {
      reload(ammo, progress);
      const raisedSight = cameraPoint(sight);
      expect(raisedSight.y - idleSight.y).toBeGreaterThan(0.17);
      expect(raisedSight.y - idleSight.y).toBeLessThan(0.21);
      expect(Math.abs(raisedSight.x)).toBeLessThan(0.10);
      const magazineOnScreen = point(baseplate).project(camera);
      expect(Math.abs(magazineOnScreen.y)).toBeLessThan(0.98);
      const bore = cameraPoint(view.muzzle).sub(raisedSight);
      expect(THREE.MathUtils.radToDeg(Math.atan2(-bore.x, -bore.z))).toBeGreaterThan(20);
    }

    reload(6, 0.45);
    expect(magazine.position.y).toBeLessThan(-0.1);
    expect(point(supportHand).distanceTo(point(magazineGrip))).toBeLessThan(0.0001);
    reload(6, 0.82);
    expect(slide.position.z).toBeCloseTo(0);
    expect(point(supportHand).distanceTo(point(slideGrip))).toBeGreaterThan(0.08);

    reload(0, 0.45);
    expect(point(supportHand).distanceTo(point(magazineGrip))).toBeLessThan(0.0001);
    reload(0, 0.82);
    expect(magazine.position.y).toBeCloseTo(0);
    expect(slide.position.z).toBeGreaterThan(0.04);
    expect(point(supportHand).distanceTo(point(slideGrip))).toBeLessThan(0.0001);
    reload(0, 0.94);
    expect(slide.position.z).toBeCloseTo(0, 3);
    view.update(0, ready);
    expect(cameraPoint(sight).distanceTo(idleSight)).toBeLessThan(0.0001);
    expectPalmUnderMagazine();
  });

  it("keeps the slide open after the last shot and clears a hidden or interrupted reload", async () => {
    const { view, find, expectPalmUnderMagazine } = await setup();
    const slide = find("slide");
    const empty = { ...ready, ammo: 0 };
    view.playImpulse("fire_last");
    view.update(0.2, empty);
    view.update(0, empty);
    view.update(0, empty);
    expect(slide.position.z).toBeGreaterThan(0.035);
    view.update(0, { ...empty, reloadTimer: 0.05 });
    expect(slide.position.z).toBeLessThan(0.01);
    view.update(0, { ...empty, visible: false });
    expect(view.root.visible).toBe(false);
    view.update(0, empty);
    expect(slide.position.z).toBeGreaterThan(0.035);
    expectPalmUnderMagazine();
    view.update(0, ready);
    expect(slide.position.z).toBeCloseTo(0);
  });
});
