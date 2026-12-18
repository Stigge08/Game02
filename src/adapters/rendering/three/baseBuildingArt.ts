import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BASE_BRICKS, BASE_BUILDINGS, BASE_FIELD_LADDER_PLACEMENTS } from "../../../../shared/baseDestruction";
import { FIELD_LADDER_COMPONENTS } from "../../../../shared/mapLadders";
import type { StructuralComponent } from "../../../../shared/structures";

const outpostUrl = new URL("../../../../art/environment/field-outpost/field-outpost.glb", import.meta.url).href;
const hqUrl = new URL("../../../../art/environment/radar-hq/radar-hq.glb", import.meta.url).href;
const ladderUrl = new URL("../../../../art/environment/field-ladder/field-ladder.glb", import.meta.url).href;
const teamTrim = { 1: 0x4c83a8, 2: 0xb66056 };

function createTemplate(name: string, geometry: THREE.BufferGeometry, materialName = "Facade",
  color: THREE.ColorRepresentation = 0x777d80): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  const material = new THREE.MeshStandardMaterial({ color });
  material.name = materialName;
  group.add(new THREE.Mesh(geometry, material));
  return group;
}

/** Small runtime-generated cladding details replace the retired prototype GLB kit. */
export function createBaseFacadeKit(): THREE.Group {
  const kit = new THREE.Group();
  const add = (name: string, geometry: THREE.BufferGeometry, materialName?: string, color?: THREE.ColorRepresentation) =>
    kit.add(createTemplate(name, geometry, materialName, color));
  add("TowerPanel", new THREE.BoxGeometry(1, 1, 0.075), "TowerPanel", 0x858d91);
  add("AmmoPanel", new THREE.BoxGeometry(1, 1, 0.075), "AmmoPanel", 0x8c897b);
  add("MedicalPanel", new THREE.BoxGeometry(1, 1, 0.075), "MedicalPanel", 0x87958a);
  add("DeckFascia", new THREE.BoxGeometry(1, 0.12, 0.12));
  add("Runoff", new THREE.BoxGeometry(0.08, 0.5, 0.05), "Runoff", 0x555d61);
  const ladder = new THREE.Group();
  ladder.name = "LadderSection";
  const ladderMaterial = new THREE.MeshStandardMaterial({ color: 0x4b5358 });
  ladder.add(new THREE.Mesh(new THREE.BoxGeometry(0.055, 1, 0.055), ladderMaterial));
  const rail = ladder.children[0].clone();
  rail.position.x = 0.42;
  ladder.children[0].position.x = -0.42;
  ladder.add(rail);
  for (let index = 1; index <= 5; index++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.045, 0.055), ladderMaterial);
    rung.position.y = -0.5 + index / 6;
    ladder.add(rung);
  }
  kit.add(ladder);
  add("AmmoMarker", new THREE.BoxGeometry(0.62, 0.28, 0.045), "AmmoMarker", 0xb89c54);
  add("MedicalMarker", new THREE.BoxGeometry(0.62, 0.28, 0.045), "MedicalMarker", 0x78a98a);
  const louver = new THREE.Group();
  louver.name = "Louver";
  const louverMaterial = new THREE.MeshStandardMaterial({ color: 0x4c555a });
  for (let index = 0; index < 4; index++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1, 0.045, 0.045), louverMaterial);
    slat.position.y = (index - 1.5) * 0.16;
    louver.add(slat);
  }
  kit.add(louver);
  add("OpeningTrim", new THREE.BoxGeometry(1, 1, 0.065), "TeamTrim", 0xffffff);
  kit.updateMatrixWorld(true);
  return kit;
}
const wallPanels = {
  "tower-west": "TowerPanel", "tower-east": "TowerPanel",
  ammo: "AmmoPanel", health: "MedicalPanel",
} as const;
const components = new Map(BASE_BUILDINGS.flatMap(({ id, site, team, parts }) =>
  parts.map((component) => [component.id, { site, team, component, name: component.id.slice(id.length + 1) }] as const)));
const close = (a: number, b: number) => Math.abs(a - b) < 0.001;

type Placement = { brick: number; transform: THREE.Matrix4; tint?: number };
type PanelSlot = { mesh: THREE.InstancedMesh; index: number; transform: THREE.Matrix4 };
type ArtMaterial = (color: THREE.ColorRepresentation, extra?: THREE.MeshToonMaterialParameters) => THREE.Material;
type AuthoredBuildings = Partial<Record<"hq" | "outpost", THREE.Group>>;

export class BaseBuildingArt {
  private readonly roots: THREE.Object3D[] = [];
  private readonly slots = new Map<number, PanelSlot[]>();
  private readonly attached = new Map<number, THREE.Object3D[]>();
  private readonly hidden = new THREE.Matrix4().makeScale(0, 0, 0);

