import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM } from "../../shared/playSession";
import { BASE_BRICK_IDS, BASE_DESTRUCTION_MAP, BASE_DRAW, baseStandingPercent } from "../../shared/baseDestruction";
import { CHECKPOINT_MAP, CHECKPOINT_RULES, type CheckpointResult } from "../../shared/checkpoint";
import { TRAINING_RANGE_MAP } from "../../shared/arena";
import type { GameState } from "../../shared/gameState";
import { MapPreview } from "./mapPreview.js";
import { RuntimeMapPreview } from "./runtimeMapPreview.js";
import { DeploySelectionState } from "./deploySelection.js";
import { parseCustomMap } from "./mapEditorData.js";
import { convertCustomMapToRuntime } from "../adapters/runtimeMapConversion.js";
import { RUNTIME_MAP_LIMITS, runtimeMapRoomKey, type RuntimeMapDefinition, type RuntimeMapMode } from "../../shared/runtimeMap.js";
import type { OfficialMapEntry } from "../../shared/officialMaps.js";
import { loadCustomMapLibrary, removeCustomMapFromLibrary, saveCustomMapToLibrary } from "./customMapLibrary.js";
import type { CustomMapData } from "./mapEditorData.js";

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

function runtimeModeFor(mode: string | undefined): RuntimeMapMode {
  return mode === CHECKPOINT_ROOM ? "checkpoint"
    : mode === BASE_DESTRUCTION_ROOM ? "base-destruction" : "training-range";
}

export type CustomMapCardFacts = Readonly<{
  width: number;
  depth: number;
  playerSpawnCount: number;
  botSpawnCount: number;
}>;

type RuntimeMapChoice = { runtime: RuntimeMapDefinition; officialMapKey?: string };

export function getCustomMapCardFacts(map: CustomMapData): CustomMapCardFacts {
  const spawnMarkers = map.objects.filter((object) =>
    object.kind === "marker" && object.markerType === "spawn-point" &&
    object.markerConfig?.kind === "spawn-point");
  return {
    width: map.bounds.maxX - map.bounds.minX,
    depth: map.bounds.maxZ - map.bounds.minZ,
    playerSpawnCount: spawnMarkers.filter((object) =>
      object.markerConfig?.kind === "spawn-point" && object.markerConfig.assignment !== "bot").length,
    botSpawnCount: spawnMarkers.filter((object) =>
      object.markerConfig?.kind === "spawn-point" && object.markerConfig.assignment === "bot").length,
  };
}

