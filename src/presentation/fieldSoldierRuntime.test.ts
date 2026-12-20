// @vitest-environment node
import { readFile } from "node:fs/promises";
import { beforeAll, expect, it } from "vitest";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FieldSoldierLibrary, FieldSoldierRuntime, type SoldierMotion } from "./fieldSoldierRuntime";
import { FieldSoldierKits } from "./fieldSoldierKits";
import { SOLDIER_CLASSES } from "../../shared/soldierClasses";
import type { FootSupportQueries } from "../game/characterFootPlant";
import { BASE_HQ_LADDERS } from "../../shared/baseHqLadders";
import { fieldLadderAnchors, type MapLadder } from "../../shared/mapLadders";
import { RAGDOLL_PARTS, RAGDOLL_JOINTS, ragdollJointAnchors } from "../../shared/ragdolls";

let library: FieldSoldierLibrary;
beforeAll(async () => {
  const data = await readFile(new URL("../../art/characters/field-soldier/field-soldier-motion.glb",import.meta.url));
  library = new FieldSoldierLibrary(await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,""));
});

function actor(probe: FootSupportQueries["probe"] = () => undefined, ladders: MapLadder[] = []) {
  const rig = new FieldSoldierRuntime(library);
  const weapon = new T.Group();
  const support = new T.Object3D();
  support.name = "weapon_support_grip";
  support.position.set(-.07,.04,-.15);
  weapon.add(support);
  const position = new T.Vector3(3,0,2);
  const input: SoldierMotion = { velocity: new T.Vector3(), yaw:0, grounded:true, aiming:true };
  const location = (name:string) => rig.root.getObjectByName(name)!.getWorldPosition(new T.Vector3());
  function advance(frames:number,slot=0) {
    for (let i=0;i<frames;i++) rig.update(1/60,position,input,slot,weapon,new T.Color(),true,probe,ladders,
      (_,local) => probe(local));
  }
  return { rig, input, position, location, advance };
}

it("keeps packs exclusive to supply roles and shares class geometry across both teams", async () => {
  const data = await readFile(new URL("../../art/characters/field-soldier/field-soldier-kits.glb",import.meta.url));
  const {scene} = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,"");
  library.kits = new FieldSoldierKits(scene,library.asset.scene);
  const blue = new FieldSoldierRuntime(library), red = new FieldSoldierRuntime(library);
  const skin = (actor:FieldSoldierRuntime,name:string) => actor.root.getObjectByName(name) as T.SkinnedMesh;
  const plates = new Set<T.BufferGeometry>();
  for (const {id} of SOLDIER_CLASSES) {
    expect(!!scene.getObjectByName("kit_"+id+"_pack")).toBe(id==="medic" || id==="support");
    for (const [actor,tint] of [[blue,0x4aa3df],[red,0xe15d59]] as const) {
      actor.detail(0,id);
      actor.update(.016,new T.Vector3(),{yaw:0,velocity:new T.Vector3(),grounded:true},
        -1,undefined,new T.Color(tint),actor===blue,()=>undefined);
      expect(skin(actor,"BallisticHelmet").visible).toBe(actor===blue);
      expect(skin(actor,"PlateCarrier").skeleton).toBe(skin(actor,"Fatigues").skeleton);
    }
    const plate = skin(blue,"PlateCarrier").geometry;
    plates.add(plate);
    expect(skin(red,"PlateCarrier").geometry).toBe(plate);
    const color = (a:FieldSoldierRuntime) => (skin(a,"Fatigues").material as T.MeshToonMaterial).color;
    expect(color(blue).b).toBeGreaterThan(color(red).b);
    expect(color(red).r).toBeGreaterThan(color(blue).r);
  }
  expect(plates.size).toBe(SOLDIER_CLASSES.length);
  for (const level of ["medium","low"]) {
    const bytes = await readFile(new URL("../../art/characters/field-soldier/field-soldier-"+level+".glb",import.meta.url));
    const lod = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,"");
    const base = new FieldSoldierLibrary(lod).levels[0];
    library.levels.push(base);
    for (const {id} of SOLDIER_CLASSES) {
      blue.detail(library.levels.length-1,id);
      for (const name of ["PlateCarrier","BallisticHelmet"]) {
        const mesh = skin(blue,name);
        expect(mesh.geometry).toBe(library.kits.geometry(id,name,base.get(name)!));
        expect(mesh.geometry.attributes.skinWeight.count).toBe(mesh.geometry.attributes.position.count);
      }
    }
  }
  blue.dispose();
  red.dispose();
  library.kits.dispose();
  library.kits = undefined;
});

it.each([
  ["sprint",0,-8.2,2.4],["forward",0,-5.2,2.15],["backward",0,5.2,1.75],
  ["left",-5.2,0,1.65],["right",5.2,0,1.65],
] as const)("keeps the first push and slows sustained %s steps", (_,x,z,cycles) => {
  const player = actor(), reference = actor();
  player.input.playerControlled = true;
  for (const a of [player,reference]) a.input.velocity = {x,y:0,z};
  let lifts = 0, raised = false;
  for (let frame=0;frame<270;frame++) {
    player.position.addScaledVector(new T.Vector3(x,0,z),1/60);
    player.advance(1);
    const foot = player.location("foot-right");
    if (frame<6) {
      reference.position.copy(player.position);
      reference.advance(1);
      expect(foot.distanceTo(reference.location("foot-right"))).toBeLessThan(.001);
    }
    if (frame>=30 && !raised && foot.y>.14) lifts++;
    raised = foot.y>.14;
  }
  expect(Math.abs(lifts-4*cycles)).toBeLessThan(1);
  player.rig.dispose();
  reference.rig.dispose();
});

