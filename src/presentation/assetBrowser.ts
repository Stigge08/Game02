import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { ExplosionEffects } from "../adapters/rendering/three/explosionEffects.js";
import { FireEffect } from "../adapters/rendering/three/fireEffect.js";
import { SOLDIER_CLASSES, type SoldierClassId } from "../../shared/soldierClasses.js";
import { ASSET_CATALOG, getAssetClassIds, type AssetCatalogEntry, type AssetCategory, searchAssets } from "./assetBrowserCatalog.js";

type RecordAsset = { entry: AssetCatalogEntry; root?: THREE.Group; gltf?: GLTF; mixer?: THREE.AnimationMixer; action?: THREE.AnimationAction; error?: string };
const labels: Record<AssetCategory, string> = { weapons:"Weapons", protection:"Helmets & Armor", equipment:"Equipment & Deployables", props:"Props", buildings:"Buildings", effects:"Effects", characters:"Characters", other:"Other" };
function disposeObject(root: THREE.Object3D) {
  root.traverse(node => {
    let materials: THREE.Material[] = [];
    if (node instanceof THREE.Mesh || node instanceof THREE.Points) {
      node.geometry.dispose();
      materials = Array.isArray(node.material) ? node.material : [node.material];
    } else if (node instanceof THREE.Sprite) materials = [node.material];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
      material.dispose();
    }
  });
}

