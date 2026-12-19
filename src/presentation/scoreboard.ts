import type { Team } from "../../shared/playSession.js";
import { baseStandingPercent } from "../../shared/baseDestruction.js";
import type { ScoreboardSource } from "../application/ports/network.js";
import { classLabel, createClassIcon } from "./classIcons.js";

export type { ScoreboardSource } from "../application/ports/network.js";

export type ScoreboardMode = "training" | "checkpoint" | "base-destruction";

export type ScoreboardRow = {
  id: string;
  team: number;
  name: string;
  bot: boolean;
  local: boolean;
  classId: string;
  className: string;
  assists: number;
  damageDealt: number;
  revives: number;
  healingDone: number;
  ammoSupplied: number;
  repairsDone: number;
  score: number;
  objectivePoints: number;
  captures: number;
  structureDamage: number;
  kills: number;
  deaths: number;
  kd: string;
  alive: boolean;
  downed: boolean;
  lifeStatus: string;
};

export type ScoreboardModel = {
  title: string;
  summary: string;
  groups: { id: "blue" | "red" | "range"; label: string; score?: string; rows: ScoreboardRow[] }[];
  note: string;
};

function kdRatio(kills: number, deaths: number): string {
  return deaths === 0 ? (kills === 0 ? "0.00" : kills.toFixed(2)) : (kills / deaths).toFixed(2);
}

export function buildScoreboardModel(
  source: ScoreboardSource | undefined,
  mode: ScoreboardMode,
  localId: string | undefined,
): ScoreboardModel {
  if (!source) {
    return { title: "MATCH SCOREBOARD", summary: "WAITING FOR LIVE SESSION DATA", groups: [], note: "Player and round data appear after the server session is synchronized." };
  }

  const sorted = [...source.players].sort((a, b) =>
    a.team - b.team || b.contributionScore - a.contributionScore || b.kills - a.kills || a.id.localeCompare(b.id));
  const rows = sorted.map((player): ScoreboardRow => ({
    id: player.id,
    team: player.team,
    name: player.id === localId ? "YOU" : `${player.bot ? "BOT" : "PLAYER"} ${player.id}`,
    bot: player.bot,
    local: player.id === localId,
    classId: player.classId,
    className: classLabel(player.classId),
    assists: player.assists,
    damageDealt: player.damageDealt,
    revives: player.revives,
    healingDone: player.healingDone,
    ammoSupplied: player.ammoSupplied,
    repairsDone: player.repairsDone,
    score: player.contributionScore,
    objectivePoints: player.objectivePoints,
    captures: player.captures,
    structureDamage: player.structureDamage,
    kills: player.kills,
    deaths: player.deaths,
    kd: kdRatio(player.kills, player.deaths),
    alive: player.alive,
    downed: player.downed,
    lifeStatus: !player.alive ? "DEAD"
      : player.downed ? source.round.winner ? "DOWNED" : `DOWNED · ${Math.ceil(Math.max(0, player.bleedoutRemaining))}s`
      : "",
  }));

  if (mode === "training") {
    const bots = rows.filter(row => row.bot).length;
    const humans = rows.length - bots;
    const groups: ScoreboardModel["groups"] = [
      { id: "blue", label: "Blue team", rows: rows.filter(row => row.team === 1) },
      { id: "red", label: "Red team", rows: rows.filter(row => row.team === 2) },
      { id: "range", label: "Unassigned", rows: rows.filter(row => row.team !== 1 && row.team !== 2) },
    ];
    return {
      title: "TRAINING RANGE",
      summary: `LIVE SANDBOX · SESSION STATS · ${humans} HUMAN ${humans === 1 ? "PLAYER" : "PLAYERS"} · ${bots} ${bots === 1 ? "BOT" : "BOTS"}`,
      groups: rows.length ? groups.filter(group => group.rows.length > 0) : [groups[2]],
      note: "A down counts as a kill. A revive removes 25% of that kill’s points. Deaths count on bleed-out or early respawn.",
    };
  }

  if (mode === "checkpoint") {
    const control = source.round.contested ? "OBJECTIVE CONTESTED"
      : source.round.owner === 1 ? "BLUE CONTROLS THE POINT"
      : source.round.owner === 2 ? "RED CONTROLS THE POINT" : "OBJECTIVE NEUTRAL";
    const capture = source.round.capturingTeam === 1 ? ` · BLUE CAPTURING ${Math.round(Math.max(0, Math.min(1, source.round.captureProgress)) * 100)}%`
      : source.round.capturingTeam === 2 ? ` · RED CAPTURING ${Math.round(Math.max(0, Math.min(1, source.round.captureProgress)) * 100)}%` : "";
    const outcome = source.round.winner === 1 ? " · BLUE WINS"
      : source.round.winner === 2 ? " · RED WINS" : "";
    return {
      title: "CHECKPOINT",
      summary: `ROUND ${source.round.number} · BLUE ${source.round.blue}  —  ${source.round.red} RED · ${control}${capture}${outcome}${source.round.active ? " · LIVE ROUND" : " · ROUND INACTIVE"}`,
      groups: [
        { id: "blue", label: "Blue team", score: String(source.round.blue), rows: rows.filter(row => row.team === 1) },
        { id: "red", label: "Red team", score: String(source.round.red), rows: rows.filter(row => row.team === 2) },
      ],
      note: "Player labels identify the current session.",
    };
  }

  const blueTotal = source.round.blueBaseTotal;
  const redTotal = source.round.redBaseTotal;
  const bluePercent = blueTotal ? baseStandingPercent(source.round.blueBase, blueTotal) : 0;
  const redPercent = redTotal ? baseStandingPercent(source.round.redBase, redTotal) : 0;
  const outcome = source.round.winner === 1 ? " · BLUE WINS"
    : source.round.winner === 2 ? " · RED WINS"
    : source.round.winner === 3 ? " · DRAW" : "";
  return {
    title: "BASE DESTRUCTION",
    summary: `ROUND ${source.round.number} · BLUE BASE ${bluePercent}%  —  RED BASE ${redPercent}%${outcome}${source.round.active ? " · LIVE ROUND" : " · ROUND INACTIVE"}`,
    groups: [
      { id: "blue", label: "Blue team", score: `${bluePercent}% standing${blueTotal && bluePercent === 0 ? " · respawns locked" : ""}`, rows: rows.filter(row => row.team === 1) },
      { id: "red", label: "Red team", score: `${redPercent}% standing${redTotal && redPercent === 0 ? " · respawns locked" : ""}`, rows: rows.filter(row => row.team === 2) },
    ],
    note: "Player labels identify the current session.",
  };
}