  static async load(scene: THREE.Scene, material: ArtMaterial,
    isIntact: (index: number) => boolean): Promise<BaseBuildingArt> {
    const loader = new GLTFLoader();
    const [outpost, hq, ladder] = await Promise.all([outpostUrl, hqUrl, ladderUrl].map((url) => loader.loadAsync(url)));
    return new BaseBuildingArt(scene, createBaseFacadeKit(), material, isIntact, { hq: hq.scene, outpost: outpost.scene }, ladder.scene);
  }

  constructor(scene: THREE.Scene, asset: THREE.Group, material: ArtMaterial,
    isIntact: (index: number) => boolean, authored: AuthoredBuildings = {}, ladder?: THREE.Group) {
    for (const site of ["hq", "outpost"] as const) {
      const source = authored[site];
      if (source) this.attachBuildingDetails(site, scene, source, material, isIntact);
    }
    if (ladder) for (const { id, transform, components } of BASE_FIELD_LADDER_PLACEMENTS) {
      const group = new THREE.Group();
      group.name = `${id}-details`;
      group.position.set(...transform.position);
      group.rotation.set(...transform.rotation);
      group.scale.set(...transform.scale);
      this.attachBrickDetails(scene, group, ladder, components, FIELD_LADDER_COMPONENTS.map(({ id }) => id), material, isIntact);
    }
    const templates = new Map<string, Placement[]>();
    const frame = new THREE.Object3D();
    const place = (name: string, brick: number, x: number, y: number, z: number, sx: number, sy: number,
      yaw: number, horizontal = false, tint?: number) => {
      frame.position.set(x, y, z);
      frame.rotation.set(0, yaw, horizontal ? Math.PI / 2 : 0, "XYZ");
      frame.scale.set(sx, sy, 1);
      frame.updateMatrix();
      const placement = { brick, transform: frame.matrix.clone(), tint };
      const batch = templates.get(name);
      if (batch) batch.push(placement);
      else templates.set(name, [placement]);
    };
    for (const brick of BASE_BRICKS) {
      const part = components.get(brick.componentId);
      if (!part) continue;
      const { site, team, component, name } = part;
      if (site.name === "outpost" || site.name === "hq") continue;
      const outwardZ = team === 1 ? -1 : 1;
      const [x, y, z] = brick.position;
      const [width, height, depth] = brick.size;
      const [cx, cy, cz] = component.position;
      const [cw, ch, cd] = component.size;
      const panel = wallPanels[site.name];
      const addZ = (template: string, side: number, atX = x, atY = y, sx = width, sy = height, horizontal = false, tint?: number) =>
        place(template, brick.index, atX, atY, z + side * depth / 2, sx, sy, side > 0 ? Math.PI : 0, horizontal, tint);
      const addX = (template: string, side: number) =>
        place(template, brick.index, x + side * width / 2, y, z, depth, height, -side * Math.PI / 2);

      if (component.kind === "roof") {
        for (const side of [-1, 1]) {
          if (close(x + side * width / 2, cx + side * cw / 2)) addX("DeckFascia", side);
          if (close(z + side * depth / 2, cz + side * cd / 2)) addZ("DeckFascia", side);
        }
      } else if (name.endsWith("-side")) {
        const side = Math.sign(cx - site.x);
        if (close(x + side * width / 2, cx + side * cw / 2)) addX(panel, side);
      } else if (component.kind === "wall") {
        const side = name.includes("-front-") ? -outwardZ : outwardZ;
        addZ(panel, side);
        if (brick.index % 11 === 0 && name !== "banner") addZ("Runoff", side);
        if (site.name.startsWith("tower-") && name.endsWith("-rear-1") && close(x + width / 2, cx + cw / 2)) {
          addZ("LadderSection", side, x, y, 0.55, height);
        }
        const band = Math.min(0.095, height);
        const markerX = cx + cw / 8;
        if (name === "0-front-header" && (site.name === "ammo" || site.name === "health") &&
            x - width / 2 <= markerX && markerX < x + width / 2 && close(y + height / 2, cy + ch / 2)) {
          addZ(site.name === "ammo" ? "AmmoMarker" : "MedicalMarker", side, x, y + band / 4, width * 0.85, height * 0.65);
        }
        if (name.includes("-rear-") && !name.endsWith("-header") &&
            close(y + height / 2, cy + ch / 2)) {
          const end = Math.sign(cx - site.x);
          if (end && close(x + end * width / 2, cx + end * cw / 2)) {
            addZ("Louver", side, x, y, width * 0.88, height * 0.78);
          }
        }
        if (name.endsWith("-header") && close(y - height / 2, cy - ch / 2)) {
          addZ("OpeningTrim", side, x, y - (height - band) / 2, band, width, true, teamTrim[team]);
        } else if ((name.endsWith("-sill") || name === "banner") && close(y + height / 2, cy + ch / 2)) {
          addZ("OpeningTrim", side, x, y + (height - band) / 2, band, width, true, teamTrim[team]);
          if (name === "banner") addZ("OpeningTrim", -side, x, y + (height - band) / 2, band, width, true, teamTrim[team]);
        } else if (name.includes("-front-") || name.includes("-rear-")) {
          const opening = Math.sign(site.x - cx);
          const sill = name.includes("-rear-") ? components.get(component.id.replace(/-rear--?1$/, "-sill"))?.component : undefined;
          const base = Math.max(y - height / 2, sill ? sill.position[1] + sill.size[1] / 2 : -Infinity);
          const top = y + height / 2;
          if (opening && top > base && close(x + opening * width / 2, cx + opening * cw / 2)) {
            const jamb = Math.min(0.095, width);
            addZ("OpeningTrim", side, x + opening * (width - jamb) / 2, (base + top) / 2, jamb, top - base, false, teamTrim[team]);
          }
        }
      }
    }

    asset.updateMatrixWorld(true);
    for (const name of templates.keys()) {
      if (!asset.getObjectByName(name)) throw new Error(`Missing Base Destruction art template: ${name}`);
    }
    for (const [name, placements] of templates) {
      asset.getObjectByName(name)?.traverse((part) => {
        if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
        const tintable = part.material.name === "TeamTrim";
        const mesh = new THREE.InstancedMesh(part.geometry, material(tintable ? 0xffffff : part.material.color), placements.length);
        mesh.name = `${name}: ${part.material.name}`;
        placements.forEach(({ brick, transform, tint }, index) => {
          const matrix = transform.clone().multiply(part.matrixWorld);
          mesh.setMatrixAt(index, isIntact(brick) ? matrix : this.hidden);
          if (tintable && tint !== undefined) mesh.setColorAt(index, new THREE.Color(tint));
          const slot = { mesh, index, transform: matrix };
          const existing = this.slots.get(brick);
          if (existing) existing.push(slot);
          else this.slots.set(brick, [slot]);
        });
        mesh.frustumCulled = false;
        scene.add(mesh);
        this.roots.push(mesh);
      });
    }
  }

