import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM } from "../../shared/playSession";
import { BASE_BRICK_IDS, BASE_DESTRUCTION_MAP, BASE_DRAW, baseStandingPercent } from "../../shared/baseDestruction";
import { CHECKPOINT_MAP, CHECKPOINT_RULES, type CheckpointResult } from "../../shared/checkpoint";
import { TRAINING_RANGE_MAP } from "../../shared/arena";
import type { GameState } from "../../shared/gameState";
import { MapPreview } from "./mapPreview.js";
import { DeploySelectionState } from "./deploySelection.js";
import { parseCustomMap } from "./mapEditorData.js";
import { convertCustomMapToRuntime } from "../adapters/runtimeMapConversion.js";
import { RUNTIME_MAP_LIMITS, type RuntimeMapDefinition, type RuntimeMapMode } from "../../shared/runtimeMap.js";

type ElementOf = <T extends Element>(selector: string) => T;

export function getPlayMode(search: string): string | undefined {
  const mode = new URLSearchParams(search).get("mode");
  return mode === CHECKPOINT_ROOM || mode === BASE_DESTRUCTION_ROOM ? mode : undefined;
}

export type PlayMap = typeof TRAINING_RANGE_MAP | typeof CHECKPOINT_MAP | typeof BASE_DESTRUCTION_MAP;

export function getMapsForMode(mode: string | undefined): readonly PlayMap[] {
  if (mode === CHECKPOINT_ROOM) return [CHECKPOINT_MAP];
  if (mode === BASE_DESTRUCTION_ROOM) return [BASE_DESTRUCTION_MAP];
  return [TRAINING_RANGE_MAP];
}

export function getMapForMode(mode: string | undefined, preferredMapId?: string): PlayMap {
  const maps = getMapsForMode(mode);
  return maps.find((map) => map.id === preferredMapId) ?? maps[0]!;
}

function getModeId(mode: string | undefined): string {
  return mode ?? "training";
}

export class PlaySessionMenu {
  private readonly score;
  private readonly notice;
  private readonly restart;
  private readonly results;
  private readonly resultScore;
  private readonly resultBases;
  private readonly resultPlayers;
  private readonly resultNext;
  private readonly resultRestart;
  private readonly baseBoard;
  private readonly baseBars;
  private readonly baseValues;
  private readonly baseStatus;
  private readonly mapSelection;
  private readonly mapSelectionTitle;
  private readonly mapSelectionCount;
  private readonly mapCard;
  private readonly mapName;
  private readonly mapDescription;
  private readonly mapSummary;
  private readonly selectMapButton: HTMLButtonElement;
  private readonly importCustomMapButton: HTMLButtonElement;
  private readonly customMapFile: HTMLInputElement;
  private readonly onRuntimeMapSelected?: (map: RuntimeMapDefinition | undefined) => void;
  private selectedRuntimeMap?: RuntimeMapDefinition;
  private readonly changeMapButton: HTMLButtonElement;
  private readonly selectedMapActions: HTMLElement;
  private readonly classSelection: HTMLElement;
  private selection = new DeploySelectionState([]);
  private readonly onDeployAvailabilityChange?: () => void;
  private mapPreview?: MapPreview;
  readonly browseMode: (mode: string | undefined) => void;
  private baseRound?: GameState["round"];
  private checkpointHost = false;
  private shownResult?: number;

  get ended(): boolean { return this.shownResult !== undefined; }
  get mapSelected(): boolean { return this.selection.step === "class"; }
  get selectedMapId(): string | undefined { return this.selection.selectedMapId; }
  get resultsOpen(): boolean { return this.results.open; }
  get baseVictory(): GameState["round"] | undefined {
    const round = this.baseRound;
    if (this.resultsOpen && (round?.winner === 1 || round?.winner === 2)) return round;
  }

