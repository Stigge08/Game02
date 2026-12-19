import * as T from "three";
import { GroundEffects } from "./groundEffects";
import { dryGround } from "../../../../shared/groundImpact";
import type { WeaponEffectMessage } from "../../../../shared/protocol";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import url from "../../../../art/effects/impact.glb?url";
import { waterContact } from "../../../../shared/waterContact";
export { waterContact };
import type { RuntimeMapDefinition } from "../../../../shared/runtimeMap";
import type { ExplosionMessage } from "../../../../shared/protocol";

type Point = { x:number; y:number; z:number };
type Surface = Pick<RuntimeMapDefinition, "waterBodies" | "terrain">;
const quality = {
  low: { bursts: 8, drops: 8 },
  medium: { bursts: 16, drops: 16 },
  high: { bursts: 24, drops: 32 },
};


export function impactScale(damage:number) {
  return Math.min(.95,.12+damage*.006);
}

type Burst = { point:Point; size:number; age:number; duration:number; blast:boolean };
export class SurfaceImpacts {
  private bursts:Burst[]=[];
  private ground = new GroundEffects();

  loadGround(root?:T.Object3D) {
    return this.ground.load(this.scene,quality.high.bursts*quality.high.drops,root);
  }

  surface(hit:Extract<WeaponEffectMessage,{kind:"surface-impact"}>) {
    this.ground.emit(hit,impactScale(hit.damage),false,quality[this.level].bursts);
  }
  private batches:T.InstancedMesh[]=[];
  private transform=new T.Object3D();
  level:keyof typeof quality="medium";

  constructor(private scene:T.Scene) {}

  async load(root?:T.Object3D) {
    root ??= (await new GLTFLoader().loadAsync(url)).scene;
    for (const name of ["Crown","Foam","Drop"]) {
      const mesh=root.getObjectByName(name) as T.Mesh;
      const material=new T.MeshBasicMaterial({ color:name==="Crown"?0x9fe5fa:0xeaffff,
        side:T.DoubleSide, transparent:true, opacity:name==="Drop"?.9:.67, depthWrite:false });
      material.forceSinglePass=true;
      if (name==="Foam") {
        // The flat ring uses its otherwise unused vertical scale for per-instance opacity.
        material.onBeforeCompile = shader => {
          shader.vertexShader = "varying float fade;\n"+shader.vertexShader.replace(
            "#include <begin_vertex>", "#include <begin_vertex>\n fade = instanceMatrix[1][1];");
          shader.fragmentShader = "varying float fade;\n"+shader.fragmentShader.replace(
            "#include <color_fragment>", "#include <color_fragment>\n diffuseColor.a *= fade;");
        };
      }
      const batch=new T.InstancedMesh(mesh.geometry,material,quality.high.bursts*(name==="Drop"?quality.high.drops:2));
      batch.count=0;
      batch.frustumCulled=false;
      batch.renderOrder=3;
      this.batches.push(batch);
      this.scene.add(batch);
    }
  }

  clear() {
    this.ground.clear();
    this.bursts.length=0;
    for (const batch of this.batches) batch.count=0;
  }

  entry(point:Point,damage:number | "launcher") {
    this.emit(point,damage==="launcher" ? 1.25 : impactScale(damage),false);
  }

  explosion(map:Surface|undefined,event:ExplosionMessage,time:number) {
    const size=event.visualPreset==="barrel"?3.6:event.visualPreset==="launcher"?2.8:2.1;
    const point=waterContact(map,event,event,time,size*2);
    if (point) this.emit(point,size*(1-Math.abs(point.y-event.y)/(size*2)),true);
    else {
      const ground=dryGround(map,event.x,event.z,time);
      if (!ground || Math.abs(event.y-ground.point.y)>=size) return;
      this.ground.emit({...ground,kind:"surface-impact",shooterId:"",direction:{x:0,y:-1,z:0},damage:0},
        size-Math.abs(event.y-ground.point.y),true,quality[this.level].bursts);
    }
  }

  private emit(point:Point,size:number,blast:boolean) {
    while (this.bursts.length>=quality[this.level].bursts) this.bursts.shift();
    this.bursts.push({point,size,blast,age:0,duration:.48+.52*Math.sqrt(size)});
  }

  private draw(batch:T.InstancedMesh,x:number,y:number,z:number,width:number,height:number,angle=0) {
    const obj=this.transform;
    obj.position.set(x,y,z);
    obj.scale.set(width,height,width);
    obj.rotation.y=angle;
    obj.updateMatrix();
    batch.setMatrixAt(batch.count++,obj.matrix);
  }

  update(dt:number) {
    this.ground.update(dt,quality[this.level].drops);
    if (!this.bursts.length || this.batches.length!==3) return;
    const [crown,foam,drop]=this.batches;
    for (const batch of this.batches) batch.count=0;
    for (let i=this.bursts.length-1;i>=0;i--) {
      const burst=this.bursts[i];
      const {point:{x,y,z},size:s,blast}=burst;
      const t=(burst.age+=dt)/burst.duration;
      if (t>=1) { this.bursts.splice(i,1); continue; }
      const lift=Math.sin(Math.PI*Math.sqrt(Math.min(1,t*1.9)));
      if (t<.52) {
        this.draw(crown,x,y,z,s*(.25+t),s*lift,x);
        if (blast) this.draw(crown,x,y,z,s*.36,s*lift*1.85,z);
      }
      for (let j=0;j<2;j++) {
        const r=s*(.15+Math.sqrt(t)*(1.65-j*.48));
        this.draw(foam,x,y+.015,z,r,(1-t)**2,j);
      }
      const count=quality[this.level].drops/(blast?1:2);
      for (let j=0;j<count;j++) {
        const angle=j*2.4+x+z;
        const u=t*(1.15+.6*Math.abs(Math.cos(j)));
        if (u>=1) continue;
        const r=s*u*(.3+1.25*Math.abs(Math.sin(j*13)));
        const h=s*4*u*(1-u)*(blast?2:1)*(.45+.65*Math.abs(Math.cos(j*7)));
        const w=s*.105*(1-u);
        this.draw(drop,x+r*Math.cos(angle),y+h,z+r*Math.sin(angle),w,w*(1+Math.abs(1-2*u)),angle);
      }
    }
    for (const batch of this.batches) batch.instanceMatrix.needsUpdate=true;
  }
}
