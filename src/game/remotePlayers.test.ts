import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { avatarColor, RemotePlayers } from "./remotePlayers";

const pose = (x: number, yaw = 0) => ({ x, y: 0, z: 2, yaw, pitch: 0 });
const create = () => {
  const scene = new THREE.Scene();
  const players = new RemotePlayers(scene, (color) => new THREE.MeshBasicMaterial({ color }));
  return { scene, players };
};

describe("remote players", () => {
  it("adds, moves and removes an avatar", () => {
    const { scene, players } = create();
    players.add("a", pose(0), 0);
    players.add("a", pose(5), 0);
    expect(players.count).toBe(1);
    expect(scene.children).toHaveLength(1);
    players.pushPose("a", pose(1, 0.5), 0.05);
    players.update(1);
    const root = scene.children[0];
    expect(root.position.x).toBeCloseTo(1);
    expect(root.position.z).toBe(2);
    expect(root.rotation.y).toBeCloseTo(-0.5);
    players.remove("a");
    expect(players.count).toBe(0);
    expect(scene.children).toHaveLength(0);
    players.pushPose("a", pose(3), 2);
    expect(() => players.update(3)).not.toThrow();
  });

  it("hides dead avatars and snaps to the respawn pose", () => {
    const { scene, players } = create();
    players.add("a", pose(0), 0);
    players.setAlive("a", false);
    expect(scene.children[0].visible).toBe(false);
    players.setAlive("a", true);
    players.snap("a", pose(9), 5);
    players.update(5.2);
    expect(scene.children[0].visible).toBe(true);
    expect(scene.children[0].position.x).toBe(9);
    expect(() => players.snap("missing", pose(1), 6)).not.toThrow();
  });

  it("shows a brief muzzle flash and clears it when the avatar dies", () => {
    const { scene, players } = create();
    players.add("a", pose(0), 0);
    const flash = scene.children[0].children[2].children[0];
    expect(flash.visible).toBe(false);
    players.flashWeapon("a", 1);
    expect(flash.visible).toBe(true);
    players.update(1.05);
    expect(flash.visible).toBe(true);
    players.update(1.08);
    expect(flash.visible).toBe(false);
    players.flashWeapon("a", 2);
    players.setAlive("a", false);
    expect(flash.visible).toBe(false);
    players.flashWeapon("a", 2.01);
    expect(flash.visible).toBe(false);
    expect(() => players.flashWeapon("missing", 2)).not.toThrow();
    players.remove("a");
  });

  it("gives each id a stable color", () => {
    expect(avatarColor("abc")).toBe(avatarColor("abc"));
  });
});
