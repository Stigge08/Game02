// Starts the game server and the Vite dev server together for online play.
import { spawn } from "node:child_process";

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const children = ["server", "dev"].map((script) =>
  spawn(npm, ["run", script], { stdio: "inherit" }),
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

console.log("\nOnline play: open the Vite URL below with ?online=1 appended, in two tabs.\n");