  constructor(
    get: ElementOf,
    mode: string | undefined,
    returnToDeploy: () => void,
    restartRound: () => void,
    onDeployAvailabilityChange?: () => void,
    onRuntimeMapSelected?: (map: RuntimeMapDefinition | undefined) => void,
  ) {
    this.onDeployAvailabilityChange = onDeployAvailabilityChange;
    this.onRuntimeMapSelected = onRuntimeMapSelected;
    this.score = get<HTMLElement>("#checkpoint-score");
    this.notice = get<HTMLElement>("#session-notice");
    this.restart = get<HTMLButtonElement>("#restart-checkpoint");
    this.results = get<HTMLDialogElement>("#checkpoint-results");
    this.resultScore = get<HTMLElement>("#checkpoint-results-score");
    this.resultBases = get<HTMLElement>("#checkpoint-results-bases");
    this.resultPlayers = get<HTMLElement>("#checkpoint-results-players");
    this.resultNext = get<HTMLElement>("#checkpoint-results-next");
    this.resultRestart = get<HTMLButtonElement>("#restart-results");
    this.resultRestart.onclick = restartRound;
    this.baseBoard = get<HTMLElement>("#base-balance");
    this.baseBoard.hidden = mode !== BASE_DESTRUCTION_ROOM;
    this.baseBars = { 1: get<HTMLProgressElement>("#base-blue-bar"), 2: get<HTMLProgressElement>("#base-red-bar") };
    this.baseValues = { 1: get<HTMLElement>("#base-blue-value"), 2: get<HTMLElement>("#base-red-value") };
    this.baseStatus = get<HTMLElement>("#base-round-status");
    this.mapSelection = get<HTMLElement>("#map-selection");
    this.mapSelectionTitle = get<HTMLElement>("#map-selection-title");
    this.mapSelectionCount = get<HTMLElement>("#map-selection-count");
    this.mapCard = get<HTMLElement>("#map-card");
    this.mapName = get<HTMLElement>("#map-name");
    this.mapDescription = get<HTMLElement>("#map-description");
    this.mapSummary = get<HTMLElement>("#map-summary");
    this.selectMapButton = get<HTMLButtonElement>("#select-map-button");
    this.importCustomMapButton = get<HTMLButtonElement>("#import-custom-map-button");
    this.customMapFile = get<HTMLInputElement>("#custom-map-file");
    this.changeMapButton = get<HTMLButtonElement>("#change-map-button");
    this.selectedMapActions = get<HTMLElement>("#selected-map-actions");
    this.classSelection = get<HTMLElement>("#class-selection");
    const mapPreviewHost = get<HTMLElement>("#map-preview");
    let lastPlayed: string | undefined;
    let lastPlayedMap: string | undefined;
    try {
      lastPlayed = window.localStorage.getItem("blockout.last-play-mode") ?? undefined;
      lastPlayedMap = window.localStorage.getItem("blockout.last-play-map") ?? undefined;
    } catch {
      // Map selection remains available when browser storage is disabled.
    }
    let selectedMap = getMapForMode(mode);
    let selectedMapId = selectedMap.id;
    this.browseMode = (previewMode) => {
    const maps = getMapsForMode(previewMode);
    this.selection = new DeploySelectionState(maps.map(map => map.id));
    selectedMap = getMapForMode(previewMode, lastPlayed === getModeId(previewMode) ? lastPlayedMap : undefined);
    selectedMapId = selectedMap.id;
    this.selectedRuntimeMap = undefined;
    this.onRuntimeMapSelected?.(undefined);
    this.mapSelectionTitle.textContent = "Choose a map";
    this.mapSelectionCount.textContent = `${maps.length} ${maps.length === 1 ? "MAP" : "MAPS"} AVAILABLE`;
    this.mapName.textContent = selectedMap.name;
    this.mapDescription.textContent = selectedMap.description;
    this.mapSummary.replaceChildren(...selectedMap.summary.split("·").map((label) => {
      const tag = document.createElement("span");
      tag.className = "map-summary-tag";
      tag.setAttribute("role", "listitem");
      tag.textContent = label.trim();
      return tag;
    }));
    this.mapCard.setAttribute("aria-label", `${selectedMap.name}. ${selectedMap.description}. Select this map to continue.`);
    this.classSelection.hidden = true;
    this.mapSelection.classList.remove("has-selection");
    this.selectMapButton.hidden = false;
    this.selectMapButton.setAttribute("aria-expanded", "false");
    this.selectedMapActions.hidden = true;
    this.mapSelectionCount.hidden = false;
    this.mapPreview?.dispose();
    this.mapPreview = undefined;
    try {
      this.mapPreview = new MapPreview(mapPreviewHost, previewMode);
    } catch (error) {
      mapPreviewHost.textContent = `3D map preview unavailable: ${error instanceof Error ? error.message : String(error)}`;
    }
    this.mapSelection.hidden = maps.length === 0;
    };
    this.browseMode(mode);
    this.selectMapButton.addEventListener("click", () => this.selectMap(selectedMapId));
    this.changeMapButton.addEventListener("click", () => {
      selectedMapId = selectedMap.id;
      this.changeMap(selectedMap, mode, mapPreviewHost);
    });
    this.importCustomMapButton.addEventListener("click", () => this.customMapFile.click());
    this.customMapFile.addEventListener("change", () => {
      const file = this.customMapFile.files?.[0];
      this.customMapFile.value = "";
      if (!file) return;
      void (async () => {
        try {
          if (file.size > RUNTIME_MAP_LIMITS.maxSerializedBytes) throw new Error("Map file exceeds the configured size limit.");
          const parsed = parseCustomMap(JSON.parse(await file.text()));
          const runtimeMode: RuntimeMapMode = mode === CHECKPOINT_ROOM ? "checkpoint"
            : mode === BASE_DESTRUCTION_ROOM ? "base-destruction" : "training-range";
          const runtime = convertCustomMapToRuntime(parsed, runtimeMode);
          this.selectedRuntimeMap = runtime;
          selectedMapId = `custom:${runtime.id}`;
          this.selection = new DeploySelectionState([selectedMapId]);
          this.mapName.textContent = runtime.name;
          this.mapDescription.textContent = `Imported custom ${runtime.mode} map. The authoritative game server will validate and load this map when the session starts.`;
          this.mapSummary.replaceChildren(...["CUSTOM MAP", runtime.mode.toUpperCase()].map((label) => {
            const tag = document.createElement("span");
            tag.className = "map-summary-tag";
            tag.setAttribute("role", "listitem");
            tag.textContent = label;
            return tag;
          }));
          this.mapCard.setAttribute("aria-label", `${runtime.name}. Custom ${runtime.mode} map.`);
          this.mapPreview?.dispose();
          this.mapPreview = undefined;
          mapPreviewHost.textContent = "CUSTOM MAP · PREVIEW WILL LOAD IN THE GAME";
          this.mapSelectionCount.textContent = "CUSTOM MAP READY";
          this.mapSelectionCount.hidden = false;
          this.mapSelection.classList.remove("has-selection");
          this.mapSelectionTitle.textContent = "Choose a map";
          this.selectMapButton.hidden = false;
          this.selectMapButton.setAttribute("aria-expanded", "false");
          this.selectedMapActions.hidden = true;
          this.classSelection.hidden = true;
          this.onRuntimeMapSelected?.(undefined);
        } catch (error) {
          this.showNotice(`Custom map import failed: ${error instanceof Error ? error.message : String(error)}`);
        }
      })();
    });
    if (mode === BASE_DESTRUCTION_ROOM) get<HTMLElement>("#checkpoint-results-title").textContent = "Base Destruction results";
    get<HTMLButtonElement>("#dismiss-results").onclick = () => {
      this.results.close();
      returnToDeploy();
    };
    this.results.addEventListener("cancel", (event) => {
      event.preventDefault();
      this.results.close();
      returnToDeploy();
    });
    const url = new URL(window.location.href);
    const server = url.searchParams.get("server");
    for (const [view, selector] of [[undefined, "#session-range"],
      [CHECKPOINT_ROOM, "#session-checkpoint"], [BASE_DESTRUCTION_ROOM, "#session-base-destruction"]] as const) {
      const link = get<HTMLAnchorElement>(selector);
      const query = new URLSearchParams();
      if (view) query.set("mode", view);
      if (server) query.set("server", server);
      link.href = url.pathname + (query.size > 0 ? `?${query}` : "");
      if (view === mode) link.setAttribute("aria-current", "page");
      const lastPlayedLabel = link.querySelector<HTMLElement>(".mode-last-played");
      if (lastPlayedLabel) lastPlayedLabel.hidden = (view ?? "training") !== lastPlayed;
    }
    this.score.hidden = mode !== CHECKPOINT_ROOM;
    this.restart.onclick = restartRound;
  }

