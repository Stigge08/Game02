// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { SentryClient } from "./sentryClient.js";
import { SentryPhysics } from "./sentryPhysics.js";
import { createPhysicsSandbox } from "./physicsSandbox.js";
import type { SentryRequest } from "../../shared/sentry.js";

describe("sentry client intent", () => {
  it("rejects placement when another object is picked up during preview", async () => {
    const sandbox = await createPhysicsSandbox([]);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(12, 1.72, 14);
    camera.lookAt(12, 0, 12);
    let holdingOther = false;
    const sent: SentryRequest[] = [], notices: string[] = [];
    const client = new SentryClient(() => camera, new THREE.Scene(), {
      actorId: () => "owner", status: () => "online", variant: () => "standard",
      holdingOther: () => holdingOther, yaw: () => 0,
      notice: (_title, detail) => notices.push(detail), send: (request) => sent.push(request),
    });
    client.physics = new SentryPhysics(sandbox.world);
    try {
      client.togglePreview();
      holdingOther = true;
      expect(client.primary()).toBe(true);
      expect(client.snapshots()).toHaveLength(0);
      expect(sent).toHaveLength(0);
      expect(notices.at(-1)).toBe("DROP THE OTHER HELD OBJECT FIRST");
      expect(client.previewActive).toBe(true);
    } finally { client.clear(); sandbox.world.free(); }
  });

  it("waits for server acknowledgement, ignores other feedback and cancels only confirmed placement", async () => {
    const sandbox = await createPhysicsSandbox([]);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
    camera.position.set(12, 1.72, 14);
    camera.lookAt(12, 0, 12);
    const shoulder = new THREE.PerspectiveCamera();
    shoulder.position.set(13, 2.4, 19);
    shoulder.lookAt(12, 0, 12);
    let interaction = shoulder;
    const sent: SentryRequest[] = [];
    const notices: string[] = [];
    const client = new SentryClient(() => interaction, scene, { actorId: () => "owner", status: () => "online",
      variant: () => "standard", holdingOther: () => false, yaw: () => 0, notice: (title) => notices.push(title), send: (request) => sent.push(request) });
    client.physics = new SentryPhysics(sandbox.world);
    try {
      client.togglePreview();
      expect(client.primary()).toBe(true);
      expect(sent).toHaveLength(0);
      interaction = camera;
      expect(client.primary()).toBe(true);
      client.primary();
      expect(sent).toHaveLength(1);
      client.feedback({ requestId: "other", ok: true, reason: "PLACED" });
      expect(client.previewActive).toBe(true);
      client.feedback({ requestId: sent[0].requestId, ok: false, reason: "BLOCKED" });
      expect(client.previewActive).toBe(true);
      client.update(0.1, true);
      expect(notices.at(-1)).toBe("SENTRY ACTION REJECTED");
      client.primary();
      client.feedback({ requestId: sent[1].requestId, ok: true, reason: "PLACED" });
      expect(client.previewActive).toBe(false);
    } finally { client.clear(); sandbox.world.free(); }
  });

  it("allows another class to preview a carried device and cancel without throwing or losing it", async () => {
    const sandbox = await createPhysicsSandbox([]);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
    camera.position.set(12, 1.72, 14);
    camera.lookAt(12, 0, 12);
    const physics = new SentryPhysics(sandbox.world);
    const client = new SentryClient(() => camera, scene, { actorId: () => "carrier", status: () => "online",
      variant: () => undefined, holdingOther: () => false, yaw: () => 0, notice: () => {}, send: () => {} });
    client.physics = physics;
    try {
      const placed = physics.place("owner", "heavy", camera.position, { x: 12, y: 0, z: 12 }, 0);
      expect(placed.ok).toBe(true);
      physics.toggle(placed.id!, "owner", camera.position);
      expect(physics.grab(placed.id!, "carrier", camera.position).ok).toBe(true);
      client.receive(physics.snapshots()[0]);
      client.update(1 / 60, true);
      expect(client.previewActive).toBe(true);
      expect(scene.children.filter((child) => child.visible)).toHaveLength(1);
      client.cancel();
      expect(client.held()).toBe(placed.id);
      expect(client.primary()).toBe(true);
      expect(client.previewActive).toBe(true);
      expect(physics.snapshots()[0]).toMatchObject({ ownerId: "owner", holder: "carrier", variant: "heavy" });
    } finally { client.clear(); sandbox.world.free(); }
  });

  it.each(["connecting", "synchronizing", "reconnecting", "error", "ended"])("cannot mutate device physics while %s", async (status) => {
    const sandbox = await createPhysicsSandbox([]);
    const camera = new THREE.PerspectiveCamera(), notices: string[] = [], sent: SentryRequest[] = [];
    const client = new SentryClient(() => camera, new THREE.Scene(), {
      actorId: () => "owner", status: () => status, variant: () => "standard",
      holdingOther: () => false, yaw: () => 0, notice: (title) => notices.push(title), send: (request) => sent.push(request),
    });
    client.physics = new SentryPhysics(sandbox.world);
    try {
      client.togglePreview();
      expect(client.previewActive).toBe(false);
      expect(client.physics.snapshots()).toHaveLength(0);
      expect(sent).toHaveLength(0);
      expect(notices).toContain("SENTRY UNAVAILABLE");
    } finally { client.clear(); sandbox.world.free(); }
  });
});
