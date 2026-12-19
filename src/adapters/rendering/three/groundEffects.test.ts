/// <reference types="node" />
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { Matrix4, Scene, MeshBasicMaterial, type InstancedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { SurfaceImpacts } from "./surfaceImpacts";
import { createFlatMapTerrain, MAP_TERRAIN_MATERIALS } from "../../../../shared/mapTerrain";
import { groundCrossing, solidMaterial, terrainMaterial } from "../../../../shared/groundImpact";

const a = {x:0,y:3,z:0}, b = {x:0,y:0,z:0};
it("samples terrain crossings, painted weights, submerged beds and solid IDs", () => {
  const terrain = createFlatMapTerrain({originX:-5,originZ:-5,width:10,depth:10},
    {materialId:"rock",elevation:2});
  expect(groundCrossing({terrain},a,b,0)?.material).toBe("rock");
  expect(groundCrossing({terrain},a,{...b,y:2.5},0)).toBeUndefined();
  const materialWeights = Array.from({length:terrain.resolutionX*terrain.resolutionZ*5},(_,i)=>i%5===3?255:0);
  expect(terrainMaterial({...terrain,materialWeights},0,0)).toBe("sand");
  expect(groundCrossing({waterBodies:[{id:"lake",kind:"lake",surfaceY:1,waves:[],
    polygon:[[-1,-1],[1,-1],[1,1],[-1,1]]}]},a,b,0)).toBeUndefined();
  expect(["barrel-wood","steel","glass","wall"].map(id=>solidMaterial(id)))
    .toEqual(["wood","metal","glass","concrete"]);
});

it("renders every profile from the export and clears all batches", async () => {
  const data = Uint8Array.from(readFileSync("art/effects/ground-impact.glb"));
  const asset = await new GLTFLoader().parseAsync(data.buffer,"");
  const scene = new Scene(), fx = new SurfaceImpacts(scene);
  await fx.loadGround(asset.scene);
  const counts = () => scene.children.map(mesh=>(mesh as InstancedMesh).count);
  fx.level="low";
  for (const material of [...MAP_TERRAIN_MATERIALS,"metal","glass","wood","concrete"] as const) {
    fx.surface({kind:"surface-impact",shooterId:"test",point:b,direction:{x:0,y:-1,z:0},damage:60,material});
    fx.update(.04);
    expect(counts().reduce((a,b)=>a+b)).toBe(material==="wood" ? 8 : 4);
    if (material==="wood") expect(counts()).toEqual([0,4,2,0,2]);
    if (material==="dirt") {
      const dust = scene.children[4] as InstancedMesh;
      expect((dust.material as MeshBasicMaterial).map).toBeTruthy();
      const matrix = new Matrix4();
      dust.getMatrixAt(0,matrix);
      const alpha = matrix.elements[10];
      fx.update(.12);
      dust.getMatrixAt(0,matrix);
      expect(matrix.elements[10]).toBeLessThan(alpha);
      expect(matrix.elements[13]).toBeGreaterThan(.25);
      (scene.children[0] as InstancedMesh).getMatrixAt(0,matrix);
      expect(matrix.elements[13]).toBeGreaterThan(.4);
    }
    fx.clear();
  }
  for (let i=0;i<30;i++) fx.explosion({},b,0);
  fx.update(.04);
  expect(counts().reduce((a,b)=>a+b)).toBe(64);
  fx.update(2);
  expect(counts()).toEqual([0,0,0,0,0]);
});
