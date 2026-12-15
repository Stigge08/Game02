export type PhysicsVector = {
  x: number;
  y: number;
  z: number;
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
  setBoxEnabled(index: number, enabled: boolean): void;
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

export type FractureImpactPort = { origin: PhysicsVector; strength: number };

/** Client-local fracture pieces: presentation physics that never blocks gameplay. */
export interface FractureDebrisPort {
  readonly size: number;
  spawnDestroyed(brickIndexes: readonly number[], impact?: FractureImpactPort): number;
  spawnIsland(brickIndexes: readonly number[], impact?: FractureImpactPort, fall?: { x: number; z: number }): void;
  clearIsland(source: number): void;
  applyBlast(origin: PhysicsVector, radius: number, maxSpeedChange: number): void;
  step(delta: number): readonly number[];
  clear(): void;
}
