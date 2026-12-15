import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { expect, it } from "vitest";
import { LAUNCHER_CATALOGUE, PRIMARY_WEAPONS } from "../../shared/weapons";
import { AuthoredWeaponView } from "./authoredWeaponView";
import { CarbineView } from "./carbineView";
import { createArcOptic, isOpticRifle, showRifleOptic } from "./rifleOptics";

const urls = import.meta.glob<string>("../../art/equipment/*/*.glb", {
  eager: true, import: "default", query: "?url&inline",
});
const frame = {
  visible: true, aiming: false, firing: false, ammo: 0, reloadTimer: 0, reloadDuration: 2,
  flash: false, grounded: true, crouching: false, yaw: 0, velocity: { x: 0, z: 0 },
};
async function loadAsset(id: string) {
  const response = await fetch(urls[`../../art/equipment/${id}/${id}.glb`]);
  return new GLTFLoader().parseAsync(await response.arrayBuffer(), "");
}

let arcOptic: Promise<THREE.Group> | undefined;

for (const { id } of [...PRIMARY_WEAPONS, ...LAUNCHER_CATALOGUE]) {
  if (id === "arc-carbine") continue;
  it(`fits and animates the authored ${id}`, async () => {
    const asset = await loadAsset(id);
    const gradient = new THREE.Texture();
    const template = isOpticRifle(id) || id === "rocket-launcher"
      ? await (arcOptic ??= loadAsset("arc-carbine").then((arc) => createArcOptic(new CarbineView(arc, gradient).heldWeaponTemplate)))
      : undefined;
    const view = new AuthoredWeaponView(asset, gradient, id, template);
    const held = view.heldWeaponTemplate;
    const primary = held.getObjectByName("socket_primary_hand")!.getWorldPosition(new THREE.Vector3());
    const support = held.getObjectByName("weapon_support_grip")!.position;
    expect(primary.length()).toBeLessThan(0.001);
    expect(support.distanceTo(primary)).toBeGreaterThan(0.1);
    view.update(1 / 60, frame);
    const muzzle = () => view.muzzle.getWorldPosition(new THREE.Vector3());
    const expectSupportPalmContact = () => {
      const palm = view.root.getObjectByName("support_glove")!.children[0];
      const foreEnd = asset.scene.getObjectByName("Ribbed_polymer_fore-end");
      if (!foreEnd) throw new Error("Missing launcher fore-end");
      view.root.updateMatrixWorld(true);
      const origin = palm.getWorldPosition(new THREE.Vector3());
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(palm.getWorldQuaternion(new THREE.Quaternion()));
      const contact = new THREE.Raycaster(origin, up).intersectObject(foreEnd, true)[0];
      expect(contact?.distance).toBeGreaterThan(0.025);
      expect(contact?.distance).toBeLessThan(0.033);
    };
    const expectBoltThumbContact = () => {
      const thumb = view.root.getObjectByName("support_thumb_tip");
      const foreEnd = asset.scene.getObjectByName("Fore-end");
      if (!thumb || !foreEnd) throw new Error("Missing Bolt-Action thumb or fore-end");
      view.root.updateMatrixWorld(true);
      const center = thumb.getWorldPosition(new THREE.Vector3());
      const towardRifle = new THREE.Vector3(1, 0, 0).applyQuaternion(foreEnd.getWorldQuaternion(new THREE.Quaternion()));
      const start = center.clone().addScaledVector(towardRifle, -0.05);
      const contact = new THREE.Raycaster(start, towardRifle).intersectObject(foreEnd, true)[0];
      expect(contact?.point.distanceTo(center)).toBeLessThan(0.014);
    };
    if (id === "grenade-launcher") expectSupportPalmContact();
    if (id === "bolt-action-rifle") expectBoltThumbContact();
    const hip = muzzle();
    const hipPosition = view.root.position.clone();
    const shoulder = asset.scene.getObjectByName("socket_shoulder");
    const lowShoulder = shoulder?.getWorldPosition(new THREE.Vector3());
    const stride = [];
    for (let i = 0; i < 30; i++) {
      view.update(1 / 60, { ...frame, velocity: { x: 0, z: -4 } });
      stride.push(muzzle().y);
    }
    expect(Math.max(...stride) - Math.min(...stride)).toBeGreaterThan(0.005);
    for (let i = 0; i < 60; i++) view.update(1 / 60, { ...frame, aiming: true });
    if (id === "grenade-launcher") {
      expect(view.root.position.distanceTo(hipPosition)).toBeLessThan(0.01);
      const barrel = new THREE.Vector3(0, 0, -1).applyQuaternion(view.muzzle.getWorldQuaternion(new THREE.Quaternion()));
      const elevation = THREE.MathUtils.radToDeg(Math.asin(barrel.y));
      expect(elevation).toBeGreaterThan(6);
      expect(elevation).toBeLessThan(10);
      expectSupportPalmContact();
    } else {
      expect(muzzle().distanceTo(hip)).toBeGreaterThan(0.05);
    }
    if (id === "bolt-action-rifle") expectBoltThumbContact();
    if (template) {
      const arc = asset.scene.getObjectByName("arc_optic")!;
      const factory = asset.scene.getObjectByName("factory_sight")!;
      const position = new THREE.Vector3();
      const expectCentered = (socket: string) => {
        asset.scene.getObjectByName(socket)!.getWorldPosition(position);
        expect(Math.hypot(position.x, position.y)).toBeLessThan(0.001);
      };
      const useFactory = id === "bolt-action-rifle";
      expect(arc.visible).toBe(!useFactory);
      expect(factory.visible).toBe(useFactory);
      expectCentered(useFactory ? "socket_aim" : "arc_optic_aim");
      const opticalLine = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, -1), 0.1);
      const expectClearSight = () => {
        view.root.updateMatrixWorld(true);
        const visibleMeshes: THREE.Object3D[] = [];
        asset.scene.traverseVisible((object) => { if (object instanceof THREE.Mesh) visibleMeshes.push(object); });
        expect(opticalLine.intersectObjects(visibleMeshes, false).map(({ object }) => object.name)).toEqual([]);
      };
      expectClearSight();

      if (useFactory) {
        expect(view.sightRaised).toBe(true);
        expect(position.z).toBeCloseTo(-0.16);
        view.setOptic("arc-optic");
        view.update(1 / 60, { ...frame, aiming: true });
        expect(factory.visible).toBe(false);
        expectCentered("arc_optic_aim");
        expectClearSight();
        view.setOptic("long-range");
        view.update(1 / 60, { ...frame, aiming: true });
        expect(factory.visible).toBe(true);
        expect(arc.visible).toBe(false);
        expectCentered("socket_aim");
        expectClearSight();
      } else if (id === "rocket-launcher") {
        if (!shoulder || !lowShoulder) throw new Error("Missing launcher shoulder saddle socket");
        const raised = shoulder.getWorldPosition(new THREE.Vector3());
        expect(raised.y - lowShoulder.y).toBeGreaterThan(0.10);
        expect(raised.z - lowShoulder.z).toBeGreaterThan(0.17);
        expect(raised.x).toBeGreaterThan(0.15);
        expect(raised.x).toBeLessThan(0.20);
        expect(raised.y).toBeGreaterThan(-0.20);
        expect(raised.y).toBeLessThan(-0.15);
        expect(raised.z).toBeGreaterThan(-0.27);
        expect(raised.z).toBeLessThan(-0.22);
        expect(muzzle().x).toBeGreaterThan(0.15);
        expect(position.z).toBeCloseTo(-0.25);
      } else {
        view.setOptic("factory");
        view.update(1 / 60, { ...frame, aiming: true });
        expect(arc.visible).toBe(false);
        expect(factory.visible).toBe(true);
        expectCentered("socket_aim");
        const thirdPerson = held.clone(true);
        showRifleOptic(thirdPerson, "factory");
        expect(thirdPerson.getObjectByName("factory_sight")?.visible).toBe(true);
      }
      expect(held.getObjectByName("arc_optic")?.visible).toBe(!useFactory);
    } else {
      expect(asset.scene.getObjectByName("arc_optic")).toBeUndefined();
    }
    const aim = muzzle();
    view.playImpulse("fire_last");
    view.update(0.04, { ...frame, aiming: true, flash: true });
    view.update(0.03, { ...frame, aiming: true, flash: true });
    expect(muzzle().distanceTo(aim)).toBeGreaterThan(0.001);
    const beforeReload = muzzle();
    for (let i = 0; i < 10; i++) view.update(1 / 60, { ...frame, reloadTimer: 1 });
    expect(muzzle().distanceTo(beforeReload)).toBeGreaterThan(0.05);
    view.update(1 / 60, { ...frame, visible: false });
    expect(view.root.visible).toBe(false);
  });
}

