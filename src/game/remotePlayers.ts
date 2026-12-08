import * as THREE from "three";
import type { PoseMessage } from "../../shared/protocol";
import { PoseTrack } from "./poseTrack";

const COLORS = [0x4aa3df, 0xe0a030, 0x8f6fd6, 0x3fbf8f, 0xd6586f, 0xc9d34a, 0x56c7c7, 0xd98c5f];

type Avatar = { root: THREE.Group; head: THREE.Mesh; track: PoseTrack; geometries: THREE.BufferGeometry[]; material: THREE.Material };

export function avatarColor(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}

/** Simple blockout avatars for other players, smoothed with {@link PoseTrack}. */
export class RemotePlayers {
  private readonly avatars = new Map<string, Avatar>();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly createMaterial: (color: number) => THREE.Material,
  ) {}

  get count(): number {
    return this.avatars.size;
  }

  has(id: string): boolean {
    return this.avatars.has(id);
  }

  add(id: string, pose: PoseMessage, time: number): void {
    if (this.avatars.has(id)) return;
    const material = this.createMaterial(avatarColor(id));
    const geometries = [
      new THREE.BoxGeometry(0.6, 1.1, 0.36),
      new THREE.BoxGeometry(0.32, 0.32, 0.32),
      new THREE.BoxGeometry(0.1, 0.1, 0.55),
    ];
    const root = new THREE.Group();
    const body = new THREE.Mesh(geometries[0], material);
    body.position.y = 0.65;
    const head = new THREE.Mesh(geometries[1], material);
    head.position.y = 1.45;
    const gun = new THREE.Mesh(geometries[2], material);
    gun.position.set(0.3, 1.1, -0.35);
    root.add(body, head, gun);
    this.scene.add(root);
    const track = new PoseTrack();
    track.push(pose, time);
    this.avatars.set(id, { root, head, track, geometries, material });
    this.apply(this.avatars.get(id)!, pose);
  }

  pushPose(id: string, pose: PoseMessage, time: number): void {
    this.avatars.get(id)?.track.push(pose, time);
  }

  setAlive(id: string, alive: boolean): void {
    const avatar = this.avatars.get(id);
    if (avatar) avatar.root.visible = alive;
  }

  /** Jumps to a pose without interpolating from the old position (respawn). */
  snap(id: string, pose: PoseMessage, time: number): void {
    const avatar = this.avatars.get(id);
    if (!avatar) return;
    avatar.track.clear();
    avatar.track.push(pose, time);
    this.apply(avatar, pose);
  }

  remove(id: string): void {
    const avatar = this.avatars.get(id);
    if (!avatar) return;
    this.scene.remove(avatar.root);
    for (const geometry of avatar.geometries) geometry.dispose();
    avatar.material.dispose();
    this.avatars.delete(id);
  }

  update(time: number): void {
    for (const avatar of this.avatars.values()) {
      const pose = avatar.track.sample(time);
      if (pose) this.apply(avatar, pose);
    }
  }

  private apply(avatar: Avatar, pose: PoseMessage): void {
    avatar.root.position.set(pose.x, pose.y, pose.z);
    avatar.root.rotation.y = -pose.yaw;
    avatar.head.rotation.x = pose.pitch;
  }
}
