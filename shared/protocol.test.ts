import { describe, expect, it } from "vitest";
import { isArtilleryRequest, isBotDifficultyMessage, isExplosiveMessage, isPoseMessage, isShotMessage, isStickyGrabMessage, isSentryRequest } from "./protocol.js";

describe("artillery requests", () => {
  it("accepts direct pickup intent rather than the removed operate action", () => {
    const request = { requestId: "pickup", owner: "owner", action: "move" };
    expect(isArtilleryRequest(request)).toBe(true);
    expect(isArtilleryRequest({ ...request, action: "mount" })).toBe(false);
  });
});

describe("sentry requests", () => {
  it("accepts bounded placement/interaction intents, not malformed positions or variants", () => {
    const place = { requestId: "1", action: "place", variant: "light", point: { x: 1, y: 0, z: 2 }, yaw: 0 };
    expect(isSentryRequest(place)).toBe(true);
    expect(isSentryRequest({ ...place, variant: "explosive" })).toBe(false);
    expect(isSentryRequest({ ...place, point: { x: NaN, y: 0, z: 0 } })).toBe(false);
    expect(isSentryRequest({ ...place, yaw: Infinity })).toBe(false);
    expect(isSentryRequest({ ...place, id: "" })).toBe(false);
    expect(isSentryRequest({ requestId: "2", action: "toggle", id: "sentry-1" })).toBe(true);
    expect(isSentryRequest({ requestId: "2", action: "grab", id: "sentry-1" })).toBe(true);
    expect(isSentryRequest({ requestId: "2", action: "fire", id: "sentry-1" })).toBe(false);
    expect(isSentryRequest({ ...place, requestId: "x".repeat(65) })).toBe(false);
  });
});

describe("pose message", () => {
  it("accepts finite numeric poses and rejects anything else", () => {
    const pose = { x: 1, y: 0, z: -2, yaw: 0.5, pitch: 0 };
    expect(isPoseMessage(pose)).toBe(true);
    expect(isPoseMessage({ ...pose, crouching: true })).toBe(true);
    expect(isPoseMessage({ ...pose, crouching: "yes" })).toBe(false);
    expect(isPoseMessage({ ...pose, grounded: false, verticalVelocity: -4 })).toBe(true);
    expect(isPoseMessage({ ...pose, grounded: 1 })).toBe(false);
    expect(isPoseMessage({ ...pose, verticalVelocity: Infinity })).toBe(false);
    expect(isPoseMessage({ ...pose, aiming: true, equippedWeapon: -1 })).toBe(true);
    expect(isPoseMessage({ ...pose, equippedWeapon: 2 })).toBe(true);
    expect(isPoseMessage({ ...pose, equippedWeapon: 3 })).toBe(false);
    expect(isPoseMessage({ ...pose, equippedWeapon: 0.5 })).toBe(false);
    expect(isPoseMessage({ ...pose, aiming: "yes" })).toBe(false);
    expect(isPoseMessage({ ...pose, x: Number.NaN })).toBe(false);
    expect(isPoseMessage({ ...pose, y: Infinity })).toBe(false);
    expect(isPoseMessage({ ...pose, yaw: "1" })).toBe(false);
    expect(isPoseMessage({ x: 1 })).toBe(false);
    expect(isPoseMessage(null)).toBe(false);
    expect(isPoseMessage("pose")).toBe(false);
  });
});

describe("shot message", () => {
  const shot = { weapon: 1, origin: { x: 0, y: 1.6, z: 0 }, direction: { x: 0, y: 0, z: -1 } };
  it("accepts known weapons with finite vectors and rejects the rest", () => {
    expect(isShotMessage(shot)).toBe(true);
    expect(isShotMessage({ ...shot, weapon: 2 })).toBe(false);
    expect(isShotMessage({ ...shot, weapon: -1 })).toBe(false);
    expect(isShotMessage({ ...shot, weapon: 0.5 })).toBe(false);
    expect(isShotMessage({ ...shot, origin: { x: 0, y: 0 } })).toBe(false);
    expect(isShotMessage({ ...shot, direction: { x: 0, y: Number.NaN, z: 1 } })).toBe(false);
    expect(isShotMessage(null)).toBe(false);
  });
});

describe("sticky explosive message", () => {
  it("accepts sticky bombs and rejects malformed requests", () => {
    const message = { kind: "stickyBomb", origin: { x: 0, y: 1.7, z: 0 }, direction: { x: 0, y: 0, z: -1 } };
    expect(isExplosiveMessage(message)).toBe(true);
    expect(isExplosiveMessage({ ...message, kind: "proximityBomb" })).toBe(true);
    expect(isExplosiveMessage({ ...message, kind: "unknown" })).toBe(false);
    expect(isExplosiveMessage({ ...message, direction: { x: 0, y: Infinity, z: 0 } })).toBe(false);
  });
});

describe("bot difficulty message", () => {
  it("accepts only whole percentages from 0 through 100", () => {
    expect(isBotDifficultyMessage({ percent: 0 })).toBe(true);
    expect(isBotDifficultyMessage({ percent: 30 })).toBe(true);
    expect(isBotDifficultyMessage({ percent: 100 })).toBe(true);
    expect(isBotDifficultyMessage({ percent: 30.5 })).toBe(false);
    expect(isBotDifficultyMessage({ percent: -1 })).toBe(false);
    expect(isBotDifficultyMessage({ percent: 101 })).toBe(false);
    expect(isBotDifficultyMessage(null)).toBe(false);
  });
});

describe("sticky bomb pickup message", () => {
  it("accepts a non-empty sticky bomb id only", () => {
    expect(isStickyGrabMessage({ stickyId: "12" })).toBe(true);
    expect(isStickyGrabMessage({ stickyId: "" })).toBe(false);
    expect(isStickyGrabMessage({ stickyId: 12 })).toBe(false);
    expect(isStickyGrabMessage(null)).toBe(false);
  });
});


describe("class loadout message", () => {
  it("accepts bounded class and tool-option selections", async () => {
    const { isClassLoadoutMessage } = await import("./protocol.js");
    expect(isClassLoadoutMessage({ classId: "support", toolOptionIds: ["ammo-supply-kit"] })).toBe(true);
    expect(isClassLoadoutMessage({ classId: "", toolOptionIds: [] })).toBe(false);
    expect(isClassLoadoutMessage({ classId: "support", toolOptionIds: [""] })).toBe(false);
    expect(isClassLoadoutMessage({ classId: "support", toolOptionIds: new Array(6).fill("tool") })).toBe(false);
    expect(isClassLoadoutMessage({ classId: "support", toolOptionIds: "ammo-supply-kit" })).toBe(false);
    expect(isClassLoadoutMessage(null)).toBe(false);
  });
});

describe("class tool action message", () => {
  it("accepts only bounded non-empty request and tool ids", async () => {
    const { isClassToolActionMessage } = await import("./protocol.js");
    expect(isClassToolActionMessage({ requestId: "request-1", toolOptionId: "medical-kit" })).toBe(true);
    expect(isClassToolActionMessage({ requestId: "", toolOptionId: "medical-kit" })).toBe(false);
    expect(isClassToolActionMessage({ requestId: "request-1", toolOptionId: "" })).toBe(false);
    expect(isClassToolActionMessage({ requestId: "x".repeat(65), toolOptionId: "medical-kit" })).toBe(false);
    expect(isClassToolActionMessage(null)).toBe(false);
  });
});
