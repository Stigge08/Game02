import type * as THREE from "three";
import { GRAB_REACH } from "../../shared/protocol.js";
import { SENTRY, type SentryFeedback, type SentryRequest, type SentryResult, type SentrySnapshot, type SentryVariant } from "../../shared/sentry.js";
import { SentryVisuals } from "../presentation/sentryVisuals.js";
import type { SentryPhysics } from "./sentryPhysics.js";

type Options = {
  actorId: () => string;
  status: () => string;
  variant: () => SentryVariant | undefined;
  holdingOther: () => boolean;
  yaw: () => number;
  notice: (title: string, detail: string) => void;
  send: (request: SentryRequest) => void;
};

function reasonText(reason: string): string {
  const reasons: Record<string, string> = {
    overlap: "KEEP FOOTPRINT CLEAR OF PLAYERS AND OBJECTS",
    blocked: "A WALL OR OBJECT BLOCKS THE INTERACTION",
    "blocked-or-out-of-range": "MOVE CLOSER WITH A CLEAR LINE OF SIGHT",
    "out-of-range": `PLACE WITHIN ${SENTRY.placementReach} M`,
    "out-of-bounds": "PLACE INSIDE THE ARENA",
    "owner-limit": "ONE SENTRY PER OWNER / WAIT FOR EXPIRY OR DESTRUCTION",
    "not-owner": "ONLY THE ORIGINAL OWNER CAN TOGGLE",
    active: "OWNER MUST DEACTIVATE BEFORE PICKUP",
    empty: "NO ROUNDS / MOVABLE BUT NO RESUPPLY",
    held: "PLACE THE HELD SENTRY BEFORE ACTIVATING",
    "needs-placement": "REPOSITION ON SUPPORTED GROUND",
    "moving-support": "MOVING OBJECTS CANNOT SUPPORT A SENTRY",
    unsupported: "PLACE THE WHOLE FOOTPRINT ON STABLE GROUND",
    "uneven-support": "THE FOOTPRINT NEEDS LEVEL SUPPORT",
    slope: "CHOOSE NEAR-HORIZONTAL GROUND",
    "no-surface": "LOOK AT GROUND OR A STATIC PLATFORM",
    "hands-occupied": "DROP THE OTHER HELD OBJECT FIRST",
    "not-found": "SENTRY REMOVED OR EXPIRED",
    "not-held": "PICK UP THE INACTIVE SENTRY BEFORE REPOSITIONING",
    "variant-mismatch": "KEEP THE ORIGINAL SENTRY VARIANT WHEN MOVING",
  };
  return reasons[reason] ?? reason.replaceAll("-", " ").toUpperCase();
}

/** Client composition for preview, intent and replicated presentation, not online outcomes. */
export class SentryClient {
  physics?: SentryPhysics;
  readonly visuals: SentryVisuals;
  private readonly network = new Map<string, SentrySnapshot>();
  private mode?: SentryVariant;
  private nextRequest = 0;
  private pending?: { id: string; action: SentryRequest["action"]; elapsed: number };
  private previousHeld?: string;
  private noticeRemaining = 0;

  constructor(private readonly interactionCamera: () => THREE.Camera, scene: THREE.Scene, private readonly options: Options,
    blockers: THREE.Object3D[] = []) {
    this.visuals = new SentryVisuals(scene, blockers);
  }

