import * as THREE from "three";
import { AMMO_CRATE } from "../../../../shared/ammoCrate.js";
import { MEDICAL_KIT } from "../../../../shared/medicalKit.js";
import type { SupplyOrigin } from "../../../../shared/portablePacks.js";
import { createSupplyPackModel } from "./supplyPackModel.js";

type Kind = "medical" | "ammo";
const FLIGHT_SECONDS = 0.64;
const HEAL_INTERVAL_MS = 330;

type Particle = {
  root: THREE.Group;
  materials: Set<THREE.Material>;
  origin: THREE.Vector3;
  age: number | undefined;
  angle: number;
};

function createParticle(kind: Kind): Particle {
  const { root } = createSupplyPackModel(kind === "medical" ? MEDICAL_KIT.capacity.standard : AMMO_CRATE.capacity.standard, kind);
  root.scale.setScalar(0.23);
  root.visible = false;
  const materials = new Set<THREE.Material>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const meshMaterials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of meshMaterials) {
      material.transparent = true;
      material.depthWrite = false;
      materials.add(material);
    }
  });
  return { root, materials, origin: new THREE.Vector3(), age: undefined, angle: 0 };
}

export class SupplyTransferEffects {
  private readonly medical = Array.from({ length: 3 }, () => createParticle("medical"));
  private readonly ammo = Array.from({ length: 3 }, () => createParticle("ammo"));
  private readonly particles = [...this.medical, ...this.ammo];
  private nextHealAt = 0;

  constructor(scene: THREE.Scene) {
    for (const { root } of this.particles) scene.add(root);
  }

  heal(origin: SupplyOrigin, now: number): void {
    if (now < this.nextHealAt) return;
    const particle = this.medical.find(({ age }) => age === undefined);
    if (!particle) return;
    this.nextHealAt = now + HEAL_INTERVAL_MS;
    this.launch(particle, origin, 0, now * 0.003);
  }

  resupply(origin: SupplyOrigin): void {
    this.ammo.forEach((particle, i) => this.launch(particle, origin, i * 0.14, i * 2));
  }

  private launch(particle: Particle, origin: SupplyOrigin, delay: number, angle: number): void {
    particle.origin.copy(origin);
    particle.origin.y += 0.18;
    particle.age = -delay;
    particle.angle = angle;
    particle.root.visible = false;
  }

  update(delta: number, recipient: THREE.Vector3): void {
    for (const particle of this.particles) {
      if (particle.age === undefined) continue;
      particle.age += delta;
      if (particle.age >= FLIGHT_SECONDS) {
        particle.age = undefined;
        particle.root.visible = false;
        continue;
      }
      if (particle.age < 0) continue;
      const t = particle.age / FLIGHT_SECONDS;
      const arc = Math.sin(Math.PI * t);
      const { root, angle } = particle;
      root.visible = true;
      root.position.copy(particle.origin).lerp(recipient, t);
      root.position.x += Math.cos(angle) * 0.14 * arc;
      root.position.y += 0.36 * arc;
      root.position.z += Math.sin(angle) * 0.14 * arc;
      root.rotation.set(0.24 + 4 * t, angle + 7 * t, 0.16);
      for (const material of particle.materials) material.opacity = 0.64 * Math.min(1, t * 9, (1 - t) * 4);
    }
  }

  clear(): void {
    this.nextHealAt = 0;
    for (const particle of this.particles) {
      particle.age = undefined;
      particle.root.visible = false;
    }
  }
}
