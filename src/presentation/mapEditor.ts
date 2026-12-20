import { ATMOSPHERES, parseAtmosphere, type Atmosphere } from "../../shared/atmosphere.js";
import { openEditorPlaytest, playtestSnapshot } from "./editorPlaytest.js";
import type { RuntimeMapMode } from "../../shared/runtimeMap.js";
import { materialBrowser, pickSurface, repaint } from "./terrainRepaint.js";
import type { Biome } from "../../shared/terrainBiomes.js";
import { advancedTerrain, biomeSelect, readPaintControls, restorePaintControls } from "./biomeControls.js";
import { transformWater, waterPreset } from "./waterEditor.js";
import * as THREE from "three";
import { MAP_TERRAIN_MATERIALS, applyMapTerrainBrush, applyMapTerrainMaterialBrush, createFlatMapTerrain, sampleMapTerrainHeight, type MapTerrainBrushMode, type MapTerrainMaterialId } from "../../shared/mapTerrain.js";
import { createTerrainSplatMaterial, disposeTerrainSplatMaterial, updateTerrainSplatMaterial } from "../adapters/rendering/three/terrainMaterial.js";
import { createTerrainDecorationGroup, updateTerrainDetail, releaseTerrainDetail } from "../adapters/rendering/three/terrainDecoration.js";
import { createWaterSurfaceMesh, type WaterSurfaceMesh } from "../adapters/rendering/three/waterSurface.js";
import { findWaterBodyAtPoint, validateMapWaterBodies, type MapWaterBody } from "../../shared/mapWater.js";
import type { MapTerrainDecorationExclusion } from "../../shared/mapTerrainDecoration.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { ASSET_CATALOG, getAssetVariantGroup, getMapEditorCatalog, type AssetCatalogEntry, type AssetCategory } from "./assetBrowserCatalog.js";
import { createEmptyMap, defaultMarkerConfig, fieldLadderPlacementWarning, parseCustomMap, requiresYawOnlyRotation, resolveMapObjectTeam, type CustomMapData, type MapObjectData, type GameplayMarkerType, type MapMarkerConfig, type StructureAttachment, type MapTeamOwner } from "./mapEditorData.js";
import { evaluateMapPlayability } from "../adapters/runtimeMapConversion.js";
import { FIELD_LADDER_ASSET_ID } from "../../shared/mapLadders.js";
import { DEFAULT_PROCEDURAL_MAP_SETTINGS, generateProceduralMap, type ProceduralMapSettings } from "./proceduralMapGenerator.js";
import { SOLDIER_CLASSES } from "../../shared/soldierClasses.js";
import { AUTHORED_STRUCTURE_PROFILES } from "../../shared/authoredStructures.js";
import { intersectsScreenRect, nextSelection, type SelectionScreenRect } from "./mapEditorSelection.js";
import "./mapEditor.css";

