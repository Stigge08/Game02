import * as THREE from "three";
import type { BarrelKind } from "../../../../shared/barrels.js";

function addOutline(mesh: THREE.Mesh): void {
  const edges = new THREE.EdgesGeometry(mesh.geometry, 28);
  mesh.add(new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0x202923, transparent: true, opacity: 0.88 }),
  ));
}

function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  parent: THREE.Group,
  position: THREE.Vector3,
  outlined = true,
): THREE.Mesh {
  const result = new THREE.Mesh(geometry, material);
  result.position.copy(position);
  result.castShadow = true;
  result.receiveShadow = true;
  parent.add(result);
  if (outlined) addOutline(result);
  return result;
}

function makeBand(parent: THREE.Group, radius: number, y: number, height: number, material: THREE.Material): void {
  mesh(
    new THREE.CylinderGeometry(radius * 1.035, radius * 1.035, height, 12, 1, true),
    material,
    parent,
    new THREE.Vector3(0, y, 0),
    false,
  );
}

/** Procedural, low-poly barrel art. Physics bodies/colliders are owned separately by Rapier. */
export function createBarrelModel(kind: BarrelKind): THREE.Group {
  const root = new THREE.Group();
  const metal = new THREE.MeshToonMaterial({ color: 0x303b3c });
  const darkMetal = new THREE.MeshToonMaterial({ color: 0x1d292b });
  const wood = new THREE.MeshToonMaterial({ color: 0x79502f });
  const woodLight = new THREE.MeshToonMaterial({ color: 0x9a6a3e });
  const red = new THREE.MeshToonMaterial({ color: 0xb52f2c });
  const redDark = new THREE.MeshToonMaterial({ color: 0x762522 });
  const warning = new THREE.MeshToonMaterial({ color: 0xe7c64b });
  const radius = kind === "wooden" ? 0.42 : 0.38;
  const height = kind === "wooden" ? 1.05 : 0.92;
  const bodyRadius = radius * 0.94;

  // Slightly tapered, faceted body with a subtle central bulge.
  const bodyMaterial = kind === "wooden" ? wood : red;
  mesh(
    new THREE.CylinderGeometry(bodyRadius * 0.94, bodyRadius * 0.94, height, 12, 3),
    bodyMaterial,
    root,
    new THREE.Vector3(0, height / 2, 0),
  );

  if (kind === "wooden") {
    // Separate vertical staves create readable wood grain and a handcrafted silhouette.
    const staveGeometry = new THREE.BoxGeometry(0.19, height * 0.91, 0.035);
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const stave = mesh(
        staveGeometry,
        i % 3 === 0 ? woodLight : wood,
        root,
        new THREE.Vector3(Math.sin(angle) * bodyRadius * 0.91, height / 2, Math.cos(angle) * bodyRadius * 0.91),
        false,
      );
      stave.rotation.y = angle;
    }
    makeBand(root, bodyRadius, height * 0.23, 0.065, metal);
    makeBand(root, bodyRadius, height * 0.77, 0.065, metal);
    mesh(
      new THREE.CylinderGeometry(bodyRadius * 0.94, bodyRadius * 0.94, 0.055, 12),
      woodLight,
      root,
      new THREE.Vector3(0, height - 0.015, 0),
    );
    // Dark bung on the lid.
    mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.018, 8),
      darkMetal,
      root,
      new THREE.Vector3(0.12, height + 0.018, 0.08),
      false,
    );
  } else {
    makeBand(root, bodyRadius, height * 0.2, 0.07, darkMetal);
    makeBand(root, bodyRadius, height * 0.8, 0.07, darkMetal);
    mesh(
      new THREE.CylinderGeometry(bodyRadius * 0.94, bodyRadius * 0.94, 0.05, 12),
      redDark,
      root,
      new THREE.Vector3(0, height - 0.012, 0),
    );
    // Industrial ribs and a bold hazard band on the front-facing side.
    for (const y of [height * 0.38, height * 0.62]) {
      mesh(
        new THREE.TorusGeometry(bodyRadius * 0.98, 0.018, 5, 12),
        redDark,
        root,
        new THREE.Vector3(0, y, 0),
        false,
      ).rotation.x = Math.PI / 2;
    }
    const label = mesh(
      new THREE.BoxGeometry(0.36, 0.2, 0.018),
      warning,
      root,
      new THREE.Vector3(0, height * 0.52, bodyRadius * 0.98),
      false,
    );
    label.rotation.z = Math.PI / 2;
    // Black crossed hazard marks are simple geometry, not a texture or flat image.
    const markA = mesh(
      new THREE.BoxGeometry(0.035, 0.16, 0.025),
      darkMetal,
      root,
      new THREE.Vector3(0, height * 0.52, bodyRadius + 0.012),
      false,
    );
    const markB = markA.clone();
    markB.rotation.z = Math.PI / 2;
    root.add(markB);
    mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.025, 8),
      darkMetal,
      root,
      new THREE.Vector3(0.12, height + 0.015, 0.08),
      false,
    );
  }

  root.userData.barrelKind = kind;
  root.userData.barrelHeight = height;
  root.userData.barrelRadius = radius;
  return root;
}
