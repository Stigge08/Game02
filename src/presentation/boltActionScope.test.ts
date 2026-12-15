import { expect, it } from "vitest";
import { BoltActionScope } from "./boltActionScope.js";
import { PLAYER_VIEW_TUNING } from "./playerViewTuning.js";

it.each([
  ["factory", 2, 4, 6],
  ["long-range", 6, 10, 14],
] as const)("steps through the %s scope magnifications", (optic, low, middle, high) => {
  const scope = new BoltActionScope(optic);
  const projectedMagnification = () =>
    Math.tan(PLAYER_VIEW_TUNING.normalFov * Math.PI / 360) / Math.tan(scope.fieldOfView * Math.PI / 360);

  scope.scroll(120);
  expect(projectedMagnification()).toBeCloseTo(low);
  scope.scroll(-120);
  expect(projectedMagnification()).toBeCloseTo(middle);
  scope.scroll(-120);
  expect(projectedMagnification()).toBeCloseTo(high);
  scope.scroll(-120);
  expect(scope.magnification).toBe(high);
  scope.scroll(120);
  expect(scope.magnification).toBe(middle);
});
