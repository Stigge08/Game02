import { describe, expect, it } from "vitest";
import { BASE_BRICK_IDS, baseStandingPercent } from "../../shared/baseDestruction.js";
import { buildScoreboardModel, type ScoreboardSource } from "./scoreboard.js";

const source: ScoreboardSource = {
  players: [
    { id: "local", team: 1, bot: false, classId: "medic", kills: 4, deaths: 2, alive: true, downed: false },
    { id: "bot-red", team: 2, bot: true, classId: "recon", kills: 2, deaths: 3, alive: true, downed: false },
  ],
  round: {
    number: 7, active: true, winner: 0, blue: 18, red: 12, blueBase: BASE_BRICK_IDS[1].length,
    redBase: BASE_BRICK_IDS[2].length, owner: 1, contested: false, captureProgress: 0, capturingTeam: 0,
  },
};

describe("match scoreboard model", () => {
  it("uses authoritative Checkpoint scores and actor statistics", () => {
    const model = buildScoreboardModel(source, "checkpoint", "local");
    expect(model.summary).toContain("BLUE 18");
    expect(model.summary).toContain("12 RED");
    expect(model.groups.map(group => group.id)).toEqual(["blue", "red"]);
    expect(model.groups[0].rows[0]).toMatchObject({ name: "YOU", className: "Medic", kills: 4, deaths: 2, kd: "2.00" });
    expect(model.note).toContain("server-authoritative");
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

  it("keeps Training Range as a non-competitive roster", () => {
    const model = buildScoreboardModel(source, "training", "local");
    expect(model.groups.map(group => group.id)).toEqual(["range"]);
    expect(model.summary).toContain("LIVE SANDBOX");
    expect(model.note).toContain("simulated");
  });

  it("keeps simulated points deterministic for the same actor and round", () => {
    const first = buildScoreboardModel(source, "checkpoint", "local");
    const second = buildScoreboardModel(source, "checkpoint", "local");
    expect(first.groups[0].rows[0].score).toBe(second.groups[0].rows[0].score);
    const nextRound = buildScoreboardModel({ ...source, round: { ...source.round, number: 8 } }, "checkpoint", "local");
    expect(nextRound.groups[0].rows[0].score).not.toBe(first.groups[0].rows[0].score);
  });

  it("renders a useful empty state before live session data arrives", () => {
    expect(buildScoreboardModel(undefined, "training", undefined).summary).toBe("WAITING FOR LIVE SESSION DATA");
  });
});