type PlacedObject = { data: MapObjectData; root: THREE.Object3D; label: string };
type MapEditorHistoryState = { atmosphere?: Atmosphere; id: string; generation?: CustomMapData["generation"]; mapName: string; objects: PlacedObject[]; selectedIds: string[]; bounds: CustomMapData["bounds"]; terrain?: CustomMapData["terrain"]; waterBodies?: readonly MapWaterBody[] };
type PendingPlacement = { entry: AssetCatalogEntry; root: THREE.Object3D; originalMaterials: Map<THREE.Mesh, THREE.Material | THREE.Material[]> };
type PendingMarkerPlacement = { type: GameplayMarkerType; root: THREE.Group; label: string };
type MapSaveFileHandle = { name: string; createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }> };
type MapSavePickerWindow = Window & { showSaveFilePicker?: (options: { suggestedName: string; types: Array<{ description: string; accept: Record<string, string[]> }> }) => Promise<MapSaveFileHandle> };
const categoryLabels: Record<AssetCategory, string> = {
  weapons: "Weapons", protection: "Protection", equipment: "Equipment", props: "Props",
  effects: "Effects", buildings: "Buildings", characters: "Characters", other: "Other",
};
const libraryAssets = getMapEditorCatalog();
const vectorTuple = (value: { x: number; y: number; z: number }): [number, number, number] => [value.x, value.y, value.z];
export function createMapTerrainGeometry(terrain: NonNullable<CustomMapData["terrain"]>): THREE.BufferGeometry {
  const positions = new Float32Array(terrain.resolutionX * terrain.resolutionZ * 3);
  const uvs = new Float32Array(terrain.resolutionX * terrain.resolutionZ * 2);
  for (let z = 0; z < terrain.resolutionZ; z++) {
    for (let x = 0; x < terrain.resolutionX; x++) {
      const index = z * terrain.resolutionX + x;
      positions[index * 3] = terrain.originX + x / (terrain.resolutionX - 1) * terrain.width;
      positions[index * 3 + 1] = terrain.heights[index];
      positions[index * 3 + 2] = terrain.originZ + z / (terrain.resolutionZ - 1) * terrain.depth;
      uvs[index * 2] = x / (terrain.resolutionX - 1);
      uvs[index * 2 + 1] = z / (terrain.resolutionZ - 1);
    }
  }
  const indices: number[] = [];
  for (let z = 0; z < terrain.resolutionZ - 1; z++) {
    for (let x = 0; x < terrain.resolutionX - 1; x++) {
      const a = z * terrain.resolutionX + x;
      const b = a + 1;
      const c = a + terrain.resolutionX;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// Saved barrel positions describe the base. Keep the cached GLB untouched.
export function cloneEditorAsset(id: string, source: THREE.Object3D): THREE.Object3D {
  const model = source.clone(true);
  if (id !== "barrel-wooden" && id !== "barrel-explosive") return model;
  const bounds = new THREE.Box3().setFromObject(model);
  if (!bounds.isEmpty()) model.position.y -= bounds.min.y;
  return new THREE.Group().add(model);
}

export function nextMapSeed(previous?: string): string {
  const seed = crypto.randomUUID().slice(0, 8);
  return seed === previous ? seed + "-new" : seed;
}

export function createProceduralStructurePreview(entry: AssetCatalogEntry): THREE.Group {
  const profile = entry.structureProfileId ? AUTHORED_STRUCTURE_PROFILES[entry.structureProfileId] : undefined;
  if (!profile) throw new Error("Missing procedural structure profile: " + entry.id);
  const root = new THREE.Group();
  root.name = entry.id;
  for (const component of profile.components) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...component.size),
      new THREE.MeshToonMaterial({ color: component.kind === "roof" ? "#777f7b" : "#929b91" }));
    mesh.name = component.id;
    mesh.position.set(...component.position);
    mesh.rotation.set(0, component.yaw ?? 0, component.roll ?? 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return root;
}

export class MapEditor {
  private readonly root = document.createElement("section");
  private readonly scene = new THREE.Scene();
  private readonly previewScene = new THREE.Scene();
  private readonly previewCamera = new THREE.PerspectiveCamera(42, 1, 0.01, 1000);
  private previewRenderer?: THREE.WebGLRenderer;
  private previewRoot?: THREE.Object3D;
  private previewEntry?: AssetCatalogEntry;
  private previewAngle = 0;
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly transformControls: TransformControls;
  private readonly loader = new GLTFLoader();
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 500),
    new THREE.MeshStandardMaterial({ color: "#35443b", roughness: 1 }),
  );
  private terrainMesh?: THREE.Mesh;
  private terrainDecoration?: THREE.Group;
  private terrainDecorationRevision = 0;
  private readonly waterMeshes = new Map<string, WaterSurfaceMesh>();
  private waterDrawing = false;
  private waterDraft: Array<[number, number]> = [];
  private waterDraftLine?: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private selectedWaterId?: string;
  private gridHelper?: THREE.GridHelper;
  private terrainBrushActive = false;
  private terrainPaintActive = false;
  private surfaceTool?: "pick" | "area";
  private terrainBrushPointerId?: number;
  private terrainBrushLastPoint?: THREE.Vector3;
  private terrainBrushFlattenHeight = 0;
  private readonly objects = new Map<string, PlacedObject>();
  private readonly fallingObjects = new Map<PlacedObject, { targetY: number; velocity: number }>();
  private readonly loadedAssets = new Map<string, THREE.Object3D>();
  private readonly keys = new Set<string>();
  private readonly abort = new AbortController();
  private readonly clock = new THREE.Clock();
  private readonly canvas: HTMLCanvasElement;
  private readonly previewCanvas: HTMLCanvasElement;
  private readonly previewName: HTMLElement;
  private readonly libraryPanel: HTMLElement;
  private readonly library: HTMLElement;
  private readonly hierarchy: HTMLElement;
  private readonly compatibility: HTMLElement;
  private compatibilityTimer?: ReturnType<typeof setTimeout>;
  private readonly inspector: HTMLElement;
  private readonly status: HTMLElement;
  private readonly search: HTMLInputElement;
  private readonly category: HTMLSelectElement;
  private readonly fileInput: HTMLInputElement;
  private readonly mapName: HTMLInputElement;
  private readonly snapInput: HTMLInputElement;
  private readonly forceGravityInput: HTMLInputElement;
  private readonly selectionOverlay: HTMLElement;
  private readonly selectionBox = new THREE.Box3();
  private boundsOutline?: THREE.LineLoop;
  private snapEnabled = true;
  private transformMode: "translate" | "rotate" = "translate";
  private selectionHelper?: THREE.Box3Helper;
  private readonly selectedIds = new Set<string>();
  private readonly collapsedGroupIds = new Set<string>();
  private selectedId?: string;
  private readonly transformPivot = new THREE.Object3D();
  private transformStart?: { pivot: THREE.Matrix4; objects: Map<string, THREE.Matrix4> };
  private dragSelectionStart?: Map<string, THREE.Vector3>;
  private dragPivotStart?: THREE.Vector3;
  private pendingPlacement?: PendingPlacement;
  private pendingMarker?: PendingMarkerPlacement;
  private dragObject?: PlacedObject;
  private dragOffset = new THREE.Vector3();
  private dragPointerX = 0;
  private dragPointerY = 0;
  private dragStarted = false;
  private lookActive = false;
  private panActive = false;
  private selectionToolActive = false;
  private boxSelectionStart?: THREE.Vector2;
  private boxSelectionCurrent?: THREE.Vector2;
  private boxSelectionAdditive = false;
  private cameraView: "free" | "top" | "side" = "free";
  private pointerX = 0;
  private pointerY = 0;
  private yaw = Math.PI * 0.25;
  private pitch = -0.42;
  private frame = 0;
  private disposed = false;
  private endPlaytest?: ReturnType<typeof openEditorPlaytest>;
  private map: CustomMapData = createEmptyMap();
  private readonly onClose: () => void;
  private saveFileHandle?: MapSaveFileHandle;
  private lastGeneration?: { settings: ProceduralMapSettings; seed: string };
  private savedSnapshot = "";
  private historyCurrent?: MapEditorHistoryState;
  private readonly undoHistory: MapEditorHistoryState[] = [];
  private readonly redoHistory: MapEditorHistoryState[] = [];
  private readonly historyLimit = 50;

  constructor(onClose: () => void = () => {}) {
    this.onClose = onClose;
    this.savedSnapshot = this.getMapSnapshot();
    this.historyCurrent = this.captureHistoryState();
    this.root.className = "map-editor";
    this.root.setAttribute("role", "application");
    this.root.setAttribute("aria-label", "Map editor");
    this.root.innerHTML =
      '<header class="map-editor-toolbar">' +
        '<div class="map-editor-brand"><span class="map-editor-mark">M</span><div><strong>MAP EDITOR</strong><small>LOCAL CUSTOM MAP</small></div></div>' +
        '<label class="map-editor-map-name">MAP NAME <input data-map-name value="Untitled Map" maxlength="64"></label>' +
        '<div class="map-editor-actions">' +
          '<button type="button" data-action="generate" class="is-primary">GENERATE MAP</button><button type="button" data-action="new">NEW</button><button type="button" data-action="open">OPEN</button>' +
          '<button type="button" data-action="save" class="is-primary">SAVE MAP</button><button type="button" data-action="undo" disabled title="Undo (Ctrl+Z)">UNDO</button><button type="button" data-action="redo" disabled title="Redo (Ctrl+Y)">REDO</button><span class="map-editor-separator"></span>' +
          '<button type="button" data-action="close">CLOSE EDITOR</button>' +
        '</div>' +
      '</header>' +
      '<div class="map-editor-workspace">' +
        '<aside class="map-editor-panel map-editor-library">' +
          '<div class="map-editor-library-tools">' +
          '<section class="map-editor-collapsible map-editor-library-main" data-collapsible="asset-library">' +
            '<div class="map-editor-panel-heading"><strong>ASSET LIBRARY</strong><div class="map-editor-heading-actions"><button type="button" data-action="toggle-library-preview" aria-pressed="false">SPLIT PREVIEW</button><button type="button" data-collapse-toggle aria-expanded="true" aria-label="Minimize Asset Library" title="Minimize">−</button></div></div>' +
            '<div class="map-editor-collapsible-body">' +
              '<input data-search type="search" placeholder="Search assets…" aria-label="Search assets">' +
              '<select data-category aria-label="Asset category"><option value="all">All categories</option></select>' +
              '<div class="map-editor-library-content"><div class="map-editor-library-list"></div>' +
                '<section class="map-editor-asset-preview map-editor-collapsible" aria-label="Selected asset preview" data-collapsible="asset-preview">' +
                  '<div class="map-editor-panel-heading"><strong data-preview-name>Select an asset</strong><div class="map-editor-heading-actions"><small>3D PREVIEW</small><button type="button" data-collapse-toggle aria-expanded="true" aria-label="Minimize asset preview" title="Minimize">−</button></div></div>' +
                  '<div class="map-editor-collapsible-body"><canvas data-asset-preview aria-label="Selected asset 3D preview"></canvas><p data-preview-description>Choose an asset from the list to inspect it before placing.</p><select data-preview-variant aria-label="Choose asset variant" hidden></select><div class="map-editor-preview-actions"><button type="button" data-action="drop-preview" disabled>DROP IN FRONT</button><button type="button" data-action="manual-preview" disabled>PLACE MANUALLY</button></div></div>' +
                '</section>' +
              '</div>' +
            '</div>' +
          '</section>' +
          '<section class="map-editor-marker-section map-editor-collapsible" aria-label="Gameplay markers" data-collapsible="gameplay-markers">' +
            '<div class="map-editor-panel-heading map-editor-marker-heading"><strong>GAMEPLAY MARKERS</strong><div class="map-editor-heading-actions"><small>EDITOR DATA</small><button type="button" data-collapse-toggle aria-expanded="true" aria-label="Minimize Gameplay Markers" title="Minimize">−</button></div></div>' +
            '<div class="map-editor-collapsible-body"><div class="map-editor-marker-list">' +
              '<button type="button" data-marker="spawn-point" class="map-editor-place-marker">＋ Spawn point</button>' +
              '<button type="button" data-marker="ammo-crate" class="map-editor-place-marker">＋ Ammo crate</button>' +
              '<button type="button" data-marker="medical-crate" class="map-editor-place-marker">＋ Medical crate</button>' +
              '<button type="button" data-marker="objective" class="map-editor-place-marker">＋ Objective point</button>' +
            '</div></div>' +
          '</section>' +
          '</div>' +
          '<section class="map-editor-collapsible map-editor-selected-details" data-collapsible="properties">' +
            '<div class="map-editor-panel-heading"><strong>OBJECT DETAILS</strong><div class="map-editor-heading-actions"><small>SELECTION</small><button type="button" data-action="toggle-library-preview" aria-pressed="false">SPLIT VIEW</button><button type="button" data-collapse-toggle aria-expanded="true" aria-label="Minimize Object Details" title="Minimize">−</button></div></div>' +
            '<div class="map-editor-collapsible-body"><div class="map-editor-properties">Select an object to edit its transform.</div><div class="map-editor-object-actions"><button type="button" data-action="duplicate" disabled>DUPLICATE</button><button type="button" data-action="delete" disabled>DELETE</button></div></div>' +
            '<section class="map-editor-collapsible" data-collapsible="transform-tools">' +
              '<div class="map-editor-panel-heading"><strong>TRANSFORM TOOLS</strong><div class="map-editor-heading-actions"><small>GIZMO</small><button type="button" data-collapse-toggle aria-expanded="true" aria-label="Minimize Transform Tools" title="Minimize">−</button></div></div>' +
              '<div class="map-editor-collapsible-body"><div class="map-editor-transform-tools"><button type="button" data-transform="translate" class="is-active" aria-pressed="true">MOVE</button><button type="button" data-transform="rotate" aria-pressed="false">ROTATE</button><label><input data-snap type="checkbox" checked> SNAP · 0.5m / 15°</label><label><input data-force-gravity type="checkbox" checked> FORCE GRAVITY</label><div class="map-editor-mirror-tools"><button type="button" data-action="mirror-x" disabled>MIRROR X</button><button type="button" data-action="mirror-z" disabled>MIRROR Z</button></div></div></div>' +
            '</section>' +
          '</section>' +
        '</aside>' +
        '<main class="map-editor-viewport"><canvas aria-label="3D map editing viewport"></canvas>' +
          '<div class="map-editor-view-tools"><button type="button" data-action="toggle-box-select" aria-pressed="false" title="Drag a rectangle to select assets">BOX SELECT</button><span></span><button type="button" data-view="top" aria-pressed="false">TOP</button><button type="button" data-view="side" aria-pressed="false">SIDE</button><button type="button" data-view="free" aria-pressed="true">FREE</button></div>' +
          '<div class="map-editor-selection-rectangle" aria-hidden="true"></div>' +
          '<div class="map-editor-hint">WASD MOVE · RIGHT MOUSE LOOK · MIDDLE MOUSE DRAG PAN · WHEEL ZOOM · BOX SELECT OR CLICK/DRAG · SHIFT ADD/REMOVE · G MOVE / R ROTATE · Q / E ROTATE · DELETE REMOVE</div>' +
          '<section class="map-editor-bounds-panel map-editor-collapsible" data-collapsible="playable-bounds"><div class="map-editor-bounds-heading"><strong>PLAYABLE BOUNDS</strong><div class="map-editor-heading-actions"><span data-bounds-mode>AUTO</span><button type="button" data-collapse-toggle aria-expanded="true" aria-label="Minimize Playable Bounds" title="Minimize">−</button></div></div><div class="map-editor-collapsible-body"><div class="map-editor-bounds-fields"><label>MIN X<input data-bound="minX" type="number" step="1"></label><label>MAX X<input data-bound="maxX" type="number" step="1"></label><label>MIN Z<input data-bound="minZ" type="number" step="1"></label><label>MAX Z<input data-bound="maxZ" type="number" step="1"></label><label class="map-editor-bounds-padding">PADDING<input data-bound="padding" type="number" min="0" max="500" step="1"></label>' +
          '<label class="map-editor-bounds-padding">PLAYTEST ATMOSPHERE<select data-atmosphere>' +
          Object.entries(ATMOSPHERES).map(([id, p]) => `<option value="${id}">${p.label} · ${p.near}–${p.far} m</option>`).join("") +
          '</select></label></div><div class="map-editor-bounds-actions"><button type="button" data-action="apply-bounds">APPLY</button><button type="button" data-action="auto-bounds">AUTO FIT</button></div></div></section>' +
          '<div class="map-editor-viewport-status" role="status">EMPTY MAP · 0 OBJECTS</div>' +
        '</main>' +
        '<aside class="map-editor-panel map-editor-inspector">' +
          '<div class="map-editor-inspector-content">' +
            '<section class="map-editor-collapsible" data-collapsible="hierarchy">' +
              '<div class="map-editor-panel-heading"><strong>HIERARCHY</strong><div class="map-editor-heading-actions"><small data-object-count>0 OBJECTS</small><button type="button" data-collapse-toggle aria-expanded="true" aria-label="Minimize Hierarchy" title="Minimize">−</button></div></div>' +
              '<div class="map-editor-collapsible-body"><div class="map-editor-hierarchy"></div></div>' +
            '</section>' +
            '<section class="map-editor-collapsible map-editor-terrain-panel" data-collapsible="terrain-tools">' +
              '<div class="map-editor-panel-heading"><strong>TERRAIN</strong><div class="map-editor-heading-actions"><small data-terrain-status>NO HEIGHTMAP</small><button type="button" data-collapse-toggle aria-expanded="true" aria-label="Minimize Terrain Tools" title="Minimize">−</button></div></div>' +
              '<div class="map-editor-collapsible-body">' +
                '<div class="map-editor-terrain-fields">' +
                  '<label>WIDTH (M)<input data-terrain-width type="number" min="10" max="10000" step="10" value="500"></label>' +
                  '<label>DEPTH (M)<input data-terrain-depth type="number" min="10" max="10000" step="10" value="500"></label>' +
                  '<label>GRID<select data-terrain-resolution><option value="65">65 × 65</option><option value="129" selected>129 × 129</option><option value="257">257 × 257</option></select></label>' +
                  '<label>MATERIAL<select data-terrain-material><option value="grass">Grass</option><option value="dirt">Dirt</option><option value="rock">Rock</option><option value="sand">Sand</option><option value="snow">Snow</option></select></label>' +
                '</div>' +
                '<div class="map-editor-terrain-actions"><button type="button" data-action="create-terrain">CREATE FLAT TERRAIN</button><button type="button" data-action="reset-terrain" disabled>RESET HEIGHTS</button></div>' +
                materialBrowser +
                '<div class="map-editor-terrain-brush">' +
                  '<label>SCULPT MODE<select data-terrain-brush-mode><option value="raise">Raise</option><option value="lower">Lower</option><option value="smooth">Smooth</option><option value="flatten">Flatten</option></select></label>' +
                  '<label>BRUSH RADIUS · <output data-terrain-radius-value>12</output> M<input data-terrain-radius type="range" min="1" max="60" step="1" value="12"></label>' +
                  '<label>STRENGTH · <output data-terrain-strength-value>1.5</output><input data-terrain-strength type="range" min="0.1" max="5" step="0.1" value="1.5"></label>' +
                  '<button type="button" data-action="toggle-terrain-sculpt" disabled>SCULPT: OFF</button>' +
                  '<button type="button" data-action="toggle-terrain-paint" disabled>PAINT MATERIAL: OFF</button>' +
                  '<p>Choose a material, then sculpt height or paint the surface. Each stroke is one undo step.</p>' +
                '</div>' +
                '<p class="map-editor-terrain-info" data-terrain-info>Generate a heightmap to begin sculpting.</p>' +
              '</div>' +
            '</section>' +
            '<section class="map-editor-collapsible" data-collapsible="water-tools"><div class="map-editor-panel-heading"><strong>WATER</strong><div class="map-editor-heading-actions"><small data-water-status>0 BODIES</small><button type="button" data-collapse-toggle aria-expanded="true" aria-label="Minimize Water Tools" title="Minimize">−</button></div></div>' +
            '<div class="map-editor-collapsible-body"><p>Place at least three points, then finish. For swimming, set the surface at least 1.35 m above the bed.</p><div class="map-editor-terrain-actions"><button type="button" data-action="water-draw">DRAW WATER</button><button type="button" data-action="water-finish" disabled>FINISH</button><button type="button" data-action="water-back" disabled>UNDO POINT</button><button type="button" data-action="water-cancel" disabled>CANCEL</button></div>' +
            '<label>SELECT WATER (ALT + CLICK)<select data-water-select><option value="">No water selected</option></select></label><div class="map-editor-terrain-fields"><label>SURFACE LEVEL (M)<input data-water-level type="number" step="0.1" value="0" disabled></label><label>WAVE PRESET<select data-water-wave disabled><option value="calm">Calm</option><option value="moderate" selected>Moderate</option><option value="rough">Rough</option></select></label></div>' +
            '<fieldset data-water-options disabled><label>NAME<input data-w="name" maxlength="96" placeholder="Unnamed"></label>' +
            '<div class="map-editor-terrain-fields"><label>TYPE<select data-w="kind"><option value="lake">Lake</option><option value="pond">Pond</option></select></label>' +
            '<label>COLOUR<select data-w="appearance"><option value="alpine">Alpine</option><option value="lagoon">Lagoon</option><option value="marsh">Marsh</option></select></label>' +
            '<label>WIND (°)<input type="number" step="1" data-w="direction"></label><label>SWELL (M)<input type="number" min="0" max="1.5" step="0.01" data-w="amplitude"></label>' +
            '<label>SPEED (RAD/S)<input type="number" min="-20" max="20" step="0.1" data-w="speed"></label></div>' +
            '<div class="map-editor-terrain-fields"><label>MOVE X<input type="number" data-w="dx" value="0"></label><label>MOVE Z<input type="number" data-w="dz" value="0"></label>' +
            '<label>ROTATE (°)<input type="number" data-w="rotate" value="0"></label></div>' +
            '<div class="map-editor-terrain-actions"><button type="button" data-action="water-move">APPLY</button><button type="button" data-action="water-copy">DUPLICATE</button></div>' +
            '<label>VERTEX<select data-w="vertex"></select></label><div class="map-editor-terrain-fields"><label>X<input type="number" step="0.1" data-w="x"></label><label>Z<input type="number" step="0.1" data-w="z"></label></div></fieldset>' +
            '<button type="button" data-action="water-delete" disabled>DELETE SELECTED WATER</button><p data-water-info>Water edits support undo/redo.</p></div></section>' +
          '</div>' +
        '</aside>' +
      '</div>' +
      '<section class="map-editor-modebar map-editor-collapsible" data-collapsible="available-modes">' +
        '<div class="map-editor-panel-heading"><strong>AVAILABLE MODES</strong><div class="map-editor-heading-actions"><small>MAP PLAYABILITY CHECK</small><button type="button" data-collapse-toggle aria-expanded="true" aria-label="Minimize Available Modes" title="Minimize">−</button></div></div>' +
        '<div class="map-editor-collapsible-body"><section class="map-editor-mode-compatibility"><div data-mode-compatibility></div><p>Playtest uses the current draft and normal mode spawns. Press Esc to return without changing your map.</p></section></div>' +
      '</section>' +
      '<input data-file-input type="file" accept=".json,application/json" hidden>' +
      '<dialog class="map-editor-generator-dialog" data-generator-dialog aria-labelledby="generator-title">' +
        '<form data-generator-form>' +
          '<header><div><strong id="generator-title">GENERATE MAP</strong><small>CREATE A NEW EDITABLE MAP</small></div><button type="button" data-generator-cancel aria-label="Close">×</button></header>' +
          '<div class="map-editor-generator-fields">' +
            '<label>GAME MODE<select name="mode"><option value="training-range">Training Range</option><option value="checkpoint">Checkpoint</option><option value="base-destruction">Base Destruction</option></select></label>' +
            '<label>PLANNED PLAYERS<input name="plannedPlayers" type="number" min="2" max="64" step="1" value="8" required></label>' +
            '<label>MAP SIZE<select name="size"><option value="tiny">Tiny · 160 m</option><option value="small">Small · 180 m</option><option value="medium" selected>Medium · 280 m</option><option value="large">Large · 420 m</option><option value="huge">Huge · 600 m</option></select></label>' +
            '<label>BUILDING DENSITY<select name="buildingDensity"><option value="none">None</option><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></label>' +
            '<label data-team-building-field>TEAM BUILDINGS · BASE DESTRUCTION<select name="teamBuildingCount"><option value="1">1 per team</option><option value="2" selected>2 per team</option><option value="3">3 per team</option><option value="4">4 per team</option><option value="5">5 per team</option></select></label>' +
            '<label>COVER DENSITY<select name="coverDensity"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></label>' +
            '<label>LAYOUT<select name="settlement"><option value="auto">Auto (by seed)</option><option value="village">Village</option><option value="urban">Urban</option><option value="military">Military compound</option><option value="classic">Classic grid (legacy)</option></select></label>' +
            '<label>TEAM LAYOUT<select name="teamLayout"><option value="balanced">Balanced / Mirrored</option><option value="semi-random">Semi-random</option><option value="fully-random">Fully random</option></select></label>' +
            '<label>SEED<input name="seed" type="text" maxlength="80" autocomplete="off" required></label>' +
            '<label>TERRAIN STYLE<select name="terrainStyle"><option value="flat">Flat</option><option value="rolling">Rolling</option><option value="hilly">Hilly</option><option value="mountainous">Mountainous</option></select></label>' +
            '<label>WATER<select name="water"><option value="dry">None</option><option value="lake">Lake with sloping banks</option><option value="river">River network</option><option value="pair">Archipelago</option><option value="single">Single island</option></select></label>' +
          biomeSelect + '</div>' + advancedTerrain +
          '<p data-generator-status role="status">Generate uses the seed shown. Each time you open this dialog you get a new seed.</p>' +
          '<footer><button type="button" data-regenerate>Regenerate with new seed</button><button type="button" data-reuse-seed hidden>Reuse previous seed</button><button type="button" data-generator-cancel>Cancel</button><button type="submit" class="is-primary">GENERATE</button></footer>' +
        '</form>' +
      '</dialog>';
    document.body.append(this.root);
    this.canvas = this.root.querySelector(".map-editor-viewport canvas")!;
    this.canvas.tabIndex = 0;
    this.previewCanvas = this.root.querySelector("[data-asset-preview]")!;
    this.previewName = this.root.querySelector("[data-preview-name]")!;
    this.libraryPanel = this.root.querySelector(".map-editor-library")!;
    this.library = this.root.querySelector(".map-editor-library-list")!;
    this.hierarchy = this.root.querySelector(".map-editor-hierarchy")!;
    this.compatibility = this.root.querySelector("[data-mode-compatibility]")!;
    this.inspector = this.root.querySelector(".map-editor-properties")!;
    this.status = this.root.querySelector(".map-editor-viewport-status")!;
    this.search = this.root.querySelector("[data-search]")!;
    this.category = this.root.querySelector("[data-category]")!;
    this.fileInput = this.root.querySelector("[data-file-input]")!;
    this.mapName = this.root.querySelector("[data-map-name]")!;
    this.snapInput = this.root.querySelector("[data-snap]")!;
    this.forceGravityInput = this.root.querySelector("[data-force-gravity]")!;
    this.refreshTerrainPanel();
    this.selectionOverlay = this.root.querySelector(".map-editor-selection-rectangle")!;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
    this.transformControls = new TransformControls(this.camera, this.renderer.domElement);
    this.transformControls.setMode(this.transformMode);
    this.transformControls.setSize(0.85);
    this.applyTransformSnapping();
    this.scene.add(this.transformControls.getHelper()); this.scene.add(this.transformPivot);
    this.transformControls.addEventListener("dragging-changed", (event) => {
      if (event.value) {
        this.lookActive = false; this.dragObject = undefined; this.dragStarted = false;
        this.transformPivot.updateMatrixWorld(true);
        this.transformStart = { pivot: this.transformPivot.matrixWorld.clone(), objects: new Map(this.getTransformTargets().map((object) => { object.root.updateMatrixWorld(true); return [object.data.id, object.root.matrixWorld.clone()] as [string, THREE.Matrix4]; })) };
      } else this.transformStart = undefined;
    });
    this.transformControls.addEventListener("objectChange", () => this.applyGroupTransform());
    this.transformControls.addEventListener("mouseUp", () => {
      const selected = this.getTransformTargets();
      if (!selected.length) return;
      const selectedRoot = this.selectedIds.size === 1 && this.selectedId ? this.objects.get(this.selectedId) : undefined;
      if (this.forceGravityInput.checked && selectedRoot && selectedRoot.data.kind !== "group") this.settlePlacedObject(selectedRoot);
      if (this.forceGravityInput.checked) this.keepSelectionAboveGround();
      for (const object of selected) this.syncData(object);
      this.updateTransformPivot(); this.updateSelectionHelper(); this.renderInspector(); this.recordHistory();
      this.updateTerrainDecoration();
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setClearColor("#172321", 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = new THREE.Color("#172321");
    this.camera.position.set(13, 11, 15);
    this.updateCamera();
    this.buildScene();
    this.buildLibrary();
    this.updatePlayableBounds(true);
    this.refreshStatus();
    this.bind();
    this.resize();
    this.frame = requestAnimationFrame(this.animate);
    this.search.focus();
  }

  private buildScene(): void {
    this.scene.add(new THREE.HemisphereLight("#e7f2e7", "#303c36", 2.1));
    const key = new THREE.DirectionalLight("#fff0d4", 2.2);
    key.position.set(12, 22, 8);
    this.scene.add(key);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = -0.03;
    this.groundMesh.name = "editor-ground";
    this.scene.add(this.groundMesh);
    this.gridHelper = new THREE.GridHelper(500, 250, "#a9b79c", "#66766a");
    this.gridHelper.position.y = 0.005;
    this.scene.add(this.gridHelper);
    this.boundsOutline = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#d5ed9c", transparent: true, opacity: 0.95 }));
    this.boundsOutline.name = "playable-map-bounds";
    this.boundsOutline.position.y = 0.045;
    this.scene.add(this.boundsOutline);
    const axes = new THREE.AxesHelper(3);
    axes.position.set(0, 0.02, 0);
    this.scene.add(axes);
  }

  private getGroundObject(): THREE.Object3D {
    return this.terrainMesh ?? this.groundMesh;
  }

  private intersectGroundFromScreen(clientX: number, clientY: number, target: THREE.Vector3): boolean {
    const rect = this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), this.camera);
    return this.intersectGround(target);
  }

  private intersectGround(target: THREE.Vector3): boolean {
    if (this.map.terrain) {
      const hit = this.terrainMesh ? this.raycaster.intersectObject(this.terrainMesh, false)[0] : undefined;
      if (!hit) return false;
      target.copy(hit.point);
      return true;
    }
    return this.raycaster.ray.intersectPlane(this.groundPlane, target) !== null;
  }

  private sampleGroundHeight(x: number, z: number): number | undefined {
    return this.map.terrain ? sampleMapTerrainHeight(this.map.terrain, x, z) : 0;
  }

  private terrainDecorationExclusions(): MapTerrainDecorationExclusion[] {
    return [...this.objects.values()].flatMap(({ data }) => {
      if (data.kind === "group") return [];
      let radius = data.kind === "structure-group" || (data.assetId && AUTHORED_STRUCTURE_PROFILES[data.assetId]) ? 5.5 : data.kind === "marker" ? 1.8 : 2.4;
      if (data.kind === "marker" && data.markerType === "spawn-point") radius = 2.2;
      if (data.kind === "marker" && data.markerType === "objective" && data.markerConfig?.kind === "objective") {
        radius = data.markerConfig.radius + 1;
      }
      return [{ x: data.position[0], z: data.position[2], radius }];
    });
  }

  private updateTerrainDecoration(): void {
    const revision = ++this.terrainDecorationRevision;
    const terrain = this.map.terrain;
    if (!terrain) {
      if (this.terrainDecoration) releaseTerrainDetail(this.terrainDecoration);
      this.terrainDecoration = undefined;
      return;
    }
    // Keep the foliage stable while the user is actively sculpting/painting.
    // It is rebuilt once the editing tool is turned off.
    if (this.terrainBrushActive || this.terrainPaintActive) return;
    void createTerrainDecorationGroup(terrain, this.terrainDecorationExclusions(), this.loader, this.map.waterBodies).then((group) => {
      if (this.disposed || revision !== this.terrainDecorationRevision) { if (group) releaseTerrainDetail(group); return; }
      if (this.terrainDecoration) releaseTerrainDetail(this.terrainDecoration);
      this.terrainDecoration = group;
      if (group) {
        group.name = "editor-terrain-decoration";
        this.scene.add(group);
      }
    }).catch((error: unknown) => {
      if (revision === this.terrainDecorationRevision) console.warn("Terrain decoration preview unavailable.", error);
    });
  }

  private updateTerrainVisuals(): void {
    const terrain = this.map.terrain;
    if (this.terrainBrushPointerId === undefined && (this.waterMeshes.size || this.map.waterBodies?.length)) this.updateWaterMeshes();
    this.groundMesh.visible = !terrain;
    if (this.gridHelper) this.gridHelper.visible = !terrain;
    if (!terrain) {
      if (this.terrainMesh) {
        this.scene.remove(this.terrainMesh);
        this.terrainMesh.geometry.dispose();
        disposeTerrainSplatMaterial(this.terrainMesh.material as THREE.Material);
        this.terrainMesh = undefined;
      }
      this.updateTerrainDecoration();
      return;
    }
    const geometry = createMapTerrainGeometry(terrain);
    if (!this.terrainMesh) {
      this.terrainMesh = new THREE.Mesh(geometry, createTerrainSplatMaterial(terrain, "toon"));
      this.terrainMesh.name = "editor-authored-terrain";
      this.terrainMesh.receiveShadow = true;
      this.scene.add(this.terrainMesh);
    } else {
      this.terrainMesh.geometry.dispose();
      this.terrainMesh.geometry = geometry;
      updateTerrainSplatMaterial(this.terrainMesh.material as THREE.MeshToonMaterial, terrain);
    }
    this.updateTerrainDecoration();
  }

  private refreshTerrainPanel(): void {
    const terrain = this.map.terrain;
    if (!terrain && (this.terrainBrushActive || this.terrainPaintActive)) {
      this.terrainBrushActive = false;
      this.terrainPaintActive = false;
      this.terrainBrushPointerId = undefined;
      this.terrainBrushLastPoint = undefined;
      this.canvas.style.cursor = this.selectionToolActive ? "crosshair" : "grab";
    }
    const status = this.root.querySelector<HTMLElement>("[data-terrain-status]");
    const info = this.root.querySelector<HTMLElement>("[data-terrain-info]");
    const create = this.root.querySelector<HTMLButtonElement>('[data-action="create-terrain"]');
    const reset = this.root.querySelector<HTMLButtonElement>('[data-action="reset-terrain"]');
    const sculpt = this.root.querySelector<HTMLButtonElement>('[data-action="toggle-terrain-sculpt"]');
    const paint = this.root.querySelector<HTMLButtonElement>('[data-action="toggle-terrain-paint"]');
    if (!status || !info || !create || !reset || !sculpt || !paint) return;
    status.textContent = terrain ? "HEIGHTMAP ACTIVE" : "NO HEIGHTMAP";
    info.textContent = terrain
      ? `ORIGIN ${terrain.originX.toFixed(1)}, ${terrain.originZ.toFixed(1)} · ${terrain.width} × ${terrain.depth} M · ${terrain.resolutionX} × ${terrain.resolutionZ} SAMPLES`
      : "Create a flat heightmap, then enable sculpt mode and click or drag on the surface.";
    create.disabled = !!terrain;
    reset.disabled = !terrain;
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(".terrain-swatches button")) button.disabled = !terrain;
    this.root.querySelector<HTMLSelectElement>("[data-repaint-biome]")!.value = terrain?.appearance?.biome ?? "temperate";
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-shade]")) {
      const look = terrain?.appearance;
      button.disabled = !look;
      const active = look?.shades?.[Number(button.dataset.family)] ?? look?.biome;
      button.setAttribute("aria-pressed", String(active === button.dataset.shade));
    }
    sculpt.disabled = !terrain;
    paint.disabled = !terrain;
    const material = this.root.querySelector<HTMLSelectElement>("[data-terrain-material]");
    if (material && terrain) {
      if (!this.terrainPaintActive) material.value = terrain.materialId;
      material.disabled = !!terrain.materialWeights && !this.terrainPaintActive;
    }
    const width = this.root.querySelector<HTMLInputElement>("[data-terrain-width]");
    const depth = this.root.querySelector<HTMLInputElement>("[data-terrain-depth]");
    const resolution = this.root.querySelector<HTMLSelectElement>("[data-terrain-resolution]");
    if (terrain) {
      if (width) { width.value = String(terrain.width); width.disabled = true; }
      if (depth) { depth.value = String(terrain.depth); depth.disabled = true; }
      if (resolution) { resolution.value = String(terrain.resolutionX); resolution.disabled = true; }
    } else {
      if (width) width.disabled = false;
      if (depth) depth.disabled = false;
      if (resolution) resolution.disabled = false;
    }
    sculpt.textContent = this.terrainBrushActive ? "SCULPT: ON · CLICK TO PAINT" : "SCULPT: OFF";
    sculpt.classList.toggle("is-active", this.terrainBrushActive);
    paint.textContent = this.terrainPaintActive ? "PAINT MATERIAL: ON" : "PAINT MATERIAL: OFF";
    paint.classList.toggle("is-active", this.terrainPaintActive);
  }

  private createTerrainFromPanel(): void {
    if (this.map.terrain) return;
    const width = Number(this.root.querySelector<HTMLInputElement>("[data-terrain-width]")?.value);
    const depth = Number(this.root.querySelector<HTMLInputElement>("[data-terrain-depth]")?.value);
    const resolution = Number(this.root.querySelector<HTMLSelectElement>("[data-terrain-resolution]")?.value);
    const materialId = this.root.querySelector<HTMLSelectElement>("[data-terrain-material]")?.value as MapTerrainMaterialId;
    if (![width, depth].every(Number.isFinite) || width < 10 || depth < 10 || width > 10000 || depth > 10000 ||
        ![65, 129, 257].includes(resolution)) {
      this.setStatus("INVALID TERRAIN SIZE OR GRID RESOLUTION");
      return;
    }
    try {
      this.map.terrain = createFlatMapTerrain(
        { originX: -width / 2, originZ: -depth / 2, width, depth },
        { resolutionX: resolution, resolutionZ: resolution, materialId },
      );
      this.updateTerrainVisuals();
      this.refreshTerrainPanel();
      this.recordHistory();
      this.setStatus("CREATED " + width + " × " + depth + " M TERRAIN");
    } catch (error) {
      this.setStatus("TERRAIN CREATION FAILED: " + String(error));
    }
  }

  private resetTerrainHeights(): void {
    const terrain = this.map.terrain;
    if (!terrain) return;
    const resetTerrain = createFlatMapTerrain(
      { originX: terrain.originX, originZ: terrain.originZ, width: terrain.width, depth: terrain.depth },
      { resolutionX: terrain.resolutionX, resolutionZ: terrain.resolutionZ, elevation: 0, materialId: terrain.materialId },
    );
    this.map.terrain = terrain.materialWeights
      ? { ...resetTerrain, manualPaint: terrain.manualPaint, appearance: terrain.appearance, materialWeights: [...terrain.materialWeights] }
      : resetTerrain;
    this.setTerrainBrushActive(false);
    this.updateTerrainVisuals();
    this.refreshTerrainPanel();
    this.recordHistory();
    this.setStatus("RESET TERRAIN TO FLAT");
  }

  private changeTerrainMaterial(materialId: MapTerrainMaterialId): void {
    if (this.terrainPaintActive || !this.map.terrain || this.map.terrain.materialId === materialId) return;
    this.map.terrain = { ...this.map.terrain, materialId };
    this.updateTerrainVisuals();
    this.refreshTerrainPanel();
    this.recordHistory();
    this.setStatus("TERRAIN MATERIAL · " + materialId.toUpperCase());
  }

  private repaintTerrain(point?: THREE.Vector3): void {
    if (!this.map.terrain) return;
    const biome = point ? this.map.terrain.appearance?.biome ?? "temperate" :
      this.root.querySelector<HTMLSelectElement>("[data-repaint-biome]")!.value as Biome;
    const protect = this.root.querySelector<HTMLInputElement>("[data-protect]")!.checked;
    const radius = Number(this.root.querySelector<HTMLInputElement>("[data-terrain-radius]")!.value);
    this.map.terrain = repaint(this.getMapExport(), biome, protect, point && { x: point.x, z: point.z, radius });
    this.setTerrainPaintActive(false);
    this.updateTerrainVisuals();
    this.refreshTerrainPanel();
    this.recordHistory();
    this.setStatus("TERRAIN REPAINTED · UNDO AVAILABLE");
  }

  private setTerrainBrushActive(active: boolean): void {
    this.surfaceTool = undefined;
    if (active && this.waterDrawing) this.setWaterDrawing(false);
    this.terrainBrushActive = active && !!this.map.terrain;
    this.terrainPaintActive = false;
    if (!this.terrainBrushActive) {
      this.terrainBrushPointerId = undefined;
      this.terrainBrushLastPoint = undefined;
    }
    this.canvas.style.cursor = (this.terrainBrushActive || this.terrainPaintActive) ? "crosshair" : this.selectionToolActive ? "crosshair" : "grab";
    this.refreshTerrainPanel();
    this.updateTerrainDecoration();
    if (this.terrainBrushActive) this.setStatus("SCULPT MODE · " + this.getTerrainBrushMode().toUpperCase() + " · CLICK OR DRAG ON TERRAIN");
  }

  private setTerrainPaintActive(active: boolean): void {
    this.surfaceTool = undefined;
    if (active && this.waterDrawing) this.setWaterDrawing(false);
    this.terrainPaintActive = active && !!this.map.terrain;
    if (this.terrainPaintActive) this.terrainBrushActive = false;
    if (!this.terrainPaintActive) {
      this.terrainBrushPointerId = undefined;
      this.terrainBrushLastPoint = undefined;
    }
    this.canvas.style.cursor = (this.terrainPaintActive || this.terrainBrushActive) ? "crosshair" : this.selectionToolActive ? "crosshair" : "grab";
    this.refreshTerrainPanel();
    this.updateTerrainDecoration();
    if (this.terrainPaintActive) this.setStatus("MATERIAL PAINT · " + this.root.querySelector<HTMLSelectElement>("[data-terrain-material]")!.value.toUpperCase());
  }

  private getTerrainBrushMode(): MapTerrainBrushMode {
    return this.root.querySelector<HTMLSelectElement>("[data-terrain-brush-mode]")!.value as MapTerrainBrushMode;
  }

  private updateTerrainBrushFromScreen(clientX: number, clientY: number, startStroke = false): void {
    if (!this.map.terrain || !this.terrainMesh) return;
    const rect = this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    ), this.camera);
    const hit = this.raycaster.intersectObject(this.terrainMesh, false)[0];
    if (!hit) return;
    const point = hit.point.clone();
    if (this.surfaceTool) {
      this.terrainBrushPointerId = undefined;
      if (this.surfaceTool === "area") this.repaintTerrain(point);
      else {
        const id = pickSurface(this.map.terrain, point.x, point.z);
        this.root.querySelector<HTMLSelectElement>("[data-terrain-material]")!.value = id;
        this.setTerrainPaintActive(true);
      }
      return;
    }
    if (startStroke) {
      if (this.terrainBrushActive) this.terrainBrushFlattenHeight = sampleMapTerrainHeight(this.map.terrain, point.x, point.z) ?? point.y;
      this.terrainBrushLastPoint = point.clone();
      this.applyTerrainBrushStamp(point);
      this.updateTerrainVisuals();
      return;
    }
    const previous = this.terrainBrushLastPoint;
    if (!previous) {
      this.terrainBrushLastPoint = point;
      this.applyTerrainBrushStamp(point);
      this.updateTerrainVisuals();
      return;
    }
    const radius = Number(this.root.querySelector<HTMLInputElement>("[data-terrain-radius]")!.value);
    const spacing = Math.max(radius * 0.3,
      Math.min(this.map.terrain.width / (this.map.terrain.resolutionX - 1),
        this.map.terrain.depth / (this.map.terrain.resolutionZ - 1)) * 0.5);
    const distance = previous.distanceTo(point);
    if (distance < spacing) return;
    const steps = Math.ceil(distance / spacing);
    for (let step = 1; step <= steps; step++) {
      const stamp = previous.clone().lerp(point, step / steps);
      this.applyTerrainBrushStamp(stamp);
    }
    this.terrainBrushLastPoint = point;
    this.updateTerrainVisuals();
  }

  private applyTerrainBrushStamp(point: THREE.Vector3): void {
    const terrain = this.map.terrain;
    if (!terrain) return;
    const radius = Number(this.root.querySelector<HTMLInputElement>("[data-terrain-radius]")!.value);
    const strength = Number(this.root.querySelector<HTMLInputElement>("[data-terrain-strength]")!.value);
    if (this.terrainPaintActive) {
      const materialId = this.root.querySelector<HTMLSelectElement>("[data-terrain-material]")!.value as MapTerrainMaterialId;
      const opacity = Number(this.root.querySelector<HTMLInputElement>("[data-opacity]")!.value) / 100;
      this.map.terrain = applyMapTerrainMaterialBrush(terrain, {
        centerX: point.x, centerZ: point.z, radius, strength: opacity * Math.min(1, strength / 5), materialId,
      });
    } else {
      this.map.terrain = applyMapTerrainBrush(terrain, {
        centerX: point.x, centerZ: point.z, radius, strength, mode: this.getTerrainBrushMode(),
        flattenHeight: this.terrainBrushFlattenHeight,
      });
    }
  }

  private buildLibrary(): void {
    for (const [id, label] of Object.entries(categoryLabels)) {
      this.category.add(new Option(label, id));
    }
    this.renderLibrary();
  }

  private renderLibrary(): void {
    const query = this.search.value.trim().toLowerCase();
    const category = this.category.value;
    const entries = libraryAssets.filter((entry) =>
      (category === "all" || entry.category === category) &&
      (!query || entry.name.toLowerCase().includes(query) || entry.id.toLowerCase().includes(query) ||
        entry.variants?.some((variant) => variant.id.toLowerCase().includes(query) || variant.label.toLowerCase().includes(query))));
    this.library.replaceChildren();
    for (const entry of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "map-editor-asset";
      const title = document.createElement("strong");
      title.textContent = entry.name;
      const meta = document.createElement("small");
      meta.textContent = categoryLabels[entry.category] + " · " + entry.id + (entry.variants ? " · VARIANTS: " + entry.variants.map((variant) => variant.label).join(" / ") : "");
      button.append(title, meta);
      button.addEventListener("click", () => {
        if (this.libraryPanel.classList.contains("is-split-view")) {
          void this.selectPreviewAsset(entry);
        } else {
          const firstVariantId = entry.variants?.[0]?.id;
          const firstVariant = firstVariantId ? ASSET_CATALOG.find((asset) => asset.id === firstVariantId) : undefined;
          void this.placeAsset(firstVariant ?? entry);
        }
      }, { signal: this.abort.signal });
      this.library.append(button);
    }
    if (!entries.length) this.library.textContent = "No matching authored assets.";
  }

  private syncSplitViewControls(): void {
    const enabled = this.libraryPanel.classList.contains("is-split-view");
    const hasSelection = this.selectedIds.size > 0;
    for (const toggle of this.root.querySelectorAll<HTMLButtonElement>('[data-action="toggle-library-preview"]')) {
      toggle.setAttribute("aria-pressed", String(enabled));
      toggle.textContent = hasSelection
        ? (enabled ? "CLOSE SPLIT VIEW" : "SPLIT VIEW")
        : (enabled ? "CLOSE PREVIEW" : "SPLIT PREVIEW");
    }
  }

  private ensurePreviewRenderer(): void {
    if (this.previewRenderer) return;
    this.previewRenderer = new THREE.WebGLRenderer({ canvas: this.previewCanvas, antialias: true, alpha: false });
    this.previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.previewRenderer.setClearColor("#101817", 1);
    this.previewRenderer.outputColorSpace = THREE.SRGBColorSpace;
    this.previewScene.background = new THREE.Color("#101817");
    this.previewScene.add(new THREE.HemisphereLight("#e7f2e7", "#303c36", 2));
    const key = new THREE.DirectionalLight("#fff0d4", 2.4);
    key.position.set(5, 8, 6);
    this.previewScene.add(key);
  }

  private toggleLibraryPreview(_button: HTMLButtonElement): void {
    const enabled = !this.libraryPanel.classList.contains("is-split-view");
    this.libraryPanel.classList.toggle("is-split-view", enabled);
    this.root.querySelector(".map-editor-workspace")?.classList.toggle("is-library-split", enabled);
    this.syncSplitViewControls();
    if (enabled && this.selectedIds.size === 0) {
      this.ensurePreviewRenderer();
      if (this.previewEntry) void this.selectPreviewAsset(this.previewEntry);
    }
    this.resize();
  }

  private async selectPreviewAsset(entry: AssetCatalogEntry): Promise<void> {
    this.previewEntry = entry;
    const variantGroup = getAssetVariantGroup(entry.id);
    this.previewName.textContent = variantGroup?.name ?? entry.name;
    const variantSelect = this.root.querySelector<HTMLSelectElement>("[data-preview-variant]")!;
    variantSelect.replaceChildren();
    if (variantGroup) {
      for (const variant of variantGroup.variants) variantSelect.append(new Option(variant.label, variant.id));
      variantSelect.value = entry.id;
      variantSelect.hidden = false;
    } else {
      variantSelect.hidden = true;
    }
    this.root.querySelector<HTMLElement>("[data-preview-description]")!.textContent = "Loading preview…";
    this.root.querySelector<HTMLButtonElement>('[data-action="drop-preview"]')!.disabled = true;
    this.root.querySelector<HTMLButtonElement>('[data-action="manual-preview"]')!.disabled = true;
    try {
      let source = this.loadedAssets.get(entry.id);
      if (!source) {
        const gltf = entry.url ? await this.loader.loadAsync(entry.url) : undefined;
        source = gltf?.scene ?? createProceduralStructurePreview(entry);
        this.loadedAssets.set(entry.id, source);
      }
      if (this.disposed || this.previewEntry?.id !== entry.id) return;
      if (!this.previewRenderer) this.toggleLibraryPreview(this.root.querySelector<HTMLButtonElement>('[data-action="toggle-library-preview"]')!);
      if (this.previewRoot) this.previewScene.remove(this.previewRoot);
      this.previewRoot = source.clone(true);
      this.previewRoot.rotation.set(0, 0, 0);
      this.previewRoot.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(this.previewRoot);
      const center = bounds.getCenter(new THREE.Vector3());
      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      this.previewRoot.position.sub(center);
      this.previewScene.add(this.previewRoot);
      const distance = Math.max(sphere.radius * 2.8, 2.5);
      this.previewCamera.position.set(distance * 0.85, distance * 0.58, distance);
      this.previewCamera.near = Math.max(0.01, sphere.radius / 100);
      this.previewCamera.far = Math.max(100, distance * 20);
      this.previewCamera.lookAt(0, 0, 0);
      this.previewCamera.updateProjectionMatrix();
      this.previewAngle = 0;
      this.root.querySelector<HTMLElement>("[data-preview-description]")!.textContent = entry.description;
      this.root.querySelector<HTMLButtonElement>('[data-action="drop-preview"]')!.disabled = false;
      this.root.querySelector<HTMLButtonElement>('[data-action="manual-preview"]')!.disabled = false;
      this.resize();
    } catch (error) {
      this.root.querySelector<HTMLElement>("[data-preview-description]")!.textContent = "Preview failed: " + String(error);
    }
  }

  private async placeAsset(entry: AssetCatalogEntry, mode: "drop" | "manual" = "drop"): Promise<void> {
    this.setTerrainBrushActive(false);
    if (!entry.url && !entry.structureProfileId) return;
    const assetLabel = getAssetVariantGroup(entry.id)?.name ?? entry.name;
    this.setStatus("LOADING " + assetLabel.toUpperCase() + "…");
    try {
      let source = this.loadedAssets.get(entry.id);
      if (!source) {
        const gltf = entry.url ? await this.loader.loadAsync(entry.url) : undefined;
        source = gltf?.scene ?? createProceduralStructurePreview(entry);
        this.loadedAssets.set(entry.id, source);
      }
      if (this.disposed) return;
      this.cancelPendingPlacement();
      const root = cloneEditorAsset(entry.id, source);
      if (mode === "manual") {
        const originalMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
        root.traverse((node) => {
          if (!(node instanceof THREE.Mesh)) return;
          originalMaterials.set(node, node.material);
          const materials = (Array.isArray(node.material) ? node.material : [node.material]).map((material) => {
            const ghost = material.clone();
            ghost.transparent = true;
            ghost.opacity = 0.48;
            ghost.depthWrite = false;
            return ghost;
          });
          node.material = Array.isArray(node.material) ? materials : materials[0];
        });
        this.pendingPlacement = { entry, root, originalMaterials };
        this.scene.add(root);
        const viewport = this.canvas.getBoundingClientRect();
        this.updatePendingPlacementFromScreen(viewport.left + viewport.width / 2, viewport.top + viewport.height / 2);
        this.setStatus("POSITION " + assetLabel.toUpperCase() + " · MOVE POINTER · CLICK TO PLACE · ESC TO CANCEL");
        return;
      }

      // Keep the drop action comfortably ahead of the editor camera, not at arm's length.
      const direction = new THREE.Vector3();
      this.camera.getWorldDirection(direction);
      root.position.copy(this.camera.position.clone().addScaledVector(direction, 20));
      root.updateMatrixWorld(true);
      const hierarchyLabel = this.getNextObjectName(/outpost/i.test(assetLabel) ? "Outpost" : assetLabel);
      const data: MapObjectData = {
        id: crypto.randomUUID(), kind: "asset", assetId: entry.id, parentId: this.getActiveParentGroupId(),
        ...(hierarchyLabel !== assetLabel ? { name: hierarchyLabel } : {}),
        position: vectorTuple(root.position), rotation: vectorTuple(root.rotation),
        scale: vectorTuple(root.scale),
      };
      const placed = { data, root, label: hierarchyLabel };
      this.addPlacedObject(placed, false);
      if (this.forceGravityInput.checked) this.startDrop(placed);
      this.recordHistory();
      this.setStatus("DROPPED " + assetLabel.toUpperCase() + " 20M IN FRONT");
    } catch (error) {
      this.setStatus("ASSET LOAD FAILED: " + String(error));
    }
  }

  private createMarkerRoot(type: GameplayMarkerType, ghost = false, config = defaultMarkerConfig(type)): THREE.Group {
    const root = new THREE.Group();
    const color = type === "spawn-point" && config?.kind === "spawn-point"
      ? config.assignment === "team-1" ? "#5da7d7" : config.assignment === "team-2" ? "#d97870" : config.assignment === "bot" ? "#e58f52" : "#d4dca0"
      : this.markerColor(type);
    const material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.25,
      transparent: ghost,
      opacity: ghost ? 0.5 : 1,
      depthWrite: !ghost,
    });
    const radius = config?.kind === "objective" ? config.radius : 0.75;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.09, 8, 48), material.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    root.add(ring);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8), material.clone());
    stem.position.y = 0.65;
    root.add(stem);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), material.clone());
    top.position.y = 1.35;
    root.add(top);
    if (type === "objective" && config?.kind === "objective") {
      const volume = new THREE.Group();
      volume.name = "objective-capture-volume";
      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, config.occupancyHeight, 48, 1, true),
        new THREE.MeshBasicMaterial({ color: "#d3a0ed", transparent: true, opacity: 0.2, wireframe: true, depthWrite: false }),
      );
      wall.name = "capture-volume-wall";
      wall.position.y = config.occupancyHeight / 2;
      const ceiling = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.045, 6, 48),
        new THREE.MeshBasicMaterial({ color: "#e5c7f5", transparent: true, opacity: 0.9, depthWrite: false }),
      );
      ceiling.name = "capture-volume-ceiling";
      ceiling.rotation.x = -Math.PI / 2;
      ceiling.position.y = config.occupancyHeight;
      volume.add(wall, ceiling);
      root.add(volume);
    }
    material.dispose();
    return root;
  }

  private beginMarkerPlacement(type: GameplayMarkerType): void {
    this.setTerrainBrushActive(false);
    this.cancelPendingPlacement();
    const root = this.createMarkerRoot(type, true, defaultMarkerConfig(type));
    const label = this.markerLabel(type);
    this.pendingMarker = { type, root, label };
    this.scene.add(root);
    const viewport = this.canvas.getBoundingClientRect();
    this.updatePendingPlacementFromScreen(viewport.left + viewport.width / 2, viewport.top + viewport.height / 2);
    this.setStatus("POSITION " + label.toUpperCase() + " · MOVE POINTER · CLICK TO PLACE · ESC TO CANCEL");
  }

  private cancelPendingPlacement(): void {
    const pending = this.pendingPlacement;
    if (pending) {
      this.scene.remove(pending.root);
      for (const [mesh, material] of pending.originalMaterials) {
        const current = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const item of current) item.dispose();
        mesh.material = material;
      }
      this.pendingPlacement = undefined;
    }
    if (this.pendingMarker) {
      this.scene.remove(this.pendingMarker.root);
      this.pendingMarker = undefined;
    }
  }

  private updatePendingPlacementFromScreen(clientX: number, clientY: number): void {
    const pendingAsset = this.pendingPlacement;
    const pendingMarker = this.pendingMarker;
    if (!pendingAsset && !pendingMarker) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX >= rect.left && clientX <= rect.right ? clientX - rect.left : rect.width / 2;
    const y = clientY >= rect.top && clientY <= rect.bottom ? clientY - rect.top : rect.height / 2;
    this.raycaster.setFromCamera(new THREE.Vector2((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1), this.camera);
    const root = pendingAsset?.root ?? pendingMarker!.root;
    if (pendingMarker?.type === "objective") {
      const point = new THREE.Vector3();
      if (!this.intersectGround(point)) {
        const sidePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
        if (!this.map.terrain && this.raycaster.ray.intersectPlane(sidePlane, point)) {
          root.position.set(point.x, 0, point.z);
        } else return;
      } else {
        root.position.copy(point);
      }
      return;
    }
    const supports = [...this.objects.values()].map((object) => object.root);
    const ground = this.getGroundObject();
    const intersections = this.raycaster.intersectObjects([ground, ...supports], true);
    const objectHits = intersections.filter((item) => item.object !== ground);
    const hit = this.cameraView === "top"
      ? objectHits[objectHits.length - 1] ?? intersections.find((item) => item.object === ground)
      : intersections[0];
    if (!hit) return;
    root.position.set(hit.point.x, hit.point.y, hit.point.z);
    const temporary: PlacedObject = {
      data: {
        id: "",
        kind: pendingAsset ? "asset" : "marker",
        ...(pendingAsset ? { assetId: pendingAsset.entry.id } : { markerType: pendingMarker!.type, ...(defaultMarkerConfig(pendingMarker!.type) ? { markerConfig: defaultMarkerConfig(pendingMarker!.type) } : {}) }),
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      root,
      label: pendingAsset ? (getAssetVariantGroup(pendingAsset.entry.id)?.name ?? pendingAsset.entry.name) : pendingMarker!.label,
    };
    if (this.forceGravityInput.checked) this.settlePlacedObject(temporary);
  }

  private confirmPendingPlacement(): void {
    const pendingAsset = this.pendingPlacement;
    if (pendingAsset) {
      this.cancelPendingPlacement();
      const baseLabel = getAssetVariantGroup(pendingAsset.entry.id)?.name ?? pendingAsset.entry.name;
      const label = this.getNextObjectName(/outpost/i.test(baseLabel) ? "Outpost" : baseLabel);
      const data: MapObjectData = {
        id: crypto.randomUUID(), kind: "asset", assetId: pendingAsset.entry.id, parentId: this.getActiveParentGroupId(),
        ...(label !== baseLabel ? { name: label } : {}),
        position: vectorTuple(pendingAsset.root.position), rotation: vectorTuple(pendingAsset.root.rotation),
        scale: vectorTuple(pendingAsset.root.scale),
      };
      this.addPlacedObject({ data, root: pendingAsset.root, label });
      this.setStatus("PLACED " + label.toUpperCase());
      return;
    }
    const pendingMarker = this.pendingMarker;
    if (!pendingMarker) return;
    this.scene.remove(pendingMarker.root);
    this.pendingMarker = undefined;
    const data: MapObjectData = {
      id: crypto.randomUUID(), kind: "marker", markerType: pendingMarker.type, parentId: this.getActiveParentGroupId(), name: this.getNextObjectName(pendingMarker.label),
      ...(defaultMarkerConfig(pendingMarker.type) ? { markerConfig: defaultMarkerConfig(pendingMarker.type) } : {}),
      position: vectorTuple(pendingMarker.root.position), rotation: vectorTuple(pendingMarker.root.rotation),
      scale: vectorTuple(pendingMarker.root.scale),
    };
    this.addPlacedObject({ data, root: pendingMarker.root, label: pendingMarker.label });
    this.setStatus("PLACED " + pendingMarker.label.toUpperCase());
  }

  private markerLabel(type: GameplayMarkerType): string {
    const labels: Record<GameplayMarkerType, string> = {
      "spawn-point": "Spawn Point", "ammo-crate": "Ammo Crate", "medical-crate": "Medical Crate", objective: "Objective Point",
    };
    return labels[type];
  }

  private markerColor(type: GameplayMarkerType): string {
    if (type === "spawn-point") return "#d4dca0";
    if (type === "ammo-crate") return "#e0b65f";
    if (type === "medical-crate") return "#75c58c";
    if (type === "objective") return "#d3a0ed";
    return "#d4dca0";
  }

  private getMapObjects(): MapObjectData[] {
    return [...this.objects.values()].map(({ data }) => data);
  }

  private getNextObjectName(baseLabel: string): string {
    const stem = baseLabel.trim().replace(/_\d+$/, "").replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_-]/g, "") || "Object";
    const used = new Set<number>();
    for (const object of this.objects.values()) {
      const name = object.data.name ?? object.label;
      const prefix = stem.toLowerCase() + "_";
      if (!name.toLowerCase().startsWith(prefix)) continue;
      const suffix = Number(name.slice(prefix.length));
      if (Number.isInteger(suffix) && suffix > 0) used.add(suffix);
    }
    let next = 1;
    while (used.has(next)) next++;
    return stem + "_" + next;
  }

  private hasObjectName(name: string): boolean {
    return [...this.objects.values()].some((object) => (object.data.name ?? object.label).toLowerCase() === name.toLowerCase());
  }

  private getActiveParentGroupId(): string | undefined {
    if (!this.selectedId) return undefined;
    const selected = this.objects.get(this.selectedId);
    if (!selected) return undefined;
    if (selected.data.kind === "group") return selected.data.id;
    return selected.data.parentId;
  }

  private getDescendantObjects(groupId: string): PlacedObject[] {
    const result: PlacedObject[] = [];
    const pending = [groupId];
    while (pending.length) {
      const parentId = pending.pop()!;
      for (const object of this.objects.values()) {
        if (object.data.parentId !== parentId) continue;
        result.push(object);
        if (object.data.kind === "group") pending.push(object.data.id);
      }
    }
    return result;
  }

  private getTransformTargets(): PlacedObject[] {
    const ids = new Set<string>();
    for (const id of this.selectedIds) {
      ids.add(id);
      const selected = this.objects.get(id);
      if (selected?.data.kind === "group") {
        for (const child of this.getDescendantObjects(id)) ids.add(child.data.id);
      }
    }
    return [...ids].flatMap((id) => {
      const object = this.objects.get(id);
      return object ? [object] : [];
    });
  }

  private groupSelectedObjects(): void {
    if (this.selectedIds.size < 2) return;
    const roots = [...this.selectedIds].filter((id) => {
      let parentId = this.objects.get(id)?.data.parentId;
      while (parentId) {
        if (this.selectedIds.has(parentId)) return false;
        parentId = this.objects.get(parentId)?.data.parentId;
      }
      return true;
    }).flatMap((id) => {
      const object = this.objects.get(id);
      return object ? [object] : [];
    });
    if (roots.length < 2) return;
    const before = this.getMapObjects();
    const effectiveTeams = roots.map((object) => resolveMapObjectTeam(before, object.data.id));
    const commonParentId = roots.every((object) => object.data.parentId === roots[0].data.parentId)
      ? roots[0].data.parentId : undefined;
    const sameTeam = effectiveTeams.every((team) => team === effectiveTeams[0]);
    const parentTeam = commonParentId ? resolveMapObjectTeam(before, commonParentId) : null;
    const groupOwner: MapTeamOwner | undefined = commonParentId !== undefined
      ? undefined
      : sameTeam ? effectiveTeams[0] : null;
    const effectiveGroupTeam = commonParentId !== undefined ? parentTeam : groupOwner ?? null;
    this.selectionBox.makeEmpty();
    for (const object of roots) this.selectionBox.expandByObject(object.root);
    const center = new THREE.Vector3();
    if (this.selectionBox.isEmpty()) {
      for (const object of roots) center.add(object.root.position);
      center.divideScalar(roots.length);
    } else this.selectionBox.getCenter(center);
    const name = this.getNextObjectName("Group");
    const data: MapObjectData = {
      id: crypto.randomUUID(), kind: "group", name,
      ...(commonParentId ? { parentId: commonParentId } : {}),
      ...(groupOwner !== undefined ? { teamOwner: groupOwner } : {}),
      position: vectorTuple(center), rotation: [0, 0, 0], scale: [1, 1, 1],
    };
    const group: PlacedObject = { data, root: new THREE.Group(), label: name };
    group.root.position.copy(center);
    group.root.userData.mapEditorId = data.id;
    this.objects.set(data.id, group);
    this.scene.add(group.root);
    for (const object of roots) {
      const previousTeam = resolveMapObjectTeam(before, object.data.id);
      object.data.parentId = data.id;
      object.data.teamOwner = previousTeam === effectiveGroupTeam ? undefined : previousTeam;
      if (object.data.kind === "structure-group" && object.data.structureGroup && previousTeam !== null) {
        object.data.structureGroup.team = previousTeam;
      }
    }
    this.selectObject(data.id, false, false);
    this.refreshStatus();
    this.recordHistory();
    this.setStatus("GROUPED " + roots.length + " OBJECTS IN " + name.toUpperCase());
  }

  private moveSelectionIntoGroup(groupId: string): void {
    const target = this.objects.get(groupId);
    if (!target || target.data.kind !== "group") return;
    const descendants = new Set(this.getDescendantObjects(groupId).map((object) => object.data.id));
    const before = this.getMapObjects();
    const targetTeam = resolveMapObjectTeam(before, groupId);
    const movingRoots = [...this.selectedIds].filter((id) => id !== groupId && !descendants.has(id)).filter((id) => {
      let parentId = this.objects.get(id)?.data.parentId;
      while (parentId) {
        if (this.selectedIds.has(parentId)) return false;
        parentId = this.objects.get(parentId)?.data.parentId;
      }
      return true;
    });
    let moved = 0;
    for (const id of movingRoots) {
      const object = this.objects.get(id);
      if (!object) continue;
      if (object.data.kind === "group" && this.getDescendantObjects(id).some((child) => child.data.id === groupId)) continue;
      const previousTeam = resolveMapObjectTeam(before, id);
      object.data.parentId = groupId;
      object.data.teamOwner = previousTeam === targetTeam ? undefined : previousTeam;
      if (object.data.kind === "structure-group" && object.data.structureGroup && previousTeam !== null) {
        object.data.structureGroup.team = previousTeam;
      }
      moved++;
    }
    if (!moved) { this.setStatus("NO OBJECTS COULD BE MOVED INTO THIS GROUP"); return; }
    this.selectObject(groupId, false, false);
    this.refreshStatus();
    this.recordHistory();
    this.setStatus("MOVED " + moved + " OBJECTS INTO " + target.label.toUpperCase());
  }

  private addPlacedObject(object: PlacedObject, recordHistory = true): void {
    this.objects.set(object.data.id, object);
    object.root.userData.mapEditorId = object.data.id;
    this.scene.add(object.root);
    this.selectObject(object.data.id, false, false);
    this.refreshHierarchy();
    this.refreshStatus();
    if (recordHistory) { this.recordHistory(); this.updateTerrainDecoration(); }
  }

  private selectObject(id?: string, additive = false, updateHistorySelection = true): void {
    const next = nextSelection([...this.selectedIds], id, additive);
    this.selectedIds.clear(); for (const selectedId of next) if (this.objects.has(selectedId)) this.selectedIds.add(selectedId);
    this.updateSelectionState(updateHistorySelection);
  }
  private updateSelectionState(updateHistorySelection = true): void {
    const selectedList = [...this.selectedIds];
    this.selectedId = selectedList[selectedList.length - 1];
    if (updateHistorySelection && this.historyCurrent) this.historyCurrent.selectedIds = [...this.selectedIds];
    this.updateTransformPivot(); this.updateSelectionHelper(); this.renderInspector(); this.refreshHierarchy();
    const has = this.selectedIds.size > 0;
    this.root.querySelector<HTMLElement>(".map-editor-library")?.classList.toggle("has-selection", has);
    this.syncSplitViewControls();
    if (!has && this.libraryPanel.classList.contains("is-split-view")) {
      this.ensurePreviewRenderer();
      if (this.previewEntry) void this.selectPreviewAsset(this.previewEntry);
    }
    this.root.querySelector<HTMLButtonElement>('[data-action="duplicate"]')!.disabled = !has;
    this.root.querySelector<HTMLButtonElement>('[data-action="delete"]')!.disabled = !has;
    const mirrorable = [...this.selectedIds].some((id) => this.objects.get(id)?.data.kind === "asset");
    this.root.querySelector<HTMLButtonElement>('[data-action="mirror-x"]')!.disabled = !mirrorable;
    this.root.querySelector<HTMLButtonElement>('[data-action="mirror-z"]')!.disabled = !mirrorable;
  }
  private updateTransformPivot(): void {
    const selected = [...this.selectedIds].flatMap((id) => { const object = this.objects.get(id); return object ? [object] : []; });
    if (!selected.length) { this.transformControls.detach(); return; }
    if (selected.length === 1 && selected[0].data.kind !== "group") this.transformPivot.position.copy(selected[0].root.position);
    else { this.selectionBox.makeEmpty(); for (const object of this.getTransformTargets()) this.selectionBox.expandByObject(object.root); if (this.selectionBox.isEmpty()) this.transformPivot.position.copy(selected[0].root.position); else this.selectionBox.getCenter(this.transformPivot.position); }
    this.transformPivot.rotation.set(0, 0, 0); this.transformPivot.scale.set(1, 1, 1);
    this.transformPivot.updateMatrixWorld(true); this.transformControls.attach(this.transformPivot);
    this.updateTransformAxisVisibility();
  }
  private updateSelectionHelper(): void {
    if (!this.selectedIds.size) {
      if (this.selectionHelper) { this.scene.remove(this.selectionHelper); this.selectionHelper.geometry.dispose(); (this.selectionHelper.material as THREE.Material).dispose(); this.selectionHelper = undefined; }
      return;
    }
    this.selectionBox.makeEmpty(); for (const object of this.getTransformTargets()) this.selectionBox.expandByObject(object.root);
    if (!this.selectionHelper) { this.selectionHelper = new THREE.Box3Helper(this.selectionBox, "#d5ed9c"); this.scene.add(this.selectionHelper); }
    else this.selectionHelper.box.copy(this.selectionBox);
    this.selectionHelper.updateMatrixWorld(true);
  }
  private applyGroupTransform(): void {
    if (!this.transformStart) return;
    this.transformPivot.updateMatrixWorld(true);
    const delta = this.transformPivot.matrixWorld.clone().multiply(this.transformStart.pivot.clone().invert());
    for (const [id, original] of this.transformStart.objects) {
      const object = this.objects.get(id); if (!object) continue;
      delta.clone().multiply(original).decompose(object.root.position, object.root.quaternion, object.root.scale);
      object.root.updateMatrixWorld(true); this.syncData(object, false);
    }
    if (this.forceGravityInput.checked) this.keepSelectionAboveGround();
    this.refreshStatus(); this.updateSelectionHelper();
  }

  private getDisplayLabel(object: PlacedObject, mapObjects = this.getMapObjects()): string {
    if (object.data.kind === "structure-group") {
      const team = resolveMapObjectTeam(mapObjects, object.data.id);
      return object.data.name ?? (team === null ? "Unassigned HQ" : "Team " + team + " HQ");
    }
    return object.data.name ?? object.label;
  }

  private renderInspector(): void {
    const selected = this.selectedIds.size === 1 && this.selectedId ? this.objects.get(this.selectedId) : undefined;
    this.inspector.replaceChildren();
    if (this.selectedIds.size > 1) {
      const heading = document.createElement("strong");
      heading.className = "map-editor-selection-count";
      heading.textContent = this.selectedIds.size + " OBJECTS SELECTED";
      const note = document.createElement("p");
      note.textContent = "Move or rotate the selection with the gizmo. Grouping keeps the selected objects connected in the hierarchy.";
      const action = document.createElement("button");
      action.type = "button";
      const selectedGroups = [...this.selectedIds].filter((id) => this.objects.get(id)?.data.kind === "group");
      if (selectedGroups.length === 1) {
        action.textContent = "MOVE SELECTED INTO THIS GROUP";
        action.addEventListener("click", () => this.moveSelectionIntoGroup(selectedGroups[0]), { signal: this.abort.signal });
      } else {
        action.textContent = "CREATE GROUP FROM SELECTION";
        action.addEventListener("click", () => this.groupSelectedObjects(), { signal: this.abort.signal });
      }
      this.inspector.append(heading, note, action);
      return;
    }
    if (!selected) { this.inspector.textContent = "Select an object to edit its transform."; return; }
    const heading = document.createElement("strong");
    heading.className = "map-editor-selected-name";
    heading.textContent = this.getDisplayLabel(selected);
    this.inspector.append(heading);
    if (selected.data.kind === "asset" && selected.data.assetId) {
      const assetEntry = ASSET_CATALOG.find((entry) => entry.id === selected.data.assetId);
      const assetName = document.createElement("p");
      assetName.className = "map-editor-asset-source-name";
      assetName.textContent = "ASSET: " + (assetEntry?.name ?? selected.data.assetId);
      this.inspector.append(assetName);
      this.renderObjectNameConfig(selected);
      if (selected.data.assetId === FIELD_LADDER_ASSET_ID) {
        const warning = document.createElement("p");
        warning.dataset.ladderWarning = "";
        warning.setAttribute("role", "status");
        this.inspector.append(warning);
        this.refreshLadderWarning();
      }
    }
    const yawOnly = requiresYawOnlyRotation(this.getMapObjects(), selected.data.id);
    if (yawOnly) {
      const note = document.createElement("p");
      note.className = "map-editor-asset-source-name";
      note.textContent = "UPRIGHT · ROTATION AROUND Y AXIS ONLY";
      this.inspector.append(note);
    }
    const fields: Array<{ label: string; key: "position" | "rotation" | "scale"; axis: "x" | "y" | "z" }> = [];
    for (const key of ["position", "rotation", "scale"] as const) {
      for (const axis of ["x", "y", "z"] as const) {
        if (key === "rotation" && yawOnly && axis !== "y") continue;
        fields.push({ label: key + " " + axis.toUpperCase(), key, axis });
      }
    }
    for (const field of fields) {
      const row = document.createElement("label");
      row.className = "map-editor-number-field";
      row.textContent = field.label;
      const input = document.createElement("input");
      input.type = "number";
      input.step = field.key === "rotation" ? "0.05" : "0.1";
      input.value = String(selected.root[field.key][field.axis]);
      input.addEventListener("change", () => {
        const value = Number(input.value);
        if (!Number.isFinite(value)) return;
        if (selected.data.kind === "group") {
          selected.root.updateMatrixWorld(true);
          const before = selected.root.matrixWorld.clone();
          selected.root[field.key][field.axis] = value;
          selected.root.updateMatrixWorld(true);
          const delta = selected.root.matrixWorld.clone().multiply(before.invert());
          for (const child of this.getDescendantObjects(selected.data.id)) {
            child.root.updateMatrixWorld(true);
            delta.clone().multiply(child.root.matrixWorld).decompose(child.root.position, child.root.quaternion, child.root.scale);
            this.syncData(child, false);
          }
        } else {
          selected.root[field.key][field.axis] = value;
        }

        if (this.forceGravityInput.checked) this.keepSelectionAboveGround();
        this.syncData(selected);
        this.updateTransformPivot();
        this.updateSelectionHelper();
        this.recordHistory();
      }, { signal: this.abort.signal });
      row.append(input);
      this.inspector.append(row);
    }
    if (!(selected.data.kind === "marker" && selected.data.markerType === "spawn-point")) this.renderTeamOwnershipConfig(selected);
    if (selected.data.kind === "group") this.renderGroupConfig(selected);
    if (selected.data.kind === "asset" && selected.data.assetId) this.renderAssetVariantConfig(selected);
    if (selected.data.kind === "marker" && selected.data.markerType) this.renderMarkerConfig(selected);
    if (selected.data.kind === "structure-group" && selected.data.structureGroup) this.renderStructureGroupConfig(selected);
  }

  private renderObjectNameConfig(selected: PlacedObject): void {
    const row = document.createElement("label");
    row.className = "map-editor-number-field";
    row.textContent = "OBJECT NAME";
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 48;
    input.value = selected.data.name ?? selected.label;
    input.addEventListener("change", () => {
      const name = input.value.trim();
      if (!name) {
        input.value = selected.data.name ?? selected.label;
        return;
      }
      selected.data.name = name;
      selected.label = name;
      const heading = this.inspector.querySelector<HTMLElement>(".map-editor-selected-name");
      if (heading) heading.textContent = name;
      this.refreshHierarchy();
      this.recordHistory();
    }, { signal: this.abort.signal });
    row.append(input);
    this.inspector.append(row);
  }

  private renderTeamOwnershipConfig(selected: PlacedObject): void {
    const row = document.createElement("label");
    row.className = "map-editor-number-field";
    row.textContent = "TEAM OWNERSHIP";
    const select = document.createElement("select");
    select.append(new Option("Inherit from parent", "inherit"), new Option("Team 1", "1"), new Option("Team 2", "2"), new Option("Unassigned", "none"));
    select.value = selected.data.teamOwner === undefined ? "inherit" :
      selected.data.teamOwner === null ? "none" : String(selected.data.teamOwner);
    select.addEventListener("change", () => {
      selected.data.teamOwner = select.value === "inherit" ? undefined :
        select.value === "none" ? null : Number(select.value) as 1 | 2;
      const effectiveTeam = resolveMapObjectTeam(this.getMapObjects(), selected.data.id);
      if (selected.data.kind === "structure-group" && selected.data.structureGroup && effectiveTeam !== null) {
        selected.data.structureGroup.team = effectiveTeam;
        selected.label = "Team " + effectiveTeam + " HQ";
      }
      this.refreshHierarchy(); this.refreshStatus(); this.recordHistory();
    }, { signal: this.abort.signal });
    row.append(select);
    this.inspector.append(row);
  }

  private renderGroupConfig(selected: PlacedObject): void {
    const nameRow = document.createElement("label");
    nameRow.className = "map-editor-number-field";
    nameRow.textContent = "GROUP NAME";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.maxLength = 48;
    nameInput.value = selected.data.name ?? selected.label;
    nameInput.addEventListener("change", () => {
      const name = nameInput.value.trim();
      if (!name) { nameInput.value = selected.data.name ?? selected.label; return; }
      selected.data.name = name;
      selected.label = name;
      this.refreshHierarchy(); this.recordHistory();
    }, { signal: this.abort.signal });
    nameRow.append(nameInput);
    this.inspector.append(nameRow);
    const note = document.createElement("p");
    note.textContent = "Moving this group moves every nested group and object with it. Child objects can still be selected and edited independently.";
    this.inspector.append(note);
  }

  private renderStructureGroupConfig(selected: PlacedObject): void {
    const group = selected.data.structureGroup!;
    const heading = document.createElement("strong");
    heading.className = "map-editor-selected-name";
    heading.textContent = "HQ STRUCTURE";
    this.inspector.append(heading);
    const attachmentHeading = document.createElement("strong");
    attachmentHeading.className = "map-editor-selected-name";
    attachmentHeading.textContent = "ATTACHED SUPPLY LOCKERS · " + group.attachments.length;
    this.inspector.append(attachmentHeading);
    const addAttachment = async (kind: StructureAttachment["kind"]) => {
      const attachment: StructureAttachment = {
        id: crypto.randomUUID(), kind,
        position: [-2.35 + group.attachments.length * 1.1, 0, -3.27],
        rotation: [0, 0, 0], scale: [1, 1, 1],
      };
      group.attachments.push(attachment);
      try {
        await this.addStructureAttachmentVisual(selected, attachment);
      } catch (error) {
        group.attachments = group.attachments.filter((item) => item.id !== attachment.id);
        this.setStatus("SUPPLY LOCKER ASSET LOAD FAILED: " + String(error));
        this.renderInspector();
        return;
      }
      if (this.objects.get(selected.data.id) !== selected) return;
      this.recordHistory();
      this.renderInspector();
    };
    const addAmmo = document.createElement("button");
    addAmmo.type = "button"; addAmmo.textContent = "＋ ADD AMMO LOCKER";
    addAmmo.addEventListener("click", () => { void addAttachment("ammo"); }, { signal: this.abort.signal });
    const addMedical = document.createElement("button");
    addMedical.type = "button"; addMedical.textContent = "＋ ADD MEDICAL LOCKER";
    addMedical.addEventListener("click", () => { void addAttachment("medical"); }, { signal: this.abort.signal });
    this.inspector.append(addAmmo, addMedical);

    for (const attachment of group.attachments) {
      const row = document.createElement("div");
      row.className = "map-editor-attachment-row";
      const label = document.createElement("strong");
      label.textContent = attachment.kind.toUpperCase() + " LOCKER";
      const x = document.createElement("input"); x.type = "number"; x.step = "0.1"; x.value = String(attachment.position[0]); x.setAttribute("aria-label", "Locker local X");
      const z = document.createElement("input"); z.type = "number"; z.step = "0.1"; z.value = String(attachment.position[2]); z.setAttribute("aria-label", "Locker local Z");
      const update = () => {
        const nextX = Number(x.value), nextZ = Number(z.value);
        if (!Number.isFinite(nextX) || !Number.isFinite(nextZ)) return;
        attachment.position[0] = nextX; attachment.position[2] = nextZ;
        const visual = selected.root.getObjectByName("hq-attachment-" + attachment.id);
        visual?.position.set(...attachment.position);
        this.recordHistory();
      };
      x.addEventListener("change", update, { signal: this.abort.signal });
      z.addEventListener("change", update, { signal: this.abort.signal });
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "×";
      remove.title = "Remove attached locker";
      remove.addEventListener("click", () => {
        group.attachments = group.attachments.filter((item) => item.id !== attachment.id);
        const visual = selected.root.getObjectByName("hq-attachment-" + attachment.id);
        if (visual) selected.root.remove(visual);
        this.recordHistory(); this.renderInspector();
      }, { signal: this.abort.signal });
      row.append(label, x, z, remove); this.inspector.append(row);
    }
    const note = document.createElement("p");
    note.textContent = "Attached lockers share this HQ's team ownership and structural lifecycle. They are optional; standalone supply markers remain independent.";
    this.inspector.append(note);
  }

  private async addStructureAttachmentVisual(selected: PlacedObject, attachment: StructureAttachment): Promise<void> {
    const entry = ASSET_CATALOG.find((asset) => asset.id === "supply-locker");
    if (!entry?.url) throw new Error("The authored supply-locker asset is unavailable.");
    let source = this.loadedAssets.get(entry.id);
    if (!source) {
      source = (await this.loader.loadAsync(entry.url)).scene;
      this.loadedAssets.set(entry.id, source);
    }
    if (this.disposed) return;
    const root = source.clone(true);
    root.name = "hq-attachment-" + attachment.id;
    root.position.set(...attachment.position);
    root.rotation.set(...attachment.rotation);
    root.scale.set(...attachment.scale);
    selected.root.add(root);
  }

  private renderAssetVariantConfig(selected: PlacedObject): void {
    const group = getAssetVariantGroup(selected.data.assetId!);
    if (!group) return;
    const heading = document.createElement("strong");
    heading.className = "map-editor-selected-name";
    heading.textContent = "ASSET OPTIONS";
    this.inspector.append(heading);
    const row = document.createElement("label");
    row.className = "map-editor-number-field";
    row.textContent = "ASSET VARIANT";
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Asset variant");
    for (const variant of group.variants) select.append(new Option(variant.label, variant.id));
    select.value = selected.data.assetId!;
    select.addEventListener("change", () => { void this.changeAssetVariant(selected, select.value); }, { signal: this.abort.signal });
    row.append(select);
    this.inspector.append(row);
  }

  private async changeAssetVariant(selected: PlacedObject, variantId: string): Promise<void> {
    const entry = ASSET_CATALOG.find((asset) => asset.id === variantId);
    if (!entry?.url || this.objects.get(selected.data.id) !== selected) return;
    const previousId = selected.data.assetId;
    try {
      let source = this.loadedAssets.get(entry.id);
      if (!source) {
        source = (await this.loader.loadAsync(entry.url)).scene;
        this.loadedAssets.set(entry.id, source);
      }
      if (this.disposed || this.objects.get(selected.data.id) !== selected) return;
      selected.root.clear();
      selected.root.add(cloneEditorAsset(entry.id, source));
      selected.data.assetId = entry.id;
      selected.label = getAssetVariantGroup(entry.id)?.name ?? entry.name;
      selected.root.updateMatrixWorld(true);
      this.syncData(selected, false);
      this.refreshHierarchy();
      this.updateSelectionHelper();
      if (this.selectedIds.size === 1 && this.selectedIds.has(selected.data.id)) this.renderInspector();
      this.recordHistory();
      this.setStatus("CHANGED " + selected.label.toUpperCase() + " TO " + (getAssetVariantGroup(entry.id)?.variants.find((variant) => variant.id === entry.id)?.label ?? entry.name).toUpperCase());
    } catch (error) {
      selected.data.assetId = previousId;
      if (this.selectedIds.size === 1 && this.selectedIds.has(selected.data.id)) this.renderInspector();
      this.setStatus("ASSET VARIANT FAILED: " + String(error));
    }
  }

  private renderMarkerConfig(selected: PlacedObject): void {
    const type = selected.data.markerType!;
    const config = selected.data.markerConfig ?? defaultMarkerConfig(type);
    if (!config) return;
    const section = document.createElement("section");
    section.className = "map-editor-collapsible map-editor-marker-settings";
    section.dataset.collapsible = "marker-settings";
    const heading = document.createElement("div");
    heading.className = "map-editor-panel-heading";
    const title = document.createElement("strong");
    title.textContent = "GAMEPLAY SETTINGS";
    const actions = document.createElement("div");
    actions.className = "map-editor-heading-actions";
    const minimize = document.createElement("button");
    minimize.type = "button";
    minimize.textContent = "−";
    minimize.setAttribute("data-collapse-toggle", "");
    minimize.setAttribute("aria-expanded", "true");
    minimize.setAttribute("aria-label", "Minimize Gameplay Settings");
    minimize.title = "Minimize";
    actions.append(minimize);
    heading.append(title, actions);
    const body = document.createElement("div");
    body.className = "map-editor-collapsible-body";
    minimize.addEventListener("click", () => {
      body.hidden = !body.hidden;
      section.classList.toggle("is-collapsed", body.hidden);
      minimize.textContent = body.hidden ? "+" : "−";
      minimize.setAttribute("aria-expanded", String(!body.hidden));
      minimize.setAttribute("aria-label", (body.hidden ? "Expand " : "Minimize ") + "Gameplay Settings");
      minimize.title = body.hidden ? "Expand" : "Minimize";
    }, { signal: this.abort.signal });
    section.append(heading, body);
    this.inspector.append(section);
    const update = (next: MapMarkerConfig) => {
      selected.data.markerConfig = next;
      if (next.kind === "objective") {
        const ring = selected.root.children[0];
        if (ring instanceof THREE.Mesh) {
          ring.geometry.dispose();
          ring.geometry = new THREE.TorusGeometry(next.radius, 0.09, 8, 48);
        }
        const volume = selected.root.getObjectByName("objective-capture-volume");
        const wall = volume?.getObjectByName("capture-volume-wall");
        if (wall instanceof THREE.Mesh) {
          wall.geometry.dispose();
          wall.geometry = new THREE.CylinderGeometry(next.radius, next.radius, next.occupancyHeight, 48, 1, true);
          wall.position.y = next.occupancyHeight / 2;
        }
        const ceiling = volume?.getObjectByName("capture-volume-ceiling");
        if (ceiling instanceof THREE.Mesh) {
          ceiling.geometry.dispose();
          ceiling.geometry = new THREE.TorusGeometry(next.radius, 0.045, 6, 48);
          ceiling.position.y = next.occupancyHeight;
        }
      }
      this.syncData(selected);
      this.recordHistory();
      this.renderInspector();
    };
    const addSelect = (label: string, value: string, options: Array<[string, string]>, onChange: (value: string) => void) => {
      const row = document.createElement("label");
      row.className = "map-editor-number-field";
      row.textContent = label;
      const select = document.createElement("select");
      for (const [optionValue, optionLabel] of options) {
        const option = document.createElement("option"); option.value = optionValue; option.textContent = optionLabel; select.append(option);
      }
      select.value = value;
      select.addEventListener("change", () => onChange(select.value), { signal: this.abort.signal });
      row.append(select); body.append(row);
    };
    const addNumber = (label: string, value: number, min: number, max: number, step: number, onChange: (value: number) => void) => {
      const row = document.createElement("label");
      row.className = "map-editor-number-field"; row.textContent = label;
      const input = document.createElement("input"); input.type = "number"; input.min = String(min); input.max = String(max); input.step = String(step); input.value = String(value);
      input.addEventListener("change", () => {
        const next = Number(input.value);
        if (Number.isFinite(next) && next >= min && next <= max) onChange(next);
        else input.value = String(value);
      }, { signal: this.abort.signal });
      row.append(input); body.append(row);
    };
    if (config.kind === "spawn-point") {
      addSelect("SPAWN ASSIGNMENT", config.assignment, [["inherit", "Inherit from parent"], ["team-1", "Team 1"], ["team-2", "Team 2"], ["bot", "Bot-only"]], (value) => {
        const assignment = value as "inherit" | "team-1" | "team-2" | "bot";
        if (assignment === "bot") update({ kind: "spawn-point", assignment, botTeam: config.assignment === "bot" ? config.botTeam : 1, classId: config.assignment === "bot" ? config.classId : "assault" });
        else update({ kind: "spawn-point", assignment });
      });
      const note = document.createElement("p");
      note.textContent = config.assignment === "inherit" ? "Inherits Team Ownership from its parent group. Team spawn points can be used by both players and bots on that team." : config.assignment === "bot" ? "Reserved for bots only. Team spawn points can also be used by bots." : "Available to players and bots assigned to this team.";
      body.append(note);
      if (config.assignment === "bot") {
        addSelect("BOT TEAM", String(config.botTeam), [["1", "Team 1"], ["2", "Team 2"]], (value) => update({ ...config, botTeam: Number(value) as 1 | 2 }));
        addSelect("BOT CLASS", config.classId, SOLDIER_CLASSES.map((item): [string, string] => [item.id, item.name]), (value) => update({ ...config, classId: value as typeof config.classId }));
      }
    } else if (config.kind === "ammo-crate" || config.kind === "medical-crate") {
      addSelect("SUPPLY VARIANT", config.variant, [["standard", "Standard"], ["upgraded", "Upgraded"]], (value) => update({ ...config, variant: value as "standard" | "upgraded" }));
    } else if (config.kind === "objective") {
      addNumber("CAPTURE RADIUS · M", config.radius, 0.5, 50, 0.5, (value) => update({ ...config, radius: value }));
      addNumber("OCCUPANCY HEIGHT · M", config.occupancyHeight, 0.5, 10, 0.25, (value) => update({ ...config, occupancyHeight: value }));
      const note = document.createElement("p"); note.textContent = "Capture duration and scoring remain governed by the selected mode rules."; body.append(note);
    }
  }

  private syncData(object: PlacedObject, refreshStatus = true): void {
    if (requiresYawOnlyRotation(this.getMapObjects(), object.data.id)) {
      object.root.rotation.x = 0;
      object.root.rotation.z = 0;
    }
    object.data.position = vectorTuple(object.root.position);
    object.data.rotation = vectorTuple(object.root.rotation);
    object.data.scale = vectorTuple(object.root.scale);
    if (refreshStatus) this.refreshStatus();
  }

  private refreshHierarchy(): void {
    this.hierarchy.replaceChildren();
    const mapObjects = this.getMapObjects();
    const children = new Map<string, PlacedObject[]>();
    const roots: PlacedObject[] = [];
    for (const object of this.objects.values()) {
      const parentId = object.data.parentId;
      if (!parentId) roots.push(object);
      else {
        const list = children.get(parentId) ?? [];
        list.push(object);
        children.set(parentId, list);
      }
    }
    const renderNode = (object: PlacedObject, depth: number): void => {
      const nested = children.get(object.data.id) ?? [];
      const row = document.createElement("div");
      row.className = "map-editor-hierarchy-node" + (object.data.kind === "group" ? " is-group" : "");
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "map-editor-hierarchy-toggle";
      toggle.textContent = nested.length ? (this.collapsedGroupIds.has(object.data.id) ? "＋" : "−") : "·";
      toggle.disabled = nested.length === 0;
      toggle.setAttribute("aria-label", (this.collapsedGroupIds.has(object.data.id) ? "Expand " : "Collapse ") + object.label);
      toggle.addEventListener("click", () => {
        if (this.collapsedGroupIds.has(object.data.id)) this.collapsedGroupIds.delete(object.data.id);
        else this.collapsedGroupIds.add(object.data.id);
        this.refreshHierarchy();
      }, { signal: this.abort.signal });
      const button = document.createElement("button");
      button.type = "button";
      button.className = "map-editor-hierarchy-item";
      button.classList.toggle("is-selected", this.selectedIds.has(object.data.id));
      button.textContent = this.getDisplayLabel(object, mapObjects);
      button.style.paddingLeft = (6 + depth * 12) + "px";
      const team = resolveMapObjectTeam(mapObjects, object.data.id);
      if (team !== null) button.dataset.team = String(team);
      button.addEventListener("click", (event) => {
        if ((event as MouseEvent).shiftKey) this.selectObject(object.data.id, true);
        else if (!this.selectedIds.has(object.data.id)) this.selectObject(object.data.id);
      }, { signal: this.abort.signal });
      row.append(toggle, button);
      this.hierarchy.append(row);
      if (object.data.kind === "group" && !this.collapsedGroupIds.has(object.data.id)) {
        for (const child of nested) renderNode(child, depth + 1);
      }
    };
    for (const object of roots) renderNode(object, 0);
    this.root.querySelector("[data-object-count]")!.textContent = this.objects.size + " OBJECTS";
  }

  private refreshStatus(): void {
    this.updatePlayableBounds();
    this.status.textContent = (this.map.name || "UNTITLED MAP").toUpperCase() + " · " + this.objects.size + " OBJECTS";
    this.root.querySelector("[data-object-count]")!.textContent = this.objects.size + " OBJECTS";
    this.scheduleModeCompatibility();
    this.refreshLadderWarning();
  }

  private refreshLadderWarning(): void {
    const warning = this.inspector.querySelector<HTMLElement>("[data-ladder-warning]");
    const ladder = this.selectedId ? this.objects.get(this.selectedId)?.data : undefined;
    if (!warning || !ladder || ladder.assetId !== FIELD_LADDER_ASSET_ID) return;
    const message = fieldLadderPlacementWarning(ladder, this.getMapObjects(), this.map.bounds);
    warning.textContent = message;
    warning.hidden = !message;
  }

  private updatePlayableBounds(forcePanel = false): void {
    const bounds = this.map.bounds;
    if (bounds.mode === "auto") {
      const world = new THREE.Box3();
      for (const object of this.objects.values()) {
        if (object.data.kind === "group") continue;
        object.root.updateMatrixWorld(true);
        world.expandByObject(object.root);
      }
      if (world.isEmpty()) {
        bounds.minX = -25; bounds.maxX = 25; bounds.minZ = -25; bounds.maxZ = 25;
      } else {
        const padding = bounds.padding;
        const minWidth = 40;
        const width = Math.max(world.max.x - world.min.x, minWidth);
        const depth = Math.max(world.max.z - world.min.z, minWidth);
        const centerX = (world.min.x + world.max.x) * 0.5;
        const centerZ = (world.min.z + world.max.z) * 0.5;
        bounds.minX = centerX - width * 0.5 - padding;
        bounds.maxX = centerX + width * 0.5 + padding;
        bounds.minZ = centerZ - depth * 0.5 - padding;
        bounds.maxZ = centerZ + depth * 0.5 + padding;
      }
    }
    const points = [
      new THREE.Vector3(bounds.minX, 0, bounds.minZ),
      new THREE.Vector3(bounds.maxX, 0, bounds.minZ),
      new THREE.Vector3(bounds.maxX, 0, bounds.maxZ),
      new THREE.Vector3(bounds.minX, 0, bounds.maxZ),
    ];
    this.boundsOutline?.geometry.dispose();
    this.boundsOutline!.geometry = new THREE.BufferGeometry().setFromPoints(points);
    const mode = this.root.querySelector<HTMLElement>("[data-bounds-mode]");
    if (mode) mode.textContent = bounds.mode.toUpperCase();
    const atmosphere = this.root.querySelector<HTMLSelectElement>("[data-atmosphere]");
    if (atmosphere) atmosphere.value = this.map.atmosphere ?? "daylight";
    if (forcePanel || !this.root.querySelector("[data-bound]:focus")) {
      for (const key of ["minX", "maxX", "minZ", "maxZ", "padding"] as const) {
        const input = this.root.querySelector<HTMLInputElement>(`[data-bound="${key}"]`);
        if (input) input.value = String(Math.round(bounds[key] * 100) / 100);
      }
    }
  }

  private applyAutoBounds(): void {
    const padding = Number(this.root.querySelector<HTMLInputElement>('[data-bound="padding"]')?.value);
    if (!Number.isFinite(padding) || padding < 0 || padding > 500) {
      this.setStatus("INVALID PADDING · ENTER A VALUE FROM 0 TO 500");
      this.updatePlayableBounds(true);
      return;
    }
    this.map.bounds.padding = padding;
    this.map.bounds.mode = "auto";
    this.updatePlayableBounds(true);
    this.scheduleModeCompatibility();
    this.recordHistory();
    this.setStatus("PLAYABLE BOUNDS AUTO-FIT");
  }

  private applyManualBounds(): void {
    const read = (key: "minX" | "maxX" | "minZ" | "maxZ" | "padding") =>
      Number(this.root.querySelector<HTMLInputElement>(`[data-bound="${key}"]`)?.value);
    const minX = read("minX"), maxX = read("maxX"), minZ = read("minZ"), maxZ = read("maxZ"), padding = read("padding");
    if (![minX, maxX, minZ, maxZ, padding].every(Number.isFinite) ||
        minX >= maxX || minZ >= maxZ || padding < 0 || padding > 500 ||
        maxX - minX > 10000 || maxZ - minZ > 10000) {
      this.setStatus("INVALID PLAYABLE BOUNDS · CHECK MIN/MAX AND PADDING");
      this.updatePlayableBounds(true);
      return;
    }
    this.map.bounds = { mode: "manual", minX, maxX, minZ, maxZ, padding };
    this.updatePlayableBounds(true);
    this.scheduleModeCompatibility();
    this.recordHistory();
    this.setStatus("PLAYABLE BOUNDS UPDATED");
  }

  private scheduleModeCompatibility(): void {
    clearTimeout(this.compatibilityTimer);
    this.compatibility.setAttribute("aria-busy", "true");
    this.compatibilityTimer = setTimeout(() => {
      this.renderModeCompatibility();
      this.compatibility.setAttribute("aria-busy", "false");
    }, 200);
  }

  private renderModeCompatibility(): void {
    this.compatibility.replaceChildren();
    for (const mode of evaluateMapPlayability(this.getMapExport())) {
      const item = document.createElement("div");
      item.className = "map-editor-mode-status";
      const heading = document.createElement("strong");
      heading.textContent = mode.label;
      const state = document.createElement("span");
      state.className = mode.compatible ? "is-compatible" : "is-incomplete";
      state.textContent = mode.compatible ? "READY TO PLAYTEST" : "NOT READY";
      item.append(heading);
      if (mode.compatible) {
        const play = document.createElement("button");
        play.type = "button";
        play.className = "is-primary";
        play.dataset.playtest = mode.id;
        play.textContent = "PLAYTEST";
        play.setAttribute("aria-label", "Playtest " + mode.label);
        play.onclick = () => this.playtest(mode.id);
        item.append(play);
      } else item.append(state);
      if (mode.missingRequirements.length) {
        const details = document.createElement("small");
        details.textContent = mode.missingRequirements.join(" ");
        item.append(details);
      }
      this.compatibility.append(item);
    }
  }

  private playtest(mode: RuntimeMapMode): void {
    if (this.endPlaytest || this.disposed) return;
    try {
      const draft = this.getMapExport();
      // Match the Save action's settled positions without moving any editor meshes.
      for (const object of draft.objects) {
        const placed = this.objects.get(object.id);
        const fall = placed && this.fallingObjects.get(placed);
        if (fall) object.position[1] = fall.targetY;
      }
      const runtime = playtestSnapshot(draft, mode);
      this.keys.clear();
      this.lookActive = this.panActive = false;
      this.endPlaytest = openEditorPlaytest(runtime, error => {
        this.endPlaytest = undefined;
        if (this.disposed) return;
        this.resize();
        this.canvas.focus();
        this.setStatus(error ? "PLAYTEST FAILED · " + error : "RETURNED TO EDITOR · DRAFT PRESERVED");
        this.frame = requestAnimationFrame(this.animate);
      });
      cancelAnimationFrame(this.frame);
    } catch (error) {
      this.setStatus("PLAYTEST FAILED · " + String(error));
    }
  }

  private setStatus(message: string): void { this.status.textContent = message; }

  private deleteSelected(): void {
    if (!this.selectedIds.size) return;
    const ids = new Set<string>();
    for (const id of this.selectedIds) {
      ids.add(id);
      const object = this.objects.get(id);
      if (object?.data.kind === "group") for (const child of this.getDescendantObjects(id)) ids.add(child.data.id);
    }
    for (const id of ids) {
      const object = this.objects.get(id);
      if (!object) continue;
      this.scene.remove(object.root);
      this.fallingObjects.delete(object);
      this.objects.delete(id);
    }
    this.selectObject(undefined, false, false); this.refreshStatus(); this.recordHistory(); this.updateTerrainDecoration();
  }
  private duplicateSelected(): void {
    if (!this.selectedIds.size) return;
    const selectedRoots = [...this.selectedIds].filter((id) => {
      let parentId = this.objects.get(id)?.data.parentId;
      while (parentId) {
        if (this.selectedIds.has(parentId)) return false;
        parentId = this.objects.get(parentId)?.data.parentId;
      }
      return true;
    });
    const duplicates: PlacedObject[] = [];
    const selectedDuplicateIds: string[] = [];
    for (const selectedRootId of selectedRoots) {
      const rootObject = this.objects.get(selectedRootId);
      if (!rootObject) continue;
      const family = [rootObject, ...(rootObject.data.kind === "group" ? this.getDescendantObjects(selectedRootId) : [])];
      const idMap = new Map(family.map((object) => [object.data.id, crypto.randomUUID()]));
      for (const source of family) {
        const root = source.data.kind === "group" ? new THREE.Group() : source.root.clone(true);
        root.position.copy(source.root.position);
        root.rotation.copy(source.root.rotation);
        root.scale.copy(source.root.scale);
        root.position.x += 1.5;
        const data: MapObjectData = structuredClone(source.data);
        data.id = idMap.get(source.data.id)!;
        if (data.parentId && idMap.has(data.parentId)) data.parentId = idMap.get(data.parentId);
        data.position = vectorTuple(root.position);
        data.name = this.getNextObjectName(source.data.name ?? source.label);
        if (data.kind === "structure-group" && data.structureGroup) {
          const previousAttachmentIds = data.structureGroup.attachments.map((item) => item.id);
          for (const attachment of data.structureGroup.attachments) attachment.id = crypto.randomUUID();
          previousAttachmentIds.forEach((oldId, index) => {
            const visual = root.getObjectByName("hq-attachment-" + oldId);
            if (visual) visual.name = "hq-attachment-" + data.structureGroup!.attachments[index].id;
          });
        }
        const label = data.name ?? source.label + " Copy";
        const duplicate = { data, root, label };
        this.objects.set(data.id, duplicate);
        root.userData.mapEditorId = data.id;
        this.scene.add(root);
        duplicates.push(duplicate);
        if (source === rootObject) selectedDuplicateIds.push(data.id);
        if (source === rootObject && this.selectedIds.size === 1 && data.kind !== "group") this.startDrop(duplicate);
      }
    }
    this.selectedIds.clear();
    for (const id of selectedDuplicateIds) this.selectedIds.add(id);
    this.updateSelectionState(false); this.refreshStatus(); this.recordHistory(); this.updateTerrainDecoration();
  }

  private waterField(name: string): HTMLInputElement | HTMLSelectElement {
    return this.root.querySelector<HTMLInputElement | HTMLSelectElement>('[data-w="' + name + '"]')!;
  }

  private showWaterVertex(body: MapWaterBody): void {
    const point = body.polygon[Number(this.waterField("vertex").value)] ?? body.polygon[0];
    this.waterField("x").value = String(point[0]);
    this.waterField("z").value = String(point[1]);
  }

  private updateWaterMeshes(): void {
    const bodies = this.map.waterBodies ?? [], live = new Set(bodies.map((b) => b.id));
    for (const [id, mesh] of this.waterMeshes) if (!live.has(id)) { this.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); this.waterMeshes.delete(id); }
    for (const body of bodies) {
      const current = this.waterMeshes.get(body.id);
      const key = JSON.stringify(body);
      if (current && current.userData.key === key && current.userData.bed === this.map.terrain?.heights) continue;
      if (current) { this.scene.remove(current); current.geometry.dispose(); current.material.dispose(); }
      const mesh = createWaterSurfaceMesh(body, this.map.terrain);
      mesh.userData.key = key;
      mesh.userData.bed = this.map.terrain?.heights;
      this.waterMeshes.set(body.id, mesh); this.scene.add(mesh);
    }
    const status = this.root.querySelector<HTMLElement>("[data-water-status]");
    if (status) status.textContent = bodies.length + " BODIES";
    const select = this.root.querySelector<HTMLSelectElement>("[data-water-select]");
    if (select) {
      const previous = this.selectedWaterId ?? "";
      select.replaceChildren(new Option("No water selected", ""));
      for (const body of bodies) select.add(new Option(body.name ?? body.id, body.id));
      select.value = bodies.some((b) => b.id === previous) ? previous : "";
      this.selectedWaterId = select.value || undefined;
    }
    const selected = bodies.find((b) => b.id === this.selectedWaterId);
    const level = this.root.querySelector<HTMLInputElement>("[data-water-level]");
    const wave = this.root.querySelector<HTMLSelectElement>("[data-water-wave]");
    const remove = this.root.querySelector<HTMLButtonElement>('[data-action="water-delete"]');
    if (level) { level.disabled = !selected; level.value = String(selected?.surfaceY ?? 0); }
    if (wave) { wave.disabled = !selected; const amp = selected?.waves[0]?.amplitude ?? 0.3; wave.value = amp < 0.2 ? "calm" : amp > 0.5 ? "rough" : "moderate"; }
    if (remove) remove.disabled = !selected;
    this.root.querySelector<HTMLFieldSetElement>("[data-water-options]")!.disabled = !selected;
    const first = selected?.waves[0];
    this.waterField("name").value = selected?.name ?? "";
    this.waterField("kind").value = selected?.kind ?? "lake";
    this.waterField("appearance").value = selected?.appearance ?? "alpine";
    this.waterField("direction").value = String(first ? Math.round(Math.atan2(first.direction[1], first.direction[0]) * 180 / Math.PI) : 0);
    this.waterField("speed").value = String(first?.speed ?? 0);
    this.waterField("amplitude").value = String(first?.amplitude ?? 0);
    for (const key of ["dx", "dz", "rotate"]) this.waterField(key).value = "0";
    const vertex = this.waterField("vertex") as HTMLSelectElement;
    const index = vertex.selectedIndex;
    vertex.replaceChildren();
    selected?.polygon.forEach((_, i) => vertex.add(new Option("Point " + (i + 1), String(i))));
    if (selected) {
      vertex.selectedIndex = Math.max(0, Math.min(index, selected.polygon.length - 1));
      this.showWaterVertex(selected);
    }
  }

  private setWaterDrawing(active: boolean): void {
    if (active) {
      this.cancelPendingPlacement();
      this.setTerrainBrushActive(false);
    }
    this.waterDrawing = active;
    this.root.querySelector<HTMLButtonElement>('[data-action="water-back"]')!.disabled = true;
    if (!active) {
      this.waterDraft = [];
      if (this.waterDraftLine) { this.scene.remove(this.waterDraftLine); this.waterDraftLine.geometry.dispose(); this.waterDraftLine.material.dispose(); this.waterDraftLine = undefined; }
    }
    const finish = this.root.querySelector<HTMLButtonElement>('[data-action="water-finish"]');
    const cancel = this.root.querySelector<HTMLButtonElement>('[data-action="water-cancel"]');
    const draw = this.root.querySelector<HTMLButtonElement>('[data-action="water-draw"]');
    if (finish) finish.disabled = !active || this.waterDraft.length < 3;
    if (cancel) cancel.disabled = !active; if (draw) draw.disabled = active;
    const info = this.root.querySelector<HTMLElement>("[data-water-info]");
    if (info) info.textContent = active ? "DRAWING WATER · " + this.waterDraft.length + " POINTS" : "Water edits support undo/redo.";
    this.canvas.style.cursor = active ? "crosshair" : "grab";
  }

  private addWaterDraftPoint(clientX: number, clientY: number): void {
    const point = new THREE.Vector3(); if (!this.intersectGroundFromScreen(clientX, clientY, point)) return;
    const prev = this.waterDraft[this.waterDraft.length - 1];
    if (prev && Math.hypot(prev[0] - point.x, prev[1] - point.z) < 1) return;
    this.waterDraft.push([Number(point.x.toFixed(2)), Number(point.z.toFixed(2))]);
    this.refreshWaterDraft();
  }

  private refreshWaterDraft(): void {
    this.root.querySelector<HTMLButtonElement>('[data-action="water-back"]')!.disabled = !this.waterDraft.length;
    if (this.waterDraftLine) {
      this.scene.remove(this.waterDraftLine);
      this.waterDraftLine.geometry.dispose();
      this.waterDraftLine.material.dispose();
      this.waterDraftLine = undefined;
    }
    if (this.waterDraft.length >= 1) {
      const terrain = this.map.terrain;
      const points = this.waterDraft.map((draftPoint) => {
        const x = draftPoint[0] ?? 0;
        const z = draftPoint[1] ?? 0;
        const groundY = terrain ? (sampleMapTerrainHeight(terrain, x, z) ?? 0) : 0;
        return new THREE.Vector3(x, groundY + 0.3, z);
      });
      if (points.length === 1) points.push(points[0].clone().addScalar(0.35));
      if (points.length >= 3) points.push(points[0]);
      this.waterDraftLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: "#5fd7e5", depthTest: false }));
      this.waterDraftLine.name = "editor-water-draft";
      this.scene.add(this.waterDraftLine);
    }
    const finish = this.root.querySelector<HTMLButtonElement>('[data-action="water-finish"]');
    if (finish) finish.disabled = this.waterDraft.length < 3;
    const info = this.root.querySelector<HTMLElement>("[data-water-info]");
    if (info) info.textContent = "DRAWING WATER · " + this.waterDraft.length + " POINTS";
  }

  private finishWaterDrawing(): void {
    if (!this.waterDrawing || this.waterDraft.length < 3) return;
    const firstPoint = this.waterDraft[0];
    if (!firstPoint) return;
    const terrain = this.map.terrain;
    const groundY = terrain ? (sampleMapTerrainHeight(terrain, firstPoint[0] ?? 0, firstPoint[1] ?? 0) ?? 0) : 0;
    const y = groundY + 0.15;
    const body: MapWaterBody = { id: "water-" + crypto.randomUUID(), kind: "lake", surfaceY: y, polygon: this.waterDraft.map(([x,z]) => [x,z] as [number,number]), waves: waterPreset("moderate"), name: "Lake " + ((this.map.waterBodies?.length ?? 0) + 1) };
    let validated: readonly MapWaterBody[];
    try { validated = validateMapWaterBodies([...(this.map.waterBodies ?? []), body]); }
    catch (error) { const info = this.root.querySelector<HTMLElement>("[data-water-info]"); if (info) info.textContent = "INVALID POLYGON · " + String(error); return; }
    this.map.waterBodies = validated; this.selectedWaterId = body.id;
    this.setWaterDrawing(false); this.updateWaterMeshes(); this.recordHistory(); this.refreshStatus(); this.setStatus("WATER BODY CREATED");
  }

  private deleteSelectedWater(): void {
    if (!this.selectedWaterId) return;
    this.map.waterBodies = (this.map.waterBodies ?? []).filter((b) => b.id !== this.selectedWaterId);
    this.selectedWaterId = undefined; this.updateWaterMeshes(); this.recordHistory(); this.refreshStatus();
  }

  private updateSelectedWater(patch: Partial<Omit<MapWaterBody, "id">>): void {
    if (!this.selectedWaterId) return;
    const candidate = (this.map.waterBodies ?? []).map((b) => b.id === this.selectedWaterId ? { ...b, ...patch } : b);
    try { this.map.waterBodies = validateMapWaterBodies(candidate); }
    catch (error) {
      const info = this.root.querySelector<HTMLElement>("[data-water-info]");
      if (info) info.textContent = "INVALID WATER SETTINGS · " + String(error);
      this.updateWaterMeshes();
      return;
    }
    this.updateWaterMeshes(); this.recordHistory(); this.refreshStatus();
  }

  private getMapExport(): CustomMapData {
    return {
      ...this.map,
      name: this.mapName.value.trim() || "Untitled Map",
      terrain: this.map.terrain,
      ...(this.map.waterBodies ? { waterBodies: structuredClone(this.map.waterBodies) } : {}),
      objects: [...this.objects.values()].map(({ data, root }) => ({
        ...data,
        position: vectorTuple(root.position),
        rotation: vectorTuple(root.rotation),
        scale: vectorTuple(root.scale),
      })),
    };
  }

  private async saveMap(): Promise<void> {
    for (const [object, fall] of this.fallingObjects) {
      object.root.position.y = fall.targetY;
      this.fallingObjects.delete(object);
      this.syncData(object);
    }
    this.map = this.getMapExport();
    const blob = new Blob([JSON.stringify(this.map, null, 2)], { type: "application/json" });
    const filename = this.map.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".game02map.json";
    try {
      const pickerWindow = window as MapSavePickerWindow;
      if (pickerWindow.showSaveFilePicker) {
        if (this.saveFileHandle && this.saveFileHandle.name !== filename) this.saveFileHandle = undefined;
        this.saveFileHandle ??= await pickerWindow.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: "Game02 map", accept: { "application/json": [".game02map.json", ".json"] } }],
        });
        const writable = await this.saveFileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.setStatus("DOWNLOADED MAP · THIS BROWSER CANNOT CONFIRM OVERWRITES");
        this.savedSnapshot = this.getMapSnapshot();
        return;
      }
      this.savedSnapshot = this.getMapSnapshot();
      this.setStatus("SAVED LOCAL MAP FILE");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        this.setStatus("SAVE CANCELLED");
        return;
      }
      this.setStatus("MAP SAVE FAILED: " + String(error));
    }
  }

  private async loadMapFile(file: File, generated = false): Promise<void> {
    const before = generated ? this.captureHistoryState() : undefined;
    const handle = this.saveFileHandle;
    try {
      const parsed = parseCustomMap(JSON.parse(await file.text()));
      this.clearObjects();
      this.map = parsed;
      this.saveFileHandle = undefined;
      const loadOrder = [...parsed.objects].sort((a, b) => Number(b.kind === "group") - Number(a.kind === "group"));
      for (const data of loadOrder) {
        if (data.kind === "group") {
          let label = data.name ?? "Group";
          if (!data.name || this.hasObjectName(label)) {
            label = this.getNextObjectName(label);
            data.name = label;
          }
          const root = new THREE.Group();
          root.position.set(...data.position);
          root.rotation.set(...data.rotation);
          root.scale.set(...data.scale);
          this.addPlacedObject({ data, root, label }, false);
          continue;
        }
        if (data.kind === "marker") {
          this.placeMarkerFromData(data);
          continue;
        }
        const entry = ASSET_CATALOG.find((asset) => asset.id === data.assetId);
        if (!entry || (!entry.url && !entry.structureProfileId)) {
          throw new Error("Asset is unavailable in this build: " + data.assetId);
        }
        let root: THREE.Object3D;
        if (!entry.url && entry.structureProfileId) {
          // Procedural structural test fixtures have no GLB, but must survive the
          // same save → reopen workflow as ordinary Map Editor assets.
          root = createProceduralStructurePreview(entry);
        } else {
          let source = this.loadedAssets.get(entry.id);
          if (!source) {
            source = (await this.loader.loadAsync(entry.url!)).scene;
            this.loadedAssets.set(entry.id, source);
          }
          root = cloneEditorAsset(entry.id, source);
        }
        root.position.set(...data.position);
        root.rotation.set(...data.rotation);
        root.scale.set(...data.scale);
        const baseLabel = data.kind === "structure-group" ? "Team " + data.structureGroup!.team + " HQ" : getAssetVariantGroup(entry.id)?.name ?? entry.name;
        let label = data.name ?? this.getNextObjectName(/outpost/i.test(baseLabel) ? "Outpost" : baseLabel);
        if (data.name && this.hasObjectName(data.name)) {
          label = this.getNextObjectName(data.name);
          data.name = label;
        } else if (!data.name && label !== baseLabel) data.name = label;
        const placed = { data, root, label };
        if (data.kind === "structure-group") for (const attachment of data.structureGroup!.attachments) await this.addStructureAttachmentVisual(placed, attachment);
        this.addPlacedObject(placed, false);
      }
      this.map = parsed;
      this.setTerrainBrushActive(false);
      this.updateTerrainVisuals();
      this.updateWaterMeshes();
      this.refreshTerrainPanel();
      this.updatePlayableBounds(true);
      this.mapName.value = parsed.name;
      if (before) {
        this.historyCurrent = before;
        this.recordHistory();
      } else {
        this.savedSnapshot = this.getMapSnapshot();
        this.resetHistory();
      }
      this.setStatus("LOADED " + parsed.name.toUpperCase());
    } catch (error) {
      if (before) {
        this.restoreHistoryState(before);
        this.historyCurrent = before;
        this.saveFileHandle = handle;
        throw error;
      }
      this.setStatus("MAP LOAD FAILED: " + String(error));
    }
  }

  private placeMarkerFromData(data: MapObjectData): void {
    const type = data.markerType ?? "spawn-point";
    if (!data.name) data.name = this.getNextObjectName(this.markerLabel(type));
    const root = this.createMarkerRoot(type, false, data.markerConfig ?? defaultMarkerConfig(type));
    root.position.set(...data.position);
    root.rotation.set(...data.rotation);
    root.scale.set(...data.scale);
    this.addPlacedObject({ data, root, label: this.markerLabel(type) }, false);
  }

  private clearObjects(): void {
    this.setWaterDrawing(false);
    this.selectedWaterId = undefined;
    this.cancelPendingPlacement();
    for (const object of this.objects.values()) this.scene.remove(object.root);
    this.objects.clear();
    this.fallingObjects.clear();
    this.updateTerrainDecoration();
    this.selectObject(undefined);
    this.refreshHierarchy();
    this.refreshStatus();
  }

  private openGeneratorDialog(): void {
    const dialog = this.root.querySelector<HTMLDialogElement>("[data-generator-dialog]")!;
    const form = dialog.querySelector<HTMLFormElement>("[data-generator-form]")!;
    const values = this.map.generation ?? this.lastGeneration;
    restorePaintControls(form, values?.settings.paint);
    (form.elements.namedItem("mode") as HTMLSelectElement).value = values?.settings.mode ?? DEFAULT_PROCEDURAL_MAP_SETTINGS.mode;
    (form.elements.namedItem("plannedPlayers") as HTMLInputElement).value = String(values?.settings.plannedPlayers ?? DEFAULT_PROCEDURAL_MAP_SETTINGS.plannedPlayers);
    (form.elements.namedItem("size") as HTMLSelectElement).value = values?.settings.size ?? DEFAULT_PROCEDURAL_MAP_SETTINGS.size;
    (form.elements.namedItem("buildingDensity") as HTMLSelectElement).value = values?.settings.buildingDensity ?? DEFAULT_PROCEDURAL_MAP_SETTINGS.buildingDensity;
    (form.elements.namedItem("teamBuildingCount") as HTMLSelectElement).value = String(values?.settings.teamBuildingCount ?? 2);
    (form.elements.namedItem("teamBuildingCount") as HTMLSelectElement).closest("[data-team-building-field]")!.toggleAttribute("hidden", (form.elements.namedItem("mode") as HTMLSelectElement).value !== "base-destruction");
    (form.elements.namedItem("coverDensity") as HTMLSelectElement).value = values?.settings.coverDensity ?? DEFAULT_PROCEDURAL_MAP_SETTINGS.coverDensity;
    (form.elements.namedItem("teamLayout") as HTMLSelectElement).value = values?.settings.teamLayout ?? DEFAULT_PROCEDURAL_MAP_SETTINGS.teamLayout;
    (form.elements.namedItem("settlement") as HTMLSelectElement).value = values ? values.settings.settlement ?? "classic" : "auto";
    const terrain = values?.settings.terrainStyle ?? "flat";
    (form.elements.namedItem("terrainStyle") as HTMLSelectElement).value = terrain === "lake" ? "flat" : terrain;
    (form.elements.namedItem("water") as HTMLSelectElement).value = values?.settings.islands ??
      (values?.settings.river ? "river" : terrain === "lake" || values?.settings.includeLake ? "lake" : "dry");
    (form.elements.namedItem("seed") as HTMLInputElement).value = nextMapSeed(values?.seed);
    const reuse = dialog.querySelector<HTMLButtonElement>("[data-reuse-seed]")!;
    const regenerate = dialog.querySelector<HTMLButtonElement>("[data-regenerate]")!;
    regenerate.hidden = !values;
    regenerate.onclick = () => {
      const field = form.elements.namedItem("seed") as HTMLInputElement;
      field.value = nextMapSeed(field.value);
      form.requestSubmit();
    };
    reuse.hidden = !values;
    reuse.onclick = () => {
      if (values) (form.elements.namedItem("seed") as HTMLInputElement).value = values.seed;
    };
    dialog.querySelector<HTMLElement>("[data-generator-status]")!.textContent = "Generate uses the seed shown. Each time you open this dialog you get a new seed.";
    dialog.showModal();
  }

  private async generateMapFromDialog(): Promise<void> {
    const dialog = this.root.querySelector<HTMLDialogElement>("[data-generator-dialog]")!;
    const form = dialog.querySelector<HTMLFormElement>("[data-generator-form]")!;
    const formData = new FormData(form);
    const value = (name: string): string => String(formData.get(name) ?? "");
    const water = value("water");
    const settings: ProceduralMapSettings = {
      mode: value("mode") as ProceduralMapSettings["mode"],
      plannedPlayers: Number(value("plannedPlayers")),
      size: value("size") as ProceduralMapSettings["size"],
      buildingDensity: value("buildingDensity") as ProceduralMapSettings["buildingDensity"],
      ...(value("mode") === "base-destruction" ? { teamBuildingCount: Number(value("teamBuildingCount")) } : {}),
      coverDensity: value("coverDensity") as ProceduralMapSettings["coverDensity"],
      organic: value("settlement") !== "classic",
      ...(value("settlement") === "classic" ? {} : { settlement: value("settlement") as ProceduralMapSettings["settlement"] }),
      teamLayout: value("teamLayout") as ProceduralMapSettings["teamLayout"],
      includeLake: water === "lake",
      ...(water === "river" ? { river: true } : {}),
      ...(water === "single" || water === "pair" ? { islands: water } : {}),
      terrainStyle: value("terrainStyle") as ProceduralMapSettings["terrainStyle"],
    };
    const seed = value("seed").trim();
    const status = dialog.querySelector<HTMLElement>("[data-generator-status]")!;
    try {
      settings.paint = readPaintControls(formData);
      const result = generateProceduralMap(settings, seed, getMapEditorCatalog());
      const validated = parseCustomMap(JSON.parse(JSON.stringify(result.map)));
      if (this.getMapSnapshot() !== this.savedSnapshot &&
          !window.confirm("Replace the unsaved layout? Undo restores it.")) return;

      if (this.map.atmosphere) validated.atmosphere = this.map.atmosphere;
      validated.name = result.summary.layout + " · " + settings.mode.replaceAll("-", " ") + " · " + seed.slice(0, 18);
      const generatedFile = new File([JSON.stringify(validated)], "generated-map.game02map.json", { type: "application/json" });
      const buttons = dialog.querySelectorAll<HTMLButtonElement>("button");
      if (dialog.hasAttribute("aria-busy")) return;
      dialog.setAttribute("aria-busy", "true");
      for (const button of buttons) button.disabled = true;
      try {
        await this.loadMapFile(generatedFile, true);
      } finally {
        dialog.removeAttribute("aria-busy");
        for (const button of buttons) button.disabled = false;
      }
      this.lastGeneration = { settings: { ...settings }, seed };
      dialog.close();
      this.setStatus("GENERATED " + result.summary.layout.toUpperCase() + " · " + settings.mode.toUpperCase() + " · SEED " + seed + " · " +
        result.summary.buildings + " BUILDINGS · " + result.summary.props + " PROPS");
    } catch (error) {
      status.textContent = String(error);
    }
  }

  private bindWaterOptions(): void {
    const selected = () => this.map.waterBodies?.find(b => b.id === this.selectedWaterId);
    const value = (name: string) => this.waterField(name).value;
    const number = (name: string) => Number(value(name));
    const signal = this.abort.signal;
    this.root.querySelector('[data-action="water-back"]')!.addEventListener("click", () => {
      this.waterDraft.pop();
      this.refreshWaterDraft();
    }, { signal });
    this.root.querySelector<HTMLSelectElement>("[data-water-wave]")!.addEventListener("change", e => {
      const preset = (e.currentTarget as HTMLSelectElement).value;
      this.updateSelectedWater({ waves: waterPreset(preset, number("direction") * Math.PI / 180) });
    }, { signal });
    this.root.querySelector("[data-water-options]")!.addEventListener("change", e => {
      const body = selected();
      if (!body) return;
      const key = (e.target as HTMLElement).dataset.w;
      if (key === "vertex") this.showWaterVertex(body);
      if (key === "x" || key === "z") {
        const polygon = [...body.polygon];
        polygon[number("vertex")] = [number("x"), number("z")];
        this.updateSelectedWater({ polygon });
      }
      if (key === "name") this.updateSelectedWater({ name: value(key).trim() || undefined });
      if (key === "kind") this.updateSelectedWater({ kind: value(key) as MapWaterBody["kind"] });
      if (key === "appearance") this.updateSelectedWater({ appearance: value(key) as MapWaterBody["appearance"] });
      if (key === "direction" || key === "speed" || key === "amplitude") {
        const waves = body.waves.length ? body.waves : waterPreset("calm");
        const angle = number("direction") * Math.PI / 180 - Math.atan2(waves[0].direction[1], waves[0].direction[0]);
        this.updateSelectedWater({ waves: waves.map((wave, i) => {
          if (key === "direction") {
            const a = angle + Math.atan2(wave.direction[1], wave.direction[0]);
            return { ...wave, direction: [Math.cos(a), Math.sin(a)] as const };
          }
          return i === 0 ? { ...wave, [key]: number(key) } : wave;
        }) });
      }
    }, { signal });
    for (const action of ["move", "copy"]) {
      this.root.querySelector('[data-action="water-' + action + '"]')!.addEventListener("click", () => {
        const body = selected();
        if (!body) return;
        const copy = action === "copy";
        let dx = number("dx");
        if (copy && !dx && !number("dz")) {
          const xs = body.polygon.map(p => p[0]);
          dx = Math.max(...xs) - Math.min(...xs) + 1;
        }
        const polygon = transformWater(body, dx, number("dz"), number("rotate"));
        if (!copy) return this.updateSelectedWater({ polygon });
        const id = "water-" + crypto.randomUUID();
        try {
          this.map.waterBodies = validateMapWaterBodies([...(this.map.waterBodies ?? []),
            { ...body, id, polygon, name: (body.name ?? body.kind).slice(0, 90) + " copy" }]);
        } catch (error) {
          this.setStatus(String(error));
          return;
        }
        this.selectedWaterId = id;
        this.updateWaterMeshes();
        this.recordHistory();
        this.refreshStatus();
      }, { signal });
    }
  }

  private bind(): void {
    this.root.querySelectorAll<HTMLButtonElement>("[data-collapse-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        const section = button.closest<HTMLElement>("[data-collapsible]");
        const body = section?.querySelector<HTMLElement>(":scope > .map-editor-collapsible-body");
        if (!section || !body) return;
        const collapsed = !body.hidden;
        body.hidden = collapsed;
        section.classList.toggle("is-collapsed", collapsed);
        if (section.classList.contains("map-editor-library-main")) {
          this.root.querySelector(".map-editor-library-tools")?.classList.toggle("is-library-collapsed", collapsed);
          this.resize();
        }
        button.textContent = collapsed ? "+" : "−";
        button.setAttribute("aria-expanded", String(!collapsed));
        button.setAttribute("aria-label", (collapsed ? "Expand " : "Minimize ") + (section.dataset.collapsible ?? "section"));
        button.title = collapsed ? "Expand" : "Minimize";
      }, { signal: this.abort.signal });
    });
    this.root.querySelector('[data-action="close"]')!.addEventListener("click", () => this.requestClose());
    this.root.querySelector('[data-action="save"]')!.addEventListener("click", () => this.saveMap());
    this.root.querySelector('[data-action="generate"]')!.addEventListener("click", () => this.openGeneratorDialog());
    const generatorDialog = this.root.querySelector<HTMLDialogElement>("[data-generator-dialog]")!;
    for (const button of generatorDialog.querySelectorAll<HTMLButtonElement>("[data-generator-cancel]")) button.addEventListener("click", () => generatorDialog.close(), { signal: this.abort.signal });
    generatorDialog.querySelector<HTMLFormElement>("[data-generator-form]")!.addEventListener("submit", (event) => { event.preventDefault(); void this.generateMapFromDialog(); }, { signal: this.abort.signal });
    this.root.querySelector('[data-action="undo"]')!.addEventListener("click", () => this.undo());
    this.root.querySelector('[data-action="redo"]')!.addEventListener("click", () => this.redo());
    this.root.querySelector('[data-action="new"]')!.addEventListener("click", () => {
      if ((this.objects.size || this.map.terrain || this.map.waterBodies?.length) && !window.confirm("Start a new map and discard the current unsaved layout?")) return;
      this.clearObjects();
      this.saveFileHandle = undefined;
      this.map = createEmptyMap();
      this.setTerrainBrushActive(false);
      this.updateTerrainVisuals();
      this.refreshTerrainPanel();
      this.updatePlayableBounds(true);
      this.mapName.value = this.map.name;
      this.refreshStatus();
      this.savedSnapshot = this.getMapSnapshot();
      this.resetHistory();
    });
    this.root.querySelector('[data-action="open"]')!.addEventListener("click", () => this.fileInput.click());
    const atmosphere = this.root.querySelector<HTMLSelectElement>("[data-atmosphere]")!;
    atmosphere.addEventListener("change", () => {
      this.map.atmosphere = parseAtmosphere(atmosphere.value);
      this.recordHistory();
      this.refreshStatus();
    });
    this.root.querySelector('[data-action="apply-bounds"]')!.addEventListener("click", () => this.applyManualBounds());
    this.root.querySelector('[data-action="auto-bounds"]')!.addEventListener("click", () => this.applyAutoBounds(), { signal: this.abort.signal });
    this.root.querySelector('[data-action="create-terrain"]')!.addEventListener("click", () => this.createTerrainFromPanel(), { signal: this.abort.signal });
    this.root.querySelector('[data-action="water-draw"]')!.addEventListener("click", () => this.setWaterDrawing(true), { signal: this.abort.signal });
    this.root.querySelector('[data-action="water-finish"]')!.addEventListener("click", () => this.finishWaterDrawing(), { signal: this.abort.signal });
    this.root.querySelector('[data-action="water-cancel"]')!.addEventListener("click", () => this.setWaterDrawing(false), { signal: this.abort.signal });
    this.root.querySelector('[data-action="water-delete"]')!.addEventListener("click", () => this.deleteSelectedWater(), { signal: this.abort.signal });
    this.root.querySelector<HTMLSelectElement>("[data-water-select]")!.addEventListener("change", (e) => { this.selectedWaterId = (e.currentTarget as HTMLSelectElement).value || undefined; this.updateWaterMeshes(); }, { signal: this.abort.signal });
    this.root.querySelector<HTMLInputElement>("[data-water-level]")!.addEventListener("change", (e) => { const y = Number((e.currentTarget as HTMLInputElement).value); if (Number.isFinite(y)) this.updateSelectedWater({ surfaceY: y }); }, { signal: this.abort.signal });
    this.bindWaterOptions();
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-swatch]")) {
      button.onclick = () => {
        this.root.querySelector<HTMLSelectElement>("[data-terrain-material]")!.value = button.dataset.swatch!;
        this.setTerrainPaintActive(true);
      };
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-shade]")) {
      button.onclick = () => {
        const terrain = this.map.terrain;
        const look = terrain?.appearance;
        if (!terrain || !look) return;
        const shades = MAP_TERRAIN_MATERIALS.map((_, i) => look.shades?.[i] ?? look.biome);
        shades[Number(button.dataset.family)] = button.dataset.shade as Biome;
        this.map.terrain = { ...terrain, appearance: { ...look, shades } };
        if (this.terrainMesh) updateTerrainSplatMaterial(this.terrainMesh.material as THREE.MeshToonMaterial, this.map.terrain);
        this.refreshTerrainPanel();
        this.recordHistory();
        this.setStatus("UPDATED " + button.title.toUpperCase() + " · UNDO AVAILABLE");
      };
    }
    this.root.querySelector<HTMLButtonElement>("[data-repaint]")!.onclick = () => this.repaintTerrain();
    for (const tool of ["pick", "area"] as const) {
      this.root.querySelector<HTMLButtonElement>("[data-" + tool + "]")!.onclick = () => {
        this.setTerrainPaintActive(true);
        this.surfaceTool = tool;
        this.setStatus(tool === "pick" ? "CLICK TO SAMPLE MATERIAL" : "CLICK TO REPAINT BRUSH AREA");
      };
    }
    this.root.querySelector('[data-action="reset-terrain"]')!.addEventListener("click", () => this.resetTerrainHeights(), { signal: this.abort.signal });
    this.root.querySelector<HTMLButtonElement>('[data-action="toggle-terrain-sculpt"]')!.addEventListener("click", () => this.setTerrainBrushActive(!this.terrainBrushActive), { signal: this.abort.signal });
    this.root.querySelector<HTMLButtonElement>('[data-action="toggle-terrain-paint"]')!.addEventListener("click", () => this.setTerrainPaintActive(!this.terrainPaintActive), { signal: this.abort.signal });
    this.root.querySelector<HTMLSelectElement>("[data-terrain-material]")!.addEventListener("change", (event) => this.changeTerrainMaterial((event.currentTarget as HTMLSelectElement).value as MapTerrainMaterialId), { signal: this.abort.signal });
    for (const [inputSelector, outputSelector] of [["[data-terrain-radius]", "[data-terrain-radius-value]"], ["[data-terrain-strength]", "[data-terrain-strength-value]"]] as const) {
      this.root.querySelector<HTMLInputElement>(inputSelector)!.addEventListener("input", (event) => {
        const input = event.currentTarget as HTMLInputElement;
        this.root.querySelector<HTMLOutputElement>(outputSelector)!.value = input.value;
      }, { signal: this.abort.signal });
    }
    this.root.querySelector('[data-action="duplicate"]')!.addEventListener("click", () => this.duplicateSelected());
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-action="toggle-library-preview"]')) button.addEventListener("click", (event) => this.toggleLibraryPreview(event.currentTarget as HTMLButtonElement), { signal: this.abort.signal });
    this.root.querySelector<HTMLSelectElement>("[data-preview-variant]")!.addEventListener("change", (event) => {
      const variant = ASSET_CATALOG.find((asset) => asset.id === (event.currentTarget as HTMLSelectElement).value);
      if (variant) void this.selectPreviewAsset(variant);
    }, { signal: this.abort.signal });
    this.root.querySelector('[data-action="drop-preview"]')!.addEventListener("click", () => { if (this.previewEntry) void this.placeAsset(this.previewEntry, "drop"); });
    this.root.querySelector('[data-action="manual-preview"]')!.addEventListener("click", () => { if (this.previewEntry) void this.placeAsset(this.previewEntry, "manual"); });
    this.root.querySelector('[data-action="delete"]')!.addEventListener("click", () => this.deleteSelected());
    this.root.querySelector<HTMLButtonElement>('[data-action="toggle-box-select"]')!.addEventListener("click", () => this.setSelectionTool(!this.selectionToolActive));
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-view]")) button.addEventListener("click", () => this.setCameraView(button.dataset.view as "free" | "top" | "side"));
    this.root.querySelector('[data-action="mirror-x"]')!.addEventListener("click", () => this.mirrorSelected("x"));
    this.root.querySelector('[data-action="mirror-z"]')!.addEventListener("click", () => this.mirrorSelected("z"));
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-transform]")) {
      button.addEventListener("click", () => this.setTransformMode(button.dataset.transform === "rotate" ? "rotate" : "translate"), { signal: this.abort.signal });
    }
    this.forceGravityInput.addEventListener("change", () => {
      if (!this.forceGravityInput.checked) { this.fallingObjects.clear(); return; }
      this.keepSelectionAboveGround();
      for (const object of this.getTransformTargets()) this.syncData(object, false);
      this.updateTransformPivot(); this.updateSelectionHelper(); this.renderInspector();
    }, { signal: this.abort.signal });
    this.snapInput.addEventListener("change", () => {
      this.snapEnabled = this.snapInput.checked;
      this.applyTransformSnapping();
    }, { signal: this.abort.signal });
    this.fileInput.addEventListener("change", () => {
      const file = this.fileInput.files?.[0];
      if (file) void this.loadMapFile(file);
      this.fileInput.value = "";
    });
    this.search.addEventListener("input", () => this.renderLibrary());
    this.category.addEventListener("change", () => this.renderLibrary());
    this.mapName.addEventListener("change", () => {
      this.map.name = this.mapName.value.trim() || "Untitled Map";
      this.refreshStatus();
      this.recordHistory();
    });
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-marker]")) {
      button.addEventListener("click", () => this.beginMarkerPlacement(button.dataset.marker as GameplayMarkerType), { signal: this.abort.signal });
    }
    this.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    this.canvas.addEventListener("pointerdown", (event) => this.onPointerDown(event));
    this.canvas.addEventListener("pointermove", (event) => this.onPointerMove(event));
    this.canvas.addEventListener("pointerup", (event) => {
      if (this.terrainBrushPointerId === event.pointerId) {
        this.updateTerrainBrushFromScreen(event.clientX, event.clientY);
        this.terrainBrushPointerId = undefined;
        this.terrainBrushLastPoint = undefined;
        if (this.map.waterBodies?.length) this.updateWaterMeshes();
        this.recordHistory();
        this.setStatus(this.terrainPaintActive ? "TERRAIN MATERIAL PAINTED · UNDO AVAILABLE" : "TERRAIN SCULPTED · UNDO AVAILABLE");
        return;
      }
      if (this.boxSelectionStart) this.finishBoxSelection(event); if (this.dragObject && this.dragStarted) { this.updateTransformPivot(); this.updateSelectionHelper(); this.recordHistory(); this.updateTerrainDecoration(); } this.dragObject = undefined; this.dragSelectionStart = undefined; this.dragPivotStart = undefined; this.dragStarted = false; this.lookActive = false; this.panActive = false; this.canvas.style.cursor = this.selectionToolActive ? "crosshair" : "grab"; });
    this.canvas.addEventListener("pointercancel", (event) => {
      if (this.terrainBrushPointerId === event.pointerId) {
        this.terrainBrushPointerId = undefined;
        this.terrainBrushLastPoint = undefined;
        if (this.map.waterBodies?.length) this.updateWaterMeshes();
        this.recordHistory();
        this.setStatus(this.terrainPaintActive ? "TERRAIN MATERIAL PAINTED · UNDO AVAILABLE" : "TERRAIN SCULPTED · UNDO AVAILABLE");
        return;
      }
      this.cancelBoxSelection(); if (this.dragObject && this.dragStarted) { this.updateTransformPivot(); this.updateSelectionHelper(); this.recordHistory(); } this.dragObject = undefined; this.dragSelectionStart = undefined; this.dragPivotStart = undefined; this.dragStarted = false; this.lookActive = false; this.panActive = false; this.canvas.style.cursor = this.selectionToolActive ? "crosshair" : "grab"; });
    this.canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      const direction = new THREE.Vector3();
      this.camera.getWorldDirection(direction);
      const zoom = THREE.MathUtils.clamp(event.deltaY, -200, 200) * 0.025;
      this.camera.position.addScaledVector(direction, -zoom);
      this.camera.position.y = Math.max(0.5, this.camera.position.y);
    }, { passive: false, signal: this.abort.signal });
    window.addEventListener("keydown", (event) => this.onKeyDown(event), { signal: this.abort.signal });
    window.addEventListener("keyup", (event) => this.keys.delete(event.code), { signal: this.abort.signal });
    window.addEventListener("resize", () => this.resize(), { signal: this.abort.signal });
    window.addEventListener("blur", () => {
      this.keys.clear();
      if (this.terrainBrushPointerId !== undefined) {
        this.terrainBrushPointerId = undefined;
        this.terrainBrushLastPoint = undefined;
        if (this.map.waterBodies?.length) this.updateWaterMeshes();
        this.recordHistory();
      }
      this.lookActive = false; this.panActive = false; this.cancelBoxSelection(); this.canvas.style.cursor = this.selectionToolActive ? "crosshair" : "grab"; }, { signal: this.abort.signal });
  }

  private onPointerDown(event: PointerEvent): void {
    this.canvas.focus();
    this.canvas.setPointerCapture(event.pointerId);
    this.pointerX = event.clientX;
    this.pointerY = event.clientY;
    if (event.button === 1) {
      event.preventDefault();
      this.panActive = true;
      this.canvas.style.cursor = "grabbing";
      return;
    }
    if (event.button === 2) {
      this.lookActive = true;
      return;
    }
    if (event.button !== 0) return;
    if (this.waterDrawing) { this.addWaterDraftPoint(event.clientX, event.clientY); return; }
    if (event.altKey && this.map.waterBodies?.length) {
      const point = new THREE.Vector3();
      if (this.intersectGroundFromScreen(event.clientX, event.clientY, point)) {
        this.selectedWaterId = findWaterBodyAtPoint(this.map.waterBodies, point.x, point.z)?.id;
        this.updateWaterMeshes();
        return;
      }
    }
    if (this.terrainBrushActive || this.terrainPaintActive) {
      if (!this.map.terrain) { this.setTerrainBrushActive(false); this.setTerrainPaintActive(false); return; }
      this.terrainBrushPointerId = event.pointerId;
      this.updateTerrainBrushFromScreen(event.clientX, event.clientY, true);
      return;
    }
    if (this.pendingPlacement || this.pendingMarker) { this.updatePendingPlacementFromScreen(event.clientX, event.clientY); this.confirmPendingPlacement(); return; }
    if (this.selectionToolActive) { const point = this.pointerToCanvas(event.clientX, event.clientY); this.boxSelectionStart = point; this.boxSelectionCurrent = point.clone(); this.boxSelectionAdditive = event.shiftKey; this.updateSelectionOverlay(); return; }
    if (this.transformControls.axis !== null) return;
    const rect = this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    ), this.camera);
    const targets = [...this.objects.values()].map((object) => object.root);
    const hit = this.raycaster.intersectObjects(targets, true)[0];
    if (!hit) {
      this.dragObject = undefined;
      if (!event.shiftKey) this.selectObject(undefined);
      return;
    }
    let root: THREE.Object3D | null = hit.object;
    while (root && !root.userData.mapEditorId) root = root.parent;
    if (!root?.userData.mapEditorId) return;
    const hitId = root.userData.mapEditorId as string;
    if (event.shiftKey) this.selectObject(hitId, true);
    else if (!this.selectedIds.has(hitId)) this.selectObject(hitId);
    if (!this.selectedIds.has(hitId)) return;
    const selected = this.objects.get(hitId); if (!selected) return;
    for (const id of this.selectedIds) { const item = this.objects.get(id); if (item) this.fallingObjects.delete(item); }
    const point = new THREE.Vector3();
    if (this.intersectGround(point)) {
      this.dragObject = selected; this.dragStarted = false; this.dragPointerX = event.clientX; this.dragPointerY = event.clientY; this.dragOffset.copy(selected.root.position).sub(point);
      this.dragSelectionStart = new Map([...this.selectedIds].flatMap((id) => { const item = this.objects.get(id); return item ? [[id, item.root.position.clone()] as [string, THREE.Vector3]] : []; }));
      this.dragPivotStart = this.transformPivot.position.clone();
    }
  }

  private onPointerMove(event: PointerEvent): void {
    const dx = event.clientX - this.pointerX;
    const dy = event.clientY - this.pointerY;
    this.pointerX = event.clientX;
    this.pointerY = event.clientY;
    if (this.transformControls.dragging) return;
    if (this.terrainBrushPointerId === event.pointerId) {
      this.updateTerrainBrushFromScreen(event.clientX, event.clientY);
      return;
    }
    if (this.boxSelectionStart) { this.boxSelectionCurrent = this.pointerToCanvas(event.clientX, event.clientY); this.updateSelectionOverlay(); return; }
    if (this.panActive) {
      const panSpeed = Math.max(this.camera.position.y, 1) * 0.004;
      const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      this.camera.position.addScaledVector(right, -dx * panSpeed);
      this.camera.position.addScaledVector(forward, dy * panSpeed);
      return;
    }
    if ((this.pendingPlacement || this.pendingMarker) && !this.lookActive) { this.updatePendingPlacementFromScreen(event.clientX, event.clientY); return; }
    if (this.lookActive) {
      this.cameraView = "free"; this.updateViewButtons();
      this.yaw -= dx * 0.004;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.003, -1.35, 0.25);
      this.updateCamera();
      return;
    }
    if (!this.dragObject) return;
    if (!this.dragStarted) {
      if (Math.hypot(event.clientX - this.dragPointerX, event.clientY - this.dragPointerY) < 4) return;
      this.dragStarted = true;
    }
    const rect = this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    ), this.camera);
    const point = new THREE.Vector3();
    if (this.intersectGround(point)) {
      const start = this.dragSelectionStart; if (!start) return;
      const original = start.get(this.dragObject.data.id); if (!original) return;
      const dx = point.x + this.dragOffset.x - original.x, dz = point.z + this.dragOffset.z - original.z;
      for (const [id, position] of start) { const item = this.objects.get(id); if (!item) continue; item.root.position.x = position.x + dx; item.root.position.z = position.z + dz; if (this.forceGravityInput.checked && start.size === 1) this.settlePlacedObject(item); this.syncData(item, false); }
       if (this.forceGravityInput.checked) this.keepSelectionAboveGround();
      this.refreshStatus();
      if (this.dragPivotStart) this.transformPivot.position.set(this.dragPivotStart.x + dx, this.dragPivotStart.y, this.dragPivotStart.z + dz);
      this.transformPivot.updateMatrixWorld(true);
      this.updateSelectionHelper(); this.renderInspector();
    }
  }

  private startDrop(object: PlacedObject): void {
    if (object.data.kind === "marker" && object.data.markerType === "objective") {
      object.root.position.y = this.sampleGroundHeight(object.root.position.x, object.root.position.z) ?? 0;
      this.syncData(object);
      return;
    }
    object.root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object.root);
    const bottomOffset = object.root.position.y - bounds.min.y;
    const groundHeight = this.sampleGroundHeight(object.root.position.x, object.root.position.z);
    const origin = new THREE.Vector3(
      object.root.position.x,
      Math.max(object.root.position.y, groundHeight ?? object.root.position.y) + 0.05,
      object.root.position.z,
    );
    this.raycaster.set(origin, new THREE.Vector3(0, -1, 0));
    const supports = [
      this.getGroundObject(),
      ...[...this.objects.values()].filter((other) => other !== object).map((other) => other.root),
    ];
    const support = this.raycaster.intersectObjects(supports, true)[0];
    const targetY = (support?.point.y ?? 0) + bottomOffset;
    if (object.root.position.y <= targetY) {
      object.root.position.y = targetY;
      this.syncData(object);
      return;
    }
    this.fallingObjects.set(object, { targetY, velocity: 0 });
  }

  private keepSelectionAboveGround(): void {
    const selected = this.getTransformTargets();
    if (!selected.length) return;
    let correction = 0;
    for (const object of selected) {
      const groundHeight = this.sampleGroundHeight(object.root.position.x, object.root.position.z);
      if (groundHeight !== undefined) {
        object.root.updateMatrixWorld(true);
        const objectBounds = new THREE.Box3().setFromObject(object.root);
        correction = Math.max(correction, groundHeight - objectBounds.min.y);
      }
    }
    if (correction > 0) {
      for (const object of selected) {
        object.root.position.y += correction;
        object.root.updateMatrixWorld(true);
        this.syncData(object, false);
      }
    }
  }

  private settlePlacedObject(object: PlacedObject): void {
    this.fallingObjects.delete(object);
    if (object.data.kind === "marker" && object.data.markerType === "objective") {
      object.root.position.y = this.sampleGroundHeight(object.root.position.x, object.root.position.z) ?? 0;
      object.root.updateMatrixWorld(true);
      return;
    }
    object.root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object.root);
    const bottomOffset = object.root.position.y - bounds.min.y;
    const groundHeight = this.sampleGroundHeight(object.root.position.x, object.root.position.z);
    const origin = new THREE.Vector3(
      object.root.position.x,
      Math.max(object.root.position.y, groundHeight ?? object.root.position.y) + 0.05,
      object.root.position.z,
    );
    this.raycaster.set(origin, new THREE.Vector3(0, -1, 0));
    const supports = [
      this.getGroundObject(),
      ...[...this.objects.values()].filter((other) => other !== object).map((other) => other.root),
    ];
    const support = this.raycaster.intersectObjects(supports, true)[0];
    object.root.position.y = (support?.point.y ?? 0) + bottomOffset;
    object.root.updateMatrixWorld(true);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.endPlaytest) {
      if (event.code === "Escape") { event.preventDefault(); void this.endPlaytest(); }
      return;
    }
    if (this.waterDrawing && event.code === "Escape") {
      event.preventDefault();
      this.setWaterDrawing(false);
      return;
    }
    if (event.code === "Escape") { event.preventDefault(); if (this.pendingPlacement || this.pendingMarker) { this.cancelPendingPlacement(); this.setStatus("PLACEMENT CANCELLED"); return; } this.requestClose(); return; }
    const target = event.target as HTMLElement | null;
    if ((event.ctrlKey || event.metaKey) && event.code === "KeyZ" && (!target || !["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName))) { event.preventDefault(); if (event.shiftKey) this.redo(); else this.undo(); return; }
    if ((event.ctrlKey || event.metaKey) && event.code === "KeyY" && (!target || !["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName))) { event.preventDefault(); this.redo(); return; }
    if (target && ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(target.tagName)) return;
    if (this.waterDrawing && (event.code === "Delete" || event.code === "Backspace")) {
      event.preventDefault();
      this.undo();
      return;
    }
    if (event.code === "Delete" || event.code === "Backspace") { event.preventDefault(); this.deleteSelected(); return; }
    if (event.code === "KeyD" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); this.duplicateSelected(); return; }
    if (event.code === "KeyG") { this.setTransformMode("translate"); return; }
    if (event.code === "KeyR") { this.setTransformMode("rotate"); return; }
    if (event.code === "KeyQ" && this.selectedIds.size) this.rotateSelected(-Math.PI / 12);
    if (event.code === "KeyE" && this.selectedIds.size) this.rotateSelected(Math.PI / 12);
    this.keys.add(event.code);
  }

  private setTransformMode(mode: "translate" | "rotate"): void {
    this.transformMode = mode;
    this.transformControls.setMode(mode);
    this.updateTransformAxisVisibility();
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-transform]")) {
      const active = button.dataset.transform === mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    this.applyTransformSnapping();
  }

  private selectionRequiresYawOnlyRotation(): boolean {
    const objects = this.getMapObjects();
    return this.getTransformTargets().some((object) => requiresYawOnlyRotation(objects, object.data.id));
  }

  private updateTransformAxisVisibility(): void {
    const yawOnly = this.transformMode === "rotate" && this.selectionRequiresYawOnlyRotation();
    this.transformControls.showX = !yawOnly;
    this.transformControls.showY = true;
    this.transformControls.showZ = !yawOnly;
  }

  private applyTransformSnapping(): void {
    this.transformControls.setTranslationSnap(this.snapEnabled ? 0.5 : null);
    this.transformControls.setRotationSnap(this.snapEnabled ? THREE.MathUtils.degToRad(15) : null);
  }

  private mirrorSelected(axis: "x" | "z"): void {
    const selected = [...this.selectedIds].flatMap((id) => { const object = this.objects.get(id); return object?.data.kind === "asset" ? [object] : []; });
    if (!selected.length) return;
    for (const object of selected) { object.root.scale[axis] *= -1; object.root.updateMatrixWorld(true); this.syncData(object, false); }
    this.refreshStatus();
    this.updateTransformPivot(); this.updateSelectionHelper(); this.renderInspector(); this.recordHistory();
    this.setStatus("MIRRORED " + selected.length + " ASSET(S) · " + axis.toUpperCase() + " AXIS");
  }
  private rotateSelected(amount: number): void {
    if (!this.selectedIds.size) return;
    const groupSelected = [...this.selectedIds].some((id) => this.objects.get(id)?.data.kind === "group");
    if (groupSelected) {
      const pivot = this.transformPivot.position.clone();
      const delta = new THREE.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z)
        .multiply(new THREE.Matrix4().makeRotationY(amount))
        .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
      for (const object of this.getTransformTargets()) {
        object.root.updateMatrixWorld(true);
        delta.clone().multiply(object.root.matrixWorld).decompose(object.root.position, object.root.quaternion, object.root.scale);
        this.syncData(object, false);
      }
    } else {
      for (const id of this.selectedIds) { const object = this.objects.get(id); if (object) { object.root.rotation.y += amount; this.syncData(object, false); } }
    }
    this.refreshStatus();
    this.updateTransformPivot(); this.updateSelectionHelper(); this.renderInspector(); this.recordHistory();
  }


  private pointerToCanvas(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(clientX - rect.left, clientY - rect.top);
  }

  private updateSelectionOverlay(): void {
    if (!this.boxSelectionStart || !this.boxSelectionCurrent) return;
    const left = Math.min(this.boxSelectionStart.x, this.boxSelectionCurrent.x);
    const top = Math.min(this.boxSelectionStart.y, this.boxSelectionCurrent.y);
    const width = Math.abs(this.boxSelectionCurrent.x - this.boxSelectionStart.x);
    const height = Math.abs(this.boxSelectionCurrent.y - this.boxSelectionStart.y);
    Object.assign(this.selectionOverlay.style, { display: "block", left: left + "px", top: top + "px", width: width + "px", height: height + "px" });
  }

  private cancelBoxSelection(): void {
    this.boxSelectionStart = undefined;
    this.boxSelectionCurrent = undefined;
    this.selectionOverlay.style.display = "none";
  }

  private finishBoxSelection(event: PointerEvent): void {
    const start = this.boxSelectionStart;
    if (!start) return;
    const end = this.pointerToCanvas(event.clientX, event.clientY);
    const moved = start.distanceTo(end) >= 4;
    const additive = this.boxSelectionAdditive;
    this.cancelBoxSelection();
    const canvasRect = this.canvas.getBoundingClientRect();
    this.camera.updateMatrixWorld(true);
    if (!moved) {
      this.raycaster.setFromCamera(new THREE.Vector2((start.x / canvasRect.width) * 2 - 1, -(start.y / canvasRect.height) * 2 + 1), this.camera);
      const hit = this.raycaster.intersectObjects([...this.objects.values()].map((object) => object.root), true)[0];
      let root: THREE.Object3D | null = hit?.object ?? null;
      while (root && !root.userData.mapEditorId) root = root.parent;
      this.selectObject(root?.userData.mapEditorId as string | undefined, additive);
      return;
    }
    const selectionRect: SelectionScreenRect = {
      left: Math.min(start.x, end.x), top: Math.min(start.y, end.y),
      right: Math.max(start.x, end.x), bottom: Math.max(start.y, end.y),
    };
    const next = new Set(additive ? this.selectedIds : []);
    for (const object of this.objects.values()) {
      object.root.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(object.root);
      const corners = [
        new THREE.Vector3(bounds.min.x, bounds.min.y, bounds.min.z), new THREE.Vector3(bounds.min.x, bounds.min.y, bounds.max.z),
        new THREE.Vector3(bounds.min.x, bounds.max.y, bounds.min.z), new THREE.Vector3(bounds.min.x, bounds.max.y, bounds.max.z),
        new THREE.Vector3(bounds.max.x, bounds.min.y, bounds.min.z), new THREE.Vector3(bounds.max.x, bounds.min.y, bounds.max.z),
        new THREE.Vector3(bounds.max.x, bounds.max.y, bounds.min.z), new THREE.Vector3(bounds.max.x, bounds.max.y, bounds.max.z),
      ].map((point) => point.project(this.camera));
      if (corners.every((point) => point.z > 1)) continue;
      const projected: SelectionScreenRect = {
        left: Math.min(...corners.map((point) => (point.x + 1) * 0.5 * canvasRect.width)),
        right: Math.max(...corners.map((point) => (point.x + 1) * 0.5 * canvasRect.width)),
        top: Math.min(...corners.map((point) => (1 - point.y) * 0.5 * canvasRect.height)),
        bottom: Math.max(...corners.map((point) => (1 - point.y) * 0.5 * canvasRect.height)),
      };
      if (intersectsScreenRect(projected, selectionRect)) next.add(object.data.id);
    }
    this.selectedIds.clear();
    for (const id of next) if (this.objects.has(id)) this.selectedIds.add(id);
    this.updateSelectionState();
    this.setStatus("SELECTED " + this.selectedIds.size + " OBJECT(S)");
  }

  private setSelectionTool(active: boolean): void {
    this.selectionToolActive = active;
    const button = this.root.querySelector<HTMLButtonElement>('[data-action="toggle-box-select"]')!;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
    button.textContent = active ? "BOX SELECT ✓" : "BOX SELECT";
    this.canvas.style.cursor = active ? "crosshair" : "grab";
    this.setStatus(active ? "BOX SELECTION · DRAG TO SELECT · SHIFT ADDS" : "OBJECT SELECTION · CLICK OR DRAG OBJECTS");
  }

  private setCameraView(view: "free" | "top" | "side"): void {
    this.cameraView = view;
    if (view === "top") {
      this.camera.position.set(0, 40, 0);
      this.yaw = 0;
      this.pitch = -Math.PI / 2 + 0.001;
    } else if (view === "side") {
      this.camera.position.set(0, 5, 35);
      this.yaw = 0;
      this.pitch = 0;
    } else {
      this.camera.position.set(13, 11, 15);
      this.yaw = Math.PI * 0.25;
      this.pitch = -0.42;
    }
    this.updateCamera();
    this.camera.updateMatrixWorld(true);
    this.updateViewButtons();
    this.setStatus(view === "top" ? "TOP-DOWN VIEW" : view === "side" ? "HORIZONTAL SIDE VIEW" : "FREE 3D VIEW");
  }

  private updateViewButtons(): void {
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-view]")) {
      const active = button.dataset.view === this.cameraView;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  }

  private updateCamera(): void {
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  private moveCamera(delta: number): void {
    const speed = 10 * delta;
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    if (this.keys.has("KeyW")) this.camera.position.addScaledVector(forward, speed);
    if (this.keys.has("KeyS")) this.camera.position.addScaledVector(forward, -speed);
    if (this.keys.has("KeyA")) this.camera.position.addScaledVector(right, -speed);
    if (this.keys.has("KeyD")) this.camera.position.addScaledVector(right, speed);
    if (this.keys.has("Space")) this.camera.position.y += speed;

  }

  private animate = (): void => {
    if (this.disposed) return;
    const delta = Math.min(this.clock.getDelta(), 0.05);
    this.moveCamera(delta);
    this.updateFallingObjects(delta);
    this.selectionHelper?.updateMatrixWorld(true);
    if (this.terrainDecoration) updateTerrainDetail(this.terrainDecoration, this.camera.position);
    this.renderer.render(this.scene, this.camera);
    if (this.previewRenderer && this.previewRoot && this.libraryPanel.classList.contains("is-split-view")) {
      this.previewAngle += delta * 0.22;
      this.previewRoot.rotation.y = this.previewAngle;
      this.previewRenderer.render(this.previewScene, this.previewCamera);
    }
    this.frame = requestAnimationFrame(this.animate);
  };

  private updateFallingObjects(delta: number): void {
    for (const [object, fall] of this.fallingObjects) {
      fall.velocity -= 24 * delta;
      object.root.position.y += fall.velocity * delta;
      if (object.root.position.y <= fall.targetY) {
        object.root.position.y = fall.targetY;
        this.fallingObjects.delete(object);
        this.syncData(object);
        if (object.data.id === this.selectedId) this.renderInspector();
        this.recordHistory();
      }
    }
  }

  private resize(): void {
    const previewRect = this.previewCanvas.getBoundingClientRect();
    if (this.previewRenderer && previewRect.width > 0 && previewRect.height > 0) {
      this.previewRenderer.setSize(previewRect.width, previewRect.height, false);
      this.previewCamera.aspect = previewRect.width / previewRect.height;
      this.previewCamera.updateProjectionMatrix();
    }
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.renderer.setSize(rect.width, rect.height, false);
    this.camera.aspect = rect.width / rect.height;
    this.camera.updateProjectionMatrix();
  }

  private cloneHistoryState(state: MapEditorHistoryState): MapEditorHistoryState {
    return {
      id: state.id, atmosphere: state.atmosphere, generation: structuredClone(state.generation),
      mapName: state.mapName,
      selectedIds: [...state.selectedIds],
      bounds: { ...state.bounds },
      ...(state.terrain ? { terrain: structuredClone(state.terrain) } : {}),
      ...(state.waterBodies ? { waterBodies: structuredClone(state.waterBodies) } : {}),
      objects: state.objects.map((object) => ({
        data: JSON.parse(JSON.stringify(object.data)) as MapObjectData,
        root: object.root.clone(true),
        label: object.label,
      })),
    };
  }

  private captureHistoryState(): MapEditorHistoryState {
    const objects = [...this.objects.values()].map((object) => {
      const data: MapObjectData = {
        ...structuredClone(object.data),
        position: vectorTuple(object.root.position),
        rotation: vectorTuple(object.root.rotation),
        scale: vectorTuple(object.root.scale),
      };
      const root = object.root.clone(true);
      const fall = this.fallingObjects.get(object);
      if (fall) {
        root.position.y = fall.targetY;
        data.position[1] = fall.targetY;
      }
      return { data, root, label: object.label };
    });
    return { id: this.map.id, atmosphere: this.map.atmosphere, generation: structuredClone(this.map.generation), mapName: this.mapName?.value ?? this.map.name, objects, selectedIds: [...this.selectedIds], bounds: { ...this.map.bounds }, ...(this.map.terrain ? { terrain: structuredClone(this.map.terrain) } : {}), ...(this.map.waterBodies ? { waterBodies: structuredClone(this.map.waterBodies) } : {}) };
  }

  private updateHistoryButtons(): void {
    const undo = this.root.querySelector<HTMLButtonElement>('[data-action="undo"]');
    const redo = this.root.querySelector<HTMLButtonElement>('[data-action="redo"]');
    if (undo) undo.disabled = this.undoHistory.length === 0;
    if (redo) redo.disabled = this.redoHistory.length === 0;
  }

  private resetHistory(): void {
    this.undoHistory.length = 0;
    this.redoHistory.length = 0;
    this.historyCurrent = this.captureHistoryState();
    this.updateHistoryButtons();
  }

  private recordHistory(): void {
    const next = this.captureHistoryState();
    const simplify = (state: MapEditorHistoryState) => ({
      id: state.id, atmosphere: state.atmosphere, generation: structuredClone(state.generation),
      mapName: state.mapName,
      selectedIds: [...state.selectedIds],
      bounds: state.bounds,
      terrain: state.terrain,
      waterBodies: state.waterBodies,
      objects: state.objects.map(({ data, label }) => ({ data, label })),
    });
    if (this.historyCurrent && JSON.stringify(simplify(this.historyCurrent)) === JSON.stringify(simplify(next))) return;
    if (this.historyCurrent) this.undoHistory.push(this.historyCurrent);
    if (this.undoHistory.length > this.historyLimit) this.undoHistory.shift();
    this.redoHistory.length = 0;
    this.historyCurrent = next;
    this.updateHistoryButtons();
  }

  private restoreHistoryState(state: MapEditorHistoryState): void {
    this.cancelPendingPlacement();
    for (const object of this.objects.values()) this.scene.remove(object.root);
    this.objects.clear();
    this.fallingObjects.clear();
    this.map.id = state.id;
    this.map.atmosphere = state.atmosphere;
    this.map.generation = structuredClone(state.generation);
    this.mapName.value = state.mapName;
    this.map.name = state.mapName.trim() || "Untitled Map";
    this.map.bounds = { ...state.bounds };
    this.map.terrain = state.terrain ? structuredClone(state.terrain) : undefined;
    this.map.waterBodies = state.waterBodies ? structuredClone(state.waterBodies) : undefined;
    this.updateTerrainVisuals();
    this.updateWaterMeshes();
    this.refreshTerrainPanel();
    for (const object of this.cloneHistoryState(state).objects) {
      object.root.userData.mapEditorId = object.data.id;
      object.root.position.set(...object.data.position);
      object.root.rotation.set(...object.data.rotation);
      object.root.scale.set(...object.data.scale);
      this.objects.set(object.data.id, object);
      this.scene.add(object.root);
    }
    this.updatePlayableBounds(true);
    this.selectedIds.clear(); for (const id of state.selectedIds) if (this.objects.has(id)) this.selectedIds.add(id);
    this.updateTerrainDecoration();
    this.updateSelectionState(false); this.refreshHierarchy();
    this.refreshStatus();
  }

  private undo(): void {
    if (this.waterDrawing) {
      this.waterDraft.pop();
      this.refreshWaterDraft();
      return;
    }
    if (!this.undoHistory.length || !this.historyCurrent) return;
    this.redoHistory.push(this.historyCurrent);
    const previous = this.undoHistory.pop()!;
    this.restoreHistoryState(previous);
    this.historyCurrent = this.captureHistoryState();
    this.setStatus("UNDO");
    this.updateHistoryButtons();
  }

  private redo(): void {
    if (this.waterDrawing) return;
    if (!this.redoHistory.length || !this.historyCurrent) return;
    this.undoHistory.push(this.historyCurrent);
    const next = this.redoHistory.pop()!;
    this.restoreHistoryState(next);
    this.historyCurrent = this.captureHistoryState();
    this.setStatus("REDO");
    this.updateHistoryButtons();
  }

  private getMapSnapshot(): string {
    return JSON.stringify({
      formatVersion: this.map.formatVersion,
      id: this.map.id, bounds: this.map.bounds, atmosphere: this.map.atmosphere, generation: this.map.generation,
      name: this.mapName?.value.trim() || this.map.name,
      ...(this.map.terrain ? { terrain: structuredClone(this.map.terrain) } : {}),
      ...(this.map.waterBodies ? { waterBodies: structuredClone(this.map.waterBodies) } : {}),
      objects: [...this.objects.values()].map(({ data, root }) => ({
        ...data,
        position: vectorTuple(root.position),
        rotation: vectorTuple(root.rotation),
        scale: vectorTuple(root.scale),
      })),
    });
  }

  private requestClose(): void {
    if (this.getMapSnapshot() !== this.savedSnapshot &&
      !window.confirm("You have unsaved changes. Close the Map Editor and discard them?")) return;
    this.dispose();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    void this.endPlaytest?.();
    cancelAnimationFrame(this.frame);
    clearTimeout(this.compatibilityTimer);
    this.abort.abort();
    this.cancelPendingPlacement();
    this.terrainDecorationRevision++;
    if (this.terrainDecoration) releaseTerrainDetail(this.terrainDecoration);
    this.terrainDecoration = undefined;
    for (const mesh of this.waterMeshes.values()) { this.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }
    this.waterMeshes.clear();
    if (this.waterDraftLine) { this.scene.remove(this.waterDraftLine); this.waterDraftLine.geometry.dispose(); this.waterDraftLine.material.dispose(); this.waterDraftLine = undefined; }
    this.transformControls.dispose(); this.scene.remove(this.transformPivot);
    this.renderer.dispose();
    this.previewRenderer?.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    const collect = (object: THREE.Object3D) => object.traverse((node) => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points) {
        geometries.add(node.geometry);
        const list = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of list) {
          materials.add(material);
          for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
        }
      }
    });
    collect(this.scene);
    for (const asset of this.loadedAssets.values()) collect(asset);
    for (const texture of textures) texture.dispose();
    for (const material of materials) material.dispose();
    for (const geometry of geometries) geometry.dispose();
    this.root.remove();
    this.onClose();
  }
}
