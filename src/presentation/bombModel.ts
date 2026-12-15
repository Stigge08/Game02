import * as THREE from "three";
import { BOMB_BODY, type AdhesiveBombKind } from "../../shared/explosives";
import { FieldAsset, HeldFieldAsset, hideFieldSurface } from "./fieldAssets";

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
type BombState = { armed: boolean; lit: boolean };
const bombs = new WeakMap<THREE.Object3D, { asset: FieldAsset; state: BombState; held?: HeldFieldAsset;
  safe?: THREE.Object3D; armed?: THREE.Object3D }>();
const grenades = new WeakMap<THREE.Mesh, FieldAsset>();

export function createBombModel(kind: AdhesiveBombKind, firstPerson = false): THREE.Mesh {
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
  const fallback = [...root.children];
  const state = { armed: false, lit: true };
  const id = kind === "proximityBomb" ? "proximity-charge" : "breach-charge";
  const configure = (model: THREE.Group) => {
    const entry = bombs.get(root)!;
    const indicator = model.getObjectByName("status_indicator");
    const safe = indicator?.getObjectByName("Amber_status_window");
    const armed = indicator?.getObjectByName("Second_status_window");
    if (!safe || !armed) return false;
    entry.safe = safe; entry.armed = armed;
    // The exported backing is +Z; replicated bombs put the backing at -Z.
    model.rotation.y = Math.PI;
    safe.visible = !state.armed;
    armed.visible = state.armed && state.lit;
    hideFieldSurface(root);
    for (const child of fallback) child.visible = false;
  };
  const held = firstPerson ? new HeldFieldAsset(id, root, configure) : undefined;
  const asset = held?.asset ?? new FieldAsset(id, root, configure);
  bombs.set(root, { asset, state, held });
  if (!held) asset.load();
  return root;
}

export function updateBombModel(model: THREE.Object3D, armed: boolean, seconds: number): void {
  const entry = bombs.get(model);
  const lit = !armed || Math.sin(seconds * 6) > -0.2;
  if (entry?.safe && entry.armed) {
    entry.safe.visible = !armed;
    entry.armed.visible = armed && lit;
  } else {
    const status = model.getObjectByName("bomb-status");
    if (status instanceof THREE.Mesh) {
      status.material = armed ? armedStatus : safeStatus;
      status.visible = lit;
    }
  }
  if (entry) {
    entry.state.armed = armed;
    entry.state.lit = lit;
  }
}

export function updateHeldBombModel(model: THREE.Object3D, selected: boolean, delta: number): void {
  bombs.get(model)?.held?.update(selected, delta);
}

export function deployHeldBombModel(model: THREE.Object3D): void {
  bombs.get(model)?.held?.play("deploy");
}

export function attachHandGrenadeModel(mesh: THREE.Mesh): void {
  const scale = mesh.scale.x;
  const asset = new FieldAsset("hand-grenade", mesh, (model) => {
    if (!model.getObjectByName("socket_release")) return false;
    // Undo the placeholder sphere's scaling so the grenade keeps its authored dimensions.
    model.scale.setScalar(1 / scale);
    hideFieldSurface(mesh);
  });
  grenades.set(mesh, asset);
  asset.load();
}

export function disposeFieldProjectile(mesh: THREE.Mesh): void {
  bombs.get(mesh)?.asset.dispose();
  grenades.get(mesh)?.dispose();
}