it("uses the Arc Carbine's receiver and furniture colors on the Bolt-Action Rifle", async () => {
  const [bolt, arc] = await Promise.all([loadAsset("bolt-action-rifle"), loadAsset("arc-carbine")]);
  function color(asset: typeof arc, name: string) {
    const mesh = asset.scene.getObjectByName(name);
    if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial)) {
      throw new Error(`Missing authored material on ${name}`);
    }
    return mesh.material.color.getHex();
  }
  expect(color(bolt, "Armored_receiver")).toBe(color(arc, "Receiver"));
  expect(color(bolt, "Fore-end")).toBe(color(arc, "Low-profile_handguard"));
});

it.each(["rocket-launcher", "grenade-launcher"] as const)("opens the %s and seats the shared round before closing", async (id) => {
  const gradient = new THREE.Texture();
  const rocketAsset = await loadAsset("rocket-launcher");
  const rocketView = new AuthoredWeaponView(rocketAsset, gradient, "rocket-launcher");
  const projectile = rocketView.cloneProjectile()!;
  const asset = id === "rocket-launcher" ? rocketAsset : await loadAsset(id);
  const { scene } = asset;
  const view = id === "rocket-launcher" ? rocketView : new AuthoredWeaponView(asset, gradient, id, undefined, projectile);
  const tube = scene.getObjectByName("reload_visual")!;
  const round = scene.getObjectByName("rocket_round")!;
  const grip = scene.getObjectByName("socket_reload_hand")!;
  const hand = view.root.getObjectByName("support_arm")!.getObjectByName("hand")!;
  const world = (node: THREE.Object3D) => node.getWorldPosition(new THREE.Vector3());
  const loadFrame = (key: number) => view.update(1 / 60, {
    ...frame, reloadTimer: frame.reloadDuration * (1 - key / 57),
  });

  view.update(1 / 60, frame);
  const closed = tube.quaternion.clone();
  const frontDetail = id === "grenade-launcher" ? scene.getObjectByName("front_sight")!.children[0] : undefined;
  const closedDetail = frontDetail && tube.worldToLocal(world(frontDetail));
  expect(round.visible).toBe(false);
  expect(view.heldWeaponTemplate.getObjectByName("rocket_round")?.visible).toBe(false);

  loadFrame(32);
  expect(tube.quaternion.angleTo(closed)).toBeGreaterThan(THREE.MathUtils.degToRad(30));
  if (frontDetail && closedDetail) {
    expect(tube.worldToLocal(world(frontDetail)).distanceTo(closedDetail)).toBeLessThan(0.001);
  }
  expect(round.visible).toBe(true);
  expect(world(hand).distanceTo(world(grip))).toBeLessThan(0.001);
  const start = tube.worldToLocal(world(round));
  expect(start.z).toBeGreaterThan(0.13);
  expect(Math.hypot(start.x, start.y)).toBeLessThan(0.01);

  loadFrame(43);
  expect(world(hand).distanceTo(world(grip))).toBeLessThan(0.001);
  expect(tube.worldToLocal(world(round)).z).toBeLessThan(-0.09);
  const findMesh = (root: THREE.Object3D) => root.children.find((part) => part instanceof THREE.Mesh);
  const reloadMesh = findMesh(round);
  if (!reloadMesh) throw new Error("Missing geometry on the authored rocket round");
  expect(findMesh(projectile)?.geometry).toBe(reloadMesh.geometry);
  expect(projectile.visible).toBe(true);

  loadFrame(50);
  expect(round.visible).toBe(false);
  loadFrame(56);
  expect(tube.quaternion.angleTo(closed)).toBeLessThan(0.01);
});
