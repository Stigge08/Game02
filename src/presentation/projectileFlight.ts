import * as THREE from "three";

type Snapshot = { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number };

export type ProjectileFlight = {
  mesh: THREE.Mesh;
  goal: THREE.Vector3;
  departure?: { forward: THREE.Vector3; firstFrame: boolean };
};

export function beginProjectileFlight(mesh: THREE.Mesh, snapshot: Snapshot, muzzle?: THREE.Vector3): ProjectileFlight {
  const goal = new THREE.Vector3(snapshot.x, snapshot.y, snapshot.z);
  mesh.position.copy(muzzle ?? goal);
  const departure = muzzle && {
    forward: new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(snapshot.qx, snapshot.qy, snapshot.qz, snapshot.qw)),
    firstFrame: true,
  };
  return { mesh, goal, departure };
}

export function advanceProjectileFlight(flight: ProjectileFlight, delta: number): void {
  const { mesh, goal, departure } = flight;
  if (departure) {
    if (departure.firstFrame) {
      departure.firstFrame = false;
      return;
    }
    // The authoritative round may start behind the visual muzzle. Never pull the mesh back into the barrel.
    const { x, y, z } = departure.forward;
    const ahead = (goal.x - mesh.position.x) * x + (goal.y - mesh.position.y) * y + (goal.z - mesh.position.z) * z;
    if (ahead <= 0) return;
    flight.departure = undefined;
  }
  mesh.position.lerp(goal, Math.min(1, delta * 20));
}
