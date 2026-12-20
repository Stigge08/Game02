import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import motionUrl from "../../art/characters/field-soldier/field-soldier-motion.glb?url";
import { FieldSoldierKits, uniformColor } from "./fieldSoldierKits";
import { soldierTeamColor } from "./soldierPalette";
import type { SoldierClassId } from "../../shared/soldierClasses";

export const soldierLoops = [
  "Aim", "ClimbUp", "ClimbDown",
  "Idle", "Walk", "Backpedal", "StrafeLeft", "StrafeRight", "Run", "Sprint", "Crouch", "CrouchWalk", "Fall",
];
export const soldierTransitions = [
  "Raise", "Fire", "Reload", "SwitchWeapon", "Melee",
  "Lower", "Rise", "Jump", "Land", "TurnLeft", "TurnRight", "WalkToLeft", "WalkToRight",
];

export class FieldSoldierPreview {
  readonly scene = new THREE.Scene();
  private readonly grid = new THREE.GridHelper(12, 24, 0x829b85, 0x344c3e);
  private readonly material = new THREE.MeshToonMaterial({ vertexColors: true });
  private readonly cloth = new THREE.MeshToonMaterial({ vertexColors: true });
  private readonly originals = new Map<THREE.SkinnedMesh,THREE.BufferGeometry>();
  private readonly mixer: THREE.AnimationMixer;
  private action?: THREE.AnimationAction;

  static async load(): Promise<FieldSoldierPreview> {
    const { scene, animations } = await new GLTFLoader().loadAsync(motionUrl);
    return new FieldSoldierPreview(scene, animations, await FieldSoldierKits.load(scene));
  }

  constructor(private readonly model: THREE.Group, private readonly clips: THREE.AnimationClip[],
    private readonly kits?: FieldSoldierKits) {
    this.scene.background = new THREE.Color(0x19251f);
    const sun = new THREE.DirectionalLight(0xffefcf, 2.2);
    sun.position.set(4, 6, -4);
    this.scene.add(model, this.grid, sun, new THREE.HemisphereLight(0xffffff, 0x899683, 1.65));
    model.traverse(node => {
      if (!(node instanceof THREE.SkinnedMesh)) return;
      node.material.dispose();
      node.material = node.name==="Fatigues" ? this.cloth : this.material;
      this.originals.set(node,node.geometry);
    });
    this.mixer = new THREE.AnimationMixer(model);
  }

  dress(role:SoldierClassId, team:number) {
    uniformColor(this.cloth,new THREE.Color(soldierTeamColor(team)));
    for (const [node,base] of this.originals) {
      node.geometry = this.kits?.geometry(role,node.name,base) ?? base;
      node.frustumCulled = false;
    }
  }

  play(name: string): void {
    this.mixer.stopAllAction();
    this.grid.position.y = name.startsWith("Climb") ? -.25 : 0;
    const clip = THREE.AnimationClip.findByName(this.clips, name);
    this.action = this.mixer.clipAction(clip).reset();
    if (!soldierLoops.includes(name)) {
      this.action.setLoop(THREE.LoopOnce, 1);
      this.action.clampWhenFinished = true;
    }
    this.action.play();
    this.mixer.update(0);
  }

  restart(): void {
    this.action?.reset().play();
    this.mixer.update(0);
  }

  update(delta: number): number {
    this.mixer.update(delta);
    return this.action?.time ?? 0;
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.model.traverse(node => {
      if (!(node instanceof THREE.SkinnedMesh)) return;
      this.originals.get(node)?.dispose();
      node.skeleton.dispose();
    });
    this.material.dispose();
    this.cloth.dispose();
    this.kits?.dispose();
    this.grid.dispose();
  }
}
