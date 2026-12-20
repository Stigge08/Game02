import { expect, it, vi } from "vitest";
import { TickProfile } from "./profile.js";

it("preserves calls, totals repeated queries per tick and includes idle ticks", () => {
  let clock = 0;
  const now = vi.spyOn(performance, "now").mockImplementation(() => clock);
  try {
    const room = { count: 0, query(ms: number) { clock += ms; return ++this.count; } };
    const profile = new TickProfile();
    profile.instrument(room, ["query"]);
    room.query(100);
    profile.begin();
    expect(room.query(3)).toBe(2);
    room.query(5);
    profile.end();
    profile.begin();
    profile.end();
    expect(profile.report().query).toEqual({ mean: 4, p95: 8, max: 8 });
  } finally { now.mockRestore(); }
});
