// Local testing uses the same server-backed gameplay as remote play.
import { spawn } from "node:child_process";

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const children = ["server", "dev"].map((script) =>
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

console.log("\nOpen the Vite URL below. All gameplay uses the local game server; no URL flag is needed.\n");
