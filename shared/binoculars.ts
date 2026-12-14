export const BINOCULARS = {
  fieldOfView: 24,
  spotRange: 32,
  spotSeconds: 30,
  cooldownSeconds: 1,
} as const;

export type BinocularSpot = {
  targetId: string;
  position: { x: number; y: number; z: number };
  remainingMs: number;
};

export type SpotRecord = Omit<BinocularSpot, "remainingMs"> & { expiresAt: number; observer: string; team: number };

export function visibleSpot(record: SpotRecord, observer: { id: string; team: number }, now: number): BinocularSpot | undefined {
  const remainingMs = record.expiresAt - now;
  if (remainingMs <= 0 || (record.observer !== observer.id && (record.team === 0 || record.team !== observer.team))) return;
  return { targetId: record.targetId, position: record.position, remainingMs };
}