  private attachBuildingDetails(siteName: keyof AuthoredBuildings, scene: THREE.Scene, asset: THREE.Group, material: ArtMaterial,
    isIntact: (index: number) => boolean): void {
    for (const { id, site, team, parts } of BASE_BUILDINGS) {
      if (site.name !== siteName) continue;
      const side = team === 1 ? -1 : 1;
      const group = new THREE.Group();
      group.name = `${id}-details`;
      group.position.set(site.x, 0, side * site.z);
      group.scale.z = side;
      this.attachBrickDetails(scene, group, asset, parts, parts.map((part) => part.id.slice(id.length + 1)),
        material, isIntact, teamTrim[team]);
    }
  }

  private attachBrickDetails(scene: THREE.Scene, group: THREE.Group, asset: THREE.Group,
    parts: readonly StructuralComponent[], nodeNames: readonly string[], material: ArtMaterial,
    isIntact: (index: number) => boolean, trim?: number): void {
    asset.updateMatrixWorld(true);
    const center = new THREE.Vector3();
    const anchor = new THREE.Vector3();
    const toon = (source: THREE.Material) => {
      if (!(source instanceof THREE.MeshStandardMaterial)) throw new Error(`Unsupported building detail material: ${source.name}`);
      const color = source.name === "TeamTrim" ? trim ?? source.color : source.color;
      return material(color, source.emissive.getHex() === 0 ? undefined : {
        emissive: source.emissive,
        emissiveIntensity: source.emissiveIntensity,
      });
    };
    for (const [index, part] of parts.entries()) {
      const source = asset.getObjectByName(nodeNames[index]);
      if (!source) throw new Error(`Missing authored building part: ${part.id}`);
      const bricks = BASE_BRICKS.filter(({ componentId }) => componentId === part.id);
      for (const child of source.children) {
        // Draw the structural mesh as bricks, and attach each authored detail to its nearest brick.
        group.localToWorld(child.getWorldPosition(anchor));
        const brick = bricks.reduce((best, candidate) =>
          center.set(...candidate.position).distanceToSquared(anchor) < center.set(...best.position).distanceToSquared(anchor)
            ? candidate : best);
        const detail = child.clone();
        detail.matrix.copy(child.matrixWorld);
        detail.matrixAutoUpdate = false;
        detail.visible = isIntact(brick.index);
        detail.traverse((node) => {
          if (node instanceof THREE.Mesh) node.material = Array.isArray(node.material) ? node.material.map(toon) : toon(node.material);
        });
        group.add(detail);
        const attachments = this.attached.get(brick.index);
        if (attachments) attachments.push(detail);
        else this.attached.set(brick.index, [detail]);
      }
    }
    scene.add(group);
    this.roots.push(group);
  }

  setVisible(visible: boolean): void {
    for (const root of this.roots) root.visible = visible;
  }

  setBrick(index: number, intact: boolean): void {
    for (const slot of this.slots.get(index) ?? []) {
      slot.mesh.setMatrixAt(slot.index, intact ? slot.transform : this.hidden);
      slot.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const detail of this.attached.get(index) ?? []) detail.visible = intact;
  }
}