export class AssetBrowser {
  private readonly scroll: HTMLDivElement;
  private readonly content: HTMLDivElement;
  private readonly layer: HTMLDivElement;
  private readonly grid: HTMLDivElement;
  private readonly status: HTMLElement;
  private readonly detailName: HTMLElement;
  private readonly detailMeta: HTMLElement;
  private readonly detailInfo: HTMLElement;
  private readonly detailPreview: HTMLElement;
  private readonly animationSelect: HTMLSelectElement;
  private readonly viewSelect: HTMLSelectElement;
  private readonly playButton: HTMLButtonElement;
  private readonly loopInput: HTMLInputElement;
  private readonly speedSelect: HTMLSelectElement;
  private readonly intensityInput: HTMLInputElement;
  private intensityValue = 0.82;
  private readonly renderer?: THREE.WebGLRenderer;
  private readonly explosionEffects?: ExplosionEffects;
  private readonly fireEffect?: FireEffect;
  private effectAge = 0;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100);
  private readonly loader = new GLTFLoader();
  private readonly records = new Map<string, RecordAsset>();
  private readonly cards = new Map<string, HTMLButtonElement>();
  private selectedId = ASSET_CATALOG[0].id;
  private playing = true;
  private disposed = false;
  private readonly observer: ResizeObserver;
  private readonly abort = new AbortController();
  private loaded = 0;

  constructor(private readonly host: HTMLElement, private readonly openRigInspector: () => void = () => {}) {
    host.className = "asset-browser-host";
    host.innerHTML = `
      <div class="asset-browser-scroll"><div class="asset-browser-content">
        <div class="asset-browser-toolbar">
          <label>Search <input id="asset-browser-search" type="search" placeholder="Name, ID or source…" /></label>
          <label>Category <select id="asset-browser-category"><option value="all">All asset types</option></select></label>
          <label>Default class loadout <select id="asset-browser-class"><option value="all">All assets</option></select></label>
        </div>
        <p class="asset-browser-status" role="status">Discovering authored assets…</p>
        <section class="asset-browser-detail" aria-label="Selected asset details">
          <div class="asset-browser-preview-target asset-browser-detail-preview" data-preview-asset="" data-preview-detail></div>
          <div class="asset-browser-detail-copy">
            <h3 class="asset-browser-detail-name">Select an asset</h3><p class="asset-browser-detail-meta"></p>
            <div class="asset-browser-inspector-controls">
              <label>View <select id="asset-browser-view"><option value="third-person">Third Person / orbit view</option><option value="first-person">First Person / close view</option></select></label>
              <label>Animation <select id="asset-browser-animation" disabled><option>No authored clips</option></select></label>
              <label>Speed <select id="asset-browser-speed"><option value="1">1×</option><option value="0.5">0.5×</option><option value="0.25">0.25×</option><option value="2">2×</option></select></label>
              <label class="asset-browser-intensity" hidden>Fire intensity <input id="asset-browser-intensity" type="range" min="0" max="100" value="82" /></label>
              <label class="asset-browser-loop"><input id="asset-browser-loop" type="checkbox" checked /> Loop clip</label>
              <button id="asset-browser-play" type="button" disabled>PLAY</button>
              <button id="asset-browser-open-rig" type="button" hidden>OPEN CHARACTER RIG</button>
            </div><p class="asset-browser-detail-info">Loading metadata…</p>
          </div>
        </section><div class="asset-browser-grid" aria-label="Asset gallery"></div>
      </div></div><div class="asset-browser-render-layer" aria-hidden="true"></div>`;
    this.scroll = host.querySelector(".asset-browser-scroll")!;
    this.content = host.querySelector(".asset-browser-content")!;
    this.layer = host.querySelector(".asset-browser-render-layer")!;
    this.grid = host.querySelector(".asset-browser-grid")!;
    this.status = host.querySelector(".asset-browser-status")!;
    this.detailName = host.querySelector(".asset-browser-detail-name")!;
    this.detailMeta = host.querySelector(".asset-browser-detail-meta")!;
    this.detailInfo = host.querySelector(".asset-browser-detail-info")!;
    this.detailPreview = host.querySelector("[data-preview-detail]")!;
    this.animationSelect = host.querySelector("#asset-browser-animation")!;
    this.viewSelect = host.querySelector("#asset-browser-view")!;
    this.playButton = host.querySelector("#asset-browser-play")!;
    this.loopInput = host.querySelector("#asset-browser-loop")!;
    this.speedSelect = host.querySelector("#asset-browser-speed")!;
    this.intensityInput = host.querySelector("#asset-browser-intensity")!;
    const openRigButton = host.querySelector<HTMLButtonElement>("#asset-browser-open-rig")!;
    openRigButton.addEventListener("click", this.openRigInspector, { signal: this.abort.signal });
    const categorySelect = host.querySelector<HTMLSelectElement>("#asset-browser-category")!;
    for (const [id, label] of Object.entries(labels)) categorySelect.add(new Option(label, id));
    const classSelect = host.querySelector<HTMLSelectElement>("#asset-browser-class")!;
    for (const role of SOLDIER_CLASSES) classSelect.add(new Option(role.name, role.id));

    try {
      const renderer = new THREE.WebGLRenderer({ alpha:true, antialias:true, powerPreference:"low-power" });
      renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
      renderer.domElement.setAttribute("aria-hidden", "true");
      renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
      this.layer.append(renderer.domElement); this.renderer = renderer;
      this.scene.add(new THREE.HemisphereLight(0xffffff, 0x66715f, 2.2));
      const key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(4,7,6); this.scene.add(key);
      this.explosionEffects = new ExplosionEffects(this.scene);
      this.fireEffect = new FireEffect();
      this.scene.add(this.fireEffect.root);
    } catch (error) { this.status.textContent = `3D preview unavailable: ${String(error)}. Catalog filters remain usable.`; }

    this.buildCards(); this.selectAsset(this.selectedId); this.bind();
    this.observer = new ResizeObserver(() => this.resizeRenderer());
    this.observer.observe(host); this.observer.observe(this.scroll);
    this.scroll.addEventListener("scroll", () => this.resizeRenderer(), { passive:true, signal:this.abort.signal });
    void this.loadModels();
  }

  update(delta: number): void {
    if (this.disposed || !this.renderer || !this.scroll.clientHeight) return;
    const dt = Math.min(delta, 0.05);
    for (const record of this.records.values()) if (record.root) record.root.rotation.y += dt * 0.45;
    const selected = this.records.get(this.selectedId);
    if (selected?.entry.category === "effects" && this.playing) {
      if (this.selectedId === "runtime-fire") this.fireEffect?.update(dt, this.intensityValue);
      else {
        this.fireEffect?.update(0, 0);
        this.explosionEffects?.update(dt);
        this.effectAge += dt;
        const restartAfter = this.selectedId === "runtime-explosion-standard" ? 1.45 : 3.05;
        if (this.effectAge >= restartAfter) this.startEffectPreview(this.selectedId);
      }
    } else {
      this.fireEffect?.update(0, 0);
      this.explosionEffects?.clear();
    }
    if (selected?.mixer && selected.action && this.playing && !selected.action.paused) {
      selected.mixer.timeScale = Number(this.speedSelect.value); selected.mixer.update(dt);
    }
    this.renderVisiblePreviews();
  }

  dispose(): void {
    this.disposed = true; this.abort.abort(); this.observer.disconnect();
    for (const record of this.records.values()) {
      record.mixer?.stopAllAction();
      if (record.root) { disposeObject(record.root); this.scene.remove(record.root); }
    }
    disposeObject(this.scene);
    this.renderer?.dispose(); this.renderer?.forceContextLoss(); this.host.replaceChildren();
  }

  private buildCards(): void {
    for (const entry of ASSET_CATALOG) {
      this.records.set(entry.id, { entry });
      const button = document.createElement("button"); button.type = "button"; button.className = "asset-browser-card";
      button.dataset.assetId = entry.id; button.setAttribute("aria-pressed", "false");
      const preview = document.createElement("span"); preview.className = "asset-browser-preview-target asset-browser-card-preview";
      preview.dataset.previewAsset = entry.id;
      if (entry.category === "characters") preview.classList.add("asset-browser-procedural");
      if (entry.category === "effects") preview.classList.add("asset-browser-effect");
      const title = document.createElement("strong"); title.textContent = entry.name;
      const meta = document.createElement("small"); meta.textContent = labels[entry.category];
      button.append(preview,title,meta); button.addEventListener("click",()=>this.selectAsset(entry.id),{signal:this.abort.signal});
      this.grid.append(button); this.cards.set(entry.id,button);
    }
  }

  private bind(): void {
    const search=this.host.querySelector<HTMLInputElement>("#asset-browser-search")!;
    const category=this.host.querySelector<HTMLSelectElement>("#asset-browser-category")!;
    const classFilter=this.host.querySelector<HTMLSelectElement>("#asset-browser-class")!;
    const filter=()=>this.filterCards(search.value,category.value as AssetCategory|"all",classFilter.value as SoldierClassId|"all");
    search.addEventListener("input",filter,{signal:this.abort.signal});
    category.addEventListener("change",filter,{signal:this.abort.signal});
    classFilter.addEventListener("change",filter,{signal:this.abort.signal});
    this.animationSelect.addEventListener("change",()=>this.playSelectedClip(),{signal:this.abort.signal});
    this.playButton.addEventListener("click",()=>{
      const rec=this.records.get(this.selectedId);
      if(rec?.entry.category==="effects"){
        this.playing=!this.playing;
        if(this.playing)this.startEffectPreview(this.selectedId);
        else{this.explosionEffects?.clear();this.fireEffect?.update(0,0);}
        this.playButton.textContent=this.playing?"PAUSE FX":"PLAY FX";return;
      }
      if(rec?.gltf?.animations.length){
        if(!rec.action){this.playSelectedClip();return;}
        this.playing=!this.playing;rec.action.paused=!this.playing;
        this.playButton.textContent=this.playing?"PAUSE":"PLAY";
      }
    },{signal:this.abort.signal});
    this.loopInput.addEventListener("change",()=>this.playSelectedClip(),{signal:this.abort.signal});
    this.speedSelect.addEventListener("change",()=>{const rec=this.records.get(this.selectedId);if(rec?.mixer)rec.mixer.timeScale=Number(this.speedSelect.value);},{signal:this.abort.signal});
    this.intensityInput.addEventListener("input",()=>{this.intensityValue=Number(this.intensityInput.value)/100;if(this.selectedId==="runtime-fire")this.fireEffect?.update(0,this.intensityValue);},{signal:this.abort.signal});
    this.viewSelect.addEventListener("change",()=>this.renderVisiblePreviews(),{signal:this.abort.signal});
  }

  private filterCards(query:string,category:AssetCategory|"all",classId:SoldierClassId|"all"):void {
    const ids=new Set(searchAssets(query,category,classId).map(a=>a.id));
    for(const [id,button] of this.cards) button.hidden=!ids.has(id);
    if(!ids.has(this.selectedId)){
      const next=ASSET_CATALOG.find(a=>ids.has(a.id));
      if(next)this.selectAsset(next.id);
      else {this.detailName.textContent="No matching assets";this.detailMeta.textContent="";this.detailInfo.textContent="Adjust the search, category or class filter.";this.detailPreview.dataset.previewAsset="";}
    }
    this.resizeRenderer();
  }

  private selectAsset(id:string):void {
    const rec=this.records.get(id); if(!rec)return;
    const previous=this.records.get(this.selectedId);previous?.mixer?.stopAllAction();if(previous)previous.action=undefined;
    rec.mixer?.stopAllAction();rec.action=undefined;
    this.selectedId=id;
    for(const [assetId,button] of this.cards)button.setAttribute("aria-pressed",String(assetId===id));
    this.detailPreview.dataset.previewAsset=id; this.detailName.textContent=rec.entry.name;
    this.detailMeta.textContent=`${labels[rec.entry.category]} · ${rec.entry.source}`;
    const roles=getAssetClassIds(id);
    const roleText=roles.length?`Default loadout: ${roles.map(r=>SOLDIER_CLASSES.find(c=>c.id===r)?.name??r).join(", ")}.`:"Not assigned to a class default loadout.";
    const typeText=rec.entry.category==="weapons"
      ?"Weapon mesh. First-/third-person controls change inspection framing; the source GLB is shown and runtime may reuse one export for both."
      :rec.entry.category==="protection"?"Standalone protection mesh; socket fitting belongs to soldier presentation."
      :rec.entry.category==="characters"?"Procedural soldier rig. Open Character Rig to inspect the live procedural locomotion, animation and ragdoll showcase; this catalog entry is a rig preview rather than a standalone GLB."
      :rec.entry.category==="effects"?"Runtime effect preview with replay/pause controls; the catalog exposes standard, launcher and barrel bursts plus fire/embers."
      :"Standalone authored model. Gameplay physics and behavior remain owned by runtime systems.";
    this.detailInfo.textContent=`${roleText} ${typeText} ${rec.entry.description}`;
    this.detailPreview.classList.toggle("asset-browser-procedural",rec.entry.category==="characters");
    this.detailPreview.classList.toggle("asset-browser-effect",rec.entry.category==="effects");
    this.host.querySelector<HTMLElement>(".asset-browser-intensity")!.hidden=id!=="runtime-fire";
    this.host.querySelector<HTMLButtonElement>("#asset-browser-open-rig")!.hidden=rec.entry.category!=="characters";
    this.populateAnimations(rec);this.playButton.disabled=!(rec.gltf?.animations.length||rec.entry.category==="effects");
    this.playButton.textContent=rec.entry.category==="effects"?"PAUSE FX":"PLAY";
    this.playing=true;this.viewSelect.value="third-person";
    if(rec.entry.category==="effects")this.startEffectPreview(id);
    else{this.effectAge=0;this.explosionEffects?.clear();this.fireEffect?.update(0,0);}
    this.resizeRenderer();
  }

  private startEffectPreview(id:string):void {
    this.effectAge=0;this.explosionEffects?.clear();this.fireEffect?.update(0,0);
    if(id==="runtime-fire"){this.fireEffect?.update(0,this.intensityValue);return;}
    const visualPreset=id.includes("barrel")?"barrel":id.includes("launcher")?"launcher":undefined;
    this.explosionEffects?.play(visualPreset?{x:0,y:0,z:0,visualPreset}:{x:0,y:0,z:0});
  }

  private populateAnimations(rec:RecordAsset):void {
    this.animationSelect.replaceChildren();const clips=rec.gltf?.animations??[];
    if(!clips.length){this.animationSelect.add(new Option(rec.entry.id==="procedural-soldier-rig"?"Open Character Rig inspector":"No authored clips on this asset",""));this.animationSelect.disabled=true;this.playButton.disabled=true;return;}
    this.animationSelect.disabled=false;clips.forEach((clip,i)=>this.animationSelect.add(new Option(clip.name||`Clip ${i+1}`,String(i))));
  }

  private playSelectedClip():void {
    const rec=this.records.get(this.selectedId),index=Number(this.animationSelect.value),clip=rec?.gltf?.animations[index];
    if(!rec?.mixer||!clip||!Number.isInteger(index))return;
    rec.action?.stop();const action=rec.mixer.clipAction(clip);action.reset();
    action.setLoop(this.loopInput.checked?THREE.LoopRepeat:THREE.LoopOnce,this.loopInput.checked?Infinity:1);
    action.clampWhenFinished=!this.loopInput.checked;action.timeScale=Number(this.speedSelect.value);action.play();
    rec.action=action;this.playing=true;this.playButton.textContent="PAUSE";
  }

  private async loadModels():Promise<void> {
    const queue=[...this.records.values()].filter(r=>r.entry.url);this.status.textContent=`Catalog ${this.records.size} entries · loading ${queue.length} GLB models…`;
    let cursor=0;
    await Promise.all(Array.from({length:Math.min(4,queue.length)},async()=>{
      while(cursor<queue.length&&!this.disposed){
        const rec=queue[cursor++];
        try{
          const gltf=await this.loader.loadAsync(rec.entry.url!);if(this.disposed){disposeObject(gltf.scene);return;}
          const root=new THREE.Group();root.name=`asset-preview:${rec.entry.id}`;root.add(gltf.scene);
          const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
          gltf.scene.position.sub(center);root.scale.setScalar(1.8/Math.max(size.x,size.y,size.z,0.001));
          this.scene.add(root);rec.root=root;rec.gltf=gltf;if(gltf.animations.length)rec.mixer=new THREE.AnimationMixer(root);this.loaded++;
        }catch(error){rec.error=String(error);console.warn(`Asset preview load failed: ${rec.entry.id}`,error);}
      }
    }));
    if(this.disposed)return;
    const failures=[...this.records.values()].filter(r=>r.error).length;
    this.status.textContent=`Catalog ${this.records.size} entries · ${this.loaded} GLB previews loaded${failures?` · ${failures} failed`:""}. Select an asset for clips and details.`;
    const selected=this.records.get(this.selectedId);if(selected){
      this.populateAnimations(selected);
      this.playButton.disabled=!(selected.gltf?.animations.length||selected.entry.category==="effects");
      if(selected.entry.category==="effects")this.playButton.textContent=this.playing?"PAUSE FX":"PLAY FX";
      if(selected.error)this.detailInfo.textContent+=` Preview error: ${selected.error}`;
    }
    this.resizeRenderer();
  }

  private resizeRenderer():void {
    if(!this.renderer)return;const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight);
    this.renderer.setSize(w,h,false);this.layer.style.width=`${w}px`;this.layer.style.height=`${h}px`;
  }

  private renderVisiblePreviews():void {
    const renderer=this.renderer;if(!renderer||this.disposed)return;
    const canvas=renderer.domElement.getBoundingClientRect(),clip=this.scroll.getBoundingClientRect(),height=this.host.clientHeight;
    renderer.setScissorTest(false);renderer.clear();renderer.setScissorTest(true);
    for(const target of this.content.querySelectorAll<HTMLElement>("[data-preview-asset]")){
      const id=target.dataset.previewAsset,rec=id?this.records.get(id):undefined;if(!rec)continue;
      const isEffect=rec.entry.category==="effects";
      if(!rec.root&&!isEffect)continue;
      if(isEffect&&id!==this.selectedId&&!target.hasAttribute("data-preview-detail"))continue;
      const r=target.getBoundingClientRect(),left=Math.max(r.left,clip.left,canvas.left),right=Math.min(r.right,clip.right,canvas.right),
        top=Math.max(r.top,clip.top,canvas.top),bottom=Math.min(r.bottom,clip.bottom,canvas.bottom);
      if(right<=left||bottom<=top)continue;
      const x=left-canvas.left,y=top-canvas.top,w=right-left,h=bottom-top;
      renderer.setViewport(x,height-y-h,w,h);renderer.setScissor(x,height-y-h,w,h);this.camera.aspect=w/h;
      const detail=target.hasAttribute("data-preview-detail"),first=detail&&this.viewSelect.value==="first-person";
      const distance=isEffect?(detail?5.1:4.5):first?2.1:detail?3.25:3.05;
      this.camera.position.set(first?0.12:0.85,first?0.2:0.62,distance);
      this.camera.lookAt(0,0,0);this.camera.updateProjectionMatrix();
      for(const candidate of this.records.values())if(candidate.root)candidate.root.visible=!isEffect&&candidate===rec;
      if(isEffect){
        if(id==="runtime-fire"){this.explosionEffects?.clear();if(this.fireEffect)this.fireEffect.root.visible=true;}
        else if(this.fireEffect)this.fireEffect.root.visible=false;
      }else{this.explosionEffects?.clear();if(this.fireEffect)this.fireEffect.root.visible=false;}
      renderer.render(this.scene,this.camera);
    }
    for(const rec of this.records.values())if(rec.root)rec.root.visible=false;
    if(this.selectedId!=="runtime-fire"&&this.fireEffect)this.fireEffect.root.visible=false;
    renderer.setScissorTest(false);
  }
}
