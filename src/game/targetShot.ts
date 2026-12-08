import { Box3, Raycaster, Vector3, type Object3D } from "three";
import type { PlayerBody } from "./collision";

export function targetShotDirection(
  origin: Vector3,
  player: PlayerBody,
  aimOffset: number,
): Vector3 {
  const aim = new Vector3(player.x, player.y + player.height / 2, player.z);
  const sideways = new Vector3(aim.z - origin.z, 0, origin.x - aim.x).normalize();
  aim.addScaledVector(sideways, aimOffset);
  return aim.sub(origin).normalize();
}

export function traceTargetShot(
  origin: Vector3,
  direction: Vector3,
  player: PlayerBody,
  blockers: readonly Object3D[],
  range: number,
): { end: Vector3; hitPlayer: boolean; hitObstacle: boolean } {
  const raycaster = new Raycaster(origin, direction, 0, range);
  const body = new Box3(
    new Vector3(player.x - player.radius, player.y, player.z - player.radius),
    new Vector3(
      player.x + player.radius,
      player.y + player.height,
      player.z + player.radius,
    ),
  );
  const playerHit = raycaster.ray.intersectBox(body, new Vector3());
  const playerDistance = playerHit ? origin.distanceTo(playerHit) : Infinity;

  for (const blocker of blockers) blocker.updateWorldMatrix(true, false);
  const obstacle = raycaster.intersectObjects([...blockers], false)[0];
  if (obstacle && obstacle.distance <= playerDistance) {
    return { end: obstacle.point, hitPlayer: false, hitObstacle: true };
  }
  if (playerHit && playerDistance <= range) {
    return { end: playerHit, hitPlayer: true, hitObstacle: false };
  }
  return {
    end: origin.clone().addScaledVector(direction, range),
    hitPlayer: false,
    hitObstacle: false,
  };
}
