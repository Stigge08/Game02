/** Shared barrel definitions used by client presentation and authoritative physics. */
export type BarrelKind = "wooden" | "explosive";

export type BarrelDef = {
  id: string;
  kind: BarrelKind;
  position: { x: number; y: number; z: number };
  radius: number;
  height: number;
  mass: number;
  maxHealth: number;
  friction: number;
  restitution: number;
};

export const BARREL_RULES = {
  wooden: {
    radius: 0.42,
    height: 1.05,
    mass: 28,
    maxHealth: 180,
    friction: 0.82,
    restitution: 0.08,
  },
  explosive: {
    radius: 0.38,
    height: 0.92,
    mass: 22,
    maxHealth: 100,
    friction: 0.72,
    restitution: 0.12,
    blastDamage: 100,
    blastRadius: 4,
  },
} as const;

/** Initial sandbox placements; keep these clear of the existing box stack and player spawn. */
export const BARRELS: readonly BarrelDef[] = [
  {
    id: "barrel-wood-01",
    kind: "wooden",
    position: { x: -7.5, y: 0.53, z: 2.5 },
    ...BARREL_RULES.wooden,
  },
  {
    id: "barrel-explosive-01",
    kind: "explosive",
    position: { x: 7.5, y: 0.46, z: 2.5 },
    ...BARREL_RULES.explosive,
  },
  {
    id: "barrel-explosive-02",
    kind: "explosive",
    position: { x: 6.4, y: 0.46, z: 2.5 },
    ...BARREL_RULES.explosive,
  },
];

/** Damage is clamped so replicated health can never become negative. */
export function applyBarrelDamage(health: number, damage: number): number {
  if (!Number.isFinite(health) || !Number.isFinite(damage) || damage <= 0) return Math.max(0, health);
  return Math.max(0, health - damage);
}
