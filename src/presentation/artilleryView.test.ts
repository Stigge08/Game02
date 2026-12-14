import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { ARTILLERY, artilleryLaunch } from "../../shared/artillery";
import { FieldTools } from "../../shared/fieldTools";
import { ArtilleryView } from "./artilleryView";
import { FieldToolVisuals } from "./fieldToolVisuals";

describe("artillery operating view", () => {
  it("does not remount on stale replication after immediate target-confirmation exit", () => {
    const tools = new FieldTools(), view = new ArtilleryView();
    tools.deploy("owner", "artillery", { x: 0, y: 0, z: 0 }, Math.PI / 2);
    tools.mount("owner", "ally");
    const devices = () => new Map(tools.entries());
    view.observe(devices(), "ally");
    expect(view.owner).toBe("owner");
    view.exit();
    view.observe(devices(), "ally");
    expect(view.owner).toBeUndefined();
    tools.release("ally");
    view.observe(devices(), "ally");
    tools.mount("owner", "ally");
    view.observe(devices(), "ally");
    expect(view.owner).toBe("owner");
    tools.destroy("owner");
    view.observe(devices(), "ally");
    expect(view.owner).toBeUndefined();
  });

  it("keeps camera aiming, articulated bore and prediction ring consistent and clears removed models", () => {
    const tools = new FieldTools(), view = new ArtilleryView(), scene = new THREE.Scene();
    tools.deploy("owner", "artillery", { x: 0, y: 0, z: 0 }, Math.PI / 2);
    tools.mount("owner", "owner");
    const device = tools.get("owner")!;
    const visuals = new FieldToolVisuals(scene);
    visuals.sync(new Map(tools.entries()));
    view.observe(new Map(tools.entries()), "owner");
    view.turn(500, -10000, 0.01);
    expect(view.pitch).toBe(ARTILLERY.maximumPitch);
    visuals.aim("owner", view.yaw, view.pitch);
    const model = scene.children.find((object) => object.visible && object.getObjectByName("artillery-elevation"))!;
    const barrel = model.getObjectByName("artillery-elevation")!;
    expect(barrel.rotation.x).toBe(view.pitch);
    expect(model.rotation.y).toBe(-device.baseYaw);
    const bore = new THREE.Vector3(0, 0, -1).applyQuaternion(barrel.getWorldQuaternion(new THREE.Quaternion()));
    const velocity = artilleryLaunch("owner", device, { yaw: view.yaw, pitch: view.pitch }).velocity;
    expect(bore.distanceTo(new THREE.Vector3(velocity.x, velocity.y, velocity.z).normalize())).toBeLessThan(1e-8);
    const camera = new THREE.PerspectiveCamera(), target = new THREE.Vector3(2, 0, -12);
    view.update(camera, device, []);
    const position = camera.position.clone(), rotation = camera.quaternion.clone();
    const pivot = new THREE.Vector3(device.x, device.y + ARTILLERY.muzzleHeight, device.z);
    expect(camera.getWorldDirection(new THREE.Vector3()).dot(pivot.sub(camera.position).normalize())).toBeCloseTo(1);
    for (let frame = 0; frame < 60; frame++) {
      view.turn(30, frame % 2 ? 10 : -10, 0.01);
      tools.aim("owner", "owner", { yaw: view.yaw, pitch: view.pitch });
      view.observe(new Map(tools.entries()), "owner");
      view.update(camera, device, []);
      expect(camera.position.distanceTo(position)).toBeLessThan(1e-8);
      expect(camera.quaternion.angleTo(rotation)).toBeLessThan(1e-7);
    }
    visuals.showAim(target);
    visuals.syncShells([{ id: "final", x: 0, y: 2, z: -1 }]);
    visuals.sync(new Map());
    expect(scene.children).not.toContain(model);
    expect(scene.children.some((object) => object.position.y === 2)).toBe(true);
    visuals.syncShells([]);
    visuals.showAim();
    expect(scene.children.some((object) => object.position.y === 2)).toBe(false);
  });

  it("switches between carried placement and fixed aiming from authoritative state without changing owners", () => {
    const tools = new FieldTools(), view = new ArtilleryView();
    tools.deploy("owner", "artillery", { x: 0, y: 0, z: 0 });
    expect(tools.move("owner", "ally")).toBe(true);
    view.observe(new Map(tools.entries()), "ally");
    expect(view.aiming).toBe(false);
    expect(view.moving).toBe(true);
    tools.moveHeld("ally", { x: 4, y: 0, z: 0 }, 0);
    expect(tools.reposition("owner", "ally", { x: 4, y: 0, z: -2 }, Math.PI / 2)).toBe(true);
    view.observe(new Map(tools.entries()), "ally");
    expect(view.owner).toBe("owner");
    expect(view.aiming).toBe(true);
    expect(view.yaw).toBe(Math.PI / 2);
  });

  it("accepts a pickup after immediate aiming exit even when replication skips the unoccupied state", () => {
    const tools = new FieldTools(), view = new ArtilleryView();
    tools.deploy("owner", "artillery", { x: 0, y: 0, z: 0 });
    tools.mount("owner", "ally");
    view.observe(new Map(tools.entries()), "ally");
    view.exit();
    tools.release("ally");
    tools.move("owner", "ally");
    view.observe(new Map(tools.entries()), "ally");
    expect(view.moving).toBe(true);
    expect(view.owner).toBe("owner");
    view.exit();
    view.observe(new Map(tools.entries()), "ally");
    expect(view.owner).toBeUndefined();
  });

  it("smooths carried snapshots and hides only the held copy while previewing its placement", () => {
    const tools = new FieldTools(), scene = new THREE.Scene(), visuals = new FieldToolVisuals(scene);
    tools.deploy("owner", "artillery", { x: 0, y: 0, z: 0 });
    tools.move("owner", "owner");
    visuals.sync(new Map(tools.entries()));
    const model = scene.children.find((object) => object.visible && object.getObjectByName("artillery-elevation"))!;
    tools.moveHeld("owner", { x: 4, y: 0, z: 0 }, 0);
    visuals.sync(new Map(tools.entries()));
    expect(model.position.x).toBe(0);
    visuals.update(0.1);
    expect(model.position.x).toBeGreaterThan(0);
    expect(model.position.x).toBeLessThan(4);
    visuals.showPreview({ kind: "artillery", point: { x: 5, y: 0, z: 0 }, valid: true, heldOwner: "owner" });
    expect(model.visible).toBe(false);
    visuals.showPreview();
    expect(model.visible).toBe(true);
    expect(tools.get("owner")?.moving).toBe(true);
  });
});
