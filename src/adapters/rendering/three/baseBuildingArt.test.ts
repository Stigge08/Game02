import { beforeAll, describe, expect, it } from "vitest";
import { Box3, Color, DataTexture, Group, InstancedMesh, Matrix4, Mesh, MeshToonMaterial, Raycaster, Scene, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import outpostUrl from "../../../../art/environment/field-outpost/field-outpost.glb?url&inline";
import hqUrl from "../../../../art/environment/radar-hq/radar-hq.glb?url&inline";
import ladderUrl from "../../../../art/environment/field-ladder/field-ladder.glb?url&inline";
import { BASE_BRICKS, BASE_BUILDINGS, BASE_FIELD_LADDER_PLACEMENTS } from "../../../../shared/baseDestruction";
import { brickBounds } from "../../../../shared/fracture";
import { BaseBuildingArt, createBaseFacadeKit } from "./baseBuildingArt";
import { BrickRenderer } from "./fractureRenderer";
import { createToonMaterialFactory } from "./world";

type LoadedGltf = Awaited<ReturnType<GLTFLoader["parseAsync"]>>;

describe("Base Destruction building art", () => {
  let facadeKit: Group;
  let outpost: LoadedGltf;
  let hq: LoadedGltf;
  let ladder: LoadedGltf;
  beforeAll(async () => {
    const loader = new GLTFLoader();
    facadeKit = createBaseFacadeKit();
    [outpost, hq, ladder] = await Promise.all([outpostUrl, hqUrl, ladderUrl].map(async (url) =>
      loader.parseAsync(await (await fetch(url)).arrayBuffer(), "")));
  });

  it("draws the exported ladder rungs without duplicating rail geometry, and follows brick damage", () => {
    const scene = new Scene();
    const art = new BaseBuildingArt(scene, facadeKit, (color) => new MeshToonMaterial({ color }), () => true, {}, ladder.scene);
    for (const { id, components } of BASE_FIELD_LADDER_PLACEMENTS) {
      const details = scene.getObjectByName(`${id}-details`)!;
      const rung = details.getObjectByName("rung-1")!;
      expect(details.getObjectByName("rail-left")).toBeUndefined();
      const rungSize = new Box3().setFromObject(rung).getSize(new Vector3());
      expect(rungSize.z).toBeGreaterThan(0.7);
      expect(rungSize.y).toBeLessThan(0.08);
      expect(rungSize.x).toBeLessThan(0.1);
      expect(rung.visible).toBe(true);
      const rail = BASE_BRICKS.filter((brick) => brick.componentId === components[0].id);
      for (const { index } of rail) art.setBrick(index, false);
      expect(rung.visible).toBe(false);
      for (const { index } of rail) art.setBrick(index, true);
      expect(rung.visible).toBe(true);
      art.setVisible(false);
      expect(details.visible).toBe(false);
      art.setVisible(true);
    }
  });

  it("tints only the HQ unit plates and removes the radar with its mounting bricks", () => {
    const scene = new Scene();
    const art = new BaseBuildingArt(scene, facadeKit, (color) => new MeshToonMaterial({ color }), () => true, { hq: hq.scene });
    for (const team of [1, 2]) {
      const id = `base-${team}-hq`;
      const details = scene.getObjectByName(`${id}-details`)!;
      const plate = details.getObjectByName("office-front-pier-left_unit_plate");
      if (!(plate instanceof Mesh) || !(plate.material instanceof MeshToonMaterial)) throw new Error("Missing HQ unit plate");
      expect(plate.material.color.getHex()).toBe(team === 1 ? 0x4c83a8 : 0xb66056);
      const radar = details.getObjectByName("RadarReflector_-_Weathered_steel")!;
      const tiles = details.getObjectByName("roof_pantiles_01-01")!;
      const mount = BASE_BRICKS.filter(({ componentId }) => componentId === `${id}-radar-mount`);
      expect(radar.visible).toBe(true);
      for (const { index } of mount) art.setBrick(index, false);
      expect(radar.visible).toBe(false);
      expect(tiles.visible).toBe(true);
      for (const { index } of mount) art.setBrick(index, true);
      expect(radar.visible).toBe(true);
    }
  });

  it("keeps kit cladding on the towers and depots", () => {
    const sample = (id: string) => BASE_BRICKS.find(({ componentId }) => componentId === id)!.index;
    const templates = {
      "tower-west": "TowerPanel", "tower-east": "TowerPanel",
      ammo: "AmmoPanel", health: "MedicalPanel",
    };
    const samples = new Map(BASE_BUILDINGS.flatMap(({ id, site }) => site.name === "outpost" || site.name === "hq" ? [] :
      [[sample(`${id}-0-front-header`), templates[site.name]] as const]));
    const scene = new Scene();
    const art = new BaseBuildingArt(scene, facadeKit, (color) => new MeshToonMaterial({ color }),
      (index) => !samples.has(index));
    const meshes = scene.children.filter((node): node is InstancedMesh => node instanceof InstancedMesh);
    const triangles = meshes.reduce((sum, mesh) =>
      sum + mesh.count * (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3, 0);
    expect(meshes.length).toBeLessThanOrEqual(40);
    expect(triangles).toBeLessThanOrEqual(400_000);
    const visible = (mesh: InstancedMesh) => {
      const matrix = new Matrix4();
      let total = 0;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        if (matrix.determinant() !== 0) total++;
      }
      return total;
    };
    const baseline = meshes.map(visible);
    for (const [brick, template] of samples) {
      art.setBrick(brick, true);
      expect(meshes.some((mesh, i) => mesh.name.startsWith(`${template}:`) && visible(mesh) > baseline[i])).toBe(true);
      art.setBrick(brick, false);
      expect(meshes.map(visible)).toEqual(baseline);
    }
  });

  it.each(["hq", "outpost"] as const)("matches the authored %s GLB structure to gameplay on both teams", (kind) => {
    const sourceAsset = kind === "hq" ? hq : outpost;
    sourceAsset.scene.updateMatrixWorld(true);
    for (const { id, site, team, parts } of BASE_BUILDINGS.filter(({ site }) => site.name === kind)) {
      const side = team === 1 ? -1 : 1;
      const placement = new Matrix4().makeScale(1, 1, side).setPosition(site.x, 0, site.z * side);
      for (const part of parts) {
        const source = sourceAsset.scene.getObjectByName(part.id.slice(id.length + 1));
        if (!(source instanceof Mesh)) throw new Error(`Missing exported mesh: ${part.id}`);
        const bounds = new Box3().setFromBufferAttribute(source.geometry.getAttribute("position"))
          .applyMatrix4(placement.clone().multiply(source.matrixWorld));
        const box = brickBounds(part);
        expect(bounds.min.toArray()).toEqual([box.minX, box.minY, box.minZ].map((value) => expect.closeTo(value, 4)));
        expect(bounds.max.toArray()).toEqual([box.maxX, box.maxY, box.maxZ].map((value) => expect.closeTo(value, 4)));
      }
    }
  });

  it("updates only the damaged outpost detail", () => {
    const scene = new Scene();
    const post = BASE_BRICKS.find((brick) => {
      const { minY, maxY } = brickBounds(brick);
      return brick.componentId === "base-1-outpost-canopy-fore-post" && minY < 0.56 && maxY > 0.56;
    })!;
    const art = new BaseBuildingArt(scene, facadeKit, (color) => new MeshToonMaterial({ color }),
      (index) => index !== post.index, { outpost: outpost.scene });
    const detailGroups = [1, 2].map((team) => scene.getObjectByName(`base-${team}-outpost-details`)!);
    expect(detailGroups[0].getObjectByName("main-roof")).toBeUndefined();
    const hidden = () => detailGroups.map((group) => group.children.filter(({ visible }) => !visible).map(({ name }) => name));
    expect(hidden()).toEqual([[expect.stringMatching(/fore_warning_band/)], []]);
    art.setBrick(post.index, true);
    expect(hidden()).toEqual([[], []]);
    art.setBrick(post.index, false);
    expect(hidden()).toEqual([[expect.stringMatching(/fore_warning_band/)], []]);
  });

  it("keeps all exported pantiles flush with the sloped deck and the caps centered over the ridge", () => {
    outpost.scene.updateMatrixWorld(true);
    const { id, parts } = BASE_BUILDINGS.find(({ site }) => site.name === "outpost")!;
    const vertex = new Vector3();
    for (const name of ["main-roof", "main-roof-east", "side-canopy"]) {
      const { roll = 0, size } = parts.find(({ id: partId }) => partId === `${id}-${name}`)!;
      const deck = outpost.scene.getObjectByName(name)!;
      const center = deck.getWorldPosition(new Vector3());
      const normal = new Vector3(-Math.sin(roll), Math.cos(roll), 0);
      const tiles = deck.children.filter((node): node is Mesh =>
        node instanceof Mesh && node.name.startsWith(`${name}_pantiles_`));
      expect(tiles.length).toBeGreaterThan(0);
      for (const tile of tiles) {
        const vertices = tile.geometry.getAttribute("position");
        let min = Infinity;
        let max = -Infinity;
        for (let i = 0; i < vertices.count; i++) {
          const height = vertex.fromBufferAttribute(vertices, i).applyMatrix4(tile.matrixWorld).sub(center).dot(normal);
          min = Math.min(min, height);
          max = Math.max(max, height);
        }
        expect(min, tile.name).toBeGreaterThan(size[1] / 2 - 0.002);
        expect(max, tile.name).toBeLessThan(size[1] / 2 + 0.07);
      }
    }

    const west = outpost.scene.getObjectByName("main-roof")!;
    const east = outpost.scene.getObjectByName("main-roof-east")!;
    const ridgeX = (west.getWorldPosition(new Vector3()).x + east.getWorldPosition(new Vector3()).x) / 2;
    const caps = west.children.filter(({ name }) => name.startsWith("Clay_ridge_cap_"));
    expect(caps.length).toBeGreaterThan(0);
    for (const cap of caps) {
      const { min, max } = new Box3().setFromObject(cap, true);
      expect((min.x + max.x) / 2, cap.name).toBeCloseTo(ridgeX, 3);
      expect(max.x - min.x, cap.name).toBeLessThan(0.35);
    }
  });

  it("removes only the plinth section attached to a damaged wall brick on either outpost", () => {
    const scene = new Scene();
    const art = new BaseBuildingArt(scene, facadeKit, (color) => new MeshToonMaterial({ color }), () => true, { outpost: outpost.scene });
    scene.updateMatrixWorld(true);
    for (const team of [1, 2]) {
      const id = `base-${team}-outpost`;
      const detail = scene.getObjectByName(`${id}-details`)!;
      const section = detail.getObjectByName("entry-west-pier_clay_plinth_01")!;
      const neighbor = detail.getObjectByName("entry-west-pier_clay_plinth_02")!;
      const { x, y, z } = section.getWorldPosition(new Vector3());
      const brick = BASE_BRICKS.find((candidate) => {
        if (candidate.componentId !== `${id}-entry-west-pier`) return false;
        const { minX, maxX, minY, maxY, minZ, maxZ } = brickBounds(candidate);
        return x > minX && x < maxX && y > minY && y < maxY && z > minZ && z < maxZ;
      })!;
      art.setBrick(brick.index, false);
      expect(section.visible).toBe(false);
      expect(neighbor.visible).toBe(true);
      art.setBrick(brick.index, true);
      expect(section.visible).toBe(true);
    }
  });

  it("places profiled clay pantiles above the roof and hides only the broken course section", () => {
    const scene = new Scene();
    const finish = (color: Color | number | string) => new MeshToonMaterial({ color });
    const bricks = new BrickRenderer(scene, BASE_BRICKS, () => 0xffffff, finish(0xffffff), finish(0xffffff));
    const opaque = BASE_BRICKS.filter(({ kind }) => kind !== "pane");
    try {
      const art = new BaseBuildingArt(scene, facadeKit, finish, () => true, { outpost: outpost.scene });
      scene.updateMatrixWorld(true);
      for (const team of [1, 2]) {
        const id = `base-${team}-outpost`;
        const detail = scene.getObjectByName(`${id}-details`)!;
        const tile = detail.getObjectByName("main-roof_pantiles_1-1");
        const neighbor = detail.getObjectByName("main-roof_pantiles_1-2");
        if (!(tile instanceof Mesh) || !neighbor) throw new Error(`Missing clay roofing on ${id}`);
        const origin = tile.getWorldPosition(new Vector3());
        const ray = new Raycaster(origin.add(new Vector3(0, 0.6, 0.06)), new Vector3(0, -1, 0), 0, 0.7);
        const [deck] = ray.intersectObject(bricks.mesh);
        const [clay] = ray.intersectObject(tile);
        expect(clay.distance).toBeLessThan(deck.distance);
        const roofBrick = opaque[deck.instanceId!];
        expect(roofBrick.componentId).toBe(`${id}-main-roof`);
        art.setBrick(roofBrick.index, false);
        expect(tile.visible).toBe(false);
        expect(neighbor.visible).toBe(true);
        art.setBrick(roofBrick.index, true);
        expect(tile.visible).toBe(true);
      }
    } finally { bricks.dispose(); }
  });

  it("shows yellow caution stripes and small, separately tinted team plates on both outposts", () => {
    const scene = new Scene();
    const gradient = new DataTexture();
    const finish = createToonMaterialFactory(gradient);
    const bricks = new BrickRenderer(scene, BASE_BRICKS, () => 0xffffff, finish(0xffffff), finish(0xffffff, { transparent: true }));
    try {
      new BaseBuildingArt(scene, facadeKit, finish, () => true, { outpost: outpost.scene });
      scene.updateMatrixWorld(true);
      for (const team of [1, 2]) {
        const detail = scene.getObjectByName(`base-${team}-outpost-details`)!;
        for (const face of ["Entry", "Rear"]) {
          const sign = detail.getObjectByName(`${face}_unit_plate_paint`);
          if (!(sign instanceof Mesh) || !(sign.material instanceof MeshToonMaterial)) {
            throw new Error(`Missing ${face.toLowerCase()} team plate for team ${team}`);
          }
          expect(sign.material.color.getHex()).toBe(team === 1 ? 0x4c83a8 : 0xb66056);
          expect(new Box3().setFromObject(sign).getSize(new Vector3()).x).toBeLessThan(0.35);

          const mark = detail.getObjectByName(`${face}_caution_stripes`);
          const plate = detail.getObjectByName(`${face}_caution_plate`);
          if (!(mark instanceof Mesh) || !(mark.material instanceof MeshToonMaterial) || !(plate instanceof Mesh)) {
            throw new Error(`Missing ${face.toLowerCase()} outpost caution plate for team ${team}`);
          }
          expect(mark.material).not.toBe(plate.material);
          const hue = mark.material.color.getHSL({ h: 0, s: 0, l: 0 });
          expect(hue.h).toBeGreaterThan(0.08);
          expect(hue.h).toBeLessThan(0.18);
          expect(hue.s).toBeGreaterThan(0.7);

          const partId = `base-${team}-outpost-${face === "Entry" ? "entry" : "observation"}-west-pier`;
          const pier = BASE_BUILDINGS.flatMap(({ parts }) => parts).find(({ id }) => id === partId)!;
          const bounds = new Box3().setFromObject(mark);
          expect(bounds.getSize(new Vector3()).x).toBeGreaterThan(0.3);
          const origin = bounds.getCenter(new Vector3());
          expect(origin.x).toBeCloseTo(pier.position[0], 4);
          expect(origin.y).toBeCloseTo(pier.position[1], 4);
          const direction = face === "Entry" ? Math.sign(origin.z) : -Math.sign(origin.z);
          origin.z -= direction;
          for (const offset of [-0.078, 0.078]) {
            const ray = new Raycaster(origin.clone().add(new Vector3(0, offset, 0)), new Vector3(0, 0, direction));
            const [stripeHit] = ray.intersectObject(mark);
            expect(stripeHit?.distance).toBeLessThan(ray.intersectObject(plate)[0].distance);
            expect(ray.intersectObject(plate)[0].distance).toBeLessThan(ray.intersectObject(bricks.mesh)[0].distance);
          }
        }
      }
    } finally {
      bricks.dispose();
      gradient.dispose();
    }
  });

  it("keeps the window trim on its supporting bricks and the lit lens distinct from its hood", () => {
    const scene = new Scene();
    const gradient = new DataTexture();
    try {
      const art = new BaseBuildingArt(scene, facadeKit, createToonMaterialFactory(gradient), () => true, { outpost: outpost.scene });
      scene.updateMatrixWorld(true);
      for (const team of [1, 2]) {
        const id = `base-${team}-outpost`;
        const detail = scene.getObjectByName(`${id}-details`)!;
        const jamb = detail.getObjectByName("Observation_west_jamb_2")!;
        const head = detail.getObjectByName("Observation_head_trim_2")!;
        const [x, y, z] = jamb.getWorldPosition(new Vector3());
        const brick = BASE_BRICKS.find((candidate) => {
          if (candidate.componentId !== `${id}-observation-west-pier`) return false;
          const bounds = brickBounds(candidate);
          return x > bounds.minX && x < bounds.maxX && y > bounds.minY && y < bounds.maxY;
        })!;
        const window = detail.children.filter(({ name }) => name.startsWith("Observation_"));
        const sightline = new Raycaster(new Vector3(0.2, 1.45, z + Math.sign(z)), new Vector3(0, 0, -Math.sign(z)), 0, 1.5);
        expect(sightline.intersectObjects(window)).toHaveLength(0);
        art.setBrick(brick.index, false);
        expect(jamb.visible).toBe(false);
        expect(head.visible).toBe(true);

        const conduit = detail.getObjectByName("Incoming_conduit_3")!;
        const westPier = BASE_BUILDINGS.find((building) => building.id === id)!.parts
          .find((part) => part.id === `${id}-entry-west-pier`)!;
        const bounds = brickBounds(westPier);
        const conduitX = conduit.getWorldPosition(new Vector3()).x;
        expect(conduitX).toBeGreaterThan(bounds.minX);
        expect(conduitX).toBeLessThan(bounds.maxX);

        const lens = detail.getObjectByName("Entry_light_lens");
        const hood = detail.getObjectByName("Entry_light_hood");
        if (!(lens instanceof Mesh) || !(lens.material instanceof MeshToonMaterial) ||
            !(hood instanceof Mesh) || !(hood.material instanceof MeshToonMaterial)) throw new Error(`Missing entry fixture for team ${team}`);
        expect(lens.material.emissive.r * lens.material.emissiveIntensity).toBeGreaterThan(1);
        expect(hood.material.emissive.getHex()).toBe(0);
      }
    } finally {
      gradient.dispose();
    }
  });

  it("exports the observation glass as translucent in the outpost preview", () => {
    const pane = outpost.scene.getObjectByName("observation-window-pane");
    if (!(pane instanceof Mesh) || !("opacity" in pane.material) || !pane.material.transparent) {
      throw new Error("Missing translucent observation pane");
    }
    expect(pane.material.opacity).toBeGreaterThan(0);
    expect(pane.material.opacity).toBeLessThan(1);
  });

  it.each([
    ["base-1-hq-office-front-window-pane", "base-1-hq-office-front-window-frame-top"],
    ["base-2-outpost-observation-window-pane", "base-2-outpost-observation-sill"],
  ])("hides and restores the translucent %s independently from its frame", (paneId, frameId) => {
    const scene = new Scene();
    const translucent = new MeshToonMaterial({ transparent: true, opacity: 0.42 });
    const render = new BrickRenderer(scene, BASE_BRICKS, () => 0xffffff, new MeshToonMaterial(), translucent);
    try {
      const { index, maxIntegrity, position: [x, y, z] } = BASE_BRICKS.find(({ componentId }) => componentId === paneId)!;
      const frame = BASE_BRICKS.find(({ componentId }) => componentId === frameId)!;
      const panes = render.paneMesh!;
      const ray = new Raycaster(new Vector3(x, y, z + 1), new Vector3(0, 0, -1), 0, 2);
      expect(panes.material).toBe(translucent);
      expect(ray.intersectObject(panes).length).toBeGreaterThan(0);
      render.setBrick(index, 0);
      expect(render.isVisible(index)).toBe(false);
      expect(ray.intersectObject(panes)).toHaveLength(0);
      expect(render.isVisible(frame.index)).toBe(true);
      render.setBrick(index, maxIntegrity);
      expect(ray.intersectObject(panes).length).toBeGreaterThan(0);
    } finally { render.dispose(); }
  });
});
