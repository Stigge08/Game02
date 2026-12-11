import * as THREE from "three";

export type TargetWeaponSlot = 0 | 1 | 2;

export type TargetRigOptions = {
  id: string;
  weaponSlot: TargetWeaponSlot;
  bodyColor: THREE.ColorRepresentation;
  accentColor: THREE.ColorRepresentation;
};

export class TargetRig {
  readonly root = new THREE.Group();
  readonly parts: THREE.Mesh[] = [];
  readonly weapon: THREE.Group;

  constructor(
    private readonly options: TargetRigOptions,
    private readonly createMaterial: (color: THREE.ColorRepresentation) => THREE.MeshToonMaterial,
  ) {
    this.weapon = this.buildWeapon(options.weaponSlot);
    this.build();
  }

  private build(): void {
    const bodyMaterial = this.createMaterial(this.options.bodyColor);
    const accentMaterial = this.createMaterial(this.options.accentColor);
    const skinMaterial = this.createMaterial(0xe4c695);
    const darkMaterial = this.createMaterial(0x28322f);

    const createPart = (
      name: string,
      geometry: THREE.BufferGeometry,
      position: [number, number, number],
      material: THREE.MeshToonMaterial,
      rotation: [number, number, number] = [0, 0, 0],
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `${this.options.id}-${name}`;
      mesh.position.set(...position);
      mesh.rotation.set(...rotation);
      mesh.castShadow = true;
      mesh.userData.targetRigPart = name;
      this.root.add(mesh);
      this.parts.push(mesh);
      return mesh;
    };

    createPart("pelvis", new THREE.BoxGeometry(0.48, 0.24, 0.28), [0, 0.92, 0], bodyMaterial);
    createPart("body", new THREE.BoxGeometry(0.58, 0.72, 0.34), [0, 1.38, 0], accentMaterial);
    createPart("head", new THREE.SphereGeometry(0.27, 10, 8), [0, 2.02, 0], skinMaterial);

    createPart("upper-arm-left", new THREE.CapsuleGeometry(0.075, 0.38, 4, 8), [-0.44, 1.48, 0], darkMaterial);
    createPart("lower-arm-left", new THREE.CapsuleGeometry(0.065, 0.34, 4, 8), [-0.48, 1.05, 0.02], skinMaterial);
    createPart("hand-left", new THREE.SphereGeometry(0.09, 8, 6), [-0.49, 0.78, 0.02], skinMaterial);

    createPart("upper-arm-right", new THREE.CapsuleGeometry(0.075, 0.38, 4, 8), [0.44, 1.48, 0], darkMaterial);
    createPart("lower-arm-right", new THREE.CapsuleGeometry(0.065, 0.34, 4, 8), [0.48, 1.05, 0.2], skinMaterial, [Math.PI * 0.5, 0, 0]);
    const rightHand = createPart("hand-right", new THREE.SphereGeometry(0.09, 8, 6), [0.49, 0.78, 0.28], skinMaterial);
    rightHand.add(this.weapon);

    createPart("upper-leg-left", new THREE.CapsuleGeometry(0.09, 0.48, 4, 8), [-0.18, 0.62, 0], darkMaterial);
    createPart("lower-leg-left", new THREE.CapsuleGeometry(0.075, 0.44, 4, 8), [-0.18, 0.2, 0], darkMaterial);
    createPart("foot-left", new THREE.BoxGeometry(0.18, 0.12, 0.34), [-0.18, -0.05, -0.08], darkMaterial);

    createPart("upper-leg-right", new THREE.CapsuleGeometry(0.09, 0.48, 4, 8), [0.18, 0.62, 0], darkMaterial);
    createPart("lower-leg-right", new THREE.CapsuleGeometry(0.075, 0.44, 4, 8), [0.18, 0.2, 0], darkMaterial);
    createPart("foot-right", new THREE.BoxGeometry(0.18, 0.12, 0.34), [0.18, -0.05, -0.08], darkMaterial);
  }

  private buildWeapon(slot: TargetWeaponSlot): THREE.Group {
    const weapon = new THREE.Group();
    const dark = new THREE.MeshToonMaterial({ color: 0x28332f });
    const metal = new THREE.MeshToonMaterial({ color: 0x75876d });
    if (slot === 0) {
      weapon.add(this.makeWeaponBox([0.12, 0.1, 0.5], [0, 0, 0.18], dark));
      weapon.add(this.makeWeaponBox([0.16, 0.08, 0.22], [0, 0.08, -0.12], metal));
    } else if (slot === 1) {
      weapon.add(this.makeWeaponBox([0.11, 0.09, 0.34], [0, 0, 0.12], dark));
      weapon.add(this.makeWeaponBox([0.08, 0.14, 0.1], [0, -0.1, 0.18], metal));
    } else {
      weapon.add(this.makeWeaponBox([0.14, 0.12, 0.48], [0, 0, 0.14], dark));
      weapon.add(this.makeWeaponCylinder(0.1, 0.42, [0, 0, 0.42], metal));
    }
    weapon.scale.setScalar(0.9);
    return weapon;
  }

  private makeWeaponBox(
    size: [number, number, number],
    position: [number, number, number],
    material: THREE.Material,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    return mesh;
  }

  private makeWeaponCylinder(
    radius: number,
    length: number,
    position: [number, number, number],
    material: THREE.Material,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, length, 10),
      material,
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(...position);
    return mesh;
  }
}
