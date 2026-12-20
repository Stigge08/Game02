import type { RuntimeMapDefinition, RuntimeMapMode } from "../../shared/runtimeMap.js";
import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM } from "../../shared/playSession.js";
import { convertCustomMapToRuntime } from "../adapters/runtimeMapConversion.js";
import { parseCustomMap, type CustomMapData } from "./mapEditorData.js";

export function playtestSnapshot(draft: CustomMapData, mode: RuntimeMapMode): RuntimeMapDefinition {
  // A fresh identity prevents matching a live deployment or an earlier damaged room.
  const snapshot = parseCustomMap(structuredClone(draft));
  snapshot.id = "playtest-" + crypto.randomUUID();
  return convertCustomMapToRuntime(snapshot, mode);
}

export function playtestUrl(href: string, runtime: RuntimeMapDefinition): string {
  const url = new URL(href);
  const server = url.searchParams.get("server");
  url.search = "";
  url.hash = "";
  if (server) url.searchParams.set("server", server);
  if (runtime.mode === "checkpoint") url.searchParams.set("mode", CHECKPOINT_ROOM);
  if (runtime.mode === "base-destruction") url.searchParams.set("mode", BASE_DESTRUCTION_ROOM);
  url.searchParams.set("deployMap", "custom:" + runtime.id);
  return url.href;
}

type Preview = {
  runtime: RuntimeMapDefinition;
  ready: () => void;
  exit: (error?: string) => void;
  disconnect?: () => Promise<void>;
};
type PreviewFrame = HTMLIFrameElement & { editorPreview?: Preview };

// The same-origin game instance receives the snapshot in memory. Neither the
// map library nor the editor tab's session recovery token belongs to this room.
export function currentEditorPreview(): Preview | undefined {
  return (window.frameElement as PreviewFrame | null)?.editorPreview;
}

export function openEditorPlaytest(runtime: RuntimeMapDefinition, onReturn: (error?: string) => void) {
  // Chromium rejects pointer lock for a frame inside a modal <dialog>.
  // Keep the host inert instead, leaving the game frame eligible for capture.
  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", "Editor playtest");
  const background = Array.from(document.querySelectorAll<HTMLElement>("#game, .map-editor"))
    .filter(element => !element.inert);
  dialog.className = "editor-playtest";
  const frame: PreviewFrame = document.createElement("iframe");
  frame.title = "Playtest " + runtime.name;
  const back = document.createElement("button");
  back.type = "button";
  back.textContent = "RETURN TO EDITOR · ESC";
  const loading = document.createElement("span");
  loading.textContent = "Loading playtest…";
  let closing = false;
  const exit = async (error?: string) => {
    if (closing) return;
    closing = true;
    clearTimeout(timeout);
    back.disabled = true;
    const disconnect = frame.editorPreview?.disconnect;
    if (disconnect) {
      // A transport failure must never trap the user outside the editor.
      try {
        await Promise.race([disconnect(), new Promise(resolve => setTimeout(resolve, 1200))]);
      } catch (reason) { console.warn("Playtest disconnect failed", reason); }
    }
    delete frame.editorPreview;
    for (const element of background) element.inert = false;
    dialog.remove();
    document.documentElement.classList.remove("editor-playtesting");
    onReturn(error);
  };
  const timeout = window.setTimeout(() => void exit("Playtest timed out connecting to the server."), 90000);
  frame.editorPreview = { runtime, exit, ready() {
    clearTimeout(timeout);
    loading.remove();
    frame.focus();
  } };
  back.onclick = () => void exit();

  frame.src = playtestUrl(location.href, runtime);
  dialog.append(frame, loading, back);
  document.body.append(dialog);
  document.documentElement.classList.add("editor-playtesting");
  for (const element of background) element.inert = true;
  back.focus();
  return exit;
}
