import * as hq from "../art/environment/signal-hq/signal-hq.structure.js";
import * as post from "../art/environment/relay-outpost/relay-outpost.structure.js";
import * as farm from "../art/environment/orchard-farmhouse/orchard-farmhouse.structure.js";
import * as barracks from "../art/environment/garrison-barracks/garrison-barracks.structure.js";
import * as house from "../art/environment/courtyard-house/courtyard-house.structure.js";

// Keep the large, hand-placed prefabs out of the existing seeded lot recipes.
export const FIELD_BUILDINGS = new Map([
  ["signal-hq", hq.components], ["relay-outpost", post.components],
  ["orchard-farmhouse", farm.components], ["garrison-barracks", barracks.components],
  ["courtyard-house", house.components],
]);
export const FIELD_COLORS = {
  ...hq.colors, ...post.colors, ...farm.colors, ...barracks.colors, ...house.colors,
};

type Point = readonly [number, number, number];
export type LadderAnchors = Readonly<{ mount: Point; "deck-edge": Point; exit: Point }>;
export const BUILDING_LADDERS = new Map<string, LadderAnchors>([
  ["signal-hq", hq.ladderAnchors], ["relay-outpost", post.ladderAnchors],
  ["garrison-barracks", barracks.ladderAnchors],
]);
