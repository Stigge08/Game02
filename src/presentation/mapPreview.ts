import * as THREE from "three";
import { ARENA_BOXES, TRAINING_RANGE_MAP, type ArenaBox } from "../../shared/arena.js";
import { ARENA_BRICKS, type Brick } from "../../shared/fracture.js";
import { CHECKPOINT_BOXES, CHECKPOINT_BRICKS, CHECKPOINT_MAP } from "../../shared/checkpoint.js";
import { BASE_AUTHORED_COLORS, BASE_BOXES, BASE_BRICKS, BASE_DESTRUCTION_MAP } from "../../shared/baseDestruction.js";
import { CHECKPOINT_ROOM, BASE_DESTRUCTION_ROOM } from "../../shared/playSession.js";
import { WINDOW_GLASS_MATERIAL_ID } from "../../shared/structures.js";

type MapGeometry = { boxes: readonly ArenaBox[]; bricks: readonly Brick[] };

function geometryForMode(mode: string | undefined): MapGeometry {
  if (mode === CHECKPOINT_ROOM) return { boxes: CHECKPOINT_BOXES, bricks: CHECKPOINT_BRICKS };
  if (mode === BASE_DESTRUCTION_ROOM) return { boxes: BASE_BOXES, bricks: BASE_BRICKS };
  return { boxes: ARENA_BOXES, bricks: ARENA_BRICKS };
}

function materialColor(id: string): THREE.Color {
  const authored = BASE_AUTHORED_COLORS[id];
  if (authored !== undefined) return new THREE.Color(authored);
  if (id === WINDOW_GLASS_MATERIAL_ID) return new THREE.Color("#b9e8e1");
  if (id.includes("base-1")) return new THREE.Color("#397fa7");
  if (id.includes("base-2")) return new THREE.Color("#a84d4a");
  if (id.includes("boundary")) return new THREE.Color("#46534f");
  if (id.includes("supply")) return new THREE.Color("#c3b78a");
  if (id.includes("roof")) return new THREE.Color("#69766c");
  if (id.includes("support")) return new THREE.Color("#8a9582");
  if (id.includes("structure") || id.includes("cover") || id.includes("barricade")) return new THREE.Color("#788775");
  return new THREE.Color("#68796d");
}

function dimensionsKey(size: readonly number[]): string {
  return size.map(value => value.toFixed(3)).join(",");
}

