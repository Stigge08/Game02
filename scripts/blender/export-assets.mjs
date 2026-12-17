import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const git = (...args) => execFileSync("git", [...args, "--", "art/"], {
  cwd: root,
  encoding: "utf8",
}).split("\0").filter((path) => path.endsWith(".blend"));

const changed = new Set([
  ...git("diff", "HEAD", "--name-only", "--diff-filter=ACMRT", "-z"),
  ...git("ls-files", "--others", "--exclude-standard", "-z"),
]);
const macBlender = "/Applications/Blender.app/Contents/MacOS/Blender";
const blender = process.env.BLENDER_BIN || (existsSync(macBlender) ? macBlender : "blender");

if (changed.size === 0) console.log("No uncommitted Blender asset edits to export.");
for (const source of [...changed].sort()) {
  if (!source.startsWith("art/environment/")) {
    console.error(`Skipped ${source}: only environment assets have a destructible-building exporter.`);
    process.exitCode = 1;
    continue;
  }
  console.log(`Exporting destructible environment asset ${source}`);
  const result = spawnSync(blender, [
    "--background", source, "--python-exit-code", "1",
    "--python", "scripts/blender/export_destructible_building.py",
  ], { cwd: root, stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`Export failed for ${source}: ${result.error?.message ?? (result.signal || `exit ${result.status}`)}`);
    process.exitCode = 1;
  }
}

if (process.exitCode !== 1) {
  const generated = spawnSync(process.execPath, ["scripts/blender/generate-structure-catalog.mjs"], {
    cwd: root, stdio: "inherit",
  });
  if (generated.status !== 0) process.exitCode = generated.status ?? 1;
}
