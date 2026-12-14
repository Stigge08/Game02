import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM } from "../../shared/playSession";
import type { NetworkPort } from "../application/ports/network";
import type { GameMenu } from "./menu";

type RoundNetwork = Pick<NetworkPort, "startBaseDestruction" | "startCheckpoint" |
  "restartBaseDestruction" | "restartCheckpoint" | "lockClassLoadout">;
type DeployMenu = Pick<GameMenu, "openDeployMenu" | "setPlayButtonMode">;

export class RoundTransitions {
  private readonly objective: Parameters<DeployMenu["setPlayButtonMode"]>[1];
  private deployed = false;

  constructor(private readonly mode: string | undefined, private readonly network: RoundNetwork | undefined,
    private readonly menu: DeployMenu, private readonly resumeAfterRespawn: () => void) {
    this.objective = mode === BASE_DESTRUCTION_ROOM ? "base destruction" : mode === CHECKPOINT_ROOM ? "checkpoint" : undefined;
    this.menu.setPlayButtonMode(false, this.objective);
  }

  onDeploy(): void {
    if (this.mode === BASE_DESTRUCTION_ROOM) this.network?.startBaseDestruction();
    else if (this.mode === CHECKPOINT_ROOM) this.network?.startCheckpoint();
    this.deployed = true;
    this.network?.lockClassLoadout();
    this.menu.setPlayButtonMode(false, this.objective);
  }

  requestRestart(): void {
    if (this.mode === BASE_DESTRUCTION_ROOM) this.network?.restartBaseDestruction();
    else if (this.mode === CHECKPOINT_ROOM) this.network?.restartCheckpoint();
  }

  onRoundReset(): void {
    this.deployed = false;
    this.openDeploy();
  }

  onLocalRespawn(): void {
    if (!this.objective || this.deployed) this.resumeAfterRespawn();
  }

  onPointerUnlock(downed: boolean, resultsOpen: boolean): void {
    if (!downed && !resultsOpen) this.openDeploy();
  }

  openDeploy(): void {
    this.menu.setPlayButtonMode(this.deployed, this.objective);
    this.menu.openDeployMenu();
  }

  returnToDeploy(): void {
    this.menu.openDeployMenu();
  }
}