/** A lightweight, render-only view built directly from the same shared map geometry as gameplay. */
export class MapPreview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 250);
  private readonly observer: ResizeObserver;
  private readonly abort = new AbortController();
  private frame = 0;
  private readonly canvas: HTMLCanvasElement;
  private readonly target = new THREE.Vector3();
  private readonly radius: number;
  private azimuth = Math.PI * 0.28;
  private elevation = 0.72;
  private dragging = false;
  private previousX = 0;
  private previousY = 0;
  private lastTime = 0;
  private disposed = false;

  constructor(private readonly host: HTMLElement, mode: string | undefined, still = false) {
    const data = geometryForMode(mode);
    this.canvas = document.createElement("canvas");
    this.canvas.style.touchAction = "none";
    this.canvas.setAttribute("aria-label", `${mode === CHECKPOINT_ROOM ? CHECKPOINT_MAP.name : mode === BASE_DESTRUCTION_ROOM ? BASE_DESTRUCTION_MAP.name : TRAINING_RANGE_MAP.name} rotating 3D map preview`);
    this.host.replaceChildren(this.canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: false, powerPreference: "low-power" });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor("#111b1b", 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene.background = new THREE.Color("#111b1b");

    const positions = [
      ...data.boxes.map(box => ({ position: box.position, size: box.size, materialId: box.materialId, roll: undefined })),
      ...data.bricks,
    ];
    let minX = -10, maxX = 10, minZ = -10, maxZ = 10, maxY = 3;
    if (positions.length) {
      minX = Infinity; maxX = -Infinity; minZ = Infinity; maxZ = -Infinity; maxY = 0;
      for (const item of positions) {
        const [x,y,z] = item.position, [sx,sy,sz] = item.size;
        minX = Math.min(minX, x-sx/2); maxX = Math.max(maxX, x+sx/2);
        minZ = Math.min(minZ, z-sz/2); maxZ = Math.max(maxZ, z+sz/2);
        maxY = Math.max(maxY, y+sy/2);
      }
    }
    const width = Math.max(maxX-minX, 8), depth = Math.max(maxZ-minZ, 8);
    const centerX = (minX+maxX)/2, centerZ = (minZ+maxZ)/2;
    this.target.set(centerX, Math.max(0.5, maxY*0.32), centerZ);
    this.radius = Math.max(width, depth, maxY*2.2) * 1.55;
    this.scene.add(new THREE.HemisphereLight("#e4f0e2", "#26332f", 2.0));
    const key = new THREE.DirectionalLight("#fff1d4", 2.4);
    key.position.set(centerX-width, maxY*3+8, centerZ-depth);
    this.scene.add(key);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(width+4, depth+4),
      new THREE.MeshStandardMaterial({ color: "#283831", roughness: 1, metalness: 0 }),
    );
    ground.rotation.x = -Math.PI/2;
    ground.position.set(centerX, -0.035, centerZ);
    this.scene.add(ground);

    const boxGroups = new Map<string, { size: readonly number[]; color: THREE.Color; glass: boolean; matrices: THREE.Matrix4[] }>();
    for (const item of positions) {
      const materialId = "materialId" in item ? item.materialId : "";
      const key = `${materialId}|${dimensionsKey(item.size)}`;
      let group = boxGroups.get(key);
      if (!group) {
        group = { size: item.size, color: materialColor(materialId), glass: materialId === WINDOW_GLASS_MATERIAL_ID, matrices: [] };
        boxGroups.set(key, group);
      }
      const halfRoll = (item.roll ?? 0) / 2;
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(...item.position),
        new THREE.Quaternion(0, 0, Math.sin(halfRoll), Math.cos(halfRoll)),
        new THREE.Vector3(1,1,1),
      );
      group.matrices.push(matrix);
    }
    // Boxes and fracture bricks share the same source dimensions/positions used by the game.
    for (const group of boxGroups.values()) {
      const geometry = new THREE.BoxGeometry(...group.size as [number, number, number]);
      const material = new THREE.MeshStandardMaterial({
        color: group.color, roughness: 0.86, metalness: 0.02, flatShading: true,
        ...(group.glass ? { transparent: true, opacity: 0.42, depthWrite: false } : {}),
      });
      const mesh = new THREE.InstancedMesh(geometry, material, group.matrices.length);
      group.matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      this.scene.add(mesh);
    }

    this.updateCamera();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.host);
    this.canvas.addEventListener("pointerdown", this.onPointerDown, { signal: this.abort.signal });
    this.canvas.addEventListener("pointermove", this.onPointerMove, { signal: this.abort.signal });
    this.canvas.addEventListener("pointerup", this.onPointerUp, { signal: this.abort.signal });
    this.canvas.addEventListener("pointercancel", this.onPointerUp, { signal: this.abort.signal });
    this.canvas.addEventListener("lostpointercapture", this.onPointerUp, { signal: this.abort.signal });
    window.addEventListener("pagehide", this.dispose, { once: true, signal: this.abort.signal });
    document.addEventListener("visibilitychange", this.onVisibilityChange, { signal: this.abort.signal });
    this.resize();
    if (!still) this.frame = requestAnimationFrame(this.animate);
  }

  private readonly onPointerDown = (event: PointerEvent) => {
    this.dragging = true;
    this.previousX = event.clientX;
    this.previousY = event.clientY;
    this.canvas.setPointerCapture(event.pointerId);
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    if (!this.dragging) return;
    const dx = event.clientX-this.previousX, dy = event.clientY-this.previousY;
    this.previousX = event.clientX;
    this.previousY = event.clientY;
    this.azimuth -= dx*0.008;
    this.elevation = THREE.MathUtils.clamp(this.elevation+dy*0.006, 0.22, 1.25);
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
    const delta = this.lastTime ? Math.min((time-this.lastTime)/1000, 0.05) : 0;
    this.lastTime = time;
    if (!document.hidden && this.host.getBoundingClientRect().width > 0) {
      // Keep rendering during pointer interaction; only automatic orbit pauses while dragging.
      if (!this.dragging) {
        this.azimuth += delta*0.16;
        this.updateCamera();
      }
      this.renderer.render(this.scene, this.camera);
    }
    this.frame = requestAnimationFrame(this.animate);
  };

  async captureThumbnail(): Promise<string> {
    if (this.disposed) throw new Error("Preview disposed");
    this.camera.aspect = 320 / 180;
    this.camera.updateProjectionMatrix();
    this.updateCamera();
    this.renderer.setSize(320, 180, false);
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL();
  }

  private updateCamera(): void {
    const horizontal = Math.cos(this.elevation)*this.radius;
    this.camera.position.set(
      this.target.x + Math.sin(this.azimuth)*horizontal,
      this.target.y + Math.sin(this.elevation)*this.radius,
      this.target.z + Math.cos(this.azimuth)*horizontal,
    );
    this.camera.lookAt(this.target);
  }

  private resize(): void {
    if (this.disposed) return;
    const { width, height } = this.host.getBoundingClientRect();
    if (width <= 0 || height <= 0) return;
    const scale = Math.min(1, 640 / width, 360 / height);
    this.renderer.setSize(Math.max(1, Math.floor(width * scale)), Math.max(1, Math.floor(height * scale)), false);
    this.camera.aspect = width/height;
    this.camera.updateProjectionMatrix();
  }

  readonly dispose = (): void => {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.abort.abort();
    this.observer.disconnect();
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh || object instanceof THREE.InstancedMesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.host.replaceChildren();
  };
}
