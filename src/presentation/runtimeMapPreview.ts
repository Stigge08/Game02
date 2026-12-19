import * as THREE from "three";
import type { RuntimeMapDefinition } from "../../shared/runtimeMap.js";
import { buildRuntimeMapScene, type RuntimeMapScene } from "../adapters/rendering/three/runtimeMapScene.js";

/** Isolated, render-only preview of an imported runtime map. No gameplay or physics is created. */
export class RuntimeMapPreview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 1000);
  private readonly observer: ResizeObserver;
  private readonly abort = new AbortController();
  private frame = 0;
  private readonly canvas: HTMLCanvasElement;
  private readonly target = new THREE.Vector3();
  private radius = 30;
  private azimuth = Math.PI * 0.28;
  private elevation = 0.72;
  private dragging = false;
  private previousX = 0;
  private previousY = 0;
  private lastTime = 0;
  private disposed = false;
  private runtimeScene?: RuntimeMapScene;

  private readonly ready: Promise<void>;

  constructor(private readonly host: HTMLElement, map: RuntimeMapDefinition, still = false) {
    this.canvas = document.createElement("canvas");
    this.canvas.style.touchAction = "none";
    this.canvas.setAttribute("aria-label", `${map.name} rotating 3D custom map preview`);
    this.host.replaceChildren(this.canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: false, powerPreference: "low-power" });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor("#111b1b", 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene.background = new THREE.Color("#111b1b");
    this.scene.add(new THREE.HemisphereLight("#e4f0e2", "#26332f", 2));
    const key = new THREE.DirectionalLight("#fff1d4", 2.4);
    key.position.set(-30, 45, -35);
    this.scene.add(key);

    const width = map.bounds.maxX - map.bounds.minX;
    const depth = map.bounds.maxZ - map.bounds.minZ;
    let maxY = 3;
    for (const entity of map.entities) {
      if ("transform" in entity && entity.transform) {
        const y = entity.transform.position[1];
        maxY = Math.max(maxY, y + Math.max(...entity.transform.scale) * 4);
      } else if (entity.kind === "objective") {
        maxY = Math.max(maxY, entity.position[1] + entity.occupancyHeight);
      } else if (entity.kind === "structure") {
        for (const component of entity.components) {
          maxY = Math.max(maxY, entity.transform.position[1] + component.position[1] + component.size[1] / 2);
        }
      }
    }
    this.target.set((map.bounds.minX + map.bounds.maxX) / 2, Math.max(0.5, maxY * 0.3), (map.bounds.minZ + map.bounds.maxZ) / 2);
    this.radius = Math.max(width, depth, maxY * 2) * 1.45;

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.host);
    this.canvas.addEventListener("pointerdown", this.onPointerDown, { signal: this.abort.signal });
    this.canvas.addEventListener("pointermove", this.onPointerMove, { signal: this.abort.signal });
    this.canvas.addEventListener("pointerup", this.onPointerUp, { signal: this.abort.signal });
    this.canvas.addEventListener("pointercancel", this.onPointerUp, { signal: this.abort.signal });
    this.canvas.addEventListener("lostpointercapture", this.onPointerUp, { signal: this.abort.signal });
    window.addEventListener("pagehide", this.dispose, { once: true, signal: this.abort.signal });
    document.addEventListener("visibilitychange", this.onVisibilityChange, { signal: this.abort.signal });
    this.updateCamera();
    this.resize();
    if (!still) this.frame = requestAnimationFrame(this.animate);

    this.ready = buildRuntimeMapScene(map, this.scene).then((runtimeScene) => {
      if (this.disposed) {
        runtimeScene.dispose();
        return;
      }
      this.runtimeScene = runtimeScene;
    }).catch((error: unknown) => {
      if (still) throw error;
      if (!this.disposed) {
        const message = error instanceof Error ? error.message : String(error);
        const notice = document.createElement("p");
        notice.className = "map-preview-error";
        notice.textContent = `3D map preview unavailable: ${message}`;
        this.host.replaceChildren(notice);
        cancelAnimationFrame(this.frame);
      }
    });
  }

  private readonly onPointerDown = (event: PointerEvent) => {
    this.dragging = true;
    this.previousX = event.clientX;
    this.previousY = event.clientY;
    this.canvas.setPointerCapture(event.pointerId);
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    if (!this.dragging) return;
    const dx = event.clientX - this.previousX;
    const dy = event.clientY - this.previousY;
    this.previousX = event.clientX;
    this.previousY = event.clientY;
    this.azimuth -= dx * 0.008;
    this.elevation = THREE.MathUtils.clamp(this.elevation + dy * 0.006, 0.22, 1.25);
    this.updateCamera();
  };

  private readonly onPointerUp = () => { this.dragging = false; };

  private readonly onVisibilityChange = () => {
    if (!document.hidden) this.resize();
  };

  private readonly animate = (time: number) => {
    if (this.disposed) return;
    if (this.lastTime && time - this.lastTime < 1000 / 30) {
      this.frame = requestAnimationFrame(this.animate);
      return;
    }
    const delta = this.lastTime ? Math.min((time - this.lastTime) / 1000, 0.05) : 0;
    this.lastTime = time;
    if (!document.hidden && this.host.getBoundingClientRect().width > 0) {
      if (!this.dragging) {
        this.azimuth += delta * 0.16;
        this.updateCamera();
      }
      this.renderer.render(this.scene, this.camera);
    }
    this.frame = requestAnimationFrame(this.animate);
  };

  async captureThumbnail(): Promise<string> {
    await this.ready;
    if (this.disposed) throw new Error("Preview disposed");
    this.camera.aspect = 320 / 180;
    this.camera.updateProjectionMatrix();
    this.updateCamera();
    this.renderer.setSize(320, 180, false);
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL();
  }

  private updateCamera(): void {
    const horizontal = Math.cos(this.elevation) * this.radius;
    this.camera.position.set(
      this.target.x + Math.sin(this.azimuth) * horizontal,
      this.target.y + Math.sin(this.elevation) * this.radius,
      this.target.z + Math.cos(this.azimuth) * horizontal,
    );
    this.camera.lookAt(this.target);
  }

  private resize(): void {
    if (this.disposed) return;
    const { width, height } = this.host.getBoundingClientRect();
    if (width <= 0 || height <= 0) return;
    const scale = Math.min(1, 640 / width, 360 / height);
    this.renderer.setSize(Math.max(1, Math.floor(width * scale)), Math.max(1, Math.floor(height * scale)), false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  readonly dispose = (): void => {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.abort.abort();
    this.observer.disconnect();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.InstancedMesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
    this.runtimeScene?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.host.replaceChildren();
  };
}