it.each(["upper-arm-right","lower-leg-left","head"] as const)("layers directional %s hits over locomotion", part => {
  const left=actor(), right=actor();
  for (const [a,x] of [[left,-1],[right,1]] as const) {
    a.input.inPlace=true;
    a.input.velocity.z=-3;
    a.advance(10);
    a.rig.react(part,{x,y:0,z:0},1);
    a.advance(4);
  }
  const angle = () => left.rig.root.getObjectByName(part)!.quaternion
    .angleTo(right.rig.root.getObjectByName(part)!.quaternion);
  expect(angle()).toBeGreaterThan(.25);
  left.advance(24);
  right.advance(24);
  expect(angle()).toBeLessThan(.002);
  left.rig.dispose();
  right.rig.dispose();
});

it("alternates planted boots under fluctuating bot snapshot speeds", () => {
  const a = actor(p => ({id:1,position:{...p,y:0},normal:{x:0,y:1,z:0},origin:{x:0,y:0,z:0},
    rotation:{x:0,y:0,z:0,w:1}}));
  const traces: T.Vector3[][] = [[],[]];
  for (let frame=0; frame<120; frame++) {
    a.input.velocity.z = frame%4<2 ? -2.05 : -4.1;
    a.position.z += a.input.velocity.z/60;
    a.advance(1);
    if (frame>=20) {
      traces[0].push(a.location("foot-left"));
      traces[1].push(a.location("foot-right"));
    }
  }
  for (const trace of traces) {
    expect(trace.filter(p => p.y>.16).length).toBeGreaterThan(15);
    expect(trace.filter((p,i) => i>0 && p.y<.095 && p.distanceTo(trace[i-1])<.005).length).toBeGreaterThan(15);
  }
  a.rig.dispose();
});

it("keeps joint anchors coincident and the visible skeleton continuous during handoff", () => {
  const a = actor();
  a.input.yaw = .7;
  a.input.velocity.z = -4;
  a.advance(18);
  const parts = new Map(RAGDOLL_PARTS.map(({name}) => [name,new T.Mesh()] as const));
  const pose = RAGDOLL_PARTS.map(({name}) => a.location(name));
  a.rig.capture(parts);
  for (const joint of RAGDOLL_JOINTS) {
    const anchors = ragdollJointAnchors(joint);
    const parent = parts.get(joint.parent)!, child = parts.get(joint.child)!;
    expect(parent.localToWorld(new T.Vector3().copy(anchors.parent))
      .distanceTo(child.localToWorld(new T.Vector3().copy(anchors.child)))).toBeLessThan(.0001);
  }
  a.rig.follow(parts);
  RAGDOLL_PARTS.forEach(({name},i) => expect(a.location(name).distanceTo(pose[i])).toBeLessThan(.001));
  parts.get("pelvis")!.position.y -= .35;
  a.rig.follow(parts);
  const fallen = a.location("pelvis");
  a.advance(1);
  expect(a.location("pelvis").distanceTo(fallen)).toBeLessThan(.001);
  a.advance(75);
  expect(a.rig.inTransition).toBe(false);
  a.rig.dispose();
});

it("keeps grips aligned through movement and recoil without sharing poses across actors", () => {
  const a = actor(), b = actor();
  a.input.yaw = .7;
  a.input.inPlace = true;
  a.input.pitch = .18;
  a.input.velocity.z = -5;
  a.advance(20);
  b.advance(1);
  const still = b.location("foot-left");
  const foot = a.location("foot-left");
  expect(a.location("socket_weapon-right").distanceTo(a.rig.grip.getWorldPosition(new T.Vector3()))).toBeLessThan(.001);
  expect(a.location("socket_weapon-left").distanceTo(a.location("weapon_support_grip"))).toBeLessThan(.01);
  a.rig.fire();
  a.advance(6);
  expect(a.rig.grip.rotation.x).toBeGreaterThan(.18);
  expect(a.location("foot-left").distanceTo(foot)).toBeGreaterThan(.04);
  expect(b.location("foot-left").distanceTo(still)).toBeLessThan(.001);
  a.rig.dispose();
  b.rig.dispose();
});

it.each(["official", "custom"])("uses shared surface probes and releases both hands on %s ladders", source => {
  const rise = source === "official" ? .045 : .095;
  const ladder = source === "official" ? BASE_HQ_LADDERS[0] : {
    id:"custom", supports:[], ...fieldLadderAnchors({ position:[3,0,2],rotation:[0,-.8,0],scale:[1,1,1] })!,
  };
  const a = actor(p => ({ id:1, position:{ ...p, y:rise }, normal:{x:0,y:1,z:0},
    origin:{x:0,y:0,z:0}, rotation:{x:0,y:0,z:0,w:1} }),[ladder]);
  a.position.copy(ladder.mount);
  a.advance(30);
  expect(a.location("foot-left").y).toBeCloseTo(.09+rise,3);
  a.input.climbing=true;
  a.input.grounded=false;
  a.advance(30);
  expect(a.rig.grip.visible).toBe(false);
  expect(a.rig.root.rotation.y).toBeCloseTo(Math.atan2(ladder.outward.x,ladder.outward.z));
  const hand = a.location("hand-left");
  a.position.y += .10;
  a.advance(1);
  expect(a.location("hand-left").distanceTo(hand)).toBeLessThan(.005);
  a.input.climbing=false;
  a.input.grounded=true;
  a.advance(30);
  expect(a.rig.grip.visible).toBe(true);
  a.rig.dispose();
});
