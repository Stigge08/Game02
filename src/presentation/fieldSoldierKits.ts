import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import kitUrl from "../../art/characters/field-soldier/field-soldier-kits.glb?url";
import type { SoldierClassId } from "../../shared/soldierClasses";

// Each combination is shared by all soldiers at the same detail level.
export class FieldSoldierKits {
  private readonly pieces = new Map<string,T.BufferGeometry>();
  private readonly variants = new Map<string,T.BufferGeometry>();

  static async load(model:T.Group) {
    const asset = await new GLTFLoader().loadAsync(kitUrl);
    return new FieldSoldierKits(asset.scene,model);
  }

  constructor(source:T.Group, model:T.Group) {
    const base = model.getObjectByName("Fatigues") as T.SkinnedMesh;
    source.traverse(mesh => {
      if (!(mesh instanceof T.SkinnedMesh)) return;
      if (mesh.skeleton.bones.some((bone,i) => bone.name !== base.skeleton.bones[i]?.name)) {
        throw new Error("Class kit skeleton differs from the field soldier");
      }
      this.pieces.set(mesh.name,mesh.geometry);
    });
  }

  geometry(role:SoldierClassId, section:string, base:T.BufferGeometry) {
    if (section!=="PlateCarrier" && section!=="BallisticHelmet") return base;
    const key = role+base.uuid;
    const cached = this.variants.get(key);
    if (cached) return cached;
    const pieces = section==="PlateCarrier" && role==="recon" ? [] : [base];
    for (const part of section==="BallisticHelmet" ? ["helmet"] : ["armor","pack"]) {
      const piece = this.pieces.get("kit_"+role+"_"+part);
      if (piece) pieces.push(piece);
    }
    const geometry = mergeGeometries(pieces);
    if (!geometry) throw new Error("Could not assemble "+role+" "+section);
    this.variants.set(key,geometry);
    return geometry;
  }

  dispose() {
    for (const geometry of this.variants.values()) geometry.dispose();
    this.variants.clear();
  }
}

const neutral = new T.Color(0xffffff);
export function uniformColor(material:T.MeshToonMaterial, tint:T.Color) {
  // Keep the vertex-painted fabric folds and use a stronger faction tint on the uniform.
  material.color.copy(tint).lerp(neutral,.18).multiplyScalar(1.35);
}
