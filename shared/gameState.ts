import { schema, t, type SchemaType } from "@colyseus/schema";

export const PlayerState = schema({
  id: t.string(),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
  yaw: t.number().default(0),
  pitch: t.number().default(0),
  health: t.number().default(100),
  alive: t.boolean().default(true),
  kills: t.number().default(0),
  deaths: t.number().default(0),
});
export type PlayerState = SchemaType<typeof PlayerState>;


export const TargetNetState = schema({
  id: t.string(),
  weaponSlot: t.number().default(0),
  x: t.number().default(0),
  z: t.number().default(0),
  health: t.number().default(100),
  alive: t.boolean().default(true),
});
export type TargetNetState = SchemaType<typeof TargetNetState>;

export const ProjectileNetState = schema({
  id: t.string(),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
});
export type ProjectileNetState = SchemaType<typeof ProjectileNetState>;

export const ExplosiveNetState = schema({
  id: t.string(),
  kind: t.string(),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
});
export type ExplosiveNetState = SchemaType<typeof ExplosiveNetState>;

export const BoxNetState = schema({
  id: t.string(),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
  qx: t.number().default(0),
  qy: t.number().default(0),
  qz: t.number().default(0),
  qw: t.number().default(1),
  /** Session id of the player holding the box, or an empty string. */
  holder: t.string().default(""),
});
export type BoxNetState = SchemaType<typeof BoxNetState>;

export const DebrisNetState = schema({
  id: t.string(),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
  qx: t.number().default(0),
  qy: t.number().default(0),
  qz: t.number().default(0),
  qw: t.number().default(1),
  remaining: t.number().default(0),
});
export type DebrisNetState = SchemaType<typeof DebrisNetState>;

export const StructuralNetState = schema({
  id: t.string(),
  integrity: t.number().default(0),
  supported: t.boolean().default(false),
});
export type StructuralNetState = SchemaType<typeof StructuralNetState>;

export const WallPanelNetState = schema({
  id: t.string(),
  componentId: t.string(),
  integrity: t.number().default(0),
  maxIntegrity: t.number().default(0),
  supported: t.boolean().default(false),
});
export type WallPanelNetState = SchemaType<typeof WallPanelNetState>;

export const RagdollNetState = schema({
  id: t.string(),
  kind: t.string(),
  weaponSlot: t.number().default(0),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
  qx: t.number().default(0),
  qy: t.number().default(0),
  qz: t.number().default(0),
  qw: t.number().default(1),
  remaining: t.number().default(0),
});
export type RagdollNetState = SchemaType<typeof RagdollNetState>;

export const GameState = schema({
  players: t.map(PlayerState),
  targets: t.map(TargetNetState),
  projectiles: t.map(ProjectileNetState),
  explosives: t.map(ExplosiveNetState),
  boxes: t.map(BoxNetState),
  debris: t.map(DebrisNetState),
  structure: t.map(StructuralNetState),
  ragdolls: t.map(RagdollNetState),
  wallPanels: t.map(WallPanelNetState),
});
export type GameState = SchemaType<typeof GameState>;