  get previewActive(): boolean { return this.mode !== undefined; }
  held(): string | undefined { return this.physics?.heldBy(this.options.actorId()); }
  snapshots(): readonly SentrySnapshot[] {
    return this.options.status() === "online" ? [...this.network.values()] : this.physics?.snapshots() ?? [];
  }
  receive(snapshot: SentrySnapshot): void {
    this.network.set(snapshot.id, snapshot);
    this.physics?.syncNetwork([...this.network.values()]);
    this.visuals.sync([...this.network.values()]);
  }
  remove(id: string): void {
    this.network.delete(id);
    this.physics?.syncNetwork([...this.network.values()]);
    this.visuals.remove(id);
  }
  clear(): void {
    this.cancel();
    this.network.clear();
    this.physics?.clear();
    this.visuals.clear();
    this.pending = undefined;
    this.previousHeld = undefined;
    this.noticeRemaining = 0;
  }
  cancel(): void { this.mode = undefined; this.visuals.hidePreview(); }
  togglePreview(): void {
    if (this.mode) { this.cancel(); return; }
    const held = this.snapshots().find((item) => item.id === this.held());
    const variant = held?.variant ?? this.options.variant();
    if (!variant) { this.options.notice("SENTRY NOT EQUIPPED", "SELECT A SENTRY KIT IN YOUR CLASS LOADOUT"); return; }
    if (this.options.holdingOther()) { this.options.notice("HANDS OCCUPIED", "DROP HELD OBJECT FIRST"); return; }
    if (this.options.status() === "connecting" || !this.physics) {
      this.options.notice("SENTRY UNAVAILABLE", "WAIT FOR WORLD AND CONNECTION"); return;
    }
    this.mode = variant;
  }
  primary(): boolean {
    if (!this.mode && !this.held()) return false;
    if (!this.mode) { this.togglePreview(); return true; }
    if (!this.physics) return true;
    const camera = this.interactionCamera();
    const placement = this.physics.findPlacement(camera.position, camera.getWorldDirection(camera.position.clone()),
      this.options.yaw(), this.held(), this.options.actorId());
    if (placement.reason) { this.options.notice("PLACEMENT BLOCKED", reasonText(placement.reason)); return true; }
    this.request({ requestId: this.requestId(), action: "place", variant: this.mode,
      point: placement.point, yaw: this.options.yaw(), ...(this.held() ? { id: this.held() } : {}) });
    return true;
  }
  interact(action: "toggle" | "grab", expectedId?: string): boolean {
    if (!this.physics) return false;
    const id = this.visuals.pick(this.interactionCamera(), GRAB_REACH);
    if (!id || (expectedId !== undefined && id !== expectedId)) return false;
    this.request({ requestId: this.requestId(), action, id });
    return true;
  }
  canPickUp(id: string): boolean {
    const item = this.snapshots().find((snapshot) => snapshot.id === id);
    return !!item && !item.holder && (item.ownerId === this.options.actorId() ||
      item.state === "inactive" || item.state === "fallen" || item.state === "empty");
  }
  feedback(feedback: SentryFeedback): void {
    if (this.pending?.id !== feedback.requestId) return;
    const action = this.pending.action;
    if (feedback.ok && this.pending.action === "place") this.cancel();
    this.pending = undefined;
    this.displayResult(feedback, action);
  }
  update(delta: number, interactive: boolean): void {
    this.visuals.step(delta);
    this.noticeRemaining = Math.max(0, this.noticeRemaining - delta);
    if (this.pending) {
      this.pending.elapsed += delta;
      if (this.pending.elapsed > 3) {
        this.pending = undefined;
        this.noticeRemaining = 2;
        this.options.notice("SERVER RESPONSE DELAYED", "CHECK CONNECTION BEFORE RETRYING");
      }
    }
    const held = this.held();
    if (held && held !== this.previousHeld) this.mode = this.snapshots().find((item) => item.id === held)?.variant;
    this.previousHeld = held;
    if (!interactive) { this.cancel(); return; }
    if (this.options.status() !== "online") this.visuals.sync(this.snapshots());
    if (this.mode && this.physics) {
      const camera = this.interactionCamera();
      const placement = this.physics.findPlacement(camera.position, camera.getWorldDirection(camera.position.clone()),
        this.options.yaw(), held, this.options.actorId());
      this.visuals.showPreview(this.mode, placement.point, this.options.yaw(), !placement.reason);
      if (this.noticeRemaining === 0) this.options.notice(placement.reason ? "PLACEMENT BLOCKED" : "SENTRY PLACEMENT",
        placement.reason ? reasonText(placement.reason) : "LEFT CLICK PLACE / Q OR RIGHT CLICK CANCEL");
    } else {
      const snapshots = this.snapshots();
      const id = snapshots.length ? this.visuals.pick(this.interactionCamera(), GRAB_REACH) : undefined;
      const item = snapshots.find((snapshot) => snapshot.id === id);
      if (item && this.noticeRemaining === 0) this.options.notice(`${item.variant.toUpperCase()} SENTRY / ${item.state.toUpperCase()}`,
        `${Math.ceil(item.health)} HP / ${item.rounds} ROUNDS / ${item.ownerId === this.options.actorId() ? "E PICK UP & DISABLE" : "E MOVE WHEN INACTIVE"}`);
    }
  }
  private requestId(): string { return `sentry-${++this.nextRequest}`; }
  private request(request: SentryRequest): void {
    if (this.pending) { this.options.notice("SENTRY REQUEST PENDING", "WAIT FOR SERVER CONFIRMATION"); return; }
    if (this.options.status() === "connecting" || !this.physics) {
      this.options.notice("SENTRY UNAVAILABLE", "WAIT FOR WORLD AND CONNECTION"); return;
    }
    if (request.action !== "toggle" && this.options.holdingOther()) {
      this.noticeRemaining = 2;
      this.options.notice("SENTRY ACTION REJECTED", reasonText("hands-occupied")); return;
    }
    if (this.options.status() === "online") {
      this.pending = { id: request.requestId, action: request.action, elapsed: 0 };
      this.options.send(request);
      return;
    }
    const actor = this.options.actorId();
    const eye = this.interactionCamera().position;
    let result: SentryResult;
    if (request.action === "place") {
      result = this.physics.place(actor, request.variant, eye, request.point, request.yaw, request.id);
      if (result.ok) this.cancel();
    } else if (request.action === "grab") {
      result = this.physics.grab(request.id, actor, eye);
    } else {
      result = this.physics.toggle(request.id, actor, eye);
    }
    this.displayResult(result, request.action);
    this.visuals.sync(this.snapshots());
  }
  private displayResult(result: SentryResult, action: SentryRequest["action"]): void {
    this.noticeRemaining = 2;
    const title = action === "place" ? "SENTRY PLACED" : action === "grab" ? "SENTRY HELD" : "SENTRY STATE UPDATED";
    const detail = action === "grab" ? "Q OR LEFT CLICK PREVIEW / ORIGINAL OWNER RETAINED"
      : "OWNER E PICK UP & DISABLE";
    this.options.notice(result.ok ? title : "SENTRY ACTION REJECTED", result.ok ? detail : reasonText(result.reason));
  }
}