export function scoreboardTeamSwitch(source: ScoreboardSource | undefined, localId: string | undefined) {
  if (!source?.trainingTeamsEnabled) return;
  const player = source.players.find(row => row.id === localId && !row.bot);
  if (!player) return;
  const team: Team = player.team === 1 ? 2 : 1;
  return { team, enabled: player.alive && !player.downed };
}

export type ScoreboardElements = {
  root: HTMLElement;
  title: HTMLElement;
  summary: HTMLElement;
  content: HTMLElement;
  note: HTMLElement;
  closeButton: HTMLButtonElement;
  switchTeamButton: HTMLButtonElement;
  holdButton: HTMLButtonElement;
  menuButton: HTMLButtonElement;
  menuSurface: HTMLElement;
};

/** Non-pausing scoreboard overlay with keyboard, touch-hold and Deploy-menu access. */
export class MatchScoreboard {
  private visible = false;
  private pointerHeld = false;
  private openedFromMenu = false;
  private lastModel = "";
  private switchTeam?: Team;

  constructor(
    private readonly elements: ScoreboardElements,
    private readonly mode: ScoreboardMode,
    requestTeamSwitch: (team: Team) => void,
  ) {
    elements.root.hidden = true;
    elements.root.setAttribute("aria-hidden", "true");
    elements.closeButton.addEventListener("click", () => {
      const returnToMenu = this.openedFromMenu;
      this.setVisible(false);
      if (returnToMenu && this.restoreMenuSurface()) elements.menuButton.focus();
    });
    elements.switchTeamButton.addEventListener("click", () => {
      if (this.openedFromMenu && this.switchTeam && !elements.switchTeamButton.disabled) {
        requestTeamSwitch(this.switchTeam);
      }
    });
    elements.menuButton.addEventListener("click", () => {
      this.openedFromMenu = true;
      elements.menuSurface.setAttribute("aria-hidden", "true");
      elements.menuSurface.removeAttribute("aria-modal");
      elements.root.setAttribute("role", "dialog");
      elements.root.setAttribute("aria-modal", "true");
      elements.root.classList.add("match-scoreboard--modal");
      this.setVisible(true);
      elements.closeButton.focus();
    });
    elements.root.addEventListener("keydown", event => {
      if (!this.openedFromMenu || event.key !== "Tab") return;
      event.preventDefault();
      const switchTeam = elements.switchTeamButton;
      const onClose = elements.root.ownerDocument.activeElement === elements.closeButton;
      if (onClose && !switchTeam.hidden && !switchTeam.disabled) switchTeam.focus();
      else elements.closeButton.focus();
    });
    elements.holdButton.addEventListener("pointerdown", event => {
      event.preventDefault();
      this.pointerHeld = true;
      this.setVisible(true);
      try { elements.holdButton.setPointerCapture(event.pointerId); } catch { /* Capture is not available in every embedded browser. */ }
    });
    const releasePointer = () => {
      if (!this.pointerHeld) return;
      this.pointerHeld = false;
      this.setVisible(false);
    };
    elements.holdButton.addEventListener("pointerup", releasePointer);
    elements.holdButton.addEventListener("pointercancel", releasePointer);
    elements.holdButton.addEventListener("pointerleave", releasePointer);
    elements.holdButton.addEventListener("lostpointercapture", releasePointer);
    elements.holdButton.addEventListener("contextmenu", event => event.preventDefault());
  }

