import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { PHYSICS_GRAVITY, PHYSICS_TIMESTEP } from "../../shared/physicsBoxes.js";
import { ANIMATION_SHOWCASE, showcaseOrigin, sampleShowcase } from "../game/animationShowcase.js";
import { CHARACTER_ANIMATION_TUNING as T } from "../game/characterAnimationTuning.js";
import { RagdollSystem } from "../game/ragdoll.js";

import { FieldSoldierPreview, soldierLoops, soldierTransitions } from "./fieldSoldierPreview.js";
import { SOLDIER_CLASSES } from "../../shared/soldierClasses";

export class AnimationGallery {
  private soldier?: FieldSoldierPreview;
  private inspectingSoldier = false;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private readonly controls: OrbitControls;
  private readonly rigs: RagdollSystem;
  private readonly labels: { element: HTMLElement; position: THREE.Vector3 }[] = [];
  private readonly listeners = new AbortController();
  private readonly resize: ResizeObserver;
  private accumulator = 0;
  private time = 0;
  private paused = false;
  private speed = 1;
  private readonly dead = new Set<string>();
  private revivedDownedCycle?: number;

  static async create(host: HTMLElement): Promise<AnimationGallery> {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: PHYSICS_GRAVITY, z: 0 });
    try {
      return new AnimationGallery(host, world);
    } catch (error) {
      world.free();
      throw error;
    }
  }

  private constructor(private readonly host: HTMLElement, private readonly world: RAPIER.World) {
    world.timestep = PHYSICS_TIMESTEP;
    world.createCollider(RAPIER.ColliderDesc.cuboid(30, 0.1, 30).setTranslation(0, -0.1, 0));
    this.scene.background = new THREE.Color(0x19251f);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x68786c, 3));
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.position.set(5, 10, 8);
    this.scene.add(sun, new THREE.GridHelper(24, 24, 0x829b85, 0x344c3e));
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.domElement.setAttribute("aria-label", "Animation gallery. Drag to orbit, scroll to zoom.");
    this.host.append(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.maxPolarAngle = Math.PI / 2;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 40;
    this.rigs = new RagdollSystem(world, this.scene);
    ANIMATION_SHOWCASE.forEach((entry, index) => {
      const origin = showcaseOrigin(index);
      this.rigs.spawn(entry.id, "player", { position: origin, yaw: Math.PI, powered: true }, 0);
      const element = document.createElement("span");
      element.className = "animation-gallery-label";
      element.textContent = entry.label;
      this.host.append(element);
      this.labels.push({ element, position: new THREE.Vector3(origin.x, 2.2, origin.z) });
    });
    this.focus(-1);
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.fit();
    const panel = host.parentElement!;
    const pause = panel.querySelector<HTMLButtonElement>("#animation-pause")!;
    const speed = panel.querySelector<HTMLSelectElement>("#animation-speed")!;
    const focus = panel.querySelector<HTMLSelectElement>("#animation-focus")!;
    const role = panel.querySelector<HTMLSelectElement>("#animation-class")!;
    const team = panel.querySelector<HTMLSelectElement>("#animation-team")!;
    role.replaceChildren(...SOLDIER_CLASSES.map(entry => new Option(entry.name,entry.id)));
    role.disabled = team.disabled = true;
    const dress = () => this.soldier?.dress(SOLDIER_CLASSES[role.selectedIndex].id,Number(team.value));
    for (const select of [role,team]) select.addEventListener("change",dress,{signal:this.listeners.signal});
    pause.textContent = "PAUSE";
    speed.value = "1";
    focus.replaceChildren(new Option("All animations", "-1"),
      ...ANIMATION_SHOWCASE.map((entry, i) => new Option(entry.label, String(i))));
    pause.addEventListener("click", () => {
      this.paused = !this.paused;
      pause.textContent = this.paused ? "PLAY" : "PAUSE";
    }, { signal: this.listeners.signal });
    speed.addEventListener("change", () => { this.speed = Number(speed.value); }, { signal: this.listeners.signal });
    const motions = document.createElement("optgroup");
    motions.label = "Field soldier · loading…";
    focus.prepend(motions);
    focus.value = "-1";
    void FieldSoldierPreview.load().then(preview => {
      if (this.listeners.signal.aborted) return preview.dispose();
      this.soldier = preview;
      motions.label = "Field soldier";
      for (const name of [...soldierLoops, ...soldierTransitions]) {
        motions.append(new Option(name.replace(/([a-z])([A-Z])/g, "$1 $2"), name));
      }
    }).catch(error => {
      motions.label = "Field soldier unavailable";
      console.warn("Could not load field soldier preview", error);
    });
    focus.addEventListener("change", () => {
      const wasInspecting = this.inspectingSoldier;
      this.inspectingSoldier = Number.isNaN(Number(focus.value));
      role.disabled = team.disabled = !this.inspectingSoldier;
      if (!this.inspectingSoldier) return this.focus(Number(focus.value));
      dress();
      this.soldier!.play(focus.value);
      for (const label of this.labels) label.element.hidden = true;
      panel.querySelector<HTMLButtonElement>("#animation-revive")!.disabled = true;
      if (!wasInspecting) {
        this.controls.target.set(0, .88, 0);
        this.camera.position.set(1.45, 1.2, -2.35);
        this.controls.update();
      }
    }, { signal: this.listeners.signal });
    panel.querySelector("#animation-reset")!.addEventListener("click", () => {
      if (this.inspectingSoldier) return this.soldier!.restart();
      this.time = 0;
      this.accumulator = 0;
      this.dead.clear();
      this.revivedDownedCycle = undefined;
      ANIMATION_SHOWCASE.forEach((entry, i) => this.rigs.revive(entry.id, showcaseOrigin(i), Math.PI));
      this.rigs.update(0);
    }, { signal: this.listeners.signal });
    panel.querySelector<HTMLButtonElement>("#animation-revive")!.addEventListener("click", () => {
      if (!sampleShowcase("downed", this.time).input.downed || this.dead.has("downed")) return;
      this.revivedDownedCycle = Math.floor(this.time / 10);
      this.paused = false;
      pause.textContent = "PAUSE";
    }, { signal: this.listeners.signal });
  }

  update(delta: number): void {
    if (this.inspectingSoldier && this.soldier) {
      const time = this.soldier.update(this.paused ? 0 : delta * this.speed);
      this.controls.update();
      this.renderer.render(this.soldier.scene, this.camera);
      this.host.parentElement!.querySelector("#animation-time")!.textContent = `${time.toFixed(2)} s`;
      return;
    }
    if (!this.paused) {
      this.accumulator = Math.min(this.accumulator + delta * this.speed, T.maxDelta);
      while (this.accumulator >= PHYSICS_TIMESTEP) {
        this.time += PHYSICS_TIMESTEP;
        ANIMATION_SHOWCASE.forEach((entry, index) => {
          const sample = sampleShowcase(entry.id, this.time);
          if (entry.id === "downed" && this.revivedDownedCycle === Math.floor(this.time / 10)) {
            sample.input.downed = false;
            sample.dead = false;
          }
          const origin = showcaseOrigin(index);
          const position = {
            x: origin.x + sample.input.position.x,
            y: sample.input.position.y,
            z: origin.z + sample.input.position.z,
          };
          if (sample.dead && !this.dead.has(entry.id)) {
            this.rigs.kill(entry.id, { x: 0, y: 2, z: 3 });
            this.dead.add(entry.id);
          } else if (!sample.dead && this.dead.delete(entry.id)) {
            this.rigs.revive(entry.id, position, sample.input.yaw);
          }
          if (!sample.dead) {
            this.rigs.setRootPose(entry.id, position, sample.input.yaw);
            this.rigs.setMovement(entry.id, sample.input, PHYSICS_TIMESTEP);
          }
        });
        this.rigs.prepareStep(PHYSICS_TIMESTEP);
        this.world.step();
        this.accumulator -= PHYSICS_TIMESTEP;
      }
    }
    this.rigs.update(this.paused ? 0 : delta * this.speed, this.accumulator / PHYSICS_TIMESTEP);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.host.parentElement!.querySelector("#animation-time")!.textContent = `${this.time.toFixed(2)} s`;
    this.host.parentElement!.querySelector<HTMLButtonElement>("#animation-revive")!.disabled =
      !sampleShowcase("downed", this.time).input.downed || this.dead.has("downed") ||
      this.revivedDownedCycle === Math.floor(this.time / 10);
    for (const label of this.labels) {
      const point = label.position.clone().project(this.camera);
      label.element.hidden = point.z < -1 || point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
      label.element.style.left = `${(point.x + 1) * 50}%`;
      label.element.style.top = `${(1 - point.y) * 50}%`;
    }
  }

  dispose(): void {
    this.listeners.abort();
    this.resize.disconnect();
    this.controls.dispose();
    this.soldier?.dispose();
    ANIMATION_SHOWCASE.forEach(entry => this.rigs.remove(entry.id));
    this.scene.traverse(object => {
      if (object instanceof THREE.LineSegments) {
        object.geometry.dispose();
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
      }
    });
    this.world.free();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.host.replaceChildren();
  }

  private focus(index: number): void {
    const origin = index < 0 ? { x: 0, y: 0, z: 0 } : showcaseOrigin(index);
    this.controls.target.set(origin.x, 0.9, origin.z);
    this.camera.position.set(origin.x + (index < 0 ? 14 : 3), index < 0 ? 17 : 2.6, origin.z + (index < 0 ? 20 : 5));
    this.controls.update();
  }

  private fit(): void {
    const width = this.host.clientWidth, height = this.host.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }
}
