import { areAllies } from "./playSession.js";
import { EXPLOSIVE_BARREL } from "./barrels.js";

const ADHESIVE_BOMB = {
  radius: 0.2,
  mass: 0.25,
  speed: 11,
  lifetime: Number.POSITIVE_INFINITY,
  cooldown: 0.25,
} as const;
export const GRENADE_CAPACITY = 2;
export const BOMB_BODY = {
  half: { x: 0.12, y: 0.07, z: 0.045 },
  backOffset: 0.059,
  surfaceGap: 0.002,
  contactPrediction: 0.1,
} as const;
export const PROXIMITY_BOMB = {
  armSeconds: 1.5,
  triggerRadius: 1.5,
  lifetime: 60,
} as const;

export const EXPLOSIVE_RULES = {
  grenade: { radius: 0.18, mass: 0.3, speed: 12, lifetime: 2.5, cooldown: 1.2 },
  impactGrenade: {
    radius: 0.16,
    mass: 0.08,
    speed: 25,
    lifetime: 5,
    cooldown: 0.8,
  },
  stickyBomb: ADHESIVE_BOMB,
  proximityBomb: { ...ADHESIVE_BOMB, lifetime: PROXIMITY_BOMB.lifetime },
} as const;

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
export const BLAST_RADIUS = 4;

export const STRUCTURAL_BLAST_MULTIPLIERS = {
  standard: 2,
  grenade: 2.5,
  launcher: 2.75,
  barrel: EXPLOSIVE_BARREL.structuralDamageMultiplier,
} as const;
export type BlastSource = keyof typeof STRUCTURAL_BLAST_MULTIPLIERS;
