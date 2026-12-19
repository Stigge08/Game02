import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const macBlender = "/Applications/Blender.app/Contents/MacOS/Blender";

const blender = process.env.BLENDER_BIN
  || (process.platform === "darwin" && existsSync(macBlender) ? macBlender : "blender");

const args = [
  "--background",
  "--python-exit-code", "1",
  "--python", "scripts/blender/build_terrain_materials.py",
  "--",
  ...process.argv.slice(2),
];

console.log(`Generating terrain materials with Blender: ${blender}`);
const result = spawnSync(blender, args, {
  cwd: root,
  stdio: "inherit",
});

if (result.error) {
  if (result.error.code === "ENOENT") {
    console.error(
      process.env.BLENDER_BIN
        ? `Could not find Blender at BLENDER_BIN="${process.env.BLENDER_BIN}". Check that the path points to the Blender executable.`
        : "Could not find Blender. On macOS, install Blender in /Applications/Blender.app or set BLENDER_BIN to its executable path.",
    );
  } else {
    console.error(`Could not start Blender: ${result.error.message}`);
  }
  process.exit(1);
}

if (result.signal) {
  console.error(`Blender terminated by signal ${result.signal}.`);
  process.exit(1);
}

process.exit(result.status ?? 1);