function formatMapDimension(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatRuntimeMode(mode: RuntimeMapMode): string {
  return mode.split("-").map((part) => part[0]!.toUpperCase() + part.slice(1)).join(" ");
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
  private readonly importCustomMapButton: HTMLButtonElement;
  private readonly customMapFile: HTMLInputElement;
  private readonly customMapList: HTMLElement;
  private readonly mapPreviewHost: HTMLElement;
  private readonly onRuntimeMapSelected?: (map: RuntimeMapDefinition | undefined, officialMapKey?: string) => void;
  private selectedRuntimeMap?: RuntimeMapChoice;
  private customMaps: CustomMapData[] = [];
  private officialMaps: readonly OfficialMapEntry[] = [];
  private readonly runtimeMapChoices = new Map<string, RuntimeMapChoice>();
  private readonly changeMapButton: HTMLButtonElement;
  private readonly selectedMapActions: HTMLElement;
  private readonly classSelection: HTMLElement;
  private selection = new DeploySelectionState([]);
  private readonly onDeployAvailabilityChange?: () => void;
  private mapPreview?: { dispose(): void };

  readonly browseMode: (mode: string | undefined) => void;
  readonly setOfficialMaps: (maps: readonly OfficialMapEntry[]) => void;
  private baseRound?: GameState["round"];
  private checkpointHost = false;
  private shownResult?: number;

  get ended(): boolean { return this.shownResult !== undefined; }
  get mapSelected(): boolean { return this.selection.step === "class"; }
  get selectedMapId(): string | undefined { return this.selection.selectedMapId; }
  get runtimeMapKey(): string {
    return this.selectedRuntimeMap?.officialMapKey ?? runtimeMapRoomKey(this.selectedRuntimeMap?.runtime);
  }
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
    onRuntimeMapSelected?: (map: RuntimeMapDefinition | undefined, officialMapKey?: string) => void,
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
    this.importCustomMapButton = get<HTMLButtonElement>("#import-custom-map-button");
    this.customMapFile = get<HTMLInputElement>("#custom-map-file");
    this.customMapList = get<HTMLElement>("#custom-map-list");
    this.mapPreviewHost = get<HTMLElement>("#map-preview");
    this.mapCard.setAttribute("role", "button");
    this.mapCard.tabIndex = 0;
    this.mapCard.setAttribute("aria-disabled", "false");
    let officialPreviewPointerStart: { x: number; y: number } | undefined;
    let officialPreviewWasDragged = false;
    this.mapCard.addEventListener("pointerdown", (event) => {
      if (!(event.target instanceof Element) || !event.target.closest(".map-preview-canvas")) return;
      officialPreviewPointerStart = { x: event.clientX, y: event.clientY };
      officialPreviewWasDragged = false;
    });
    this.mapCard.addEventListener("pointermove", (event) => {
      if (!officialPreviewPointerStart || officialPreviewWasDragged) return;
      officialPreviewWasDragged = Math.hypot(
        event.clientX - officialPreviewPointerStart.x,
        event.clientY - officialPreviewPointerStart.y,
      ) > 5;
    });
    this.mapCard.addEventListener("click", (event) => {
      if (this.mapSelection.classList.contains("has-selection")) return;
      if (event.target instanceof Element && event.target.closest("#selected-map-actions")) return;
      if (event.target instanceof Element && event.target.closest(".map-preview-canvas") && officialPreviewWasDragged) {
        officialPreviewWasDragged = false;
        officialPreviewPointerStart = undefined;
        return;
      }
      officialPreviewWasDragged = false;
      officialPreviewPointerStart = undefined;
      rememberedRuntimeSelection = undefined;
      this.selectMap(selectedMap.id);
    });
    this.mapCard.addEventListener("keydown", (event) => {
      if (this.mapSelection.classList.contains("has-selection") || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      rememberedRuntimeSelection = undefined;
      this.selectMap(selectedMap.id);
    });
    this.changeMapButton = get<HTMLButtonElement>("#change-map-button");
    this.selectedMapActions = get<HTMLElement>("#selected-map-actions");
    this.classSelection = get<HTMLElement>("#class-selection");
    let lastPlayed: string | undefined;
    let lastPlayedMap: string | undefined;
    try {
      lastPlayed = window.localStorage.getItem("blockout.last-play-mode") ?? undefined;
      lastPlayedMap = window.localStorage.getItem("blockout.last-play-map") ?? undefined;
      this.customMaps = loadCustomMapLibrary(window.localStorage);
    } catch {
      // Map selection remains available when browser storage is disabled.
    }
    let selectedMap = getMapForMode(mode);
    let currentMode = mode;
    let rememberedRuntimeSelection = lastPlayedMap;
    const renderSummary = (labels: readonly string[]) => {
      this.mapSummary.replaceChildren(...labels.map((label) => {
        const tag = document.createElement("span");
        tag.className = "map-summary-tag";
        tag.setAttribute("role", "listitem");
        tag.textContent = label;
        return tag;
      }));
    };
    const renderRuntimeMapList = (previewMode: string | undefined) => {

      this.runtimeMapChoices.clear();
      this.customMapList.replaceChildren();
      const renderRuntimeMapCard = (
        map: { id: string; name: string },
        facts: CustomMapCardFacts,
        runtime: RuntimeMapDefinition | undefined,
        officialMapKey: string | undefined,
        errorMessage = "",
      ) => {
        const mapId = `${officialMapKey ? "official" : "custom"}:${map.id}`;
        if (runtime) this.runtimeMapChoices.set(mapId, { runtime, officialMapKey });
        const card = document.createElement("article");
        card.className = "map-card custom-map-card";
        card.setAttribute("role", "group");
        const selectionSurface = document.createElement("div");
        selectionSurface.className = "custom-map-select-surface";
        selectionSurface.setAttribute("role", "button");
        selectionSurface.tabIndex = runtime ? 0 : -1;
        selectionSurface.setAttribute("aria-disabled", String(!runtime));
        const previewFrame = document.createElement("div");
        previewFrame.className = "map-preview-frame";
        const previewHost = document.createElement("div");
        previewHost.className = "map-preview-canvas";
        previewHost.setAttribute("role", "img");
        previewHost.setAttribute("aria-label", runtime
          ? `${map.name} static map preview`
          : `${map.name} preview unavailable in this mode`);
        if (runtime) {
          try {
            this.offerPreview(previewHost, (target, still) => new RuntimeMapPreview(target, runtime, still), JSON.stringify(runtime));
          } catch (error) {
            previewHost.textContent = `3D map preview unavailable: ${error instanceof Error ? error.message : String(error)}`;
          }
        } else {
          previewHost.textContent = "NOT AVAILABLE IN THIS MODE";
        }
        const caption = document.createElement("span");
        caption.className = "map-preview-caption";
        caption.textContent = runtime ? "MAP OVERVIEW · CLICK TO PREVIEW" : "MAP PREVIEW UNAVAILABLE";
        previewFrame.append(previewHost, caption);
        const details = document.createElement("div");
        details.className = "map-card-details";
        const overline = document.createElement("div");
        overline.className = "map-card-overline";
        const category = document.createElement("span");
        category.textContent = officialMapKey ? "OFFICIAL MAP" : "IMPORTED CUSTOM MAP";
        const availability = document.createElement("span");
        availability.className = "map-selected-pill";
        availability.textContent = runtime ? "AVAILABLE" : "UNAVAILABLE";
        overline.append(category, availability);
        const title = document.createElement("h3");
        title.textContent = map.name;
        const subtitle = document.createElement("p");
        subtitle.textContent = runtime
          ? `Compatible with ${formatRuntimeMode(runtime.mode)} · ${officialMapKey ? "Provided by the game server." : "Stored in this browser."}`
          : `Not compatible with ${formatRuntimeMode(runtimeModeFor(previewMode))}: ${errorMessage}`;
        const summary = document.createElement("div");
        summary.className = "map-summary-tags";
        summary.setAttribute("role", "list");
        summary.setAttribute("aria-label", "Map dimensions and spawn capacity");
        const labels = [
          `${formatMapDimension(facts.width)} × ${formatMapDimension(facts.depth)} M`,
          `${facts.playerSpawnCount} PLAYER SPAWNS`,
          ...(facts.botSpawnCount > 0 ? [`${facts.botSpawnCount} BOT SPAWNS`] : []),
        ];
        for (const label of labels) {
          const tag = document.createElement("span");
          tag.className = "map-summary-tag";
          tag.setAttribute("role", "listitem");
          tag.textContent = label;
          summary.append(tag);
        }
        details.append(overline, title, subtitle, summary);
        selectionSurface.setAttribute("aria-label", runtime
          ? `Select ${map.name}. ${formatMapDimension(facts.width)} by ${formatMapDimension(facts.depth)} metres. ${facts.playerSpawnCount} player spawn points.`
          : `${map.name}. Not compatible with this mode. ${errorMessage}`);
        let previewPointerStart: { x: number; y: number } | undefined;
        let previewWasDragged = false;
        selectionSurface.addEventListener("pointerdown", (event) => {
          if (!(event.target instanceof Element) || !event.target.closest(".map-preview-canvas")) return;
          previewPointerStart = { x: event.clientX, y: event.clientY };
          previewWasDragged = false;
        });
        selectionSurface.addEventListener("pointermove", (event) => {
          if (!previewPointerStart || previewWasDragged) return;
          previewWasDragged = Math.hypot(
            event.clientX - previewPointerStart.x,
            event.clientY - previewPointerStart.y,
          ) > 5;
        });
        selectionSurface.addEventListener("click", (event) => {
          if (!runtime) return;
          if (event.target instanceof Element && event.target.closest(".map-preview-canvas") && previewWasDragged) {
            previewWasDragged = false;
            previewPointerStart = undefined;
            return;
          }
          previewWasDragged = false;
          previewPointerStart = undefined;
          rememberedRuntimeSelection = mapId;
          this.selectMap(mapId);
        });
        selectionSurface.addEventListener("keydown", (event) => {
          if (!runtime || (event.key !== "Enter" && event.key !== " ")) return;
          event.preventDefault();
          rememberedRuntimeSelection = mapId;
          this.selectMap(mapId);
        });
        selectionSurface.append(previewFrame, details);
        card.append(selectionSurface);
        if (officialMapKey) return card;

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "custom-map-remove";
        removeButton.textContent = "REMOVE";
        removeButton.setAttribute("aria-label", `Remove imported map ${map.name}`);
        removeButton.addEventListener("click", () => {
          if (!window.confirm(`Remove "${map.name}" from this browser? This cannot be undone.`)) return;
          try {
            this.customMaps = removeCustomMapFromLibrary(window.localStorage, map.id);
            if (rememberedRuntimeSelection === mapId) rememberedRuntimeSelection = undefined;
            if (lastPlayedMap === mapId) {
              window.localStorage.removeItem("blockout.last-play-map");
              lastPlayedMap = undefined;
            }
            if (this.selection.selectedMapId === mapId) {
              this.browseMode(currentMode);
              rememberedRuntimeSelection = undefined;
            } else {
              renderRuntimeMapList(currentMode);
            }
          } catch (error) {
            this.showNotice(`Could not remove "${map.name}": ${error instanceof Error ? error.message : String(error)}`);
          }
        });
        card.append(removeButton);
        return card;
      };
      const appendGroup = (title: string, cards: HTMLElement[]) => {
        if (cards.length === 0) return;
        const heading = document.createElement("p");
        heading.className = "custom-map-list-heading";
        heading.textContent = title;
        const options = document.createElement("div");
        options.className = "custom-map-options";
        options.append(...cards);
        this.customMapList.append(heading, options);
      };
      const runtimeMode = runtimeModeFor(previewMode);
      appendGroup("OFFICIAL MAPS", this.officialMaps.filter(({ map }) => map.mode === runtimeMode).map(({ map, roomKey }) => {
        const spawns = map.entities.flatMap((entity) => entity.kind === "spawn-point" ? [entity.spawn] : []);
        const botSpawnCount = spawns.filter((spawn) => spawn.assignment === "bot-only").length;
        return renderRuntimeMapCard(map, {
          width: map.bounds.maxX - map.bounds.minX, depth: map.bounds.maxZ - map.bounds.minZ,
          playerSpawnCount: spawns.length - botSpawnCount, botSpawnCount,
        }, map, roomKey);
      }));
      appendGroup("IMPORTED MAPS", this.customMaps.map((map) => {
        const facts = getCustomMapCardFacts(map);
        let runtime: RuntimeMapDefinition | undefined;
        let errorMessage = "";
        try {
          runtime = convertCustomMapToRuntime(map, runtimeMode);
        } catch (error) {
          errorMessage = error instanceof Error ? error.message : String(error);
        }
        return renderRuntimeMapCard(map, facts, runtime, undefined, errorMessage);
      }));
      this.customMapList.hidden = this.customMapList.childElementCount === 0;
      const availableIds = [selectedMap.id, ...this.runtimeMapChoices.keys()];
      this.mapSelectionCount.textContent = `${availableIds.length} ${availableIds.length === 1 ? "MAP" : "MAPS"} AVAILABLE`;
      this.selection = new DeploySelectionState(availableIds);
    };
    this.browseMode = (previewMode) => {
      this.notice.textContent = "";
      const previousSelection = this.selection.selectedMapId;
      if (previousSelection && this.runtimeMapChoices.has(previousSelection)) rememberedRuntimeSelection = previousSelection;
      currentMode = previewMode;
      selectedMap = getMapForMode(previewMode);
      renderRuntimeMapList(previewMode);
      const rememberedMap = lastPlayed === getModeId(previewMode) ? lastPlayedMap : undefined;
      const preferredRuntime = [previousSelection, rememberedRuntimeSelection, rememberedMap]
        .find((id): id is string => !!id && this.runtimeMapChoices.has(id));
      this.selectedRuntimeMap = undefined;
      this.mapSelectionTitle.textContent = "Choose a map";
      this.mapName.textContent = selectedMap.name;
      this.mapDescription.textContent = selectedMap.description;
      renderSummary(selectedMap.summary.split("·").map((label) => label.trim()));
      this.mapCard.setAttribute("aria-label", `${selectedMap.name}. ${selectedMap.description}. Select this map to continue.`);
      this.classSelection.hidden = true;
      this.mapSelection.classList.remove("has-selection");
      this.mapCard.tabIndex = 0;
      this.mapCard.setAttribute("aria-disabled", "false");
      this.selectedMapActions.hidden = true;
      this.mapSelectionCount.hidden = false;
      this.mapPreview?.dispose();
      this.mapPreview = undefined;
      try {
        this.offerPreview(this.mapPreviewHost, (target, still) => new MapPreview(target, previewMode, still), `legacy:${previewMode}`);
      } catch (error) {
        this.mapPreviewHost.textContent = `3D map preview unavailable: ${error instanceof Error ? error.message : String(error)}`;
      }
      this.mapSelection.hidden = false;
      if (preferredRuntime) this.selectMap(preferredRuntime, false);
      else this.onRuntimeMapSelected?.(undefined);
    };
    this.setOfficialMaps = (maps) => {
      this.officialMaps = maps;
      if (!this.mapSelected && maps.some(({ map }) => map.mode === runtimeModeFor(currentMode))) this.browseMode(currentMode);
    };
    this.browseMode(mode);
    this.changeMapButton.addEventListener("click", () => {
      renderRuntimeMapList(currentMode);
      this.changeMap(selectedMap, currentMode, this.mapPreviewHost);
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
          const supportedModes: RuntimeMapMode[] = ["training-range", "checkpoint", "base-destruction"];
          const compatibleModes = supportedModes.filter((runtimeMode) => {
            try { convertCustomMapToRuntime(parsed, runtimeMode); return true; }
            catch { return false; }
          });
          if (compatibleModes.length === 0) {
            throw new Error("This map does not meet the requirements for any supported game mode.");
          }
          this.customMaps = saveCustomMapToLibrary(window.localStorage, parsed);
          this.browseMode(currentMode);
          const importedId = `custom:${parsed.id}`;
          if (this.runtimeMapChoices.has(importedId)) {
            rememberedRuntimeSelection = importedId;
            this.selectMap(importedId);
          }
          else this.showNotice(`Imported and saved "${parsed.name}", but it is not compatible with the current mode. It remains available in compatible modes.`);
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


  /** Use the normal runtime selection callback without importing or remembering a draft. */
  selectEditorPreview(runtime: RuntimeMapDefinition): void {
    const id = "custom:" + runtime.id;
    this.selection = new DeploySelectionState([id]);
    this.selection.selectMap(id);
    this.selectedRuntimeMap = { runtime };
    this.onRuntimeMapSelected?.(runtime);
    this.onDeployAvailabilityChange?.();
  }

  selectMap(mapId: string, focusClass = true): boolean {
    if (!this.selection.selectMap(mapId)) return false;
    this.selectedRuntimeMap = this.runtimeMapChoices.get(mapId);
    if (this.selectedRuntimeMap) this.showRuntimeMapDetails(this.selectedRuntimeMap);

    this.mapSelection.classList.add("has-selection");
    this.customMapList.hidden = true;
    this.mapSelectionTitle.textContent = "Selected map";
    this.mapCard.setAttribute("aria-label", `${this.mapName.textContent}. ${this.mapDescription.textContent}. Selected map.`);
    this.mapSelectionCount.hidden = true;
    this.mapCard.tabIndex = -1;
    this.mapCard.setAttribute("aria-disabled", "true");
    this.selectedMapActions.hidden = false;
    this.classSelection.hidden = false;
    if (focusClass) this.classSelection.querySelector<HTMLButtonElement>(".class-option-toggle")?.focus();
    for (const option of this.customMapList.querySelectorAll<HTMLButtonElement>("[data-map-id]")) {
      option.setAttribute("aria-pressed", String(option.dataset.mapId === mapId));
    }
    this.onRuntimeMapSelected?.(this.selectedRuntimeMap?.runtime, this.selectedRuntimeMap?.officialMapKey);
    this.onDeployAvailabilityChange?.();
    return true;
  }

  private readonly thumbnails = new Map<string, string>();
  private thumbnailQueue = Promise.resolve();

  private offerPreview(
    host: HTMLElement,
    create: (target: HTMLElement, still: boolean) => MapPreview | RuntimeMapPreview,
    key: string,
  ): void {
    const status = document.createElement("span");
    status.textContent = "Loading map snapshot…";
    host.replaceChildren(status);
    this.thumbnailQueue = this.thumbnailQueue.then(async () => {
      if (status.parentElement !== host || !host.isConnected) return;
      let preview: MapPreview | RuntimeMapPreview | undefined;
      try {
        let snapshot = this.thumbnails.get(key);
        if (!snapshot) {
          preview = create(document.createElement("div"), true);
          snapshot = await preview.captureThumbnail();
          if (this.thumbnails.size >= 24) this.thumbnails.delete(this.thumbnails.keys().next().value!);
          this.thumbnails.set(key, snapshot);
        }
        const image = document.createElement("img");
        image.alt = "";
        image.src = snapshot;
        status.replaceWith(image);
      } catch {
        status.textContent = "Map snapshot unavailable";
      } finally {
        preview?.dispose();
      }
    });
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-thumbnail-open";
    button.setAttribute("aria-label", "Open 3D map preview");
    button.title = "Open 3D preview";
    button.addEventListener("keydown", event => event.stopPropagation());
    button.addEventListener("click", event => {
      event.stopPropagation();
      this.mapPreview?.dispose();
      this.mapPreview = undefined;
      try {
        const thumbnail = [...host.childNodes];
        const preview = create(host, false);
        this.mapPreview = {
          dispose() {
            preview.dispose();
            host.replaceChildren(...thumbnail);
          },
        };
      } catch {
        host.textContent = "3D preview unavailable";
      }
    });
    host.append(button);
  }

  private showRuntimeMapDetails({ runtime, officialMapKey }: RuntimeMapChoice): void {
    const source = officialMapKey ? "Official map" : "Imported custom map";
    this.mapName.textContent = runtime.name;
    this.mapDescription.textContent = `${source} · compatible with ${formatRuntimeMode(runtime.mode)}. ${officialMapKey ? "Provided by the game server." : "Stored in this browser."}`;
    this.mapSummary.replaceChildren(...[source.toUpperCase(), runtime.mode.toUpperCase()].map((label) => {
      const tag = document.createElement("span");
      tag.className = "map-summary-tag";
      tag.setAttribute("role", "listitem");
      tag.textContent = label;
      return tag;
    }));
    this.mapPreview?.dispose();
    this.mapPreview = undefined;
    try {
      this.offerPreview(this.mapPreviewHost, (target, still) => new RuntimeMapPreview(target, runtime, still), JSON.stringify(runtime));
    } catch (error) {
      this.mapPreviewHost.textContent = `3D map preview unavailable: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  private changeMap(map: PlayMap, mode: string | undefined, mapPreviewHost: HTMLElement): void {
    this.selection.changeMap();
    this.selectedRuntimeMap = undefined;
    this.onRuntimeMapSelected?.(undefined);
    this.mapSelection.classList.remove("has-selection");
    this.customMapList.hidden = this.customMapList.childElementCount === 0;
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
      this.offerPreview(mapPreviewHost, (target, still) => new MapPreview(target, mode, still), `legacy:${mode}`);
    } catch (error) {
      mapPreviewHost.textContent = `3D map preview unavailable: ${error instanceof Error ? error.message : String(error)}`;
    }
    this.mapCard.setAttribute("aria-label", `${map.name}. ${map.description}. Select this map to continue.`);
    this.mapSelectionCount.hidden = false;
    this.mapCard.tabIndex = 0;
    this.mapCard.setAttribute("aria-disabled", "false");
    this.selectedMapActions.hidden = true;
    this.classSelection.hidden = true;
    this.mapCard.focus();
    this.onDeployAvailabilityChange?.();
  }

  dispose(): void {
    this.mapPreview?.dispose();

  }

  rememberMode(mode: string | undefined): void {
    try {
      window.localStorage.setItem("blockout.last-play-mode", getModeId(mode));
      window.localStorage.setItem("blockout.last-play-map", this.selection.selectedMapId ?? getMapForMode(mode).id);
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
    this.resultPlayers.replaceChildren(...[...result.players].sort((a, b) => a.team - b.team || b.contributionScore - a.contributionScore || b.kills - a.kills || a.id.localeCompare(b.id)).map((player) => {
      const row = document.createElement("li");
      const name = player.id === localId ? "You" : `${player.bot ? "Bot" : "Player"} ${player.id}`;
      row.textContent = `${player.team === 1 ? "Blue" : "Red"} · ${name} · ${player.contributionScore} pts · ${player.kills} K / ${player.deaths} D / ${player.assists} A · ${Math.round(player.damageDealt)} damage · ${Math.round(player.healingDone)} healed · ${player.revives} revives · ${player.ammoSupplied} ammo · ${Math.round(player.repairsDone)} repaired · ${player.captures} captures`;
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
    const blue = baseStandingPercent(round.blueBase, round.blueBaseTotal);
    const red = baseStandingPercent(round.redBase, round.redBaseTotal);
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
