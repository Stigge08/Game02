import * as T from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { FieldSoldierKits, uniformColor } from "./fieldSoldierKits";
import type { SoldierClassId } from "../../shared/soldierClasses";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import mediumUrl from "../../art/characters/field-soldier/field-soldier-medium.glb?url";
import lowUrl from "../../art/characters/field-soldier/field-soldier-low.glb?url";
import { RAGDOLL_JOINTS, RAGDOLL_PARTS, ragdollJointAnchors, type RagdollPartName } from "../../shared/ragdolls";
import motionUrl from "../../art/characters/field-soldier/field-soldier-motion.glb?url";
import type { RagdollMovementInput } from "../game/ragdollAnimation";
import { newFootContact, releaseContact, updateFootContact, type FootSupportQueries } from "../game/characterFootPlant";
import { CHARACTER_ANIMATION_TUNING as tuning } from "../game/characterAnimationTuning";
import { PUNCH } from "../../shared/melee";
import { nearMapLadder, type MapLadder } from "../../shared/mapLadders";

type Point = { x: number; y: number; z: number };
const { clamp } = T.MathUtils;
const point = (o: T.Object3D) => o.getWorldPosition(new T.Vector3());
const rotation = (o: T.Object3D) => o.getWorldQuaternion(new T.Quaternion());
const up = new T.Vector3(0, 1, 0);
// Stance distance and contact fraction from animate_field_soldier.py.
const strides: Record<string, [number,number]> = {
  Walk:[.705,.50], Run:[.54,.39], Sprint:[.61,.32], Backpedal:[.36,.62],
  StrafeLeft:[.23,.60], StrafeRight:[.23,.60], CrouchWalk:[.34,.64],
};
// Full left/right cycles per second for sustained human movement.
const playerCadence: Record<string,number> = {
  Sprint:2.4, Run:2.15, Walk:1.85, StrafeLeft:1.65, StrafeRight:1.65, Backpedal:1.75,
};

// Keep the elbow or knee on the bend plane chosen by the authored pose.
function reach(end: T.Object3D, goal: T.Vector3) {
  const mid = end.parent!, start = mid.parent!;
  const a = point(start), b = point(mid), c = point(end);
  const l = a.distanceTo(b), r = b.distanceTo(c);
  const ray = goal.clone().sub(a);
  const d = clamp(ray.length(), Math.abs(l-r)+.001, l+r-.001);
  ray.normalize();
  const along = (l*l-r*r+d*d)/(2*d);
  const pole = b.clone().sub(a);
  pole.addScaledVector(ray, -pole.dot(ray)).normalize();
  const bend = ray.clone().multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0,l*l-along*along)));
  const orient = (joint: T.Object3D, from: T.Vector3, to: T.Vector3) => {
    const delta = new T.Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
    joint.quaternion.copy(rotation(joint.parent!).invert().multiply(delta).multiply(rotation(joint)));
  };
  const wrist = rotation(end);
  orient(start,b.sub(a),bend.clone());
  orient(mid,point(end).sub(point(mid)),ray.multiplyScalar(d).sub(bend));
  end.quaternion.copy(rotation(mid).invert().multiply(wrist));
}

