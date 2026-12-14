export const PRACTICE_ROOM = "practice";
export const CHECKPOINT_ROOM = "checkpoint";
export const BASE_DESTRUCTION_ROOM = "base-destruction";

export const TEAMS = [1, 2] as const;
export type Team = typeof TEAMS[number];
export type BotTeamChoice = "teammate" | "enemy";

export function areAllies(a: number, b: number): boolean {
  return a !== 0 && a === b;
}

export const SPARRING_PATROL = [
  { x: 8, y: 0, z: 12 },
  { x: 12, y: 0, z: 12 },
  { x: 12, y: 0, z: 8 },
  { x: 8, y: 0, z: 8 },
] as const;
