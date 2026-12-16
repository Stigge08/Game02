import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const exporters = new Map([
  ["art/environment/field-outpost/field-outpost.blend", "export_destructible_building.py"],
  ["art/environment/radar-hq/radar-hq.blend", "export_destructible_building.py"],
]);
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
  const exporter = exporters.get(source);
  if (!exporter) {
    console.error(`Skipped ${source}: no safe exporter; source left untouched.`);
    process.exitCode = 1;
    continue;
  }
  console.log(`Exporting ${source}`);
  const result = spawnSync(blender, [
    "--background", source, "--python-exit-code", "1",
    "--python", `scripts/blender/${exporter}`,
  ], { cwd: root, stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`Export failed for ${source}: ${result.error?.message ?? (result.signal || `exit ${result.status}`)}`);
    process.exitCode = 1;
  }
}