  get isVisible(): boolean { return this.visible; }

  showFromKeyboard(): void { this.setVisible(true); }
  hideFromKeyboard(): void { if (!this.openedFromMenu) this.setVisible(false); }
  hide(): void {
    const returnToMenu = this.openedFromMenu;
    this.pointerHeld = false;
    this.setVisible(false);
    if (returnToMenu && this.restoreMenuSurface()) this.elements.menuButton.focus();
  }

  update(source: ScoreboardSource | undefined, localId: string | undefined): void {
    if (!this.visible) return;
    const action = this.mode === "training" && this.openedFromMenu ? scoreboardTeamSwitch(source, localId) : undefined;
    const button = this.elements.switchTeamButton;
    this.switchTeam = action?.team;
    button.hidden = !action;
    button.disabled = !action?.enabled;
    if (action) button.textContent = action.team === 1 ? "JOIN BLUE TEAM" : "JOIN RED TEAM";
    if ((!action || !action.enabled) && button === button.ownerDocument.activeElement) this.elements.closeButton.focus();
    const model = buildScoreboardModel(source, this.mode, localId);
    const signature = JSON.stringify(model);
    if (signature === this.lastModel) return;
    this.lastModel = signature;
    const document = this.elements.root.ownerDocument;
    this.elements.title.textContent = model.title;
    this.elements.summary.textContent = model.summary;
    this.elements.note.textContent = model.note;
    this.elements.content.replaceChildren();
    if (model.groups.length === 0) {
      const empty = document.createElement("p");
      empty.className = "scoreboard-empty";
      empty.textContent = "Waiting for a connected player roster.";
      this.elements.content.append(empty);
      return;
    }
    for (const group of model.groups) {
      const section = document.createElement("section");
      section.className = `scoreboard-team scoreboard-team--${group.id}`;
      section.setAttribute("role", "region");
      const heading = document.createElement("header");
      const name = document.createElement("h3");
      name.id = `scoreboard-group-${group.id}-title`;
      name.textContent = group.label;
      section.setAttribute("aria-labelledby", name.id);
      heading.append(name);
      if (group.score) {
        const score = document.createElement("strong");
        score.textContent = group.score;
        heading.append(score);
      }
      const table = document.createElement("div");
      table.setAttribute("role", "table");
      table.setAttribute("aria-label", `${group.label} player statistics`);
      const columns = document.createElement("div");
      columns.className = "scoreboard-columns";
      columns.setAttribute("role", "row");
      for (const label of ["PLAYER", "SCORE", "K", "D"]) {
        const cell = document.createElement("span");
        cell.setAttribute("role", "columnheader");
        cell.textContent = label;
        columns.append(cell);
      }
      table.append(columns);
      section.append(heading, table);
      if (group.rows.length === 0) {
        const emptyRow = document.createElement("div");
        emptyRow.setAttribute("role", "row");
        const empty = document.createElement("p");
        empty.className = "scoreboard-empty";
        empty.setAttribute("role", "cell");
        empty.setAttribute("aria-colspan", "4");
        empty.textContent = "No players";
        emptyRow.append(empty);
        table.append(emptyRow);
      }
      for (const row of group.rows) {
        const item = document.createElement("div");
        item.className = "scoreboard-player";
        item.setAttribute("role", "row");
        item.dataset.localPlayer = String(row.local);
        item.dataset.alive = String(row.alive);
        item.dataset.downed = String(row.downed);
        const identity = document.createElement("div");
        identity.className = "scoreboard-identity";
        identity.setAttribute("role", "cell");
        identity.append(createClassIcon(document, row.classId));
        const name = document.createElement("strong");
        name.className = "scoreboard-player-name";
        name.textContent = row.name;
        const role = document.createElement("small");
        role.className = "scoreboard-player-role";
        role.textContent = `${row.className.toUpperCase()}${row.bot ? " · BOT" : row.local ? " · YOU" : ""}${row.lifeStatus ? ` · ${row.lifeStatus}` : ""}`;
        identity.append(document.createElement("span"));
        const contribution = document.createElement("small");
        contribution.className = "scoreboard-player-contribution";
        contribution.textContent = [
          `A ${row.assists}`, `DMG ${Math.round(row.damageDealt)}`, `HEAL ${Math.round(row.healingDone)}`,
          `REV ${row.revives}`, `AMMO ${row.ammoSupplied}`, `REPAIR ${Math.round(row.repairsDone)}`,
          ...(this.mode === "checkpoint" ? [`CAP ${row.captures}`, `OBJ ${Math.round(row.objectivePoints)}`] : []),
          ...(this.mode === "base-destruction" ? [`STRUCT ${Math.round(row.structureDamage)}`] : []),
        ].join(" · ");
        identity.lastElementChild!.append(name, role, contribution);
        item.append(identity);
        for (const value of [String(row.score), String(row.kills), String(row.deaths)]) {
          const cell = document.createElement("span");
          cell.className = "scoreboard-stat";
          cell.setAttribute("role", "cell");
          cell.textContent = value;
          item.append(cell);
        }
        table.append(item);
      }
      this.elements.content.append(section);
    }
  }

  private restoreMenuSurface(): boolean {
    const menuOpen = this.elements.menuSurface.parentElement?.classList.contains("menu-open") ?? false;
    this.elements.menuSurface.setAttribute("aria-hidden", String(!menuOpen));
    if (menuOpen) this.elements.menuSurface.setAttribute("aria-modal", "true");
    else this.elements.menuSurface.removeAttribute("aria-modal");
    this.elements.root.removeAttribute("role");
    this.elements.root.removeAttribute("aria-modal");
    this.elements.root.classList.remove("match-scoreboard--modal");
    this.openedFromMenu = false;
    return menuOpen;
  }

  private setVisible(visible: boolean): void {
    this.visible = visible;
    this.elements.root.hidden = !visible;
    if (!visible) {
      this.switchTeam = undefined;
      this.elements.switchTeamButton.hidden = true;
    }
    this.elements.root.setAttribute("aria-hidden", String(!visible));
    if (visible) this.lastModel = "";
  }
}
