import { describe, expect, it, vi } from "vitest";
import { createInspectionExport, formatInspectionReport } from "./inspectionExport";
import type { InspectionDetails } from "./worldInspector";

describe("inspection export", () => {
  it("exports the ordered inspector report and structured object metadata as JSON-safe data", () => {
    const diagnostics = vi.fn(() => ["4. TRANSFORM", "   Position: 1, 2, 3", "5. PHYSICS", "   Mass: 12"]);
    const details: InspectionDetails = {
      objectId: "custom-barrel-01",
      displayName: "Fuel Barrel",
      materialId: "painted-steel",
      clonedMaterial: true,
      team: "Team 2",
      parentId: "warehouse-01",
      groupId: "north-yard",
      childObjects: ["label-01"],
      attachedProps: ["ammo-crate-01"],
      diagnostics,
    };

    const exported = createInspectionExport(details, "2026-12-18T08:00:00.000Z");
    const roundTrip = JSON.parse(JSON.stringify(exported)) as typeof exported;

    expect(diagnostics).toHaveBeenCalledOnce();
    expect(roundTrip.schemaVersion).toBe(1);
    expect(roundTrip.exportedAt).toBe("2026-12-18T08:00:00.000Z");
    expect(roundTrip.object).toEqual({
      id: "custom-barrel-01",
      name: "Fuel Barrel",
      material: { id: "painted-steel", cloned: true },
      ownership: { team: "Team 2" },
      relationships: {
        parentId: "warehouse-01",
        groupId: "north-yard",
        childObjects: ["label-01"],
        attachedProps: ["ammo-crate-01"],
      },
      diagnostics: ["4. TRANSFORM", "   Position: 1, 2, 3", "5. PHYSICS", "   Mass: 12"],
    });
    expect(roundTrip.report).toEqual(formatInspectionReport(details, roundTrip.object.diagnostics));
  });

  it("represents unavailable ownership and relationships explicitly", () => {
    const exported = createInspectionExport({
      objectId: "official-structure",
      materialId: "brick",
      clonedMaterial: false,
    }, "2026-12-18T08:00:00.000Z");

    expect(exported.object.ownership.team).toBeNull();
    expect(exported.object.relationships).toEqual({
      parentId: null,
      groupId: null,
      childObjects: [],
      attachedProps: [],
    });
    expect(exported.report).toContain("   Team: Unassigned / unavailable");
  });
});
