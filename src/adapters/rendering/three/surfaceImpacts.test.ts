/// <reference types="node" />
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { Scene, type InstancedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { SurfaceImpacts, impactScale, waterContact } from "./surfaceImpacts";

const lake = { waterBodies: [{ id: "lake", kind: "lake", surfaceY: 2, waves: [],
  polygon: [[-5,-5],[5,-5],[5,5],[-5,5]] }] } as const;
const a = { x: 0, y: 3, z: 0 }, b = { x: 2, y: 1, z: 0 };

it("locates entry on a completed segment and ignores dry or obstructed shots", () => {
  expect(waterContact(lake,a,b,0)).toEqual({ x:1,y:2,z:0 });
  expect(waterContact({},a,b,0)).toBeUndefined();
  expect(waterContact(lake,a,{...b,y:2.1},0)).toBeUndefined();
  expect(waterContact(lake,{...a,z:9},{...b,z:9},0)).toBeUndefined();
  expect(impactScale(95)).toBeGreaterThan(impactScale(34));
});

it("loads Blender meshes, caps bursts, expires and clears on switching to dry maps", async () => {
  const bytes = readFileSync("art/effects/impact.glb");
  const asset = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,"");
  const scene = new Scene();
  const fx = new SurfaceImpacts(scene);
  await fx.load(asset.scene);
  const counts = () => scene.children.map(mesh => (mesh as InstancedMesh).count);
  fx.level = "low";
  for (let i=0;i<30;i++) fx.explosion(lake,{...a,visualPreset:"launcher"},0);
  fx.update(.1);
  expect(counts()).toEqual([16,16,64]);
  fx.update(3);
  expect(counts()).toEqual([0,0,0]);
  fx.entry(b,55);
  fx.update(.05);
  expect(counts()).toEqual([1,2,4]);
  fx.clear();
  fx.explosion({},a,0);
  fx.update(.1);
  expect(counts()).toEqual([0,0,0]);
});
