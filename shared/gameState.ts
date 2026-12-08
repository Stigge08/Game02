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

export const GameState = schema({
  players: t.map(PlayerState),
  targets: t.map(TargetNetState),
  projectiles: t.map(ProjectileNetState),
});
export type GameState = SchemaType<typeof GameState>;
