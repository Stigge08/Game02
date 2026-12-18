import type { InspectionDetails } from "./worldInspector";

export type InspectionExport = {
  schemaVersion: 1;
  exportedAt: string;
  object: {
    id: string;
    name: string;
    material: { id: string; cloned: boolean };
    ownership: { team: string | null };
    relationships: {
      parentId: string | null;
      groupId: string | null;
      childObjects: readonly string[];
      attachedProps: readonly string[];
    };
    diagnostics: readonly string[];
  };
  report: readonly string[];
};

export function formatInspectionReport(
  details: InspectionDetails,
  diagnostics: readonly string[] = details.diagnostics?.() ?? [],
): string[] {
  return [
    "1. IDENTITY",
    `   Name: ${details.displayName ?? details.objectId}`,
    `   ID: ${details.objectId}`,
    `   Material: ${details.materialId} (${details.clonedMaterial ? "clone" : "cached / shared"})`,
    "2. OWNERSHIP",
    `   Team: ${details.team ?? "Unassigned / unavailable"}`,
    "3. RELATIONSHIPS",
    `   Parent: ${details.parentId ?? "None"}`,
    `   Group: ${details.groupId ?? "None"}`,
    `   Child objects: ${details.childObjects?.length ? details.childObjects.join(", ") : "None"}`,
    `   Attached props: ${details.attachedProps?.length ? details.attachedProps.join(", ") : "None"}`,
    ...diagnostics,
  ];
}

export function createInspectionExport(
  details: InspectionDetails,
  exportedAt = new Date().toISOString(),
): InspectionExport {
  const diagnostics = [...(details.diagnostics?.() ?? [])];
  return {
    schemaVersion: 1,
    exportedAt,
    object: {
      id: details.objectId,
      name: details.displayName ?? details.objectId,
      material: { id: details.materialId, cloned: details.clonedMaterial },
      ownership: { team: details.team ?? null },
      relationships: {
        parentId: details.parentId ?? null,
        groupId: details.groupId ?? null,
        childObjects: [...(details.childObjects ?? [])],
        attachedProps: [...(details.attachedProps ?? [])],
      },
      diagnostics,
    },
    report: formatInspectionReport(details, diagnostics),
  };
}