export class FieldSoldierLibrary {
  readonly staticRotations = new Map<string,T.Quaternion>();
  kits?: FieldSoldierKits;
  readonly clips = new Map<string,T.AnimationClip>();
  readonly levels: Map<string,T.BufferGeometry>[] = [];
  readonly gear = new T.MeshToonMaterial({ vertexColors:true });
  static async load() {
    const loader = new GLTFLoader();
    const library = new FieldSoldierLibrary(await loader.loadAsync(motionUrl));
    const kits = FieldSoldierKits.load(library.asset.scene).catch(error => {
      console.warn("Using standard soldier equipment",error);
      return undefined;
    });
    await Promise.all([mediumUrl,lowUrl].map(async (url,i) => {
      try { library.levels[i+1] = library.combine((await loader.loadAsync(url)).scene); }
      catch (error) { console.warn("Soldier detail level unavailable",error); }
    }));
    library.kits = await kits;
    return library;
  }
  private combine(scene:T.Group) {
    const pieces = new Map<string,T.BufferGeometry>();
    const gear:T.SkinnedMesh[] = [];
    scene.traverse(node => {
      if (!(node instanceof T.SkinnedMesh)) return;
      if (["Fatigues","BallisticHelmet","PlateCarrier"].includes(node.name)) pieces.set(node.name,node.geometry);
      else gear.push(node);
    });
    const combined = mergeGeometries(gear.map(mesh => mesh.geometry));
    if (!combined) throw new Error("Incompatible soldier geometry");
    gear[0].geometry = combined;
    pieces.set(gear[0].name,combined);
    for (const mesh of gear.slice(1)) mesh.removeFromParent();
    return pieces;
  }
  constructor(readonly asset: Pick<GLTF,"scene"|"animations">) {
    this.levels.push(this.combine(asset.scene));
    // Bake shared constant rotations once, including finger curls. A future
    // clip that animates a finger automatically returns it to mixer control.
    for (const track of asset.animations[0]?.tracks ?? []) {
      if (!track.name.endsWith(".quaternion")) continue;
      const name = track.name.split(".")[0];
      if (name.startsWith("socket_")) continue;
      if (asset.animations.every(clip => clip.tracks.find(t=>t.name===track.name)?.values
        .every((v,i)=>Math.abs(v-track.values[i%4])<.00005))) {
        this.staticRotations.set(name,new T.Quaternion().fromArray(track.values));
      }
    }
    for (const clip of asset.animations) {
      // The hips and legs keep moving independently of the weapon action.
      for (const layer of ["upper","lower"]) {
        const key = layer + clip.name;
        const tracks = clip.tracks.filter(track => {
          const lower = /^(root|pelvis|upper-leg-|lower-leg-|foot-|toe-)/.test(track.name);
          return (layer === "lower") === lower && (track.name === "pelvis.position" ||
            (track.name.endsWith(".quaternion") && !track.name.startsWith("socket_") &&
              !this.staticRotations.has(track.name.split(".")[0])));
        });
        this.clips.set(key,new T.AnimationClip(key,clip.duration,tracks));
      }
    }
  }
}

export type SoldierMotion = RagdollMovementInput & { climbing?: boolean; reloadDuration?: number; playerControlled?: boolean };

export class FieldSoldierRuntime {
  readonly root: T.Object3D;
  readonly grip = new T.Group();
  private readonly mixer: T.AnimationMixer;
  private readonly cloth = new T.MeshToonMaterial({ vertexColors:true });
  private readonly skins:T.SkinnedMesh[] = [];
  private level = -1;
  private role?: SoldierClassId;
  private readonly bind = new Map<RagdollPartName,T.Quaternion>();
  private recovery?: { position:T.Vector3; rotations:Map<T.Object3D,T.Quaternion>; elapsed:number; pelvis:T.Vector3 };
  private following = false;
  private readonly impacts = new Map<RagdollPartName,{age:number;axis:T.Vector3;angle:number}>();
  private readonly impulseRotation = new T.Quaternion();
  private readonly bodyOffset = new T.Vector3();
  private readonly bodyBasis = new T.Quaternion();
  private readonly bones = new Map<string,T.Bone>();
  private readonly actions = new Map<string,T.AnimationAction>();
  private readonly restore = new Map<T.Object3D,T.Quaternion>();
  private lastGait = "";
  private lastUpper = "";
  private gaitTime = 0;
  private phase = 0;
  private travelSpeed = 0;
  private movingTime = 0;
  private strideExtension = 0;
  private previousFeet?: T.Vector3;
  private readonly contacts = [newFootContact(),newFootContact()];
  private readonly releaseOffsets = [new T.Vector3(),new T.Vector3()];
  private upperTime = 0;
  private recoil = Infinity;
  private swap = Infinity;
  private raise = Infinity;
  private reload = 0;
  private reloading = false;
  private airborne = false;
  private landing = 0;
  private climbPhase = 0;
  private lastHeight?: number;
  private lastSlot?: number;
  private corrections = [0,0];

