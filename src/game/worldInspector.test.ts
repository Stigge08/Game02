import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera } from "three";
import { describe, expect, it, vi } from "vitest";
import { WorldInspector } from "./worldInspector";

describe("world inspector", () => {
  it("identifies an ammo locker through its visible model instead of its hidden proxy", () => {
    const inspector = new WorldInspector();
    const camera = new PerspectiveCamera();
    const geometry = new BoxGeometry();
    const proxy = new Mesh(geometry, new MeshBasicMaterial({ visible: false }));
    const model = new Group();
    model.position.z = -3;
    model.add(new Mesh(geometry, new MeshBasicMaterial()));
    inspector.register(proxy, { objectId: "ammo-locker", materialId: "steel", clonedMaterial: false });
    inspector.setVisualRoot(proxy, model);
    inspector.setHeld(true);
    expect(inspector.inspect(camera)?.objectId).toBe("ammo-locker");
    model.visible = false;
    expect(inspector.inspect(camera)).toBeUndefined();
  });

  it("only inspects while held and selects the nearest visible registered object", () => {
    const inspector = new WorldInspector();
    const camera = new PerspectiveCamera();
    const geometry = new BoxGeometry(1, 1, 1);
    const material = new MeshBasicMaterial();
    const near = new Mesh(geometry, material);
    const far = new Mesh(geometry, material);
    const group = new Group();
    near.position.z = -2;
    far.position.z = -4;
    group.add(near);
    inspector.register(far, { objectId: "far-box", materialId: "shared-material", clonedMaterial: false });
    inspector.register(near, { objectId: "near-target", materialId: "target-material", clonedMaterial: true });

    const updateCamera = vi.spyOn(camera, "updateWorldMatrix");
    expect(inspector.inspect(camera)).toBeUndefined();
    expect(updateCamera).not.toHaveBeenCalled();
    inspector.setHeld(true);
    expect(inspector.inspect(camera)).toEqual({
      objectId: "near-target", materialId: "target-material", clonedMaterial: true,
    });
    group.visible = false;
    expect(inspector.inspect(camera)?.objectId).toBe("far-box");
    far.visible = false;
    expect(inspector.inspect(camera)).toBeUndefined();
    far.visible = true;
    inspector.setHeld(false);
    expect(inspector.inspect(camera)).toBeUndefined();
    expect(inspector.isHeld).toBe(false);
    geometry.dispose();
    material.dispose();
  });

  it("ignores invisible materials and rejects duplicate object IDs", () => {
    const inspector = new WorldInspector();
    const camera = new PerspectiveCamera();
    const geometry = new BoxGeometry(1, 1, 1);
    const invisible = new MeshBasicMaterial({ visible: false });
    const visible = new MeshBasicMaterial();
    const near = new Mesh(geometry, invisible);
    const far = new Mesh(geometry, visible);
    near.position.z = -2;
    far.position.z = -4;
    inspector.register(near, { objectId: "near", materialId: "invisible", clonedMaterial: false });
    inspector.register(far, { objectId: "far", materialId: "visible", clonedMaterial: false });
    expect(() => inspector.register(new Mesh(geometry, visible), {
      objectId: "far", materialId: "visible", clonedMaterial: false,
    })).toThrow("Duplicate world object ID: far");
    inspector.setHeld(true);
    expect(inspector.inspect(camera)?.objectId).toBe("far");
    geometry.dispose();
    invisible.dispose();
    visible.dispose();
  });

  it("inspects a registered invisible proxy when its authored visual disables raycasting", () => {
    const inspector = new WorldInspector();
    const camera = new PerspectiveCamera();
    const proxy = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ visible: false }));
    proxy.position.z = -3;
    inspector.register(proxy, {
      objectId: "barrel-wood-1",
      displayName: "Wooden Barrel",
      materialId: "barrel-wood",
      clonedMaterial: false,
      allowInvisibleProxy: true,
    });
    inspector.setHeld(true);
    expect(inspector.inspect(camera)?.objectId).toBe("barrel-wood-1");
    inspector.unregister(proxy);
  });

  it("inspects descendants of a registered object root and returns its diagnostics", () => {
    const inspector = new WorldInspector();
    const camera = new PerspectiveCamera();
    const root = new Group();
    root.position.z = -3;
    root.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()));
    inspector.register(root, {
      objectId: "custom-building-01",
      displayName: "North Outpost",
      materialId: "runtime-structure-components",
      clonedMaterial: false,
      diagnostics: () => ["TYPE  structure", "COMPONENTS  42"],
    });
    inspector.setHeld(true);
    const details = inspector.inspect(camera);
    expect(details?.objectId).toBe("custom-building-01");
    expect(details?.displayName).toBe("North Outpost");
    expect(details?.diagnostics?.()).toEqual(["TYPE  structure", "COMPONENTS  42"]);
    inspector.unregister(root);
    expect(inspector.inspect(camera)).toBeUndefined();
  });

  it("frees an object's ID when it is unregistered", () => {
    const inspector = new WorldInspector();
    const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    const details = { objectId: "temp", materialId: "m", clonedMaterial: false };
    inspector.register(mesh, details);
    inspector.unregister(mesh);
    expect(() => inspector.register(mesh, details)).not.toThrow();
  });
});
