import * as THREE from "three";
import type { SeparationNeighbor } from "../../shared/actorSeparation.js";
import { BASE_CENTERS } from "../../shared/baseDestruction.js";
import type { GameState } from "../../shared/gameState.js";
import { isVisibleObject } from "../game/pickupTarget.js";
import { PLAYER_VIEW_TUNING } from "./playerViewTuning.js";

type VictoryRound = Pick<GameState["round"], "winner" | "blueBase" | "redBase">;
type Shot = { focus: THREE.Vector3; radius: number; lift: number; angle: number; clip: boolean };
const ORBIT_RATE = THREE.MathUtils.degToRad(16);

export class VictoryCamera {
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.05, 120);
  private shot?: Shot;
  private readonly ray = new THREE.Raycaster();
  private readonly direction = new THREE.Vector3();

  get active(): boolean { return this.shot !== undefined; }

  begin(round: VictoryRound, actors: Iterable<SeparationNeighbor>): void {
    if (this.shot || (round.winner !== 1 && round.winner !== 2)) return;
    const team = round.winner;
    if ((team === 1 ? round.blueBase : round.redBase) > 0) {
      const { x, y, z } = BASE_CENTERS[team];
      this.shot = { focus: new THREE.Vector3(x, y, z), radius: 5.5, lift: 4, angle: team === 1 ? 0 : Math.PI, clip: false };
      return;
    }
    for (const actor of actors) {
      if (actor.team !== team || !actor.alive || actor.downed) continue;
      this.shot = {
        focus: new THREE.Vector3(actor.x, actor.y + 1, actor.z),
        radius: 3.2, lift: 2.8, angle: Math.atan2(-actor.x, -actor.z), clip: true,
      };
      return;
    }
  }

  end(): void { this.shot = undefined; }

  update(delta: number, aspect: number, blockers: readonly THREE.Object3D[]): void {
    const shot = this.shot;
    if (!shot) return;
    shot.angle += ORBIT_RATE * delta;
    const { camera } = this;
    camera.position.copy(shot.focus);
    camera.position.x += Math.sin(shot.angle) * shot.radius;
    camera.position.y += shot.lift;
    camera.position.z += Math.cos(shot.angle) * shot.radius;
    if (shot.clip) {
      const direction = this.direction.subVectors(camera.position, shot.focus);
      this.ray.far = direction.length();
      this.ray.set(shot.focus, direction.normalize());
      const hit = this.ray.intersectObjects([...blockers], false).find(({ object }) => isVisibleObject(object));
      if (hit) camera.position.copy(shot.focus).addScaledVector(direction,
        Math.max(camera.near, hit.distance - PLAYER_VIEW_TUNING.collisionPadding));
    }
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(shot.focus);
  }
}
