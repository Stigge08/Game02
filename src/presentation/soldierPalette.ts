export const DEFAULT_SOLDIER_COLOR = 0x4aa3df;

export function soldierTeamColor(team: number, unassigned = DEFAULT_SOLDIER_COLOR): number {
  return team === 1 ? DEFAULT_SOLDIER_COLOR : team === 2 ? 0xe15d59 : unassigned;
}
