import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM, PRACTICE_ROOM } from "../../shared/playSession";
import { BASE_BRICK_IDS, BASE_DRAW, baseStandingPercent } from "../../shared/baseDestruction";
import { CHECKPOINT_RULES, type CheckpointResult } from "../../shared/checkpoint";
import type { GameState } from "../../shared/gameState";
import type { NetworkPort } from "../application/ports/network";

type ElementOf = <T extends Element>(selector: string) => T;

export function getPlayMode(search: string): string | undefined {
  const mode = new URLSearchParams(search).get("mode");
  return mode === PRACTICE_ROOM || mode === CHECKPOINT_ROOM || mode === BASE_DESTRUCTION_ROOM ? mode : undefined;
}

export class PlaySessionMenu {
  private readonly score;
  private readonly notice;
  private readonly list;
  private readonly remove;
  private readonly restart;
  private readonly diagnostics;
  private readonly debug;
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
  private baseRound?: GameState["round"];
  private checkpointHost = false;
  private shownResult?: number;

  get ended(): boolean { return this.shownResult !== undefined; }
  get resultsOpen(): boolean { return this.results.open; }
  get baseVictory(): GameState["round"] | undefined {
    const round = this.baseRound;
    if (this.resultsOpen && (round?.winner === 1 || round?.winner === 2)) return round;
  }

  constructor(get: ElementOf, network: NetworkPort | undefined,
    mode: string | undefined, canDebug: () => boolean, returnToDeploy: () => void, restartRound: () => void) {
    this.score = get<HTMLElement>("#checkpoint-score");
    this.notice = get<HTMLElement>("#session-notice");
    this.list = get<HTMLSelectElement>("#sparring-bots");
    this.remove = get<HTMLButtonElement>("#remove-bot");
    this.restart = get<HTMLButtonElement>("#restart-checkpoint");
    this.diagnostics = get<HTMLElement>("#sparring-diagnostics");
    this.debug = get<HTMLButtonElement>("#sparring-debug");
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
    if (mode === BASE_DESTRUCTION_ROOM) get<HTMLElement>("#checkpoint-results-title").textContent = "Base Destruction results";
    get<HTMLButtonElement>("#dismiss-results").onclick = () => {
      this.results.close();
      returnToDeploy();
    };
    this.results.addEventListener("cancel", () => returnToDeploy());
    const url = new URL(window.location.href);
    const server = url.searchParams.get("server");
    for (const [view, selector] of [[undefined, "#session-range"], [PRACTICE_ROOM, "#session-practice"],
      [CHECKPOINT_ROOM, "#session-checkpoint"], [BASE_DESTRUCTION_ROOM, "#session-base-destruction"]] as const) {
      const link = get<HTMLAnchorElement>(selector);
      const query = new URLSearchParams();
      if (view) query.set("mode", view);
      if (server) query.set("server", server);
      link.href = url.pathname + (query.size > 0 ? `?${query}` : "");
      if (view === mode) link.setAttribute("aria-current", "page");
    }
    this.score.hidden = mode !== CHECKPOINT_ROOM;
    get<HTMLElement>("#sparring-actions").hidden = mode !== PRACTICE_ROOM;
    const ally = get<HTMLButtonElement>("#spawn-ally");
    const enemy = get<HTMLButtonElement>("#spawn-enemy");
    const spawn = (side: "teammate" | "enemy") => {
      if (network?.status !== "online") this.showNotice("Connect to the local game server first.");
      else network.spawnSparringBot(side);
    };
    ally.onclick = () => spawn("teammate");
    enemy.onclick = () => spawn("enemy");
    this.remove.onclick = () => network?.removeSparringBot(this.list.value);
    this.restart.onclick = restartRound;
    this.debug.hidden = !import.meta.env.DEV;
    this.debug.onclick = () => {
      if (!canDebug()) {
        this.showNotice("Enable Developer Mode first.");
        return;
      }
      const enabled = this.debug.getAttribute("aria-pressed") !== "true";
      this.debug.setAttribute("aria-pressed", String(enabled));
      this.diagnostics.hidden = !enabled;
      this.diagnostics.textContent = "";
      network?.setSparringDebug(enabled);
    };
  }

  addBot(id: string, team: number): void {
    this.list.add(new Option(`${team === 1 ? "Teammate" : "Enemy"} · ${id}`, id));
    this.remove.disabled = false;
  }

  removeBot(id: string): void {
    const index = [...this.list.options].findIndex((option) => option.value === id);
    if (index >= 0) this.list.remove(index);
    this.remove.disabled = this.list.options.length === 0;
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
    this.shownResult = undefined;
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

  showDebug(message: { id: string; state: string; visible: boolean; goal?: { x: number; z: number } }): void {
    if (this.diagnostics.hidden) return;
    const goal = message.goal;
    this.diagnostics.textContent = `${message.id}: ${message.state} · ${message.visible ? "enemy visible" : "no visual contact"}` +
      (goal ? ` · goal (${goal.x.toFixed(1)}, ${goal.z.toFixed(1)})` : "");
  }
}
