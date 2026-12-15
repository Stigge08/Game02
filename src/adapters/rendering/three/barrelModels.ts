import * as THREE from "three";
import { BARREL_HEIGHT, BARREL_RADIUS, type BarrelKind } from "../../../../shared/barrels.js";
import { FieldAsset, hideFieldSurface } from "../../../presentation/fieldAssets.js";

const authoredBarrels = new WeakMap<THREE.Mesh, FieldAsset>();

export function attachAuthoredBarrel(body: THREE.Mesh, kind: BarrelKind): void {
  const fallback = [...body.children];
  const asset = new FieldAsset(`barrel-${kind}`, body, (_, barrel) => {
    for (const child of fallback) child.visible = false;
    hideFieldSurface(body);
    barrel.pose("damage", 0);
  });
  authoredBarrels.set(body, asset);
  asset.load();
}

export function showAuthoredBarrelDamage(body: THREE.Mesh, burning: boolean): void {
  authoredBarrels.get(body)?.pose("damage", burning ? 1 : 0);
}

const COLORS = {
  wooden: { body: 0x8a5a34, hoop: 0x2f3534, accent: 0x6b4327 },
  explosive: { body: 0xc0392b, hoop: 0x2a2f30, accent: 0xf2c230 },
} as const;
const SEGMENTS = 16;
// The bulge peaks at the collider radius, so the barrel never looks wider than it collides.
const END_RADIUS = BARREL_RADIUS * 0.93;
const BULGE = BARREL_RADIUS / END_RADIUS - 1;

/** Radius of the barrel body at height `y` (centred on 0). */
function radiusAt(y: number): number {
  const t = (2 * y) / BARREL_HEIGHT;
  return END_RADIUS * (1 + BULGE * (1 - t * t));
}

function outline(mesh: THREE.Mesh, thresholdDegrees: number): void {
  mesh.add(new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry, thresholdDegrees),
    new THREE.LineBasicMaterial({ color: 0x25312e, transparent: true, opacity: 0.9 }),
  ));
}

function ring(parent: THREE.Mesh, y: number, height: number, material: THREE.Material): void {
  const radius = radiusAt(y) + 0.008;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, SEGMENTS), material);
  band.position.y = y;
  parent.add(band);
  outline(band, 60);
}

/**
 * Low-poly barrel centred on its physics body (an upright Rapier cylinder). `material` lets the
 * caller supply its shared cel-shaded materials.
 */
export function createBarrelMesh(
  kind: BarrelKind,
  material: (color: number) => THREE.Material = (color) => new THREE.MeshToonMaterial({ color }),
): THREE.Mesh {
  const colors = COLORS[kind];
  const geometry = new THREE.CylinderGeometry(END_RADIUS, END_RADIUS, BARREL_HEIGHT, SEGMENTS, 6);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i);
    const scale = radiusAt(y) / END_RADIUS;
    position.setXYZ(i, position.getX(i) * scale, y, position.getZ(i) * scale);
  }
  geometry.computeVertexNormals();
  const body = new THREE.Mesh(geometry, material(colors.body));
  // Wooden barrels show every facet edge as a stave; explosive drums only show their rims.
  outline(body, kind === "wooden" ? 15 : 40);

  const hoop = material(colors.hoop);
  for (const y of [-0.32, 0.32]) ring(body, y * BARREL_HEIGHT, 0.05, hoop);
  if (kind === "wooden") {
    for (const y of [-0.45, 0.45]) ring(body, y * BARREL_HEIGHT, 0.035, hoop);
  } else {
    ring(body, 0, 0.2 * BARREL_HEIGHT, material(colors.accent));
  }

  const bung = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 8), material(colors.accent));
  bung.position.set(END_RADIUS * 0.5, BARREL_HEIGHT / 2 + 0.015, 0);
  body.add(bung);

  body.userData.barrelKind = kind;
  return body;
}
