import { Vector3, type Material } from "three";
import type { MapTerrainDecorationKind } from "../../../../shared/mapTerrainDecoration.js";

const time = { value: 0 };
const range = { value: 62 };
type Point = { x:number; y:number; z:number };
const contacts = Array.from({length: 5}, () => new Vector3(0,-10000,0));
const distances = new Float32Array(contacts.length);

export function setGrassContacts(camera: Point, local?: Point, others?: Iterable<Point>) {
  distances.fill(range.value ** 2);
  for (const p of contacts) p.set(0,-10000,0);
  if (local) contacts[0].copy(local);
  if (!others) return;
  for (const p of others) {
    const d = (p.x-camera.x)**2 + (p.z-camera.z)**2;
    let slot = 1;
    for (let i=2;i<contacts.length;i++) if (distances[i]>distances[slot]) slot=i;
    if (d >= distances[slot]) continue;
    distances[slot] = d;
    contacts[slot].copy(p);
  }
}

export function updateVegetationWind(seconds: number, distance: number) {
  time.value = seconds;
  range.value = distance;
  for (const p of contacts) p.set(0,-10000,0);
}

export function bindVegetationWind(material: Material, kind: MapTerrainDecorationKind) {
  if (kind === "rock") return;
  const tree = kind === "pine" || kind === "broadleaf" || kind === "palm";
  const ground = !tree && kind !== "bush";
  const stiffness = tree ? "0.019" : ground ? "0.38" : "0.072";
  material.customProgramCacheKey = () => "vegetation-wind-" + kind;
  material.onBeforeCompile = shader => {
    shader.uniforms.windSeconds = time;
    shader.uniforms.grassRange = range;
    shader.uniforms.grassContacts = { value: contacts };
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      outgoingLight *= vec3(.83,.85,.82);
      #include <opaque_fragment>
    `);
    shader.vertexShader = `
      uniform float windSeconds;
      uniform float grassRange;
      uniform vec3 grassContacts[5];
    ` + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 rootXZ = (modelMatrix * instanceMatrix[3]).xz;
        float wave = dot(rootXZ, vec2(.32, .15)) - windSeconds * 1.65;
        float gust = .42 + .37 * sin(wave) + .21 * sin(wave * 2.37 + rootXZ.y * .51);
        float h = max(0., position.y);
        float bend = h * smoothstep(0., ${tree ? "5.0" : ".55"}, h) * ${stiffness};
        // Undo the random yaw and slope rotation. The instance transform restores scale.
        mat3 basis = mat3(instanceMatrix);
        vec3 wind = vec3(.91, 0., .41) * gust * bend;
        ${ground ? `
          vec3 base = (modelMatrix * instanceMatrix * vec4(position.x,0.,position.z,1.)).xyz;
          if (distance(rootXZ, cameraPosition.xz) < grassRange + 2.) {
            for (int i=0; i<5; i++) {
              vec3 delta = base - grassContacts[i];
              float contact = 1. - smoothstep(.08,.81,length(delta));
              wind.xz += delta.xz / max(.06,length(delta.xz)) * contact * h * .53;
              wind.y -= contact * h * .21;
            }
          }
        ` : ""}
        transformed += (wind * basis) / length(basis[0]);
        ${ground && kind !== "tall" ? `
          float d = distance(cameraPosition.xz, rootXZ);
          transformed *= 1. - smoothstep(grassRange * .68, grassRange, d);
        ` : ""}
      #endif
    `);
  };
}
