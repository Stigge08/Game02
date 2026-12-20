import { schema, t, type SchemaType } from "@colyseus/schema";

const scoreboardFields = {
  id: t.string(),
  team: t.uint8().default(0),
  bot: t.boolean().default(false),
  classId: t.string().default("assault"),
  alive: t.boolean().default(true),
  downed: t.boolean().default(false),
  bleedoutRemaining: t.number().default(0),
  kills: t.number().default(0),
  deaths: t.number().default(0),
  contributionScore: t.uint32().default(0),
  objectivePoints: t.number().default(0),
  captures: t.uint32().default(0),
  structureDamage: t.number().default(0),
  assists: t.uint32().default(0),
  damageDealt: t.number().default(0),
  revives: t.uint32().default(0),
  healingDone: t.number().default(0),
  ammoSupplied: t.number().default(0),
  repairsDone: t.number().default(0),
};

export const PlayerState = schema({
  ...scoreboardFields,
  revivedEnemyDowns: t.uint32().default(0),
  toolOptionIds: t.array("string"),
  primaryWeaponId: t.string().default("arc-carbine"),
  launcherId: t.string().default("grenade-launcher"),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
  yaw: t.number().default(0),
  pitch: t.number().default(0),
  crouching: t.boolean().default(false),
  swimming: t.boolean().default(false),
  grounded: t.boolean().default(true),
  verticalVelocity: t.number().default(0),
  aiming: t.boolean().default(false),
  equippedWeapon: t.number().default(0),
  climbing: t.boolean().default(false),
  reloadDuration: t.number().default(0),
  health: t.number().default(100),
  helmetEquipped: t.boolean().default(true),
});
export type PlayerState = SchemaType<typeof PlayerState>;

export const ScoreboardPlayerState = schema(scoreboardFields);

export function scoreboardPlayer(player: SchemaType<typeof ScoreboardPlayerState>) {
  const { id, team, bot, classId, alive, downed, bleedoutRemaining, kills, deaths, contributionScore, objectivePoints, captures, structureDamage, assists, damageDealt, revives, healingDone, ammoSupplied, repairsDone } = player;
  return { id, team, bot, classId, alive, downed, bleedoutRemaining, kills, deaths, contributionScore, objectivePoints, captures, structureDamage, assists, damageDealt, revives, healingDone, ammoSupplied, repairsDone };
}
export type ScoreboardPlayer = ReturnType<typeof scoreboardPlayer>;


export const TargetNetState = schema({
  id: t.string(),
  weaponSlot: t.number().default(-1),
  yaw: t.number().default(Math.PI),
  pitch: t.number().default(0),
  aiming: t.boolean().default(false),
  x: t.number().default(0),
  z: t.number().default(0),
  health: t.number().default(100),
  alive: t.boolean().default(true),
});
export type TargetNetState = SchemaType<typeof TargetNetState>;

export const ProjectileNetState = schema({
  id: t.string(),
  kind: t.string().default("bullet"),
  sourceId: t.string().default(""),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
  qx: t.number().default(0), qy: t.number().default(0), qz: t.number().default(0), qw: t.number().default(1),
});
export type ProjectileNetState = SchemaType<typeof ProjectileNetState>;

export const ExplosiveNetState = schema({
  id: t.string(),
  kind: t.string(),
  launcherId: t.string().default(""),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
  qx: t.number().default(0), qy: t.number().default(0), qz: t.number().default(0), qw: t.number().default(1),
  /** Original creator; does not change when another player carries a portable explosive. */
  ownerId: t.string().default(""),
  /** Session id of the player currently holding this explosive, or empty. */
  holder: t.string().default(""),
  lifecycle: t.string().default("in-flight"),
  placementMode: t.string().default("physical"),
  armed: t.boolean().default(false),
});
export type ExplosiveNetState = SchemaType<typeof ExplosiveNetState>;

export const MedicalKitNetState = schema({
  id: t.string(), ownerId: t.string(), holder: t.string(),
  x: t.number(), y: t.number(), z: t.number(),
  qx: t.number(), qy: t.number(), qz: t.number(), qw: t.number().default(1),
  remaining: t.number(), capacity: t.number(), supplyFraction: t.number().default(1),
});
export type MedicalKitNetState = SchemaType<typeof MedicalKitNetState>;

