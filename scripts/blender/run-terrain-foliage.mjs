import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const macBlender = "/Applications/Blender.app/Contents/MacOS/Blender";
const blender = process.env.BLENDER_BIN
  || (process.platform === "darwin" && existsSync(macBlender) ? macBlender : "blender");
const result = spawnSync(blender, [
  "--background", "--python-exit-code", "1",
  "--python", "scripts/blender/build_terrain_foliage.py",
], { cwd: root, stdio: "inherit" });

if (result.error) {
  console.error(result.error.code === "ENOENT"
    ? "Could not find Blender. Install it in /Applications/Blender.app or set BLENDER_BIN to its executable."
    : `Could not start Blender: ${result.error.message}`);
  process.exit(1);
}
if (result.signal) {
  console.error(`Blender terminated by signal ${result.signal}.`);
  process.exit(1);
}
process.exit(result.status ?? 1);
