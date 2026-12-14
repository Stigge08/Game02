import * as THREE from "three";
import { BOMB_BODY, type AdhesiveBombKind } from "../../shared/explosives";

const steel = new THREE.MeshToonMaterial({ color: 0x303b3b });
const rubber = new THREE.MeshToonMaterial({ color: 0x171f20 });
const olive = new THREE.MeshToonMaterial({ color: 0x56624a });
const brass = new THREE.MeshToonMaterial({ color: 0xb9a064 });
const red = new THREE.MeshToonMaterial({ color: 0xae493b });
const cyan = new THREE.MeshToonMaterial({ color: 0x5ca7ac });
const box = new THREE.BoxGeometry(1, 1, 1);
const bolt = new THREE.CylinderGeometry(0.008, 0.008, 0.008, 6);
const body = new THREE.BoxGeometry(BOMB_BODY.half.x * 2, BOMB_BODY.half.y * 2, BOMB_BODY.half.z * 2);
const sensorGeometry = new THREE.CylinderGeometry(0.035, 0.04, 0.02, 12);
const lensGeometry = new THREE.SphereGeometry(0.025, 10, 6);
const wireGeometry = new THREE.TorusGeometry(0.032, 0.005, 4, 12, Math.PI * 1.6);
const statusGeometry = new THREE.BoxGeometry(0.04, 0.012, 0.009);
const safeStatus = new THREE.MeshBasicMaterial({ color: 0xe7bd65 });
const armedStatus = new THREE.MeshBasicMaterial({ color: 0xf45c49 });

export function createBombModel(kind: AdhesiveBombKind): THREE.Mesh {
  const root = new THREE.Mesh(body, olive);
  root.name = kind === "proximityBomb" ? "proximity-bomb" : "breach-charge";
  const part = (size: [number, number, number], position: [number, number, number], material: THREE.Material) => {
    const mesh = new THREE.Mesh(box, material);
    mesh.scale.set(...size); mesh.position.set(...position); root.add(mesh);
    return mesh;
  };
  part([0.27, 0.17, 0.018], [0, 0, -BOMB_BODY.backOffset + 0.009], rubber);
  part([0.2, 0.11, 0.02], [0, 0, 0.052], steel);
  for (const x of [-0.103, 0.103]) {
    part([0.018, 0.15, 0.11], [x, 0, 0], steel);
    for (const y of [-0.058, 0.058]) {
      const screw = new THREE.Mesh(bolt, brass);
      screw.rotation.x = Math.PI / 2; screw.position.set(x, y, 0.059); root.add(screw);
    }
  }
  for (const x of [-0.069, -0.045, -0.021]) {
    const stripe = part([0.012, 0.035, 0.006], [x, -0.029, 0.066], brass);
    stripe.rotation.z = -0.45;
  }
  part([0.055, 0.043, 0.022], [-0.05, 0.025, 0.069], kind === "proximityBomb" ? cyan : red);
  if (kind === "proximityBomb") {
    const sensor = new THREE.Mesh(sensorGeometry, steel);
    sensor.rotation.x = Math.PI / 2; sensor.position.set(0.045, 0, 0.076); root.add(sensor);
    const lens = new THREE.Mesh(lensGeometry, cyan);
    lens.scale.z = 0.45; lens.position.set(0.045, 0, 0.09); root.add(lens);
  } else {
    const wire = new THREE.Mesh(wireGeometry, red);
    wire.position.set(0.043, 0, 0.069); root.add(wire);
    part([0.038, 0.045, 0.02], [0.043, 0, 0.067], brass);
  }
  const status = new THREE.Mesh(statusGeometry, safeStatus);
  status.name = "bomb-status"; status.position.set(-0.05, 0.028, 0.085); root.add(status);
  return root;
}

export function updateBombModel(model: THREE.Object3D, armed: boolean, seconds: number): void {
  const status = model.getObjectByName("bomb-status");
  if (status instanceof THREE.Mesh) {
    status.material = armed ? armedStatus : safeStatus;
    status.visible = !armed || Math.sin(seconds * 6) > -0.2;
  }
}