  selectMap(mapId: string): void {
    if (!this.selection.selectMap(mapId)) return;
    this.mapSelection.classList.add("has-selection");
    this.mapSelectionTitle.textContent = "Selected map";
    this.mapCard.setAttribute("aria-label", `${this.mapName.textContent}. ${this.mapDescription.textContent}. Selected map.`);
    this.mapSelectionCount.hidden = true;
    this.selectMapButton.hidden = true;
    this.selectMapButton.setAttribute("aria-expanded", "true");
    this.selectedMapActions.hidden = false;
    this.classSelection.hidden = false;
    this.classSelection.querySelector<HTMLButtonElement>(".class-option-toggle")?.focus();
    this.onRuntimeMapSelected?.(this.selectedRuntimeMap);
    this.onDeployAvailabilityChange?.();
  }

  private changeMap(map: PlayMap, mode: string | undefined, mapPreviewHost: HTMLElement): void {
    this.selection.changeMap();
    this.selectedRuntimeMap = undefined;
    this.onRuntimeMapSelected?.(undefined);
    this.mapSelection.classList.remove("has-selection");
    this.mapSelectionTitle.textContent = "Choose a map";
    this.mapName.textContent = map.name;
    this.mapDescription.textContent = map.description;
    this.mapSummary.replaceChildren(...map.summary.split("·").map((label) => {
      const tag = document.createElement("span");
      tag.className = "map-summary-tag";
      tag.setAttribute("role", "listitem");
      tag.textContent = label.trim();
      return tag;
    }));
    this.mapPreview?.dispose();
    this.mapPreview = undefined;
    try {
      this.mapPreview = new MapPreview(mapPreviewHost, mode);
    } catch (error) {
      mapPreviewHost.textContent = `3D map preview unavailable: ${error instanceof Error ? error.message : String(error)}`;
    }
    this.mapCard.setAttribute("aria-label", `${map.name}. ${map.description}. Select this map to continue.`);
    this.mapSelectionCount.hidden = false;
    this.selectMapButton.hidden = false;
    this.selectedMapActions.hidden = true;
    this.classSelection.hidden = true;
    this.selectMapButton.focus();
    this.onDeployAvailabilityChange?.();
  }

