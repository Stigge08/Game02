import { describe, expect, it } from "vitest";
import { resolveServerBoxActive } from "./serverBoxVisibility.js";

describe("resolveServerBoxActive", () => {
  it("keeps server-replicated box state authoritative", () => {
    expect(resolveServerBoxActive(true, true)).toBe(true);
    expect(resolveServerBoxActive(false, true)).toBe(false);
  });

  it("hides standard client starter props absent from imported-map server state", () => {
    expect(resolveServerBoxActive(undefined, true)).toBe(false);
  });

  it("leaves official-session defaults alone until their server snapshot arrives", () => {
    expect(resolveServerBoxActive(undefined, false)).toBeUndefined();
  });
});
