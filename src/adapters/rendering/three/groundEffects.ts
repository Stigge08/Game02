import * as T from "three";
import { softEffectTexture } from "./effectTextures";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import url from "../../../../art/effects/ground-impact.glb?url";
import type { ImpactMaterial } from "../../../../shared/groundImpact";
import type { WeaponEffectMessage } from "../../../../shared/protocol";

type Contact = Extract<WeaponEffectMessage,{kind:"surface-impact"}>;
type Shape = "Blade" | "Chip" | "Shard" | "Spark" | "Puff";
type Profile = { shape:Shape; colour:number; dust:number; spread:number };
const profiles:Record<ImpactMaterial,Profile> = {
  grass: {shape:"Blade", colour:0x83a440, dust:0x917349, spread:1},
  dirt: {shape:"Chip", colour:0x805133, dust:0xba885c, spread:.92},
  sand: {shape:"Chip", colour:0xe9bb79, dust:0xf8dba0, spread:1.45},
  snow: {shape:"Puff", colour:0xf4fcff, dust:0xc9e6ff, spread:1.18},
  rock: {shape:"Chip", colour:0x656369, dust:0x989590, spread:1.12},
  concrete: {shape:"Chip", colour:0xada99d, dust:0xd9d4c7, spread:.88},
  wood: {shape:"Blade", colour:0xe5ab62, dust:0xc79356, spread:1.16},
  metal: {shape:"Spark", colour:0xffae37, dust:0, spread:1.65},
  glass: {shape:"Shard", colour:0xbcecff, dust:0, spread:1.3},
};
// Face the camera like explosion smoke while keeping every dust layer in one draw.
function dustMaterial() {
  const material = new T.MeshBasicMaterial({
    map: softEffectTexture(true), transparent:true, depthWrite:false, toneMapped:false,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = "varying float dustAlpha;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", `
        vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
        mvPosition.xy += mat2(instanceMatrix) * position.xy;
        dustAlpha = instanceMatrix[2].z;
        gl_Position = projectionMatrix * mvPosition;
      `);
    shader.fragmentShader = "varying float dustAlpha;\n" + shader.fragmentShader.replace(
      "#include <color_fragment>", "#include <color_fragment>\n diffuseColor.a *= dustAlpha;");
  };
  return material;
}

type Burst = { hit:Contact; age:number; size:number; blast:boolean };
export class GroundEffects {
  private bursts:Burst[]=[];
  private batches = new Map<Shape,T.InstancedMesh>();
  private transform = new T.Object3D();
  private colour = new T.Color();

  async load(scene:T.Scene, capacity:number, root?:T.Object3D) {
    root ??= (await new GLTFLoader().loadAsync(url)).scene;
    for (const shape of ["Chip","Blade","Shard","Spark","Puff"] as const) {
      const mesh = root.getObjectByName(shape) as T.Mesh;
      const soft = shape==="Shard";
      const material = shape==="Puff" ? dustMaterial() : new T.MeshBasicMaterial({
        transparent:soft, depthWrite:!soft, opacity:.74, toneMapped:false});
      const geometry = shape==="Puff" ? new T.Sprite().geometry : mesh.geometry;
      const batch = new T.InstancedMesh(geometry,material,capacity);
      batch.count=0;
      batch.frustumCulled=false;
      batch.renderOrder=3;
      this.batches.set(shape,batch);
      scene.add(batch);
    }
  }

  emit(hit:Contact,size:number,blast:boolean,limit:number) {
    while (this.bursts.length>=limit) this.bursts.shift();
    this.bursts.push({hit,size,blast,age:0});
  }

  clear() {
    this.bursts.length=0;
    for (const batch of this.batches.values()) batch.count=0;
  }

  update(dt:number,drops:number) {
    if (!this.bursts.length || !this.batches.size) return;
    for (const batch of this.batches.values()) batch.count=0;
    for (let i=this.bursts.length-1;i>=0;i--) {
      const burst=this.bursts[i];
      const {hit:{point:p,direction:d,material},size:s,blast}=burst;
      const profile=profiles[material];
      const age = burst.age += dt;
      const lifetime = blast ? 1.45 : .84;
      if (age >= lifetime) { this.bursts.splice(i,1); continue; }
      const wood = material==="wood";
      const n = blast || wood ? drops : drops/2;
      for (let j=0;j<n;j++) {
        const dust = material==="snow" || (profile.dust!==0 && j%(wood ? 5 : 2)===0);
        const shape = dust ? "Puff" : wood && j%3===0 ? "Shard" : profile.shape;
        const batch = this.batches.get(shape)!;
        const angle = j*2.4+p.x+p.z;
        const variation = .5+.5*Math.cos(j*11+p.x);
        const obj = this.transform;
        if (dust) {
          const u = (age-.009*(j%5))/(lifetime*(.78+.21*variation));
          if (u<0 || u>=1) continue;
          const rise = 1-Math.pow(1-u,3);
          const r = s*profile.spread*(.06+.6*u)*Math.sin(j*4);
          const recoil = s*(.06+.23*rise);
          obj.position.set(p.x+Math.cos(angle)*r-d.x*recoil,
            p.y+s*(.08+rise*(.42+1.05*variation))-d.y*recoil,
            p.z+Math.sin(angle)*r-d.z*recoil);
          const width = s*(.42+1.35*Math.sqrt(u))*(.8+.38*variation);
          // The billboard has no depth. Its third scale component carries opacity.
          obj.scale.set(width,width*(1.55-.64*rise),.78*(1-u)**1.6);
          obj.rotation.set(0,0,angle+u*.58);
        } else {
          const u = age/((blast ? .96 : .46)*(.72+.28*variation));
          if (u>=1) continue;
          const r = s*profile.spread*u*(.25+.68*variation);
          const recoil = s*(.045+u*.52);
          const lift = s*5.6*u*(1-u)*(.55+.55*Math.abs(Math.cos(j)));
          obj.position.set(p.x+Math.cos(angle)*r-d.x*recoil,
            p.y+lift-d.y*recoil,p.z+Math.sin(angle)*r-d.z*recoil);
          const width = s*.084*(1-u*u);
          const stretch = wood ? 1.8+variation*2.4 : shape==="Spark" ? 3 : shape==="Blade" ? 1.9 : 1;
          obj.scale.set(width,width*stretch,width);
          obj.rotation.set(angle+u*5,angle,j+u*7);
        }
        obj.updateMatrix();
        batch.setColorAt(batch.count,this.colour.setHex(dust ? profile.dust : profile.colour)
          .multiplyScalar(.78+.36*Math.abs(Math.sin(j))));
        batch.setMatrixAt(batch.count++,obj.matrix);
      }
    }
    for (const batch of this.batches.values()) {
      if (!batch.count) continue;
      batch.instanceMatrix.needsUpdate=true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate=true;
    }
  }
}
