# Core Physics and Structural Destruction

## Cosmetic weapon impacts

The server sends one dry surface event per firearm projectile using its travelled segment, direction and damage. Painted terrain uses its strongest interpolated grass, dirt, sand, snow or rock weight. Submerged terrain suppresses dust. Panes use glass, equipment uses metal, unidentified boxes default to wood and unidentified static surfaces default to concrete. Flat ground uses concrete. Material IDs refine these defaults. Terrain sampling leaves existing bullet stopping and damage rules unchanged, so a shot stopped at the legacy zero-height floor can miss lower terrain.

The client uses four instanced meshes from `art/effects/ground-impact.blend` for fragments and sparks. Wood hits mix extra shards and splinters. Dust rises in a fifth batch of camera-facing layers using the explosion smoke texture. Nearby explosions project a larger burst onto the ground beneath them. Quality follows the water impact setting. Map changes clear both effects.

**Scope:** current prototype physics, explosives and structural destruction. Character locomotion and ragdoll presentation are documented separately in [Character Animation and Ragdolls](character-animation-ragdolls.md). Delivery status is tracked in [IMPLEMENTATION.md](../../IMPLEMENTATION.md); sequencing is in [PROJECT_ROADMAP.md](../PROJECT_ROADMAP.md).

**Map authoring rule:** Buildings, structural cover and authored perimeter walls must be destructible. For more durable structures, use stronger destructible components rather than invulnerable geometry. Terrain and out-of-bounds limits are not structures. Training Range, Checkpoint and Base Destruction all follow this rule. Standalone supply lockers are equipment, not structural cover.

## Current implementation

- Rapier (`@dimforge/rapier3d-compat` 0.21) is used for server-owned gameplay physics and client movement/collision mirrors/nonblocking cosmetics, with a 60 Hz fixed step and bounded catch-up in [physicsSandbox.ts](../../src/game/physicsSandbox.ts). Client box mirrors never become dynamic gameplay authority on disconnection.
- Human character creation and teleports preserve the controller's existing 1 cm contact gap above the accepted feet position. Starting the cylinder flush with the ground can briefly embed its base and intermittently stall horizontal sweeps. Cold-start movement tests check progress on every step, not just eventual displacement.
- [Soft enemy separation](../../shared/actorSeparation.ts) slows movement into a nearby living opponent and adds a small outward nudge without removing sideways movement. Human movement reads replicated actors and living Training Range targets; server-driven bots use the same rule with server player state. Teammates, downed/dead bodies and cosmetic ragdolls stay pass-through. The adjustment runs before normal world collision and does not change hit detection, line of sight or human pose validation.
- Dynamic boxes support stacking, mass, friction/restitution, pushing, grabbing/holding, dropping and throwing. Authored server scenarios also provide an **Explosive Physics Box**: a small cuboid with stress-box tuning that uses the shared explosive health, fuse and detonation rules.
- **Explosions impart both translation and rotation.** Grenade, launcher, sticky-bomb and barrel blasts use the same radial falloff and off-centre impulse-point helper ([blastImpulse.ts](../../src/game/blastImpulse.ts)). Explosive barrels apply 10× the standard launcher impulse to physics objects, ragdolls and fracture debris. The point is offset 0.25 m tangentially from each affected body's centre of mass, creating torque. A stable per-body sign alternates the spin direction between nearby objects. Application remains server-authoritative.
- **Shared physics asset tuning.** Common box, stack, target, light-prop, heavy-box, stress-box and barrel archetype dimensions, mass, friction, restitution and material IDs are defined in [physicsAssetTuning.ts](../../shared/physicsAssetTuning.ts). Placement IDs/coordinates remain in the asset catalogues, while explosive health/fuse/damage rules remain in [barrels.ts](../../shared/barrels.ts). Predefined and developer-spawned props use the same archetype values.
- Static ammo lockers use the same indestructible map cuboid for physical collision, camera obstruction and authoritative cover. The floor ring and the pack on the lid are cosmetic, not additional obstacles.
- The server limits punches to their first obstruction and nudges world props through the existing box impulse path. Fixed or destructible surfaces and devices show a cosmetic impact without taking damage. Client-local ragdolls can react along the bounded swing segment without blocking authoritative hit resolution.

