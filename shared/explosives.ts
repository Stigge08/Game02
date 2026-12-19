import { PROXIMITY_BOMB, EXPLOSIVE_RULES } from "./playerCombatTuning.js";
export { GRENADE_CAPACITY, BOMB_BODY, PROXIMITY_BOMB, EXPLOSIVE_RULES, BLAST_RADIUS } from "./playerCombatTuning.js";
import { areAllies } from "./playSession.js";
import { EXPLOSIVE_BARREL } from "./barrels.js";

export type ExplosiveKind = keyof typeof EXPLOSIVE_RULES;
export type AdhesiveBombKind = "stickyBomb" | "proximityBomb";
export function isAdhesiveBomb(kind: string): kind is AdhesiveBombKind {
  return kind === "stickyBomb" || kind === "proximityBomb";
}

export function proximityBombArmed(bomb: {
  kind: string;
  stuck?: boolean;
  armRemaining?: number;
}): boolean {
  return (
    bomb.kind === "proximityBomb" &&
    bomb.stuck === true &&
    bomb.armRemaining === 0
  );
}

export function proximityBombCanTrigger(
  owner: { id: string; team: number },
  actor: {
    id: string;
    team: number;
    alive: boolean;
    downed: boolean;
    x: number;
    y: number;
    z: number;
  },
  bomb: { x: number; y: number; z: number },
): boolean {
  return (
    actor.id !== owner.id &&
    actor.alive &&
    !actor.downed &&
    !areAllies(owner.team, actor.team) &&
    Math.hypot(actor.x - bomb.x, actor.y - bomb.y, actor.z - bomb.z) <=
      PROXIMITY_BOMB.triggerRadius
  );
}

export const STRUCTURAL_BLAST_MULTIPLIERS = {
  standard: 2,
  grenade: 2.5,
  launcher: 2.75,
  barrel: EXPLOSIVE_BARREL.structuralDamageMultiplier,
} as const;
export type BlastSource = keyof typeof STRUCTURAL_BLAST_MULTIPLIERS;
