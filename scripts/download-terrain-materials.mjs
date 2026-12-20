import { readFile, mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = path.join(root, "art/environment/terrain-materials/textures");
const manifest = JSON.parse(await readFile(path.join(outputDir, "../manifest.json"), "utf8"));
const resolution = "2k";
const verifyOnly = process.argv.includes("--verify");
const maps = [["diff", "baseColor"], ["nor_gl", "normal"], ["rough", "roughness"]];

function validatePng(bytes, label) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(signature)) {
    throw new Error(`Downloaded file is not a valid PNG: ${label}`);
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width !== 2048 || height !== 2048) {
    throw new Error(`Expected a 2048x2048 PNG for ${label}, received ${width}x${height}`);
  }
}

async function download(url, destination) {
  if (verifyOnly) {
    validatePng(await readFile(destination), destination);
    return;
  }
  const temporary = `${destination}.download`;
  try {
    const response = await fetch(url, { headers: { "User-Agent": "Game02-terrain-asset-downloader/1.0" } });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    validatePng(bytes, url);
    await writeFile(temporary, bytes);
    await rename(temporary, destination);
    console.log(`Downloaded ${path.basename(destination)} (${(bytes.length / 1024 / 1024).toFixed(1)} MiB)`);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

await mkdir(outputDir, { recursive: true });
const jobs = manifest.materials.flatMap((asset) => maps.map(([suffix, key]) => {
  const filename = path.basename(asset[key]);
  const url = `https://dl.polyhaven.org/file/ph-assets/Textures/png/${resolution}/${asset.sourceAsset}/${asset.sourceAsset}_${suffix}_${resolution}.png`;
  return { filename, url, destination: path.join(outputDir, filename), asset };
}));

console.log(verifyOnly ? "Checking local textures." : "Downloading CC0 terrain PBR maps from Poly Haven (2K PNG).");
console.log("Maps: diffuse/albedo, OpenGL normal, roughness. No runtime network requests are used.");
const results = await Promise.allSettled(jobs.map((job) => download(job.url, job.destination)));
const failures = results.flatMap((result, index) => result.status === "rejected"
  ? [{ filename: jobs[index].filename, reason: result.reason instanceof Error ? result.reason.message : String(result.reason) }]
  : []);

if (failures.length) {
  console.error("\nOne or more downloads failed. Existing files were not replaced unless their download completed and passed validation.");
  for (const failure of failures) console.error(`- ${failure.filename}: ${failure.reason}`);
  process.exitCode = 1;
} else {
  console.log(`\nAll ${jobs.length} terrain maps validated.`);
  console.log("Review the visual result in-game before removing the legacy Blender generator or its fallback.");
}
