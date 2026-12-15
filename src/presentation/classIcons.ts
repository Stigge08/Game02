import type { SoldierClassId } from "../../shared/soldierClasses.js";

const ICONS: Record<SoldierClassId, { label: string; path: string; filled?: boolean }> = {
  assault: { label: "Assault", path: "M12 2.5 14.4 8.8 21 11.5 14.4 14.2 12 21.5 9.6 14.2 3 11.5 9.6 8.8 12 2.5Z" },
  medic: { label: "Medic", path: "M9 2.5h6v6.5h6.5v6H15v6.5H9V15H2.5V9H9V2.5Z", filled: true },
  support: { label: "Support", path: "M12 2.5 20.5 6v5.5c0 5-3.5 8.4-8.5 10-5-1.6-8.5-5-8.5-10V6L12 2.5Z" },
  engineer: { label: "Engineer", path: "M14.2 3.2a6.1 6.1 0 0 0-6.9 7.7l-5 5 5.8 5.8 5-5a6.1 6.1 0 0 0 7.7-6.9l-3.6 3.6-3.8-3.8 3.6-3.6Z" },
  recon: { label: "Recon", path: "M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Zm10-3.2a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z" },
};

export function classLabel(classId: string): string {
  return Object.prototype.hasOwnProperty.call(ICONS, classId) ? ICONS[classId as SoldierClassId].label : "Unknown";
}

/** Canonical, accessible class emblem used by match roster surfaces. */
export function createClassIcon(document: Document, classId: string): SVGSVGElement {
  const definition = Object.prototype.hasOwnProperty.call(ICONS, classId)
    ? ICONS[classId as SoldierClassId]
    : ICONS.assault;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  const knownClass = Object.prototype.hasOwnProperty.call(ICONS, classId);
  svg.setAttribute("class", `class-icon class-icon--${knownClass ? classId : "assault"}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${definition.label} class`);
  svg.setAttribute("focusable", "false");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", definition.path);
  path.setAttribute("fill", definition.filled ? "currentColor" : "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.8");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
}