**Barrels are physics boxes.** Entries with a `barrel` kind ([barrels.ts](../../shared/barrels.ts)) get an upright Rapier cylinder collider (r 0.4 m, h 1 m) instead of a cuboid. They stand, tip and roll, and reuse the dynamic box paths for interaction, impacts and replication. The server owns damage and detonation, credits the attacker, sends remaining health in `boxHit`, and replicates `active = false` only after triggering the explosion. Base Destruction restores its authored barrels on round restart.
- Local player weapons use physical projectiles; online firearm hits and damage are server validated. Explosives and server-owned boxes are simulated authoritatively online.
- Engineer sentries anchor to validated static support in the existing world. Support loss disables them before another shot and releases a dynamic body; inactive devices can be carried/repositioned without refreshing resources. Sentry bullets use server-owned bounded swept rays, reusing first-hit brick/box/barrel damage. They acquire and damage hostile soldiers as well as training targets; friendly soldiers block bullets without taking friendly damage. Sentry health is damageable by player firearms and exposed blasts; destination device and exploding source colliders are excluded from their own exposure rays.
- Heavy sentries instead fire straight-flight impact shells. Offline they use the launcher collider with CCD; online the server sweeps the same radius through the current gameplay colliders. Both exclude the firing sentry from the flight collision checks and use the normal launcher blast at impact, including cover, player/sentry collateral, structural damage, and barrel ignition.
- Barrel-source colliders are also excluded from player/target blast exposure, so a still-visible detonating barrel cannot shield its own explosion. Existing falloff, impulses, ignition/fuse and collateral rules are otherwise unchanged.
- **Structures use brick grids.** [shared/fracture.ts](../../shared/fracture.ts) targets 0.25 m bricks for the original Range buildings and Checkpoint shortcut and 0.45 m bricks for the other buildings and cover. Perimeter walls use one full-thickness layer of 0.6 m tiles to bound collider counts. Dimensions are fitted to each component. Brick IDs remain stable across replication and reset. Legacy arenas retain individual brick colliders. A tiny collider overlap seals float-rounding seams so a shot or blast cannot leak through an intact wall.
- **Building visibility.** Runtime maps group intact and damaged regions into 40 m cells for renderer frustum culling. Cosmetic fittings drop out past 76 m from the building bounds and return inside 68 m. Zoom extends those ranges. The damage state survives visibility changes. Server collision, structural cover and projectile rules are independent of this presentation setting.
- **Adaptive building regions.** Both official and imported runtime maps partition each authored component into rectangular groups of up to four cells per axis. Each region retains the placement, material, orientation and membership of its original component. The client draws one instance per undamaged opaque region. The first damage expands that region into individual instances. Pristine restoration compacts the slots again. Panes stay separate. Logical bricks, adjacency and worst-case GPU buffer capacity are still allocated at load.
- **Collision.** Runtime clients and servers share the region layout. The server keeps direct brick handles for small fixtures of at most 256 bricks. An opening replaces the affected region with exact surviving colliders. Reset reunites intact regions. Repair rays resolve individual bricks inside a shared collider. Blast exposure checks neighbouring cells when excluding the target collider. The first Rapier step refreshes new shapes for scene queries.
- **Ray queries and collapse.** Firearms and visibility use a per-array bounding volume hierarchy with exact slab tests for candidates. Invalidate the cached tree after every blocker replacement, including same-length replacements. The separate brick tree filters by live integrity. Support checks run on destruction events. Foundation searches use the static connected components reached by the cuts and recheck current integrity for each plane. Sleeping cosmetic pieces are reclaimed first at the existing debris cap. The server retains ownership of structural changes and gameplay rubble.
- **Upright building yaw:** structural components and bricks carry a Y-axis heading. Their collider bounds retain an oriented-box quaternion for server and client collision; face adjacency uses oriented-box separating axes, and fracture chips and settled rubble preserve the same heading. Structural support balance currently evaluates AABB footprints, so rotated support-capacity/overhang estimates remain an approximation pending focused validation.
- **Runtime-map barrels:** authored wooden and explosive barrels are created as the same dynamic Rapier cylinder boxes used by official-map barrels. The server owns movement, grabbing, impulses, explosive health/fuses and detonation; clients mirror replicated transforms with kinematic cylinder colliders and matching barrel presentation. Authored scale is reflected in collider radius/height. They are no longer duplicated as static map blockers.
- **Runtime-map structural physics:** `server/rooms/runtimeMapPhysics.ts` builds the server `BoxSim` from validated Blender-authored structural profiles. `GameRoom` owns per-room damage, collider enable/disable, team-wide non-pane integrity, the existing Base Destruction 75% collapse/respawn rule and full-team detachment. Runtime structural brick state is replicated to clients; local structural colliders and Blender component visibility follow the authoritative updates. Attached ammo/medical supplies are excluded from integrity and become unavailable when their parent structure is fully destroyed. Only assets with authored structural profiles create structural collision; ordinary visual-only GLBs do not gain collision implicitly. Rapier collider rotation uses unit quaternions ([official collider guide](https://rapier.rs/docs/user_guides/javascript/colliders/)).
- **Support carries weight.** Bricks that lose their face-connected path to the ground still detach. When a brick is destroyed, the server also checks the affected foundations and horizontal cuts in the structure. It compares the section's mass with the surviving bearing area and strength, and checks its center of mass against the remaining support footprint. A weakened section can drop under its weight or tip toward the unsupported side even if a path to the ground remains. A normal breach can leave the structure standing, and a failed upper section need not take down the floor below. This is a damage-triggered approximation, not a continuous structural simulation.
- **Small remnants.** When a breach or collapse leaves an isolated standing group of three or fewer bricks next to the break, the server destroys that stub and removes its collision in the same update. Unrelated cover is untouched. [SMALL_REMNANT_MAX_BRICKS](../../shared/rubble.ts) sets the cutoff for both standing stubs and detached clusters.
- **Damage.** Firearm hits damage the first intact brick on the shot path by 40% of weapon damage (carbine 30, sidekick 40). Structural blast damage falls off linearly within 2.5 m. The centre damage is `BRICK_BLAST_DAMAGE` multiplied by the source-specific `STRUCTURAL_BLAST_MULTIPLIERS`: with the current tuning this is 280 for standard blasts, 350 for thrown hand grenades, 385 for launcher rounds (including Heavy Sentry shells), and 560 for explosive barrels. These are tuning values, not test constants; automated expectations derive from the same settings and distance-falloff function. The same tuning applies to settled rubble. Player and prop damage, the 4 m blast radius for actors and props, and knockback are unchanged. Exposure rays ignore the destination brick, the still-active detonating barrel, and intact glass; other cover still shields what is behind it.
- **Glass.** Each HQ or field outpost pane is one translucent, 1-integrity brick. It blocks the first bullet, which shatters it and leaves an open shot line. Blast exposure can shatter it without the pane shielding anything behind it. Glass never carries structural load or becomes settled rubble; an unsupported pane shatters into cosmetic shards.
- **Falling fracture (client-local).** Destroyed bricks and small detached groups break into deterministic primitive chips. Larger detached groups initially fall as compound bodies. A gentle landing can leave the group intact, while fast, heavy impacts scatter it. The debris budget is 256 pieces; cosmetic debris fades out and never blocks or damages players.
- **Settled rubble (server-owned).** After a short fall window, [settledRubble.ts](../../server/rooms/settledRubble.ts) places a representative chunk on a clear, supported surface only when a larger group lands gently enough to stay together. The server estimates landing energy from mass, drop height and motion. Small groups and scattered bricks from hard landings stay cosmetic. Placement is an approximation, not a replay of a client's debris. The room caps pending plus settled chunks at 96 and skips blocked placements rather than trapping players. Settled rubble can be stood on, blocks shots and blasts, and can be shot or blasted apart. If its support disappears it can settle again. Late joiners see the same rubble, round restart clears it, and destroying it does not count against a base again.
- **Sticky bombs.** Sticky bombs are owner-bound physical explosives. They stick on first contact with a surface (world, bricks, boxes) but remain movable world objects: any player can pick one up with `E`, move it, drop it with `E`, or throw it with left-click. The server applies an outward/sideways bounce to living target hitboxes and other players' bodies ([stickyBounce.ts](../../src/game/stickyBounce.ts)); death ragdolls are client-local, so server-owned bombs pass through them to the surface beneath. `G` is reserved for hand grenades. Moving a bomb never transfers original ownership. Right-click switches the sticky gadget between Bomb and Detonator; left-click throws or requests owned-charge detonation, unless carrying another object takes priority. The adhesive kit has three carried charges. Resupply leaves deployed bombs in place. Respawn removes owned bombs and restores stock. Pickup, holders, movement, ammo, detonation, blasts and cleanup are server-owned. Future tactical AI interaction remains unimplemented.
- **Online authority.** The server owns brick integrity: it validates hits, applies damage and support loss, disables brick colliders, rebuilds shot blockers and replicates only changed bricks (`state.bricks`, `int16`: integrity > 0, `0` destroyed, `-1` detached). A `fracture` message with the impact point and launch strength precedes each change so clients throw their local pieces away from the hit. Late joiners receive the brick map without an impact and simply hide broken bricks.
- **Runtime-map event ordering.** Brick state patches and `fracture` messages are delivered through independent callbacks. If a state patch arrives first, the client applies visibility/collision immediately but briefly queues the cosmetic debris transition so the matching fracture message can supply its impact impulse. If no matching message arrives within the configured network-delay window, the client still spawns the debris without an impact impulse. Pending transitions are cleared on map/session reset; the integrity gate prevents duplicate pieces.
- **Objective round restart.** In Checkpoint and Base Destruction, the server restores structure integrity and collision, clears settled rubble, and removes the sparse brick damage entries. Clients restore pristine bricks on the round-reset message rather than relying on numeric updates for the removed entries. On imported maps this restores brick and authored art visibility, collision, and attached supply visibility through the same hooks as damage. Restart clears pending and visible cosmetic debris and discards delayed brick patches and fracture messages from the old round on both map sources. The server resets authored barrels upright at their original scaled spawn positions, releases holders, zeros motion, and restores explosive health and fuse state using the existing barrel reset. Official barrel placement and Training Range pool slots are unchanged.

Engineer structural repair restores existing integrity without recreating colliders: a server-validated aimed brick anchors a bounded 1 m neighborhood of face-connected intact bricks, each within the 3 m repair reach. Damaged neighbors heal together; destroyed/detached bricks stay absent. See the [repair rules and presentation](soldier-classes-weapons.md#repair-tool).

Physics, character collision, projectiles, explosives, fracture pieces and destruction share the fixed-step simulation. Structural collision, cover and routes come from authoritative brick and settled rubble state in the same fixed-step worlds; only falling pieces are presentation physics. Character rig and ragdoll details are in [Character Animation and Ragdolls](character-animation-ragdolls.md).

## Adhesive proximity bombs

Both adhesive bomb variants align their local -Z backing plate against the actual contact surface, including walls, ceilings and slopes. [bombAttachment.ts](../../src/game/bombAttachment.ts) stores a support-local transform, follows moving/rotating props, and releases attachments when the supporting collider or body is removed or disabled. Physical dimensions and backing clearance come from `BOMB_BODY` in [explosives.ts](../../shared/explosives.ts). Breach charges fall under gravity but remain remotely detonatable. Armed proximity bombs explode immediately on support loss; unarmed proximity bombs fall and start a fresh arming delay after landing. Pickup clears the old attachment.

Recon throws proximity bombs through the existing sticky-charge bodies, collision/sticking rules, E pickup/drop/rethrow and normal blast paths. They arm 1.5 seconds after surface contact and require an exposed hostile within 1.5 m of its character center. Pickup disarms them; a subsequent surface contact restarts arming. Original-owner credit and cleanup do not transfer. The sensor never arms in flight or while held, and the 60-second lifetime is not reset by moving. Expiry is harmless, and remote charge detonation excludes proximity bombs. Online sensing/arming, physics, stock and explosion outcomes remain server-owned; clients render replicated arming status. Ground mines are deferred rather than equipped by Recon.

## Explosive barrel chain reactions

The barrel lifecycle is implemented in [shared/barrels.ts](../../shared/barrels.ts) and driven by the authoritative [BoxSim](../../server/rooms/boxSim.ts).

- Wooden barrels are ordinary physics props and cannot be damaged or detonated. Explosive barrels have 225 health, so a single blast cannot immediately kill a fresh barrel: explosive props take at most 210 blast damage with a 4 m falloff.
- A non-lethal firearm hit starts an 8-second burn. A surviving blast hit caps the burn at 2 seconds. Further damage shortens the remaining burn by 0.04 seconds per damage point.
- A firearm hit that reduces health to zero uses the firearm path's zero-second fuse and detonates on the next simulation step. A blast that would reduce health to zero instead leaves the barrel at 1 health and starts a randomized 0.5–1.5-second critical fuse, allowing the blast impulse to move it before detonation.
- Further damage to a critical barrel shortens its fuse. Blast-triggered follow-ups are spaced by at least 0.25 seconds, even when stacked barrels reach zero fuse on the same step. Direct lethal firearm hits still use the normal immediate fuse.
- Impulses are applied to all affected bodies before blast damage and ignition are evaluated. The barrel bonus applies only to structural damage; damage to players and props, the structural blast radius, and cover checks are unchanged.
- The barrel stays active through blast resolution and is disabled only after its explosion has been triggered. Online, the server owns health, fuse, attribution, explosion and inactive-state replication.
- Throws and ordinary collision impacts are physical only; they do not themselves damage or ignite barrels.

The server integration tests cover staggered chain reactions, the stronger barrel impulse, and barrels destroying cover that a launcher blast only damages.

### Burning prop presentation

The reusable [FireEffect](../../src/adapters/rendering/three/fireEffect.ts) renders a flickering flame, a subtle shimmer above it, and rising embers. The shimmer is local to the emitter; it does not warp the background or render the scene a second time. Explosive barrels and the development explosive box use the effect only while active and burning. As the server's remaining fuse counts down, the flame grows taller, the shimmer strengthens, and more embers rise, even without another hit. Short critical fuses start with a stronger flame. The visuals follow the moving prop but rise vertically even when it tips. They do not affect the fuse, collision, or explosion outcome.

## Shared explosion presentation

The existing server detonation event drives [one client effect](../../src/adapters/rendering/three/explosionEffects.ts): a short flash, fire, sparks, and a thick white cloud that gives way to darker smoke. Hand grenades and other ordinary blasts use the standard burst. Launcher impacts (including practice targets and Heavy Sentry shells) use the same opening burst as barrels: a larger flash, more fire and sparks, and more white smoke. Barrels add a fire-and-smoke burst at three times that visual scale after 0.18 seconds, in the same pooled effect. The second stage is cosmetic, not another detonation. The server selects the preset from the source, not the impulse strength or what the projectile hit. The pool reuses the oldest visual when all eight burst slots are full. Particles do not affect collision, visibility checks, or blast outcomes. Bullet impacts and equipment-depletion puffs remain separate.

## Decision: falling pieces are client-local presentation

Chosen by the project owner on 2026-12-11 in place of server-simulated falling debris. Falling chips and islands are still simulated per client and never block players, shots, grenades or blast exposure. The server replicates only brick changes and bounded settled rubble, not individual debris trajectories. Falling piece positions may differ slightly between clients.

## Collision groups

Defined in [physicsGroups.ts](../../src/game/physicsGroups.ts) (membership in the upper 16 bits, filter in the lower 16):

| Group | Membership | Interacts with |
|---|---|---|
| Player | bit 0 | World, boxes, enemy shots (not own projectiles) |
| Projectile | bit 1 | World, boxes, targets (not players) |
| Sentry projectile | bits 1 and 7 | World/default-group objects, targets and players; hostile soldier hits damage, friendly hits only block; ignores its source sentry |
| Target | bit 2 | Projectiles, enemy projectiles |
| Enemy projectile | bit 3 | World, boxes, player |
| Sticky bomb | bit 4 | World, bricks, boxes, ragdolls (bounce only) — **not** players, target hitboxes, projectiles or debris |
| Fracture debris | bit 5 | World, bricks, boxes, other debris, ragdolls — **not** players or projectiles |
| Ragdoll | bit 6 | World, bricks, boxes, debris, other ragdolls, sticky bombs — **not** players or other projectiles |

Blast cover rays skip debris and ragdoll colliders (`isCosmeticGroup`).

## Ownership and boundary

- **Shared/domain:** brick grid, adjacency, integrity/support rules, blast falloff, ragdoll rig definition, network encodings ([fracture.ts](../../shared/fracture.ts), [ragdolls.ts](../../shared/ragdolls.ts)).
- **Physics runtime:** Rapier bodies, colliders, joints, stepping and queries ([fractureDebris.ts](../../src/game/fractureDebris.ts), [ragdollPhysics.ts](../../src/game/ragdollPhysics.ts), [boxSim.ts](../../server/rooms/boxSim.ts)).
- **Gameplay/application:** requests damage/impulses and maps outcomes to game events ([GameRoom.ts](../../server/rooms/GameRoom.ts), [main.ts](../../src/main.ts)).
- **Server authority:** validates online requests; owns brick integrity, box/explosive simulation and ragdoll triggers.
- **Presentation:** instanced bricks/pieces ([fractureRenderer.ts](../../src/adapters/rendering/three/fractureRenderer.ts)) and ragdoll meshes ([ragdoll.ts](../../src/game/ragdoll.ts)); presentation never becomes a gameplay blocker.

## Rapier documentation verification

Every new or changed physics implementation must be checked against the official [Rapier documentation](https://rapier.rs/docs/) and, where relevant, the JavaScript/TypeScript API guides:

- [Joints guide](https://www.rapier.rs/docs/user_guides/javascript/joints/)
- [Rigid bodies](https://rapier.rs/docs/user_guides/javascript/rigid_bodies/)
- [Colliders](https://rapier.rs/docs/user_guides/javascript/colliders/)
- [Character controllers](https://rapier.rs/docs/user_guides/javascript/character_controller/)
- [Advanced collision detection](https://rapier.rs/docs/user_guides/javascript/advanced_collision_detection/)

Before implementation or API adaptation, verify the installed Rapier version and actual TypeScript declarations. Do not assume API names or behavior from examples, memory or older documentation. When an implementation departs from current documentation or an API warning, record the reason and tested behavior.

### Recorded deviations and runtime findings (Rapier 0.21.0)

- **Spherical joint limits/motors.** `createImpulseJoint` returns spherical joints as the base `ImpulseJoint` class at runtime, so the declared `SphericalImpulseJoint.configureMotorVelocity` does not exist and no spherical limit API is exposed. The previous rig's spherical damping therefore never ran. [ragdollPhysics.ts](../../src/game/ragdollPhysics.ts) uses the raw impulse-joint set (`jointSetLimits`, `jointConfigureMotorVelocity`) behind a checked helper; [ragdollPhysics.test.ts](../../src/game/ragdollPhysics.test.ts) verifies the limits against the real runtime so an upgrade that changes this fails loudly.
- **Revolute limit sign.** With axis +X, negative angles swing the child toward +Z (verified empirically): knees use `[-2.3, 0]`, elbows `[0, 2.4]`.
- **Disabled colliders** stay in Rapier scene queries until the next `world.step()` (verified on 0.21.0 for both `Collider.setEnabled` and `RigidBody.setEnabled`). The sandbox therefore tracks disabled brick and box handles itself; gameplay queries filter with `isColliderEnabled`, so a broken brick or detonated barrel stops blocking shots and blasts immediately.

Physics review must confirm:

- Correct body type and collider attachment.
- Correct fixed-step and accumulator ownership.
- Correct joint type, anchors, limits and motor/damping configuration.
- Correct collision groups, events and query filtering.
- Correct wake/sleep, CCD, gravity and impulse handling.
- Correct removal order for joints, colliders, bodies and presentation meshes.
- Stable self-collision filtering and ragdoll cleanup.
- Tests against the same Rapier runtime used by client and server builds.

Avoid multiple fixed-step owners or client-authoritative damage. Keep Rapier handles and Three.js meshes out of engine-neutral shared state.

## Bounded prototype rules

- Fracture pieces: at most 256 per client, 20-second lifetime, oldest evicted first; islands only shatter when the budget allows.
- Firearms and explosives both damage structural bricks. Destroyed bricks remove both cover and collision, including in the former static walls and cover. Breaking perimeter walls does not remove a map's movement limits.
- Destroyed bricks do not repair during a room's lifetime; reconnecting clients start from pristine and apply the server's brick map.

These are current prototype rules, not necessarily final balancing values.

## Test scenarios

- Near, distant, shielded and repeated explosions; verify shared radial falloff and cover filtering.
- Direct firearm hits and blast damage against bricks; connected-component support loss and roof/component detachment.
- Collision, movement, line-of-sight and blast queries before and after a breach.
- Explosive-barrel ignition, critical fuse, staggered chain reactions, impulse ordering, spin and removal/replication.
- Sticky/breach/proximity bomb attachment, pickup, support loss, arming, detonation and cleanup.
- Duplicate event handling, debris budgets/lifetimes and cleanup.
- Performance at normal and maximum intended body/component counts.

Automated coverage is split by boundary: `src/game/physicsSandbox.test.ts` covers the shared Rapier world factory and asset tuning; `server/rooms/boxSim.test.ts` covers authoritative boxes, explosives and blast simulation; `server/rooms/GameRoom.test.ts` covers room-level damage, structural state and replication; session-recovery tests cover retained world/lifecycle state. The unused browser combat engine is retired rather than maintained as a second implementation. Test presence is not a pass result; see [IMPLEMENTATION.md](../../IMPLEMENTATION.md) for executed evidence.

Interactive browser checks still matter for visual destruction, debris readability, pointer-lock gameplay and multi-client consistency. The user performs browser/two-client playtests unless an agent first receives explicit approval.
## Historical brief

The original browser physics implementation brief is preserved in [archive](../archive/physics-engine-implementation-brief.md) for unique historical acceptance material. It is not the active source of status.

- **Custom-map fracture presentation (verification pending):** runtime-map structural components use the same per-brick instanced renderer and debris pool as official maps. Fracture messages carry the authoritative brick transitions and impact, with state-first fallback as described above. The shared debris meshes are excluded from the official-map visibility switch, so hiding the official arena does not hide imported-map chips, shards or falling sections. Authored GLB details remain attached to their corresponding structural bricks. Server-owned integrity and collision remain authoritative. Do not mark the feature complete until single-hit chips, physical collapse, glass shards and multiplayer consistency are browser-verified.


## Custom-map authored building parity

Custom-map HQ and outpost placements must use the same `radar-hq` and `field-outpost` GLB assets and Blender-generated structural profiles as the official maps. Do not render a separate box-only building substitute. Structural bricks remain authoritative for damage, glass, debris and collapse; the authored GLB supplies the detailed visual model, with non-structural details attached to the brick they belong to so damage hides the matching detail. Keep this path shared across Training Range, Checkpoint and Base Destruction wherever structural assets are supported.


## Procedural custom-map destruction test assets

The Map Editor Buildings category includes two non-Blender structural fixtures:
- **TEST WALL ASSET**: one freestanding wall panel, useful for checking single-brick damage and visible debris without authored GLB visuals.
- **TEST COLLAPSE ASSET**: two parallel wall supports and a connecting roof, useful for checking whether damage to the supports detaches and physically collapses the roof.

These are structural-profile assets, not Blender models. They use the same runtime-map brick generation, authoritative damage, fracture replication and debris pipeline as other custom-map structures. Use them in Training Range first to isolate shared destruction behavior from Blender-authored asset conversion. Browser verification remains required.

A checked-in Map Editor-format test map lives at [`tests/fixtures/destruction-test-map.game02map.json`](../../tests/fixtures/destruction-test-map.game02map.json). It contains a player spawn, the TEST WALL and the TEST COLLAPSE ASSET. The server integration tests read this saved JSON, run it through `parseCustomMap` and `convertCustomMapToRuntime`, and start an actual Training Range room. The networked test fires real player shot messages through the server projectile and hit-resolution path, consumes the resulting `onBricks` and `onFracture` callbacks through the same `RuntimeMapFractureClient` used by `main.ts`, and verifies Rapier chip bodies plus rendered instances. It also applies an authoritative grenade blast to an imported structure, removes both collapse supports, verifies that the roof becomes a compound dynamic island, and advances it through landing while checking that its debris remains above the floor and rendered.

The same integration test builds the client physics world with the production `PhysicsSandbox`, structural colliders and `runtimeMapGroundColliders()`. A separate probe over the generated ground outside the default sandbox floor must emit a Rapier contact event and settle vertically; this specifically guards against debris falling through the custom-map ground. A focused glass test separately verifies that a destroyed custom-map pane produces eight shard bodies and eight rendered instances. The suite therefore covers editor JSON loading, authoritative shots and blasts, network state/message delivery, wall chips, glass shards, detached roof physics, default and generated ground collision, and rendered debris. The Map Editor must also be able to reopen the fixture; procedural structural assets are reconstructed from their shared structural profiles rather than requiring a GLB. The fixture follows the exact versioned JSON shape emitted by `MapEditor.saveMap()`. CI must pass before treating automated coverage as verified, and browser save/reopen and playtesting across supported modes remain required.
