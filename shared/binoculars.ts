export const BINOCULARS = {
  fieldOfView: 24,
  spotRange: 32,
  spotSeconds: 3,
  cooldownSeconds: 1,
} as const;

export type BinocularSpot = {
  targetId: string;
  position: { x: number; y: number; z: number };
};