  constructor(private readonly library: FieldSoldierLibrary) {
    this.root = clone(library.asset.scene);
    this.mixer = new T.AnimationMixer(this.root);
    this.root.traverse(node => {
      if (node instanceof T.Bone) this.bones.set(node.name,node);
      if (node instanceof T.SkinnedMesh) {
        this.skins.push(node);
        node.material = node.name === "Fatigues" ? this.cloth : library.gear;
        // Include reaches and lifted boots without recomputing skinned bounds each frame.
        node.boundingSphere = new T.Sphere(new T.Vector3(0,.9,0),1.45);
      }
    });
    this.root.add(this.grip);
    for (const {name} of RAGDOLL_PARTS) {
      const bone = this.bones.get(name)!;
      const basis = rotation(bone);
      // The physics capsules hang vertically. Correct the authored A-pose.
      if (/^(upper|lower)-/.test(name)) {
        const axis = new T.Vector3(0,1,0).applyQuaternion(basis);
        basis.premultiply(new T.Quaternion().setFromUnitVectors(axis,new T.Vector3(0,-1,0)));
      }
      this.bind.set(name,basis);
    }
    // SkeletonUtils creates a skeleton per mesh. All sections use the same bind order.
    for (const skin of this.skins) skin.skeleton = this.skins[0].skeleton;
    for (const [name,bone] of this.bones) {
      const fixed = library.staticRotations.get(name);
      if (fixed) bone.quaternion.copy(fixed);
      else if (!name.startsWith("socket_")) this.restore.set(bone,bone.quaternion.clone());
    }
  }

  fire() { this.recoil = 0; }

  movementState() {
    switch (this.lastGait) {
      case "Idle": return "idle";
      case "Run": case "Sprint": return "run";
      case "CrouchWalk": case "Crouch": return "crouch";
      case "Jump": return "jump";
      case "Fall": return "fall";
      case "Land": return "landing";
      default: return "walk";
    }
  }

  react(part:RagdollPartName,direction:Point,strength:number,blast=false) {
    const add = (name:RagdollPartName,scale:number) => {
      const limb = name.includes("-") && !name.startsWith("foot");
      const axis = new T.Vector3().crossVectors(up,new T.Vector3().copy(direction));
      if (limb) axis.negate();
      if (axis.lengthSq()<.001) axis.set(1,0,0);
      axis.normalize();
      this.impacts.set(name,{age:0,axis,angle:Math.min(.48,strength*scale)});
    };
    add(part,part==="head" ? .32 : part==="chest" || part==="pelvis" ? .16 : .27);
    if (blast) {
      add("pelvis",.09);
      add("head",.13);
      for (const side of ["left","right"] as const) {
        add(`upper-arm-${side}`,.24);
        add(`upper-leg-${side}`,.12);
      }
    }
  }

  private applyImpacts(dt:number) {
    for (const [part,impact] of this.impacts) {
      impact.age+=dt;
      if (impact.age>=.34) { this.impacts.delete(part); continue; }
      const bone = this.bones.get(part)!;
      const weight = T.MathUtils.smoothstep(impact.age,0,.055)*(1-T.MathUtils.smoothstep(impact.age,.055,.34));
      const parent = rotation(bone.parent!);
      this.impulseRotation.setFromAxisAngle(impact.axis,impact.angle*weight);
      bone.quaternion.premultiply(parent.clone().invert().multiply(this.impulseRotation).multiply(parent));
    }
  }

  detail(level:number, role?:SoldierClassId) {
    if (!this.library.levels[level]) level=0;
    if (level===this.level && role===this.role) return;
    for (const skin of this.skins) {
      const base = this.library.levels[level].get(skin.name)!;
      skin.geometry = role && this.library.kits ? this.library.kits.geometry(role,skin.name,base) : base;
    }
    this.role = role;
    this.level = level;
  }

  // Sample the actual skin joints for hit queries. Constraint-aligned centres
  // are only needed once when the physics simulation takes ownership.
  updateProxies(parts:Map<RagdollPartName,T.Mesh>) {
    this.root.updateWorldMatrix(true,true);
    for (const [name,mesh] of parts) {
      const bone = this.bones.get(name)!;
      mesh.position.setFromMatrixPosition(bone.matrixWorld);
      mesh.quaternion.setFromRotationMatrix(bone.matrixWorld)
        .multiply(this.bodyBasis.copy(this.bind.get(name)!).invert());
      const offset = this.bodyOffset;
      if (name==="pelvis") offset.set(0,.11,0);
      else if (name==="chest") offset.set(0,.07,0);
      else if (name==="head") offset.set(0,.07,0);
      else if (name.startsWith("foot")) offset.set(0,-.055,-.045);
      else if (name.startsWith("hand")) offset.set(0,-.04,0);
      else offset.set(0,name.includes("leg") ? -.19 : -.14,0);
      mesh.position.add(offset.applyQuaternion(mesh.quaternion));
      mesh.updateMatrixWorld();
    }
  }

