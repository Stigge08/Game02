import { describe, expect, it, vi } from "vitest";
import { AMMO_CRATE } from "../../shared/ammoCrate.js";
import { AmmoCratePhysics } from "./ammoCratePhysics.js";
import { createPhysicsSandbox } from "./physicsSandbox.js";

describe("physical ammunition crates", () => {
  it("charges only one supply source and discards station progress on obstruction or a source switch", async () => {
    const sandbox = await createPhysicsSandbox([]);
    const crates = new AmmoCratePhysics(sandbox.world);
    const player = { id: "player", x: 0, y: 0, z: 0, alive: true, downed: false };
    const stations = [{ id: "station", x: 0, y: 0, z: 0 }, { id: "other", x: 1, y: 0, z: 0 }];
    const refill = vi.fn(), feedback = vi.fn();
    const half = AMMO_CRATE.chargeSeconds / 2;
    const step = (visible: boolean) => crates.stepResupply(half, [player], () => true,
      () => visible, refill, feedback, stations);
    try {
      step(true);
      step(false);
      expect(feedback).toHaveBeenLastCalledWith("player", expect.objectContaining({ result: "interrupted" }));
      step(true);
      player.x = 1;
      step(true);
      expect(refill).not.toHaveBeenCalled();
      step(true);
      expect(refill.mock.calls).toEqual([["player", "other"]]);
    } finally { crates.clear(); sandbox.world.free(); }
  });

  it("reuses portable ownership, exclusive carrying, expiry and body cleanup", async () => {
    const sandbox = await createPhysicsSandbox([]);
    const crates = new AmmoCratePhysics(sandbox.world);
    const initialBodies = sandbox.world.bodies.len();
    try {
      const origin = { x: 0, y: 1, z: 0 }, direction = { x: 1, y: 0, z: 0 };
      expect(crates.deploy("owner", "upgraded", origin, direction)).toBe(true);
      expect(crates.deploy("owner", "standard", origin, direction)).toBe(false);
      const id = crates.snapshots()[0].id;
      expect(crates.grab(id, "other", origin, () => false)).toBe(false);
      expect(crates.grab(id, "other", origin, () => true)).toBe(true);
      expect(crates.snapshots()[0]).toMatchObject({ ownerId: "owner", holder: "other" });
      expect(crates.release("owner")).toBe(false);
      expect(crates.release("other", direction)).toBe(true);
      const expired = vi.fn();
      crates.step(AMMO_CRATE.lifetimeSeconds, expired);
      expect(expired).toHaveBeenCalledWith("owner");
      expect(crates.snapshots()).toHaveLength(0);
      expect(sandbox.world.bodies.len()).toBe(initialBodies);
    } finally { crates.clear(); sandbox.world.free(); }
  });

  it("validates eligibility, feet range and visibility before invoking an atomic refill", async () => {
    const sandbox = await createPhysicsSandbox([]);
    const crates = new AmmoCratePhysics(sandbox.world);
    const refill = vi.fn(() => 1), burst = vi.fn();
    const player = { id: "player", x: 0, y: 0, z: 0, alive: true, downed: false };
    try {
      crates.deploy("owner", "standard", { x: 0, y: 0.2, z: 0 }, { x: 1, y: 0, z: 0 });
      const id = crates.snapshots()[0].id;
      const use = (changes = {}, visible = true) => crates.use(id, { ...player, ...changes }, () => visible, refill, burst).result;
      expect(use({ downed: true })).toBe("unavailable");
      expect(use({ alive: false })).toBe("unavailable");
      expect(use({ x: AMMO_CRATE.radius + 1 })).toBe("out-of-range");
      expect(use({}, false)).toBe("blocked");
      crates.grab(id, "holder", { x: 0, y: 1, z: 0 }, () => true);
      expect(use()).toBe("unavailable");
      crates.release("holder");
      expect(refill).not.toHaveBeenCalled();
      expect(use()).toBe("resupplied");
      expect(use({ id: "simultaneous-player" })).toBe("unavailable");
      expect(refill).toHaveBeenCalledTimes(1);
      expect(burst).toHaveBeenCalledTimes(1);
      expect(crates.snapshots()).toHaveLength(0);
    } finally { crates.clear(); sandbox.world.free(); }
  });
});
