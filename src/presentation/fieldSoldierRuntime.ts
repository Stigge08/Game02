import * as T from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import motionUrl from "../../art/characters/field-soldier/field-soldier-motion.glb?url";
import type { RagdollMovementInput } from "../game/ragdollAnimation";
import type { FootSupportQueries } from "../game/characterFootPlant";
import { PLAYER_MOVEMENT_TUNING as speed } from "../game/playerMovementTuning";
import { CHARACTER_ANIMATION_TUNING as tuning } from "../game/characterAnimationTuning";
import { PUNCH } from "../../shared/melee";

type Point = { x: number; y: number; z: number };
const { clamp } = T.MathUtils;
const point = (o: T.Object3D) => o.getWorldPosition(new T.Vector3());
const rotation = (o: T.Object3D) => o.getWorldQuaternion(new T.Quaternion());
const up = new T.Vector3(0, 1, 0);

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
  readonly clips = new Map<string,T.AnimationClip>();
  static async load() {
    return new FieldSoldierLibrary(await new GLTFLoader().loadAsync(motionUrl));
  }
  constructor(readonly asset: Pick<GLTF,"scene"|"animations">) {
    for (const clip of asset.animations) {
      // The hips and legs keep moving independently of the weapon action.
      for (const layer of ["upper","lower"]) {
        const key = layer + clip.name;
        const tracks = clip.tracks.filter(track => {
          const lower = /^(root|pelvis|upper-leg-|lower-leg-|foot-|toe-)/.test(track.name);
          return (layer === "lower") === lower && track.values.length > track.getValueSize();
        });
        this.clips.set(key,new T.AnimationClip(key,clip.duration,tracks));
      }
    }
  }
}

export type SoldierMotion = RagdollMovementInput & { climbing?: boolean; reloadDuration?: number };

export class FieldSoldierRuntime {
  readonly root: T.Object3D;
  readonly grip = new T.Group();
  private readonly mixer: T.AnimationMixer;
  private readonly cloth = new T.MeshToonMaterial({ vertexColors:true });
  private readonly gear = new T.MeshToonMaterial({ vertexColors:true });
  private readonly bones = new Map<string,T.Bone>();
  private readonly actions = new Map<string,T.AnimationAction>();
  private readonly restore = new Map<T.Object3D,T.Quaternion>();
  private lastGait = "";
  private lastUpper = "";
  private gaitTime = 0;
  private upperTime = 0;
  private recoil = Infinity;
  private swap = Infinity;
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
        node.material = node.name === "Fatigues" ? this.cloth : this.gear;
        node.frustumCulled = false;
      }
    });
    this.root.add(this.grip);
    for (const name of ["chest","upper-arm-left","lower-arm-left","hand-left",
      "upper-leg-left","lower-leg-left","foot-left","upper-leg-right","lower-leg-right","foot-right"]) {
      const bone = this.bones.get(name)!;
      this.restore.set(bone,bone.quaternion.clone());
    }
  }

  fire() { this.recoil = 0; }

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
    tint: T.Color, helmet: boolean, probe: FootSupportQueries["probe"]) {
    const { velocity:v, yaw, climbing, punchElapsed } = input;
    const distance = Math.hypot(v.x,v.z);
    const forward = v.x*Math.sin(yaw)-v.z*Math.cos(yaw);
    const right = v.x*Math.cos(yaw)+v.z*Math.sin(yaw);
    const moving = distance > tuning.movementDeadZone;
    const dy = this.lastHeight === undefined ? 0 : pos.y-this.lastHeight;
    this.lastHeight = pos.y;
    this.root.position.copy(pos);
    this.root.rotation.y = -yaw;
    this.cloth.color.copy(tint).lerp(new T.Color(0xffffff),.38);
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
      if (moving) rate = (forward<0 ? -1 : 1)*distance/speed.crouchSpeed;
    } else if (moving) {
      gait = Math.abs(right)>Math.abs(forward) ? (right<0 ? "StrafeLeft" : "StrafeRight")
        : forward<0 ? "Backpedal" : distance>tuning.runSpeed ? "Sprint" : distance>speed.walkSpeed*.65 ? "Run" : "Walk";
      rate = distance/(gait==="Sprint" ? speed.sprintSpeed : gait==="Walk" ? speed.walkSpeed*.45 : speed.walkSpeed);
    }
    this.landing = Math.max(0,this.landing-dt);
    if (gait!==this.lastGait) this.gaitTime = 0;
    if (climbing) this.gaitTime = (gait==="ClimbUp" ? this.climbPhase : 1-this.climbPhase)
      *this.library.clips.get("lower"+gait)!.duration;
    else this.gaitTime += dt*clamp(rate,-2,2);
    this.sample("lower",gait,this.gaitTime,loop,dt);

    if (this.lastSlot!==undefined && slot>=0 && this.lastSlot>=0 && slot!==this.lastSlot) this.swap=0;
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
      else {
        upper="Aim"; repeat=true;
        this.upperTime = (this.lastUpper===upper ? this.upperTime : 0)+dt;
        time=this.upperTime;
      }
    }
    this.sample("upper",upper,time,repeat,dt);
    this.lastGait=gait;
    this.lastUpper=upper;
    this.recoil+=dt;
    this.swap+=dt;
    this.reload=Math.max(0,this.reload-dt);
    for (const [bone,q] of this.restore) bone.quaternion.copy(q);
    this.mixer.update(0);
    for (const [bone,q] of this.restore) q.copy(bone.quaternion);
    this.plant(input,probe,dt);
    this.grip.visible = !climbing && slot>=0;
    if (!weapon || !this.grip.visible) return;
    if (weapon.parent!==this.grip) this.grip.add(weapon);
    const pitch = clamp(input.pitch ?? 0,-1.35,1.35);
    const carry = upper==="Aim" && !input.aiming ? (gait==="Sprint" ? -.48 : -.16) : 0;
    const chest = this.bones.get("chest")!;
    chest.rotateX((pitch+carry)*.62);
    const palm = this.bones.get("socket_weapon-right")!;
    this.grip.position.copy(this.root.worldToLocal(point(palm)));
    this.grip.rotation.x=pitch+carry+(upper==="Fire" ? .105*Math.sin(Math.PI*time/.3) : 0);
    const support = weapon.getObjectByName("weapon_support_grip");
    if (support && (upper==="Aim" || upper==="Fire")) {
      reach(this.bones.get("hand-left")!,point(support));
    }
  }

  private plant(input: SoldierMotion, probe: FootSupportQueries["probe"], dt: number) {
    if (!input.grounded || input.climbing) { this.corrections.fill(0); return; }
    for (const [i,side] of ["left","right"].entries()) {
      const foot = this.bones.get("foot-"+side)!;
      const target = point(foot);
      const lift = target.y-this.root.position.y-.09;
      target.y = this.root.position.y;
      const surface = lift<.08 ? probe(target) : undefined;
      const delta = surface ? clamp(surface.position.y-target.y,-.16,.19) : 0;
      this.corrections[i] += (delta-this.corrections[i])*(1-Math.exp(-24*dt));
      target.y += .09+lift+this.corrections[i];
      if (Math.abs(this.corrections[i])>.001) reach(foot,target);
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
    this.root.traverse(node => {
      if (node instanceof T.SkinnedMesh) node.skeleton.dispose();
    });
    this.gear.dispose();
    this.cloth.dispose();
  }
}
