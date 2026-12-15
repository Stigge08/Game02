import { describe, expect, it } from "vitest";
import { BrickIntegrity, fractureComponent, fractureStructure } from "./fracture.js";
import { REPAIR_TOOL, repairStructuralArea, structuralRepairStatus } from "./repairTool.js";
import type { StructuralComponent } from "./structures.js";

const wall: StructuralComponent = {
  id: "wall", kind: "wall", position: [0, 1, 0], size: [4, 2, 0.2],
  materialId: "material-structure-wall", maxIntegrity: 100, anchored: false,
};

describe("structural area repair", () => {
  it("repairs multiple connected damaged bricks, caps integrity and can aim at a pristine anchor", () => {
    const integrity = new BrickIntegrity(fractureStructure([wall]));
    const anchor = 11;
    const origin = { x: -0.25, y: 0.75, z: 1 };
    integrity.applyDamages([{ index: 10, damage: 5 }, { index: 12, damage: REPAIR_TOOL.integrityPerUse + 5 }]);
    const status = structuralRepairStatus(integrity, anchor, origin)!;
    expect(status.bricks).toEqual(expect.arrayContaining([10, 12]));
    expect(status.bricks).toHaveLength(2);
    const changes = repairStructuralArea(integrity, status);
    expect(changes).toHaveLength(2);
    expect(integrity.value(10)).toBe(integrity.bricks[10].maxIntegrity);
    expect(integrity.value(12)).toBe(integrity.bricks[12].maxIntegrity - 5);
    const next = structuralRepairStatus(integrity, anchor, origin)!;
    expect(next.integrity - status.integrity).toBe(5 + REPAIR_TOOL.integrityPerUse);
    expect(next.maximum).toBe(status.maximum);
    expect(next.bricks).toEqual([12]);
  });

  it("excludes remote, out-of-reach, disconnected, destroyed and detached bricks", () => {
    const bricks = fractureComponent(wall, 0, 0.5);
    const integrity = new BrickIntegrity([...bricks, ...fractureComponent(
      { ...wall, id: "separate", size: [0.5, 0.5, 0.2], position: [-0.25, 0.25, 0.7] }, bricks.length, 0.5,
    )]);
    const anchor = 3;
    integrity.assign([
      { index: 2, value: 0 }, { index: 11, value: -1 }, { index: 4, value: 20 },
      { index: 5, value: 20 }, { index: 7, value: 20 }, { index: 32, value: 20 },
    ]);
    const origin = { x: -0.25, y: 0.25, z: REPAIR_TOOL.reach - 0.05 };
    const status = structuralRepairStatus(integrity, anchor, origin)!;
    expect(status.bricks).toEqual([4]);
    repairStructuralArea(integrity, status);
    expect(integrity.value(2)).toBe(0);
    expect(integrity.value(11)).toBe(-1);
    for (const index of [5, 7, 32]) expect(integrity.value(index)).toBe(20);
    expect(structuralRepairStatus(integrity, 2, origin)).toBeUndefined();
  });
});
