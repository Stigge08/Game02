import { describe, expect, it, vi } from "vitest";
import { moveTabFocus } from "./tabNavigation.js";

describe("tablist keyboard navigation", () => {
  const createTabs = () => Array.from({ length: 3 }, () => ({ focus: vi.fn() }));

  it.each([
    ["ArrowRight", 0, 1],
    ["ArrowLeft", 0, 2],
    ["Home", 2, 0],
    ["End", 0, 2],
  ] as const)("moves focus with %s", (key, current, expected) => {
    const tabs = createTabs();
    const preventDefault = vi.fn();
    const next = moveTabFocus({ key, preventDefault }, tabs, current);

    expect(next).toBe(expected);
    expect(tabs[expected].focus).toHaveBeenCalledOnce();
    expect(preventDefault).toHaveBeenCalledOnce();
  });

  it("does not intercept unrelated keys or empty tablists", () => {
    const preventDefault = vi.fn();
    expect(moveTabFocus({ key: "Enter", preventDefault }, createTabs(), 0)).toBeUndefined();
    expect(moveTabFocus({ key: "ArrowRight", preventDefault }, [], 0)).toBeUndefined();
    expect(preventDefault).not.toHaveBeenCalled();
  });
});
