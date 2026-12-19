import { describe, expect, it } from "vitest";
import { BASE_BRICK_IDS, baseStandingPercent } from "../../shared/baseDestruction.js";
import { buildScoreboardModel, scoreboardTeamSwitch, type ScoreboardSource } from "./scoreboard.js";

const source: ScoreboardSource = {
  players: [
    { id: "local", team: 1, bot: false, classId: "medic", kills: 4, deaths: 2, assists: 1, damageDealt: 230, revives: 2, healingDone: 40, ammoSupplied: 10, repairsDone: 20, contributionScore: 700, objectivePoints: 0, captures: 0, structureDamage: 0, alive: true, downed: false, bleedoutRemaining: 0 },
    { id: "bot-red", team: 2, bot: true, classId: "recon", kills: 2, deaths: 3, assists: 1, damageDealt: 230, revives: 2, healingDone: 40, ammoSupplied: 10, repairsDone: 20, contributionScore: 700, objectivePoints: 0, captures: 0, structureDamage: 0, alive: true, downed: false, bleedoutRemaining: 0 },
  ],
  round: {
    number: 7, active: true, winner: 0, blue: 18, red: 12, blueBase: BASE_BRICK_IDS[1].length,
    redBase: BASE_BRICK_IDS[2].length, blueBaseTotal: BASE_BRICK_IDS[1].length, redBaseTotal: BASE_BRICK_IDS[2].length, owner: 1, contested: false, captureProgress: 0, capturingTeam: 0,
  },
};

describe("match scoreboard model", () => {
  it("uses authoritative Checkpoint scores and actor statistics", () => {
    const model = buildScoreboardModel(source, "checkpoint", "local");
    expect(model.summary).toContain("BLUE 18");
    expect(model.summary).toContain("12 RED");
    expect(model.groups.map(group => group.id)).toEqual(["blue", "red"]);
    expect(model.groups[0].rows[0]).toMatchObject({ name: "YOU", className: "Medic", kills: 4, deaths: 2, kd: "2.00" });

  });

  it("shows base standing percentages instead of a capture score", () => {
    const model = buildScoreboardModel({
      ...source,
      round: { ...source.round, blueBase: Math.round(BASE_BRICK_IDS[1].length / 2), redBase: 0 },
    }, "base-destruction", "local");
    expect(model.summary).toContain(`BLUE BASE ${baseStandingPercent(Math.round(BASE_BRICK_IDS[1].length / 2), BASE_BRICK_IDS[1].length)}%`);
    expect(model.summary).toContain("RED BASE 0%");
    expect(model.summary).not.toContain("— 0 RED");
  });

  it("groups Training Range by live team assignment without team scores", () => {
    const [blue, red] = source.players;
    const build = (team: number) => buildScoreboardModel({
      ...source,
      players: [blue, red, { ...blue, id: "guest", team }],
    }, "training", blue.id);
    const model = build(0);
    expect(model.groups.map(group => [group.id, group.rows.map(row => row.id)])).toEqual([
      ["blue", [blue.id]], ["red", [red.id]], ["range", ["guest"]],
    ]);
    expect(model.groups.every(group => group.score === undefined)).toBe(true);
    expect(model.summary).toContain("2 HUMAN PLAYERS · 1 BOT");
    expect(buildScoreboardModel({ ...source, players: [blue] }, "training", blue.id).summary)
      .toContain("1 HUMAN PLAYER · 0 BOTS");
    expect(build(1).groups.map(group => [group.id, group.rows.length])).toEqual([["blue", 2], ["red", 1]]);
  });

  it("offers the opposite Training Range team to a standing human", () => {
    const [player] = source.players;
    const training = { ...source, trainingTeamsEnabled: true };
    expect(scoreboardTeamSwitch(source, player.id)).toBeUndefined();
    expect(scoreboardTeamSwitch(training, "bot-red")).toBeUndefined();
    expect(scoreboardTeamSwitch(training, player.id)).toEqual({ team: 2, enabled: true });
    expect(scoreboardTeamSwitch({ ...training, players: [{ ...player, team: 2, downed: true }] }, player.id))
      .toEqual({ team: 1, enabled: false });
    expect(scoreboardTeamSwitch({ ...training, players: [{ ...player, team: 0 }] }, player.id))
      .toEqual({ team: 1, enabled: true });
  });

  it("distinguishes a pending bleed-out from a confirmed death in Training Range", () => {
    const [player] = source.players;
    const pending = { ...player, downed: true, bleedoutRemaining: 12.2 };
    const build = (actor: typeof player) =>
      buildScoreboardModel({ ...source, players: [actor] }, "training", player.id).groups[0].rows[0];
    expect(build(pending)).toMatchObject({ lifeStatus: "DOWNED · 13s", deaths: player.deaths, score: player.contributionScore });
    expect(build({ ...pending, alive: false, downed: false, deaths: player.deaths + 1 }))
      .toMatchObject({ lifeStatus: "DEAD", deaths: player.deaths + 1 });
  });

  it("shows replicated contributions with server-calculated points", () => {
    const model = buildScoreboardModel(source, "checkpoint", "local");
    expect(model.groups[0].rows[0]).toMatchObject({
      assists: 1, damageDealt: 230, revives: 2, healingDone: 40, ammoSupplied: 10, repairsDone: 20, score: 700,
    });
  });

  it("renders a useful empty state before live session data arrives", () => {
    expect(buildScoreboardModel(undefined, "training", undefined).summary).toBe("WAITING FOR LIVE SESSION DATA");
  });
});