export const AmmoCrateNetState = schema({
  id: t.string(), ownerId: t.string(), holder: t.string(),
  x: t.number(), y: t.number(), z: t.number(),
  qx: t.number(), qy: t.number(), qz: t.number(), qw: t.number().default(1),
  remaining: t.number(), capacity: t.number(), supplyFraction: t.number().default(1),
});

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
  /** False once an explosive barrel has detonated; the box no longer collides or renders. */
  active: t.boolean().default(true),
  /** An explosive barrel that was hit is burning and will explode when its timer runs out. */
  burning: t.boolean().default(false),
  /** Remaining visible burn time, rounded up to tenths of a second; zero when not burning. */
  burnFuseTenths: t.uint8().default(0),
});
export type BoxNetState = SchemaType<typeof BoxNetState>;

export const SentryNetState = schema({
  id: t.string(), variant: t.string(), ownerId: t.string(), holder: t.string(),
  x: t.number(), y: t.number(), z: t.number(),
  qx: t.number(), qy: t.number(), qz: t.number(), qw: t.number().default(1),
  aimYaw: t.number(), aimPitch: t.number(), health: t.number(), rounds: t.number(),
  age: t.number(), state: t.string(),
});

export const RagdollNetState = schema({
  id: t.string(),
  kind: t.string(),
  weaponSlot: t.number().default(-1),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
  yaw: t.number().default(0),
  vx: t.number().default(0),
  vy: t.number().default(0),
  vz: t.number().default(0),
  ix: t.number().default(0),
  iy: t.number().default(0),
  iz: t.number().default(0),
  remaining: t.number().default(0),
});
export type RagdollNetState = SchemaType<typeof RagdollNetState>;

export const FieldToolNetState = schema({
  kind: t.string(), x: t.number(), y: t.number(), z: t.number(),
  rounds: t.uint8(), armed: t.boolean(), warning: t.boolean(),
  strikeX: t.number(), strikeY: t.number(), strikeZ: t.number(),
  operator: t.string(), baseYaw: t.number(), aimYaw: t.number(), aimPitch: t.number(), moving: t.boolean(), health: t.number(),
});

export const RubbleNetState = schema({
  source: t.uint16(), x: t.number(), y: t.number(), z: t.number(),
  sx: t.number(), sy: t.number(), sz: t.number(),
  qx: t.number(), qy: t.number(), qz: t.number(), qw: t.number(),
});

export const GameState = schema({
  waterTimeMs: t.number().default(0),
  round: schema({
    active: t.boolean().default(false),
    owner: t.uint8().default(0),
    contested: t.boolean().default(false),
    blue: t.uint16().default(0),
    red: t.uint16().default(0),
    winner: t.uint8().default(0),
    capturingTeam: t.uint8().default(0),
    captureProgress: t.number().default(0),
    number: t.uint16().default(0),
    host: t.string().default(""),
    blueBase: t.uint16().default(0),
    redBase: t.uint16().default(0),
    blueBaseTotal: t.uint32().default(0),
    redBaseTotal: t.uint32().default(0),
  }),
  training: schema({
    host: t.string().default(""),
    frozen: t.boolean().default(false),
    revision: t.uint16().default(0),
    mirror: t.boolean().default(false),
    mirrorX: t.number().default(0),
    mirrorY: t.number().default(0),
    mirrorZ: t.number().default(0),
  }),
  players: t.map(PlayerState),
  finalScoreboard: t.map(ScoreboardPlayerState),
  targets: t.map(TargetNetState),
  projectiles: t.map(ProjectileNetState),
  explosives: t.map(ExplosiveNetState),
  medicalKits: t.map(MedicalKitNetState),
  ammoCrates: t.map(AmmoCrateNetState),
  sentries: t.map(SentryNetState),
  fieldTools: t.map(FieldToolNetState),
  boxes: t.map(BoxNetState),
  /**
   * Only bricks that differ from pristine, keyed by brick index. Values use the
   * shared/fracture.ts encoding: integrity > 0, 0 destroyed, -1 detached.
   */
  bricks: t.map("int16"),
  rubble: t.map(RubbleNetState),
  ragdolls: t.map(RagdollNetState),
});
export type GameState = SchemaType<typeof GameState>;
