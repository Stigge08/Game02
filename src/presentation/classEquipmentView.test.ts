import { describe, expect, it } from "vitest";
import { PerspectiveCamera } from "three";
import { ClassEquipmentView } from "./classEquipmentView";

describe("class equipment presentation", () => {
  it("shows only the held equipment and hides it on release, binocular zoom and third-person view", () => {
    const camera = new PerspectiveCamera();
    const view = new ClassEquipmentView(camera);
    const root = camera.getObjectByName("held-class-equipment")!;
    expect(root.visible).toBe(false);
    view.update("ammo-supply-kit-upgraded", false, true, 1 / 60);
    expect(root.visible).toBe(true);
    const pack = root.children.find((child) => child.visible);
    expect(pack).toBeDefined();
    expect(root.children.filter((child) => child.visible)).toHaveLength(1);
    view.update("binoculars", false, true, 1 / 60);
    expect(pack!.visible).toBe(false);
    expect(root.children.filter((child) => child.visible)).toHaveLength(1);
    view.update("binoculars", true, true, 1 / 60);
    expect(root.visible).toBe(false);
    view.update("binoculars", false, true, 1 / 60);
    expect(root.visible).toBe(true);
    view.update(undefined, false, true, 1 / 60);
    expect(root.visible).toBe(false);
    view.update("medical-kit", false, false, 1 / 60);
    expect(root.visible).toBe(false);
  });
});