  // Place every child from its parent's joint anchor, avoiding stretched constraints
  // when the Blender and collider segment lengths differ.
  capture(parts:Map<RagdollPartName,T.Mesh>) {
    if (this.following) return;
    for (const [name,mesh] of parts) {
      mesh.quaternion.copy(rotation(this.bones.get(name)!)).multiply(this.bind.get(name)!.clone().invert());
    }
    const hips = parts.get("pelvis")!;
    hips.position.copy(point(this.bones.get("pelvis")!)).add(new T.Vector3(0,.11,0).applyQuaternion(hips.quaternion));
    for (const joint of RAGDOLL_JOINTS) {
      const parent = parts.get(joint.parent)!, child = parts.get(joint.child)!;
      const anchors = ragdollJointAnchors(joint);
      child.position.copy(parent.position).add(new T.Vector3().copy(anchors.parent).applyQuaternion(parent.quaternion))
        .sub(new T.Vector3().copy(anchors.child).applyQuaternion(child.quaternion));
    }
  }

  follow(parts:Map<RagdollPartName,T.Mesh>, weapon?:T.Group) {
    if (!this.following) {
      this.recovery = undefined;
      this.following = true;
      this.impacts.clear();
      if (weapon) this.bones.get("hand-right")!.attach(this.grip);
    }
    const hips = parts.get("pelvis")!;
    const target = new T.Vector3(0,-.11,0).applyQuaternion(hips.quaternion).add(hips.position);
    this.root.position.add(target.sub(point(this.bones.get("pelvis")!)));
    for (const {name} of RAGDOLL_PARTS) {
      const bone = this.bones.get(name)!;
      bone.quaternion.copy(rotation(bone.parent!).invert()).multiply(parts.get(name)!.quaternion).multiply(this.bind.get(name)!);
    }
  }

  get inTransition() { return this.following || !!this.recovery || this.impacts.size>0; }

  private sample(layer: string, name: string, time: number, loop: boolean, dt: number) {
    const key = layer+name;
    let active = this.actions.get(key);
    if (!active) {
      active = this.mixer.clipAction(this.library.clips.get(key)!);
      active.paused = true;
      active.setEffectiveWeight(0).play();
      this.actions.set(key,active);
    }
    const duration = active.getClip().duration;
    active.time = loop ? T.MathUtils.euclideanModulo(time,duration) : Math.min(time,duration);
    const blend = !this.lastGait ? 1 : 1-Math.exp(-dt*(name==="Fire" ? 65 : 19));
    for (const [id,action] of this.actions) {
      if (!id.startsWith(layer)) continue;
      const weight = T.MathUtils.lerp(action.weight,action===active ? 1 : 0,blend);
      if (action!==active && weight < .001) {
        action.stop();
        this.actions.delete(id);
      } else action.setEffectiveWeight(weight);
    }
  }

