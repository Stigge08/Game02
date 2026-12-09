import { describe, expect, it } from "vitest";
import { StructuralIntegrity } from "./structuralIntegrity.js";
import { TEST_STRUCTURE, type StructuralComponent } from "./structures.js";

function component(id: string, anchored = false): StructuralComponent {
  return {
    id, anchored, kind: "wall", position: [0, 0, 0], size: [1, 1, 1],
    materialId: "test", maxIntegrity: 100,
  };
}

describe("structural integrity", () => {
  it("applies full damage and one-hop 20% damage, clamps, and does not propagate from zero", () => {
    const model = new StructuralIntegrity(TEST_STRUCTURE);
    const states = (id: string) => model.snapshot().find((state) => state.id === id)!;
    expect(model.snapshot().every((state) => state.supported)).toBe(true);

    model.applyDamage("test-wall-north", 75);
    expect(states("test-wall-north").integrity).toBe(25);
    expect(states("test-support-nw").integrity).toBe(135);
    expect(states("test-support-ne").integrity).toBe(135);
    expect(states("test-roof").integrity).toBe(200);

    model.applyDamage("test-wall-north", 100);
    expect(states("test-wall-north")).toEqual({ id: "test-wall-north", integrity: 0, supported: false });
    expect(states("test-support-nw").integrity).toBe(115);
    const snapshot = model.snapshot();
    model.applyDamage("test-wall-north", 100);
    expect(model.snapshot()).toEqual(snapshot);
  });

  it("handles cyclic and disconnected graphs and requires a path through intact components", () => {
    const model = new StructuralIntegrity({
      components: [component("anchor", true), component("a"), component("b"), component("c"), component("island")],
      connections: [
        { a: "anchor", b: "a" }, { a: "a", b: "b" },
        { a: "b", b: "c" }, { a: "c", b: "a" },
      ],
    });
    const supported = () => model.snapshot().filter((state) => state.supported).map((state) => state.id);
    expect(supported()).toEqual(["a", "anchor", "b", "c"]);
    model.applyDamage("anchor", 100);
    expect(supported()).toEqual([]);
    expect(model.snapshot().find((state) => state.id === "a")?.integrity).toBe(80);
  });

  it("keeps a component supported through an alternate intact anchor", () => {
    const model = new StructuralIntegrity({
      components: [component("left", true), component("right", true), component("roof")],
      connections: [{ a: "left", b: "roof" }, { a: "right", b: "roof" }],
    });
    model.applyDamage("left", 100);
    expect(model.snapshot().find((state) => state.id === "roof")).toEqual({
      id: "roof", integrity: 80, supported: true,
    });
    model.applyDamage("right", 100);
    expect(model.snapshot().find((state) => state.id === "roof")).toEqual({
      id: "roof", integrity: 60, supported: false,
    });
  });

  it("detaches an unsupported chain and ignores subsequent damage to detached pieces", () => {
    const model = new StructuralIntegrity({
      components: [component("anchor", true), component("bridge"), component("roof"), component("independent", true)],
      connections: [{ a: "anchor", b: "bridge" }, { a: "bridge", b: "roof" }],
    });
    model.applyDamage("anchor", 100);
    expect(model.snapshot()).toEqual([
      { id: "anchor", integrity: 0, supported: false },
      { id: "bridge", integrity: 80, supported: false },
      { id: "independent", integrity: 100, supported: true },
      { id: "roof", integrity: 100, supported: false },
    ]);
    const detached = model.snapshot();
    model.applyDamage("bridge", 100);
    expect(model.snapshot()).toEqual(detached);
  });

  it("rejects invalid damage, component IDs, and graph definitions", () => {
    const model = new StructuralIntegrity(TEST_STRUCTURE);
    for (const damage of [0, -1, NaN, Infinity]) {
      expect(() => model.applyDamage("test-roof", damage)).toThrow(RangeError);
    }
    expect(() => model.applyDamage("missing", 1)).toThrow(RangeError);
    expect(() => new StructuralIntegrity({ components: [component("a"), component("a")], connections: [] })).toThrow();
    expect(() => new StructuralIntegrity({ components: [component("a")], connections: [{ a: "a", b: "missing" }] })).toThrow();
    expect(() => new StructuralIntegrity({ components: [component("a"), component("b")], connections: [{ a: "a", b: "b" }, { a: "b", b: "a" }] })).toThrow();
  });

  it("restores authoritative damage and support without recreating detached components", () => {
    const server = new StructuralIntegrity(TEST_STRUCTURE);
    server.applyDamage("test-wall-north", 100);
    const local = new StructuralIntegrity(TEST_STRUCTURE);
    local.restore(server.snapshot());
    expect(local.snapshot()).toEqual(server.snapshot());
    local.applyDamage("test-support-nw", 75);
    expect(local.snapshot().find((state) => state.id === "test-wall-north")?.integrity).toBe(0);
    expect(() => local.restore(server.snapshot().slice(1))).toThrow("Incomplete");
    const invalid = server.snapshot();
    invalid[0].supported = !invalid[0].supported;
    expect(() => local.restore(invalid)).toThrow("Inconsistent");
  });
});
