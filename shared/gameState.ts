import { schema, t, type SchemaType } from "@colyseus/schema";

export const PlayerState = schema({
  id: t.string(),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
  yaw: t.number().default(0),
  pitch: t.number().default(0),
});
export type PlayerState = SchemaType<typeof PlayerState>;

export const GameState = schema({
  players: t.map(PlayerState),
});
export type GameState = SchemaType<typeof GameState>;