  update(dt: number, pos: Point, input: SoldierMotion, slot: number, weapon: T.Group | undefined,
    tint: T.Color, helmet: boolean, probe: FootSupportQueries["probe"], ladders: readonly MapLadder[] = [],
    resolve?: FootSupportQueries["resolve"]) {
    if (this.following) {
      this.following = false;
      this.root.add(this.grip);
      this.grip.quaternion.identity();
      const rotations = new Map<T.Object3D,T.Quaternion>();
      for (const bone of [this.root,...this.bones.values()]) rotations.set(bone,bone.quaternion.clone());
      this.recovery = this.root.position.distanceTo(pos)<tuning.teleportDistance
        ? { position:this.root.position.clone(), rotations, elapsed:0, pelvis:this.bones.get("pelvis")!.position.clone() } : undefined;
      this.mixer.stopAllAction();
      this.actions.clear();
      this.lastGait = "";
      this.recoil = this.swap = Infinity;
      this.reload = 0;
    }
    const { velocity:v, yaw, climbing, punchElapsed } = input;
    // Measure actual travel across deferred frames. Snapshot velocity can oscillate
    // between zero and twice the gait threshold while a bot is moving steadily.
    const displacement = this.previousFeet && Math.hypot(pos.x-this.previousFeet.x,pos.z-this.previousFeet.z);
    const reset = displacement===undefined || displacement>tuning.teleportDistance || input.discontinuity;
    this.previousFeet ??= new T.Vector3();
    this.previousFeet.copy(pos);
    const travel = reset || input.inPlace ? Math.hypot(v.x,v.z)*dt : displacement;
    const instant = dt>0 ? travel/dt : 0;
    this.travelSpeed += (instant-this.travelSpeed)*(reset ? 1 : 1-Math.exp(-dt*13));
    const distance = this.travelSpeed;
    if (reset) this.contacts.forEach(releaseContact);
    const forward = v.x*Math.sin(yaw)-v.z*Math.cos(yaw);
    const right = v.x*Math.cos(yaw)+v.z*Math.sin(yaw);
    const moving = distance > tuning.movementDeadZone;
    const dy = this.lastHeight === undefined ? 0 : pos.y-this.lastHeight;
    this.lastHeight = pos.y;
    this.root.position.copy(pos);
    const ladder = climbing && ladders.find(l => nearMapLadder(l,pos) &&
      pos.y >= l.mount.y-.2 && pos.y <= l.exit.y+.2);
    this.root.rotation.y = ladder ? Math.atan2(ladder.outward.x,ladder.outward.z) : -yaw;
    uniformColor(this.cloth,tint);
    this.root.getObjectByName("BallisticHelmet")!.visible = helmet;
    if (this.airborne && input.grounded) this.landing = tuning.landingDuration;
    this.airborne = !input.grounded && !climbing;
    let gait = "Idle", rate = 1, loop = true;
    if (climbing) {
      this.climbPhase = T.MathUtils.euclideanModulo(this.climbPhase+dy/.56,1);
      gait = dy<0 || (!dy && this.lastGait==="ClimbDown") ? "ClimbDown" : "ClimbUp";
    } else if (this.airborne) {
      gait = v.y > 0 ? "Jump" : "Fall";
      loop = gait==="Fall";
    } else if (this.landing>0) {
      gait = "Land"; loop = false; rate = .7/tuning.landingDuration;
    } else if (input.crouching) {
      gait = moving ? "CrouchWalk" : "Crouch";
    } else if (moving) {
      const sprint = tuning.runSpeed + (this.lastGait==="Sprint" ? -1 : 1)*tuning.runHysteresis;
      const run = this.lastGait==="Run" || this.lastGait==="Sprint" ? 3.42 : 3.85;
      gait = instant<tuning.movementDeadZone && strides[this.lastGait] ? this.lastGait
        : Math.abs(right)>Math.abs(forward)*(this.lastGait.startsWith("Strafe") ? .85 : 1.15)
        ? (right<0 ? "StrafeLeft" : "StrafeRight")
        : forward<0 ? "Backpedal" : distance>sprint ? "Sprint" : distance>run ? "Run" : "Walk";
    }
    this.landing = Math.max(0,this.landing-dt);
    this.movingTime = input.playerControlled && moving && input.grounded && !climbing && !reset
      ? this.movingTime+dt : 0;
    this.strideExtension = 0;
    if (gait!==this.lastGait) this.gaitTime = 0;
    if (climbing) this.gaitTime = (gait==="ClimbUp" ? this.climbPhase : 1-this.climbPhase)
      *this.library.clips.get("lower"+gait)!.duration;
    else if (strides[gait]) {
      const [stride,stance] = strides[gait];
      const direction = gait==="CrouchWalk" && forward<0 ? -1 : 1;
      // Preserve the initial push on a tap. Ease into longer strides for held input.
      const sustained = T.MathUtils.smoothstep(this.movingTime,.10,.28);
      const limit = T.MathUtils.lerp(3.25,playerCadence[gait] ?? 3.25,sustained);
      const cycles = Math.min(travel*stance/stride,dt*limit);
      if (playerCadence[gait]) {
        const extra = Math.max(0,distance*stance/limit-stride);
        this.strideExtension = sustained*Math.min(gait.startsWith("Strafe") ? .065 : .105,extra/2);
      }
      this.phase = T.MathUtils.euclideanModulo(this.phase+direction*cycles,1);
      this.gaitTime = this.phase*this.library.clips.get("lower"+gait)!.duration;
    } else this.gaitTime += dt*rate;
    this.sample("lower",gait,this.gaitTime,loop,dt);

    if (this.lastSlot!==undefined && slot>=0 && this.lastSlot>=0 && slot!==this.lastSlot) this.swap=0;
    if (slot>=0 && (this.lastSlot===-1 || this.lastGait.startsWith("Climb") && !climbing)) this.raise=0;
    this.lastSlot = slot;
    if (!input.reloadDuration) this.reload=0;
    else if (!this.reloading) this.reload=input.reloadDuration;
    this.reloading = !!input.reloadDuration;
    let upper = gait, time = this.gaitTime, repeat = loop;
    if (!climbing && punchElapsed!==undefined) {
      upper="Melee"; time=punchElapsed/PUNCH.durationSeconds*.8; repeat=false;
    } else if (!climbing && slot>=0) {
      repeat=false;
      if (this.recoil<.3) { upper="Fire"; time=this.recoil; }
      else if (this.reload>0 && input.reloadDuration) {
        upper="Reload"; time=2.2*(1-this.reload/input.reloadDuration);
      } else if (this.swap<1.1) { upper="SwitchWeapon"; time=this.swap; }
      else if (this.raise<.4) { upper="Raise"; time=this.raise; }
      else {
        upper="Aim"; repeat=true;
        this.upperTime = (this.lastUpper===upper ? this.upperTime : 0)+dt;
        time=this.upperTime;
      }
    }
    // The draw clip ends with the hands together at the pistol grip.
    const pistolReady = slot===1 && (upper==="Aim" || upper==="Fire");
    if (pistolReady) this.sample("upper","SwitchWeapon",this.library.clips.get("upperSwitchWeapon")!.duration,false,dt);
    else this.sample("upper",upper,time,repeat,dt);
    this.lastGait=gait;
    this.lastUpper=upper;
    this.recoil+=dt;
    this.swap+=dt;
    this.raise+=dt;
    this.reload=Math.max(0,this.reload-dt);
    for (const [bone,q] of this.restore) bone.quaternion.copy(q);
    this.mixer.update(0);
    for (const [bone,q] of this.restore) q.copy(bone.quaternion);
    this.plant(input,probe,dt,resolve);
    if (this.recovery) {
      const weight = T.MathUtils.smoothstep(this.recovery.elapsed,0,tuning.downedRecoveryDuration);
      this.root.position.lerp(this.recovery.position,1-weight);
      this.bones.get("pelvis")!.position.lerp(this.recovery.pelvis,1-weight);
      for (const [bone,q] of this.recovery.rotations) bone.quaternion.slerp(q,1-weight);
      this.recovery.elapsed += dt;
      if (weight>=1) this.recovery=undefined;
    }
    if (this.impacts.size) this.applyImpacts(dt);
    this.grip.visible = !climbing && slot>=0;
    if (!weapon || !this.grip.visible) return;
    if (weapon.parent!==this.grip) this.grip.add(weapon);
    const pitch = clamp(input.pitch ?? 0,-1.35,1.35);
    const carry = upper==="Aim" && !input.aiming ? (gait==="Sprint" ? -.48 : -.16) : 0;
    const chest = this.bones.get("chest")!;
    // Let the shoulders counter the pelvis while carrying a weapon.
    const walking = this.actions.get("lowerWalk")?.weight ?? 0;
    if (walking) {
      const counter = -.18*Math.cos(this.phase*Math.PI*2+.12)*walking;
      const parent = rotation(chest.parent!);
      chest.quaternion.premultiply(parent.clone().invert()
        .multiply(new T.Quaternion().setFromAxisAngle(up,counter)).multiply(parent));
    }
    chest.rotateX((pitch+carry)*.62);
    const palm = this.bones.get("socket_weapon-right")!;
    this.grip.position.copy(this.root.worldToLocal(point(palm)));
    this.grip.rotation.x=pitch+carry+(upper==="Fire" ? .105*Math.sin(Math.PI*time/.3) : 0);
    const support = weapon.getObjectByName("weapon_support_grip");
    if (support && !this.impacts.has("upper-arm-left") && !this.impacts.has("lower-arm-left") &&
        (upper==="Aim" || upper==="Fire")) {
      const hand = this.bones.get("hand-left")!;
      const palmOffset = point(this.bones.get("socket_weapon-left")!).sub(point(hand));
      reach(hand,point(support).sub(palmOffset));
    }
  }