  dispose(): void { this.mapPreview?.dispose(); }

  rememberMode(mode: string | undefined): void {
    try {
      window.localStorage.setItem("blockout.last-play-mode", getModeId(mode));
      window.localStorage.setItem("blockout.last-play-map", getMapForMode(mode).id);
    } catch {
      // Mode navigation remains available when browser storage is disabled.
    }
  }

  showNotice(message: string): void { this.notice.textContent = message; }

  private setResultRestart(canRestart: boolean): void {
    this.resultRestart.hidden = !canRestart;
    const next = canRestart ? "Restart the round, then deploy to start the next match." : "Waiting for the host to restart the round.";
    if (this.resultNext.textContent !== next) this.resultNext.textContent = next;
  }

  showResults(result: CheckpointResult, localId?: string): void {
    if (this.shownResult === result.round) return;
    this.shownResult = result.round;
    this.onDeployAvailabilityChange?.();
    this.resultScore.textContent = `${result.winner === 1 ? "Blue" : "Red"} wins · Blue ${result.blue}–${result.red} Red`;
    this.resultPlayers.replaceChildren(...result.players.map((player) => {
      const row = document.createElement("li");
      const name = player.id === localId ? "You" : player.bot ? player.id : "Player";
      row.textContent = `${player.team === 1 ? "Blue" : "Red"} · ${name} · ${player.kills} K / ${player.deaths} D`;
      return row;
    }));
    this.setResultRestart(this.checkpointHost);
    if (document.pointerLockElement) document.exitPointerLock();
    if (!this.results.open) this.results.showModal();
  }

