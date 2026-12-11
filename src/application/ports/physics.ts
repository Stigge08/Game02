import type { StructuralComponent } from "../../../shared/structures.js";

export type PhysicsVector = {
  x: number;
  y: number;
  z: number;
};

export type PhysicsTransform = PhysicsVector & {
  id: string;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  remaining: number;
};

export interface PhysicsBodyPort {
  translation(): PhysicsVector;
  rotation(): { x: number; y: number; z: number; w: number };
  applyImpulse(impulse: PhysicsVector, wake: boolean): void;
}

export interface PhysicsSandboxPort {
  readonly timestep: number;
  readonly bodies: readonly PhysicsBodyPort[];
  readonly boxIds: readonly string[];
  readonly boxSizes: readonly number[];
  readonly boxMaterials: readonly string[];
  readonly baseBoxCount: number;
  readonly stressBoxCount: number;
  setNetworked(networked: boolean): void;
  setStaticColliderEnabled(index: number, enabled: boolean): void;
  isColliderEnabled(handle: number): boolean;
  addStressBox(position: PhysicsVector): boolean;
  removeStressBoxes(): number;
  takeStepStats(): { averageMs: number; maxMs: number; steps: number };
  step(
    delta: number,
    beforeStep?: () => void,
    afterStep?: () => void,
  ): void;
}

export interface PhysicsPlayerPort {
  canStand(height: number): boolean;
  move(
    delta: PhysicsVector,
    height: number,
  ): { feet: PhysicsVector; grounded: boolean; hitCeiling: boolean };
  setEnabled(enabled: boolean): void;
  isCollider(handle: number): boolean;
  findSpawn(preferred: PhysicsVector, height: number): PhysicsVector | undefined;
  teleport(feet: PhysicsVector): void;
}

export interface PhysicsGrabPort {
  readonly heldIndex: number | undefined;
  pickup(index: number): void;
  update(anchor: PhysicsVector, holder: PhysicsVector): boolean;
  drop(): boolean;
  throw(direction: PhysicsVector): boolean;
}

export interface PhysicsDebrisPort {
  readonly size: number;
  spawn(component: StructuralComponent, kinematic?: boolean): boolean;
  body(id: string): PhysicsBodyPort | undefined;
  snapshots(): readonly PhysicsTransform[];
  follow(snapshot: PhysicsTransform): void;
  snap(snapshot: PhysicsTransform): void;
  setLocal(id: string): void;
  step(delta: number): readonly string[];
  remove(id: string): void;
}

export interface PhysicsCombatPort {
  readonly canLaunch: boolean;
  launch(
    kind: "bullet" | "impactGrenade" | "grenade" | "enemyBullet",
    origin: PhysicsVector,
    direction: PhysicsVector,
    damage?: number,
    shooterIndex?: number,
  ): unknown;
  clearEnemyProjectiles(): void;
  registerBox(index: number): void;
  forgetBoxesFrom(index: number): void;
  setPaused(paused: boolean): void;
  updateTarget(index: number, position: PhysicsVector, visible: boolean): void;
  afterStep(delta: number): void;
  addTarget(position: PhysicsVector): void;
  blastStrength(origin: PhysicsVector, point: PhysicsVector, body?: PhysicsBodyPort): number;
}
