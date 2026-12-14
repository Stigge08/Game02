import * as THREE from "three";
import type { RepairStatus } from "../../shared/repairTool";

export class RepairFeedback {
  private readonly highlights = new THREE.Group();
  private readonly geometry = new THREE.BoxGeometry(1, 1, 1);
  private readonly edges = new THREE.EdgesGeometry(this.geometry);
  private readonly fill = new THREE.MeshBasicMaterial({
    color: 0x50ffb0, transparent: true, opacity: 0.22, depthWrite: false,
  });
  private readonly stroke = new THREE.LineBasicMaterial({ color: 0xb5ffdf, transparent: true, opacity: 1 });
  private readonly panel: HTMLElement;
  private readonly title: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly progress: HTMLElement;
  private readonly bar: HTMLElement;

  constructor(scene: THREE.Scene, get: (selector: string) => HTMLElement) {
    this.panel = get("#repair-feedback");
    this.title = get("#repair-feedback-title");
    this.detail = get("#repair-feedback-detail");
    this.progress = get("#repair-progress");
    this.bar = get("#repair-progress-bar");
    this.highlights.name = "structural-repair-highlights";
    this.highlights.visible = false;
    scene.add(this.highlights);
  }

  update(status: RepairStatus | undefined, active: boolean, bricks: readonly {
    position: readonly [number, number, number]; size: readonly [number, number, number];
  }[] = [], canMove = false): void {
    this.panel.hidden = !status;
    this.highlights.visible = Boolean(status && active && bricks.length);
    if (this.highlights.visible) {
      while (this.highlights.children.length < bricks.length) {
        const group = new THREE.Group();
        const fill = new THREE.Mesh(this.geometry, this.fill);
        const edges = new THREE.LineSegments(this.edges, this.stroke);
        fill.renderOrder = 2;
        edges.renderOrder = 3;
        group.add(fill, edges);
        this.highlights.add(group);
      }
      this.highlights.children.forEach((highlight, index) => {
        const brick = bricks[index];
        highlight.visible = !!brick;
        if (!brick) return;
        highlight.position.set(...brick.position);
        highlight.scale.set(...brick.size).addScalar(0.018);
      });
    }
    if (!status) return;
    const percent = Math.round(100 * status.integrity / status.maximum);
    const damage = percent <= 30 ? "CRITICAL" : percent <= 65 ? "HEAVY DAMAGE" : "LIGHT DAMAGE";
    this.title.textContent =
      percent === 100 ? "REPAIR COMPLETE" : active ? "REPAIRING · HOLD E"
        : canMove ? "TAP E TO MOVE / HOLD E TO REPAIR" : "HOLD E TO REPAIR";
    this.detail.textContent = status.target.kind === "sentry"
      ? `SENTRY · ${status.integrity}/${status.maximum} HP${percent === 100 ? "" : ` · ${damage}`}`
      : `STRUCTURE · ${bricks.length} DAMAGED BRICKS · ${percent}% AREA INTEGRITY`;
    this.progress.setAttribute("aria-valuenow", String(percent));
    this.bar.style.width = `${percent}%`;
    this.bar.style.backgroundColor = status.target.kind === "sentry" && percent <= 65
      ? percent <= 30 ? "#ff6960" : "#ffbc60" : "";
  }

  animate(seconds: number): void {
    if (!this.highlights.visible) return;
    const pulse = 0.5 + 0.5 * Math.sin(seconds * Math.PI * 3);
    this.fill.opacity = 0.16 + pulse * 0.18;
    this.stroke.opacity = 0.65 + pulse * 0.35;
  }
}