  resetResults(): void {
    this.results.close();
    const wasEnded = this.ended;
    this.shownResult = undefined;
    if (wasEnded) this.onDeployAvailabilityChange?.();
  }

  baseRespawnLocked(team: number): boolean {
    return !!this.baseRound && (team === 1 ? this.baseRound.blueBase === 0 : team === 2 && this.baseRound.redBase === 0);
  }

  updateBaseRound(round: GameState["round"], localId?: string): void {
    this.baseRound = round;
    const blue = baseStandingPercent(round.blueBase, BASE_BRICK_IDS[1].length);
    const red = baseStandingPercent(round.redBase, BASE_BRICK_IDS[2].length);
    for (const team of [1, 2] as const) {
      const value = team === 1 ? blue : red;
      if (this.baseBars[team].value !== value) this.baseBars[team].value = value;
      const text = value ? `${value}%` : "0% — Base lost";
      if (this.baseValues[team].textContent !== text) this.baseValues[team].textContent = text;
    }
    const host = !!localId && round.host === localId;
    const status = round.winner === BASE_DRAW ? "Draw — both teams eliminated"
      : round.winner ? `${round.winner === 1 ? "Blue" : "Red"} wins`
      : !round.active ? (host ? "Deploy to start" : "Waiting for host")
      : !round.blueBase && !round.redBase ? "Both teams locked — last team standing wins"
      : !round.blueBase ? "Blue respawns locked"
      : !round.redBase ? "Red respawns locked" : "Destroy the enemy base";
    if (status !== this.baseStatus.textContent) this.baseStatus.textContent = status;
    this.restart.hidden = !round.winner || !host;
    if (!round.winner) return;
    this.setResultRestart(host);
    if (this.shownResult === round.number) return;
    this.shownResult = round.number;
    this.onDeployAvailabilityChange?.();
    this.resultScore.textContent = status;
    this.resultBases.textContent = `Bases standing: Blue ${blue}% / Red ${red}%`;
    this.resultBases.hidden = false;
    this.showNotice(status);
    if (document.pointerLockElement) document.exitPointerLock();
    if (!this.results.open) this.results.showModal();
  }

  updateRound(round: GameState["round"], localId?: string): void {
    this.checkpointHost = !!localId && round.host === localId;
    const team = (id: number) => id === 1 ? "Blue" : "Red";
    const status = round.winner ? `${team(round.winner)} wins — ${this.checkpointHost ? "Esc to restart" : "Waiting for host"}`
      : !round.active ? (this.checkpointHost ? "Deploy to start" : "Waiting for host")
      : round.contested ? "Contested"
      : round.capturingTeam ? `${team(round.capturingTeam)} capturing · ${Math.floor(round.captureProgress * 100)}%`
      : round.owner ? `${team(round.owner)} controls` : "Neutral";
    const text = `Checkpoint ${round.number} · Blue ${round.blue}–${round.red} Red / ${CHECKPOINT_RULES.scoreLimit} · ${status}`;
    if (this.score.textContent !== text) this.score.textContent = text;
    this.restart.hidden = !round.winner || !this.checkpointHost;
    if (round.winner) this.setResultRestart(this.checkpointHost);
    if (round.winner) this.showNotice(`${team(round.winner)} wins round ${round.number}.`);
  }

}
