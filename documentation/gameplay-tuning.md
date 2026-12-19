# Gameplay tuning quick reference

Edit the linked source files, not this guide. Player combat settings live in one file. Structure-only damage and physics have separate settings.

## Player combat

Edit [player combat tuning](../shared/playerCombatTuning.ts) for firearm damage, fire rate, handling impulse, ammunition, reload time, range, ballistics, launcher settings, carried explosives, blast radius, helmets and torso armor. The repository owner (@Stigge08) owns this file. Agents must get explicit owner approval before changing weapon tuning values.

## Weapons and explosions

| To change… | Edit |
|---|---|
| Firearm damage, fire rate, range, or handling | [`FIREARM_TUNING`](../shared/playerCombatTuning.ts) |
| Rocket and grenade launcher stats | [Launcher tuning](../shared/playerCombatTuning.ts) |
| Hand grenade and other explosive behavior | [`EXPLOSIVE_RULES`](../shared/playerCombatTuning.ts) |
| Launchers or thrown hand grenades against structures and settled rubble only | [`STRUCTURAL_BLAST_MULTIPLIERS`](../shared/explosives.ts#L39) |
| Explosive barrels against structures and settled rubble only | [`EXPLOSIVE_BARREL.structuralDamageMultiplier`](../shared/barrels.ts#L10) |
| Barrel health, fuse, chain timing, or knockback | [`EXPLOSIVE_BARREL`](../shared/barrels.ts#L10) |
| Base damage and radius for all structural blasts | [`BRICK_BLAST_DAMAGE` and `BRICK_BLAST_RADIUS`](../shared/fracture.ts#L14) |
| Blast radius for players and props | [`BLAST_RADIUS`](../shared/playerCombatTuning.ts) |
| Fraction of firearm damage that applies to bricks | [`FIREARM_BRICK_DAMAGE_FACTOR`](../shared/fracture.ts#L13) |

For example, to make only barrels break more walls, raise `structuralDamageMultiplier` in the barrel settings. At the blast center, structural damage is the base damage multiplied by the source multiplier, before distance falloff. Automated tests read these canonical values and the shared falloff function; don't duplicate tuned damage numbers in test assertions. Don't change the base damage unless you want to affect other explosions too.

## Objects and structures

| To change… | Edit |
|---|---|
| Prop and barrel dimensions, mass, friction, or bounce | [Shared physics asset tuning](../shared/physicsAssetTuning.ts#L8) |
| Sandbox physics object placement | [Physics box definitions](../shared/physicsBoxes.ts#L30) |
| Range building and cover geometry | [Range structures](../shared/structures.ts) |
| Base Destruction building geometry and authored integrity | [Base Destruction map](../shared/baseDestruction.ts) |
| Checkpoint structure geometry and authored integrity | [Checkpoint map](../shared/checkpoint.ts) |
| Brick size and default integrity | [Fracture settings](../shared/fracture.ts#L9) |
| Structural load, support and tipping | [Structural support](../shared/structuralSupport.ts) |
| Glass pane integrity | [`WINDOW_PANE_INTEGRITY`](../shared/structures.ts#L20) |
| Settled rubble durability, small-remnant cutoff, and hard-landing rule | [Rubble tuning](../shared/rubble.ts#L10) |

See [Physics and destruction](systems/physics-destruction.md) for what each system affects. Restart the server and reload the client together when testing shared tuning changes.
