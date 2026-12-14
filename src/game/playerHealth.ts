export class PlayerHealth {
  private currentHealth: number;
  private remainingRespawnTime = 0;

  constructor(
    readonly maxHealth: number,
    readonly respawnDelay: number,
  ) {
    if (!Number.isFinite(maxHealth) || maxHealth <= 0) {
      throw new RangeError("Maximum health must be positive and finite");
    }
    if (!Number.isFinite(respawnDelay) || respawnDelay <= 0) {
      throw new RangeError("Respawn delay must be positive and finite");
    }
    this.currentHealth = maxHealth;
  }

  get health(): number {
    return this.currentHealth;
  }

  get dead(): boolean {
    return this.currentHealth === 0;
  }

  get respawnTimer(): number {
    return this.remainingRespawnTime;
  }

  synchronize(health: number): void {
    if (!Number.isFinite(health) || health < 0 || health > this.maxHealth) {
      throw new RangeError("Server health must be between zero and maximum health");
    }
    this.currentHealth = health;
    this.remainingRespawnTime = 0;
  }

  damage(amount: number): boolean {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new RangeError("Damage must be positive and finite");
    }
    if (this.dead) return false;
    this.currentHealth = Math.max(0, this.currentHealth - amount);
    if (this.dead) this.remainingRespawnTime = this.respawnDelay;
    return true;
  }

  /** Restores a server-selected nonzero health value after a revive. */
  revive(health: number): void {
    if (!Number.isFinite(health) || health <= 0 || health > this.maxHealth) {
      throw new RangeError("Revive health must be positive and no greater than maximum health");
    }
    this.currentHealth = health;
    this.remainingRespawnTime = 0;
  }

  /** Restores full health immediately, for when the server decides the respawn. */
  respawn(): void {
    this.currentHealth = this.maxHealth;
    this.remainingRespawnTime = 0;
  }

  update(delta: number, canRespawn = true): boolean {
    if (!Number.isFinite(delta) || delta < 0) {
      throw new RangeError("Elapsed time must be non-negative and finite");
    }
    if (!this.dead) return false;
    this.remainingRespawnTime = Math.max(0, this.remainingRespawnTime - delta);
    if (this.remainingRespawnTime > 0 || !canRespawn) return false;
    this.currentHealth = this.maxHealth;
    return true;
  }
}
