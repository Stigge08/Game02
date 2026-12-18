import { describe, expect, it } from "vitest";
import { PerspectiveCamera } from "three";
import { WorldInspector } from "./worldInspector.js";
import { createRuntimeMapStructureInspectionProxy, disposeRuntimeMapStructureInspectionProxy } from "./runtimeMapInspection.js";
import type { RuntimeMapEntity } from "../../shared/runtimeMap.js";

describe("runtime map structure inspection", () => {
  it("raycasts the visible structural footprint after the authored GLB components are hidden", () => {
    const structure: Extract<RuntimeMapEntity, { kind: "structure" }> = {
      id: "custom-hq",
      kind: "structure",
      profileId: "radar-hq",
      transform: { position: [0, 0, 0], rotation: [0, Math.PI / 4, 0], scale: [1, 1, 1] },
      components: [{
        id: "front-wall",
        kind: "wall",
        position: [0, 1, -3],
        size: [3, 2, 0.25],
        materialId: "material-radar-hq-lime-plaster",
        maxIntegrity: 100,
        anchored: false,
      }],
    };
    const proxy = createRuntimeMapStructureInspectionProxy(structure);
    const inspector = new WorldInspector();
    inspector.register(proxy, {
      objectId: structure.id,
      displayName: "Custom HQ",
      materialId: "runtime-structure-components",
      clonedMaterial: false,
      allowInvisibleProxy: true,
    });
    inspector.setHeld(true);

    expect(inspector.inspect(new PerspectiveCamera())?.objectId).toBe("custom-hq");

    inspector.unregister(proxy);
    disposeRuntimeMapStructureInspectionProxy(proxy);
  });
});
