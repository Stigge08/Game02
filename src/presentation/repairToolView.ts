import * as THREE from "three";

export class RepairToolView {
  active = false;
  working = false;
  private elapsed = 0;
  private readonly root = new THREE.Group();
  private readonly piston = new THREE.Group();
  private readonly glow = new THREE.MeshBasicMaterial({ color: 0x7dffcf });
  private readonly spark: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshBasicMaterial>;

  constructor(camera: THREE.Camera) {
    this.root.name = "engineer-repair-tool";
    this.root.visible = false;
    const steel = new THREE.MeshToonMaterial({ color: 0x42545d });
    const orange = new THREE.MeshToonMaterial({ color: 0xe9a33f });
    const glove = new THREE.MeshToonMaterial({ color: 0x343b37 });
    const sleeve = new THREE.MeshToonMaterial({ color: 0x69785a });
    const part = (parent: THREE.Group, size: [number, number, number],
      position: [number, number, number], material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
      mesh.position.set(...position);
      parent.add(mesh);
      return mesh;
    };
    part(this.root, [0.17, 0.18, 0.34], [0, 0, 0], orange);
    part(this.root, [0.13, 0.1, 0.2], [0, 0.05, -0.23], steel);
    part(this.root, [0.08, 0.03, 0.14], [0, 0.105, -0.06], this.glow);
    part(this.root, [0.09, 0.2, 0.1], [0, -0.17, 0.07], steel);
    part(this.root, [0.14, 0.13, 0.14], [0, -0.18, 0.07], glove);
    part(this.root, [0.15, 0.15, 0.32], [0, -0.23, 0.28], sleeve).rotation.x = -0.25;
    for (const x of [-0.08, 0.08]) {
      part(this.piston, [0.035, 0.08, 0.17], [x, 0.04, -0.32], steel);
    }
    this.root.add(this.piston);
    this.spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), this.glow);
    this.spark.position.set(0, 0.04, -0.42);
    this.root.add(this.spark);
    camera.add(this.root);
  }

  update(delta: number, visible: boolean): void {
    this.root.visible = this.active && visible;
    if (!this.root.visible) {
      this.elapsed = 0;
      return;
    }
    this.elapsed = this.working ? this.elapsed + delta : 0;
    const cycle = this.elapsed * Math.PI * 8;
    this.root.position.set(0.3, -0.25 + Math.sin(cycle) * 0.008, -0.58 + Math.cos(cycle) * 0.012);
    this.root.rotation.set(-0.06 + Math.sin(cycle) * 0.025, -0.12, -0.12);
    this.piston.position.z = Math.sin(cycle) * 0.025;
    this.spark.visible = this.working;
    this.spark.scale.setScalar(0.5 + 0.5 * Math.abs(Math.sin(cycle * 2.3)));
    this.spark.rotation.z = cycle;
  }
}
