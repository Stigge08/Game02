export const EXPLOSIVE_RULES = {
  grenade: { radius: 0.18, mass: 0.3, speed: 12, lifetime: 2.5, cooldown: 1.2 },
  impactGrenade: { radius: 0.16, mass: 0.08, speed: 25, lifetime: 5, cooldown: 0.8 },
  stickyBomb: { radius: 0.2, mass: 0.25, speed: 11, lifetime: Number.POSITIVE_INFINITY, cooldown: 0.25 },
} as const;

export type ExplosiveKind = keyof typeof EXPLOSIVE_RULES;
export const BLAST_RADIUS = 4;
