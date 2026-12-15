import * as THREE from "three";
import { expect, it } from "vitest";
import { advanceProjectileFlight, beginProjectileFlight } from "./projectileFlight";

const state = { x: 0, y: 1, z: -0.5, qx: 0, qy: 0, qz: 0, qw: 1 };

it("shows a new round at the muzzle without pulling it back toward an eye-origin sample", () => {
  const mesh = new THREE.Mesh();
  const muzzle = new THREE.Vector3(0.2, 0.8, -1.1);
  const flight = beginProjectileFlight(mesh, state, muzzle);
  const frame = 1 / 60;
  advanceProjectileFlight(flight, frame);
  advanceProjectileFlight(flight, frame);
  expect(mesh.position.toArray()).toEqual(muzzle.toArray());
  expect(flight.goal.toArray()).toEqual([0, 1, -0.5]);

  flight.goal.set(0, 1, -1.9);
  advanceProjectileFlight(flight, frame);
  expect(mesh.position.z).toBeLessThan(muzzle.z);
  expect(mesh.position.distanceTo(flight.goal)).toBeLessThan(muzzle.distanceTo(flight.goal));
  advanceProjectileFlight(flight, 0.05);
  expect(mesh.position.toArray()).toEqual(flight.goal.toArray());
});

it("starts a recovered round at its authoritative in-flight position", () => {
  const flight = beginProjectileFlight(new THREE.Mesh(), state);
  expect(flight.mesh.position.toArray()).toEqual([0, 1, -0.5]);
  flight.goal.z = -1;
  advanceProjectileFlight(flight, 0.05);
  expect(flight.mesh.position.z).toBe(-1);
});