  private plant(input: SoldierMotion, probe: FootSupportQueries["probe"], dt: number,
    resolve?: FootSupportQueries["resolve"]) {
    if (!input.grounded || input.climbing || input.inPlace) {
      this.contacts.forEach(releaseContact);
      this.releaseOffsets.forEach(offset=>offset.set(0,0,0));
      this.corrections.fill(0);
      return;
    }
    for (const [i,side] of ["left","right"].entries()) {
      const foot = this.bones.get("foot-"+side)!;
      const target = point(foot);
      const lift = target.y-this.root.position.y-.09;
      target.y = this.root.position.y;
      const contact = this.contacts[i], offset = this.releaseOffsets[i];
      const stance = strides[this.lastGait]?.[1];
      const phase = (this.phase+(i===0 ? .5 : 0))%1;
      // Reach ahead at contact and follow through behind the hips at toe-off.
      // Keep side steps short enough that the boots don't cross.
      const extension = this.strideExtension;
      if (extension && stance) {
        const angle = input.yaw + (this.lastGait==="Backpedal" ? Math.PI :
          this.lastGait==="StrafeLeft" ? -Math.PI/2 : this.lastGait==="StrafeRight" ? Math.PI/2 : 0);
        const swing = T.MathUtils.smoothstep(phase,stance,1);
        let shift = extension*(1-2*Math.min(phase/stance,1)+2*swing);
        if (this.lastGait.startsWith("Strafe")) {
          const leading = this.lastGait==="StrafeLeft" ? i===0 : i===1;
          shift = leading ? Math.max(0,shift) : Math.min(0,shift);
        }
        target.x += Math.sin(angle)*shift;
        target.z -= Math.cos(angle)*shift;
      }
      // With a longer cycle, lock only the weight-bearing portion of the step.
      // Release before the leg runs out of reach instead of reacquiring mid-step.
      const lockedSpan = extension ? Math.min(stance,(strides[this.lastGait][0]+.16)*
        playerCadence[this.lastGait]/Math.max(this.travelSpeed,.01)) : stance;
      const planted = stance!==undefined && phase>=(stance-lockedSpan)/2 && phase<(stance+lockedSpan)/2 && lift<.045;
      if (planted && resolve) {
        // Anchor the sole while allowing the ankle to travel around the heel and toe.
        const roll = this.lastGait==="Walk" ? .038*T.MathUtils.smoothstep(phase,.34,.51)
          -.013*(1-T.MathUtils.smoothstep(phase,0,.12)) : 0;
        const pivot = new T.Vector3(-Math.sin(input.yaw)*roll,0,Math.cos(input.yaw)*roll);
        target.add(pivot);
        const anchor = updateFootContact(contact,target,true,input.yaw,dt,{probe,resolve});
        offset.set(anchor.x-target.x,0,anchor.z-target.z);
        target.sub(pivot);
        if (offset.length()>.23) {
          releaseContact(contact);
          offset.set(0,0,0);
        }
      } else {
        releaseContact(contact);
        offset.multiplyScalar(Math.exp(-dt*32));
      }
      target.add(offset);
      const surface = contact.support ?? (lift<.08 ? probe(target) : undefined);
      const delta = surface ? clamp(surface.position.y-target.y,-.16,.19) : 0;
      this.corrections[i] += (delta-this.corrections[i])*(1-Math.exp(-24*dt));
      target.y += .09+lift+this.corrections[i];
      if (extension || Math.abs(this.corrections[i])>.001 || offset.lengthSq()>.000001) reach(foot,target);
      if (surface && lift<.03) {
        const parent = rotation(foot.parent!);
        const tilt = new T.Quaternion().setFromUnitVectors(up,new T.Vector3().copy(surface.normal));
        foot.quaternion.premultiply(parent.clone().invert().multiply(tilt).multiply(parent));
      }
    }
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.root.removeFromParent();
    this.skins[0].skeleton.dispose();
    this.cloth.dispose();
  }
}
