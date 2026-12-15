// Local testing uses the same server-backed gameplay as remote play.
import { spawn } from "node:child_process";

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const lan = process.argv.includes("--lan");
const children = ["server", lan ? "dev:remote" : "dev"].map((script) =>
  spawn(npm, ["run", script], {
    stdio: "inherit",
    env: { ...process.env, ...(script === "server" ? { GAME02_DEVELOPMENT_SCENARIOS: "1" } : {}) },
  }),
);

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill("SIGTERM");
  process.exitCode = code;
}

for (const child of children) child.on("exit", (code) => stop(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop());

console.log(lan
  ? "\nLAN access enabled. Open a Network URL below on a device on the same network."
    + "\nAnyone who can reach the game server can join; only use trusted networks.\n"
  : "\nOpen the Vite URL below. All gameplay uses the local game server; no URL flag is needed.\n");
