# Core Physics and Structural Destruction

**Scope:** current prototype behaviour and next refinement requirements. Delivery status is tracked in [IMPLEMENTATION.md](../../IMPLEMENTATION.md); sequencing is in [PROJECT_ROADMAP.md](../PROJECT_ROADMAP.md).

## Current implementation

- Rapier (`@dimforge/rapier3d-compat` 0.21) is used for browser/offline physics and server-owned online physical simulations, with a 60 Hz fixed step and bounded catch-up in [physicsSandbox.ts](../../src/game/physicsSandbox.ts).
- Dynamic boxes support stacking, mass, friction/restitution, pushing, grabbing/holding, dropping and throwing. The offline developer asset library also provides an **Explosive Physics Box**: the same small cuboid body, mass, friction and restitution as a standard stress box, but with the explosive health/burn/fuse/detonation lifecycle. It receives the normal blast impulse; only a barrel-originated explosion uses the barrel-specific multiplier, applied to every affected physics object.
- **Explosions impart both translation and rotation.** Offline projectile blasts and barrel detonations, plus online grenade, launcher, sticky-bomb and barrel blasts, use the same off-centre impulse-point helper ([blastImpulse.ts](../../src/game/blastImpulse.ts)). The radial impulse magnitude and falloff remain shared. A normal grenade/launcher/sticky-bomb blast uses 1× impulse; a barrel-originated blast applies `EXPLOSIVE_BARREL.blastImpulseMultiplier` (currently 10×) to every exposed affected physics object, not only to barrels. The same source multiplier is carried to client-local ragdolls and fracture debris, and to server-created target ragdolls/structure fragments. Blast damage and cover checks remain unchanged; the point is offset 0.25 m tangentially from each affected body's centre of mass, creating torque. A stable per-body sign alternates the spin direction between nearby objects. Online application remains server-authoritative.
- **Shared physics asset tuning.** Common box, stack, target, light-prop, heavy-box, stress-box and barrel archetype dimensions, mass, friction, restitution and material IDs are defined in [physicsAssetTuning.ts](../../shared/physicsAssetTuning.ts). Placement IDs/coordinates remain in the asset catalogues, while explosive health/fuse/damage rules remain in [barrels.ts](../../shared/barrels.ts). Predefined and developer-spawned props use the same archetype values.

**Barrels are physics boxes.** Entries in `BOXES` with a `barrel` kind ([barrels.ts](../../shared/barrels.ts)) get an upright Rapier cylinder collider (r 0.4 m, h 1 m) instead of a cuboid, with the same default zero linear/angular damping as other dynamic boxes, so they stand, tip and roll, and reuse every box path: pushing, `E` grab/drop, left-click throw, shot impulses, blast impulses and online box replication. Standard (wooden) barrels never take damage. Explosive barrels have 150 health and follow the staggered, physics-driven chain-reaction rules below. Their explosion uses the existing sticky-bomb blast, affecting players, targets, ragdolls, boxes, barrels and structural bricks. Health, ignition and fuse state use shared `ExplosiveBarrels` rules on both sides; online the server owns damage and detonation, credits the attacker, sends remaining health in `boxHit`, and replicates `active = false` only after triggering the explosion. Detonated barrels do not respawn during a session (online: room lifetime).
- Local player weapons use physical projectiles; online firearm hits and damage are server validated. Explosives and server-owned boxes are simulated authoritatively online.
- Engineer sentries anchor to validated static support in the existing world. Support loss disables them before another shot and releases a dynamic body; inactive devices can be carried/repositioned without refreshing resources. Sentry bullets travel offline as physical projectiles and online as bounded swept rays, reusing first-hit brick/box/barrel damage. Direct bullets stop at players without damaging them. Sentry health is damageable by player firearms and exposed blasts; destination device and exploding source colliders are excluded from their own exposure rays.
- Heavy sentries instead fire straight-flight impact shells. Offline they use the launcher collider with CCD; online the server sweeps the same radius through the current gameplay colliders. Both exclude the firing sentry from the flight collision checks and use the normal launcher blast at impact, including cover, player/sentry collateral, structural damage, and barrel ignition.
- Barrel-source colliders are also excluded from player/target blast exposure, so a still-visible detonating barrel cannot shield its own explosion. Existing falloff, impulses, ignition/fuse and collateral rules are otherwise unchanged.
- **Every structural component is a brick grid.** [shared/fracture.ts](../../shared/fracture.ts) splits all supports, walls and roofs of the test hut and both sandbox buildings into ~0.5 m bricks (1,128 bricks, stable indexes). Each intact brick is one static Rapier cuboid collider; the client draws all of them with one instanced mesh.
- **Support is per brick.** Bricks are face-connected (also across components); a brick touching the ground is grounded. When bricks are destroyed, every intact brick that lost its face-connected path to the ground becomes *detached*. Holes do not collapse a building; cutting every path to the ground does.
- **Damage.** Firearm hits damage the first intact brick on the shot path by 40% of weapon damage (carbine 30, sidekick 40). Explosions damage every exposed intact brick within 2.5 m with linear falloff (140 at the centre, destroying bricks within ~1.07 m). Exposure is a Rapier ray that ignores the brick itself, so bricks, cover and boxes shield bricks behind them. Barrel detonations also exclude the still-active source barrel collider from this ray, preventing the barrel from shielding its own structural blast.
- **Small-piece fracture (client-local, Rapier-demo style).** Destroyed bricks break into deterministic primitive chips (cuboids, balls, cylinders and cones); large batches use fewer, larger chips. Detached groups fall as one compound rigid body that shatters into individual bricks when a contact force exceeds 12× a brick's weight (Rapier contact-force events). Pieces use CCD, a dedicated collision group, a 256-piece budget (oldest evicted), sleep, a 20-second lifetime with a 1-second shrink-out, and blast impulses from later explosions.
- **Sticky bombs.** Sticky bombs are owner-bound physical explosives. They stick on first contact with a surface (world, bricks, boxes) but remain movable world objects: any player can pick one up with `E`, move it, drop it with `E`, or throw it with left-click. They never stick to bodies: offline a bomb that hits a ragdoll (death ragdoll or a living target's powered rig) bounces off with an outward, sideways push and sticks to the next surface it touches; online the server applies the same bounce to living target hitboxes and other players' bodies ([stickyBounce.ts](../../src/game/stickyBounce.ts)). Online death ragdolls are client-local, so server-owned bombs pass through them to the surface beneath. `G` is reserved for hand grenades. Picking up or moving a bomb never changes its original thrower/detonation owner. Right-click switches the selected sticky gadget between Bomb and Detonator modes; left-click throws in Bomb mode or detonates all deployed bombs belonging to the original player in Detonator mode, unless the player is carrying a physics object (which takes priority and is thrown). Each player has five per loadout; reloading refills ammunition but leaves deployed bombs in place. Respawn removes the original player's deployed bombs and restores five. Online pickup validation, holder state, movement, ammo, detonation, blast outcomes and respawn cleanup are server-owned. Future tactical AI should eventually be able to detect, approach and move these objects; no AI behavior is part of this implementation.
- **Online authority.** The server owns brick integrity: it validates hits, applies damage and support loss, disables brick colliders, rebuilds shot blockers and replicates only changed bricks (`state.bricks`, `int16`: integrity > 0, `0` destroyed, `-1` detached). A `fracture` message with the impact point and launch strength precedes each change so clients throw their local pieces away from the hit. Late joiners receive the brick map without an impact and simply hide broken bricks.

Engineer structural repair restores existing integrity without recreating colliders: a server-validated aimed brick anchors a bounded 1 m neighborhood of face-connected intact bricks, each within the 3 m repair reach. Damaged neighbors heal together; destroyed/detached bricks stay absent. See the [repair rules and presentation](soldier-classes-weapons.md#repair-tool).

Physics, character collision, projectiles, explosives, fracture pieces, ragdolls and destruction are one core gameplay system. Structural collision, cover and routes come from authoritative brick state in the same fixed-step worlds; only falling pieces are presentation physics.

## Adhesive proximity bombs

Both adhesive bomb variants align their local -Z backing plate against the actual contact surface, including walls, ceilings and slopes. [bombAttachment.ts](../../src/game/bombAttachment.ts) stores a support-local transform, follows moving/rotating props, and releases attachments when the supporting collider or body is removed or disabled. Physical dimensions and backing clearance come from `BOMB_BODY` in [explosives.ts](../../shared/explosives.ts). Breach charges fall under gravity but remain remotely detonatable. Armed proximity bombs explode immediately on support loss; unarmed proximity bombs fall and start a fresh arming delay after landing. Pickup clears the old attachment.

Recon throws proximity bombs through the existing sticky-charge bodies, collision/sticking rules, E pickup/drop/rethrow and normal blast paths. They arm 1.5 seconds after surface contact and require an exposed hostile within 1.5 m of its character center. Pickup disarms them; a subsequent surface contact restarts arming. Original-owner credit and cleanup do not transfer. The sensor never arms in flight or while held, and the 60-second lifetime is not reset by moving. Expiry is harmless, and remote charge detonation excludes proximity bombs. Online sensing/arming, physics, stock and explosion outcomes remain server-owned; clients render replicated arming status. Ground mines are deferred rather than equipped by Recon.

## Explosive barrel chain-reaction requirements

Explosive barrels should behave like **Half-Life 2 barrels**: explosions impart motion and ignite nearby barrels, which then detonate at staggered times. Avoid near-simultaneous in-place detonations that collapse a chain into one explosion cluster.

### Chain reactions and critical state

- A blast whose damage would reduce an explosive barrel to 0 health or below must **not detonate it immediately**.
- Instead, enter a **critical burning state**: clamp health to 1, enable burning, and start a short randomized fuse of **0.5–1.5 seconds**.
- The barrel remains a live physics object during this fuse. It can be launched, roll, tumble and travel before its secondary explosion.
- This critical fuse is distinct from the ordinary burning fuse. Repeated qualifying blast damage must not reset it or cause immediate detonation.

### Explosion impulse ordering and strength

- Apply the explosion's physical impulse to affected objects **before evaluating/applying blast damage**.
- A barrel-originated explosion applies the configured **10× blast-impulse multiplier to every affected physics object** (boxes, barrels and other dynamic bodies), relative to a normal explosive blast. The multiplier is selected from the explosion source; a normal grenade, launcher round or sticky bomb remains at 1×. Barrel blast damage is configured centrally as `EXPLOSIVE_BARREL.blastDamage` (currently 210 at the centre, with the shared 4 m linear falloff), enough to put the nearby sandbox cluster into the critical fuse state.
- Impulses should produce clearly visible airborne movement of nearby barrels, enabling the chain reaction to spread spatially.
- Preserve the normal blast falloff, cover/exposure rules and applicable physics limits; the multiplier is specifically for explosive barrels.

### Ignition and ordinary burning fuse

- Any firearm or blast damage that leaves an explosive barrel alive ignites it.
- A normally ignited barrel uses the existing **8-second fuse**.
- Every additional point of damage reduces its remaining fuse by **1/25 second (0.04 s)**. Do not lengthen or reset the fuse when taking further damage.
- Throws and collision impacts are purely physical: they must never deal damage or ignite a barrel.

### Detonation lifecycle

- When either the critical fuse or ordinary burning fuse expires, trigger the existing sticky-bomb explosion behavior.
- The blast must affect players, targets, ragdolls, boxes, explosive barrels and structural bricks.
- Keep the barrel visible and physically present until its explosion has actually been triggered. Only then hide/disable/remove it from active simulation and replicate the inactive state. Avoid a pre-explosion visual pop-out.
- Preserve server authority for online barrel health, ignition/fuse transitions, impulse/damage ordering, detonation and inactive-state replication; clients must not independently decide authoritative outcomes.

### Desired chain-reaction sequence

1. An initial barrel explosion launches all nearby physics objects with the source-specific impulse multiplier, including explosive barrels that can continue the chain.
2. The blast ignites surviving barrels; lethal blast damage leaves them at 1 health in critical burning state.
3. Their short randomized fuses allow them to move and spread the reaction before detonating.
4. Secondary explosions occur at distinct positions and times, producing a visible cascading chain rather than one simultaneous cluster.

## Decision: falling pieces are client-local presentation

Chosen by the project owner on 2026-12-11 in place of server-simulated gameplay debris. The server owns which bricks exist (collision, cover, line of sight, routes); falling chips and islands are simulated per client and never block players, shots, grenades or blast exposure. This keeps bandwidth bounded (one `int16` per changed brick) and allows hundreds of small pieces. Piece positions may differ slightly between clients.

## Collision groups

Defined in [physicsGroups.ts](../../src/game/physicsGroups.ts) (membership in the upper 16 bits, filter in the lower 16):

| Group | Membership | Interacts with |
|---|---|---|
| Player | bit 0 | World, boxes, enemy shots (not own projectiles) |
| Projectile | bit 1 | World, boxes, targets (not players) |
| Sentry projectile | bits 1 and 7 | World/default-group objects, targets and players; player impacts stop the bullet without damage; ignores its source sentry |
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
- Ragdolls: at most 8 per client and in server bookkeeping, 12-second lifetime, oldest evicted first.
- Firearms and explosives both damage structural bricks; standalone cover, arena walls and markers remain indestructible.
- Destroyed bricks do not repair during a room's lifetime; reconnecting clients start from pristine and apply the server's brick map.

These are current prototype rules, not necessarily final balancing values.

## M4 core physics refinement status

1. Baseline and worst-case timing: `npm run benchmark:m4 -- --breach --ragdolls` (server) and `npm run benchmark:fracture` (client physics). Results are recorded in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).
2. ~~One test wall of panels~~ — replaced by brick grids on **all** structures.
3. Integrity accumulates per brick with blast distance/cover attenuation; repeated and shielded hits are tested.
4. Support loss is per brick; holes do not collapse buildings; roof collapse requires losing every ground path. No damage propagation between bricks, so connections cannot amplify damage.
5. Failed bricks lose collision immediately and spawn bounded client-local pieces.
6. Cosmetic chips are the client-local pieces above (measured budget).
7. Authoritative brick state replicates with late-join reconstruction.
8. Remaining: interactive multi-player browser play-testing with real pointer lock, and tuning brick size/damage from playtests.

## Ragdoll requirements and status

Joint types follow the Rapier [JavaScript joint guide](https://www.rapier.rs/docs/user_guides/javascript/joints/). One rig definition in [shared/ragdolls.ts](../../shared/ragdolls.ts) drives both offline and online ragdolls:

- 15 parts: box pelvis/chest/hands/feet, capsule limbs, ball head; masses total ~57 kg.
- Joint anchors are derived from one shared rest-pose point per joint, so both anchors coincide by construction (the previous rig's chest/pelvis anchors were ~1 m apart).
- Spherical joints (spine, neck, shoulders, wrists, hips, ankles) with per-axis angular limits; revolute elbows/knees with one-directional limits.
- Zero-target velocity motors on every joint as mass-scaled damping, plus body angular damping, so limbs settle instead of spinning.
- Contacts disabled between jointed pairs; parts start separated by small gaps; non-adjacent parts still collide to avoid limb interpenetration.
- CCD on all parts; `RAGDOLL_GROUP` so ragdolls never push players or stop shots.
- Spawn transfers the victim's yaw and velocity (local player) and applies the killing impulse to the chest (shot direction or radial blast). Later blasts push existing ragdolls.
- Online: the server decides deaths and records only trigger data (position, yaw, velocity, impulse, weapon slot, lifetime) in `state.ragdolls`; every client simulates the rig. Late joiners older than 1 second spawn without replaying the impulse. The local player's own ragdoll uses local velocity.
- Settle/sleep is used for inactive death ragdolls. Downed rigs now recover cosmetically from physics onto hands and knees; there is no player-controlled physics get-up mechanic. Respawn restores standing animation ownership. Timed death bodies are removed after 12 seconds.

- **Targets have one model: their ragdoll.** All living parts are position-based kinematic bodies driven by animation before the existing physics step. Hit impulses produce bounded, decaying pose reactions instead of letting physics drag planted feet. Death switches the same connected bodies to dynamic simulation with damping, coherent bounded velocities and a once-only killing impulse. Powered rigs are persistent and outside the death-ragdoll budget/lifetime.
- Every bot randomly receives one of the player's carbine, sidekick or launcher slots when it initially spawns and on each respawn. The server replicates that slot; the matching cloned model, projectile, rate and damage rule follow it. The stationary practice dummy keeps a launcher but remains non-firing.
- **Shared living locomotion.** Original code-authored keys in [characterAnimationClips.ts](../../src/game/characterAnimationClips.ts) and the engine-neutral [ragdollAnimation.ts](../../src/game/ragdollAnimation.ts) controller cover idle, aim, walk/run, crouch, jump/fall/landing, directional blends, stationary turn steps and downed presentation. Actual root displacement drives gait phase; blocked movement does not walk in place. Quaternion blending, hysteresis and bounded pelvis offsets keep transitions independent of the gameplay root.
- **Foot contacts and IK.** [characterFootPlant.ts](../../src/game/characterFootPlant.ts) stores support-local stance anchors and solves legs using the shared rig lengths and angular limits. The Rapier adapter rejects sensors, cosmetic bodies and disabled/removed supports; moving-support displacement is excluded from gait travel. Contacts release on airborne/downed/death transitions and reset on respawn/teleport. Tuning and measurable acceptance values live in [characterAnimationTuning.ts](../../src/game/characterAnimationTuning.ts).
- **Character colliders are not foot support.** Both support acquisition and support-local resolution reject player gameplay collision cylinders. Solid rays starting inside that cylinder previously produced false support above the floor, lifting standing legs and moving planted feet with the character. The filter affects only animation support queries; gameplay collision and character movement are unchanged.
- **Timing and lifecycle.** Targets, remote players and the optional local third-person body submit intent once per fixed step; mesh transforms interpolate between physics poses. Death transfers the last visible pose into the same bodies before releasing animation ownership. Aiming follows world yaw/pitch and equipment state. Existing online downed/revive and death/respawn use the same actor rig; no new get-up gameplay or first-person full body was added. Replicated animation metadata remains cosmetic; server health, hit validation and movement authority are unchanged. See [multiplayer-networking.md](multiplayer-networking.md) and the executed evidence/remaining visual checks in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).
- Target gameplay hitboxes (`TARGET_HITBOXES` in [targets.ts](../../shared/targets.ts)) match the rig (top ≈ 1.74 m) and are shared by client projectiles, server hitscan and server box impacts.
- A stationary, non-firing `target-practice` dummy stands at (5, 8) near the main spawn for hit-reaction practice.

Ragdolls driving the dead player's camera remain unimplemented.

### Jump and landing presentation

Both knees tuck substantially higher during ascent and remain bent in the fall pose. Landing compression scales with the maximum downward speed observed during the airborne interval (a proxy for jump/fall height); deeper impacts lower and shift the visual pelvis to bend the planted legs through constrained IK. Compression is capped, blends back to locomotion and cancels on another jump. Teleports/respawns clear impact history. Gameplay jump height, collision and damage rules are unchanged. All tuning remains in `characterAnimationTuning.ts`.

Forward/backward and lateral lean remain responsive during ascent and falling, with a small direction-dependent airborne pelvis pitch. Foot contacts remain released in the air; the approved knee tuck is unchanged. Crouched landing retains moving toe support or the stationary one-knee stance while the controller passes through its landing state.

The developer gallery includes small-hop, normal-jump, high-jump and directional airborne comparisons, using ballistic paths derived from the existing physics gravity. See [IMPLEMENTATION.md](../../IMPLEMENTATION.md) for executed tests and browser evidence.

### Gait cadence and aiming presentation

Walking blends into a distinct tactical jog at higher velocity. Sprinting has higher knee recovery, stronger forward posture and a longer flight window. Distance-driven full-cycle strides and stance windows are authored together: longer cycle distances do not require feet to travel beyond the constrained rig's reach during stance. Standing diagonals use normalized directional stride weights rather than accelerating the cycle. Pure crouch strafing now matches the approved straight-crouch cadence; straight forward/backward and equal-diagonal crouch timing remain unchanged.

Standing movement reuses toe support for natural heel lift. Lateral movement can plant the medial toe edge, derived from the shared foot box, so ankle-limited roll does not lift the actual contact point. The IK clearance calculation and contact tests use that same forward/lateral sole point. Free standing feet blend their Cartesian swing targets, and walk/run profiles blend stride, stance windows and poses without resetting phase. Existing angular limits and contact drift/height/penetration gates are unchanged.

Equipped weapons use a carrying pose separately from the explicit aim input. Aiming smoothly raises the rifle, braces the torso and tilts the head toward the stock while retaining world yaw/pitch alignment and planted feet. Non-aiming sprinting lowers the rifle; aiming restores its shouldered orientation. These poses do not change aim rays, firing, movement speed or server gameplay authority.

The gallery includes actual-base-speed fast walk, standing/crouched strafe and sprint carry/aim comparisons. Base speeds come from [playerMovementTuning.ts](../../src/game/playerMovementTuning.ts); visual gait/aim parameters remain in [characterAnimationTuning.ts](../../src/game/characterAnimationTuning.ts).

### Local third-person inspection

Normal Settings can display the local shared living rig and cloned held weapon, using actual movement velocity, grounded state, crouch and aim intent. First person remains the default and removes the local living rig. Local downing and death reuse an existing third-person body rather than spawning a duplicate; revive retains that body in third person, and respawn clears it for the new gameplay pose.

The shoulder camera in [playerView.ts](../../src/presentation/playerView.ts) contracts immediately against visible world surfaces and releases smoothly. Close camera positions hide the living body to reduce clipping. Camera-reticle aiming converges an eye-origin ray onto the visible aim point; pickups and held-object reach also remain eye-origin based. Own-body geometry is excluded from aim queries, hidden geometry is ignored, and gameplay shot blockers are unchanged.

The boom uses one padded ray, not a camera-volume sweep. Independent orbit, shoulder swapping, corpse-follow cameras, preference persistence across reloads and muzzle-origin projectiles are not implemented. Native captured-input smoke and rendered-frame performance remain unverified; executed camera, Settings and real-server checks are recorded in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).

### Crouch and downed presentation

- Living poses have a slight forward torso bend. Motion adds smoothed, direction-dependent lean: forward movement leans farther forward and retreating leans slightly backward. Moving crouch keeps the stationary crouch's low pelvis height but shifts the hips over the feet, using raised heels and planted toes rather than forcing flat soles at an ankle-limited squat depth. Toe planting blends in and out with the crouch stance; the pivot comes from the canonical foot-box length. IK solves that actual contact point and adds only the clearance needed to keep every foot corner above the support. Contact drift/height and hip/knee/ankle limits are unchanged. Tests bound fore/aft hip-to-foot-midpoint error to six centimetres across forward, backward, lateral and diagonal crouch movement. Crouch height, hip offsets and toe planting share a slower stance blend to preserve limb continuity; standing and downed blending retain their existing rate.
- Sideways and diagonal movement also blend a visible torso roll toward the movement direction, for walking, running and crouching. Roll smooths through reversal/stopping, remains active during airborne movement and releases while downed or stationary. Forward/backward lean and aiming remain layered independently.
- Straight forward/backward crouch now uses a longer one-metre full-cycle stride with proportionally larger foot travel, replacing rapid short steps without changing gameplay speed. The additional stride contribution fades to zero at equal forward/side input, preserving the existing diagonal cadence. Crouch foot travel fades in with toe stance, retains its last direction while stopping, and fades out into kneeling; the kneeling-leg rotation uses eased blending. Existing contact, joint-limit and eight-centimetre per-frame transition gates were not widened.
- Stationary crouch blends into a right-knee-down stance with the left foot forward. The right leg follows authored kneeling keys instead of standing-foot IK; the left foot reacquires its support after the pose settles. Starting movement blends the kneeling leg back into duck-walk IK.
- A new downed intent first releases the same bodies into full dynamic ragdoll physics for three seconds. The last interpolated visible pose transfers into physics; a bounded, yaw-relative cosmetic chest impulse starts the collapse. The impulse is a fallback, not replicated killing-hit direction.
- After the collapse, physical transforms blend into a connected animated hands-and-knees pose over one second. Recovery blends the pelvis world transform and joint-local rotations, reconstructing shared joint anchors rather than independently dragging disconnected limbs. Downed players stay stomach-down until the server revives or kills them. Negative torso/pelvis pitch bends the upright torso forward in this rig; positive pitch bends it backward.
- Revive during collapse or recovery immediately starts retargeting toward living animation. Final death cancels collapse/recovery and returns the rig to dynamic physics without an automatic get-up. Respawn clears visual phase state. Living remote avatars keep receiving movement/downed intent while temporarily dynamic; local downed visuals also observe authoritative state patches so duplicate messages do not restart the collapse.

These are presentation changes on the existing rig; gameplay movement/collision, downed/revive rules and server authority are unchanged. Flat-ground knee/palm clearance, directional duck-walk contact stability, transitions, timed physical recovery and low-pose death handoffs have automated coverage. Gallery inspection is available under Crouch idle, Crouch walk, Crouch idle / forward / backward / stop and Collapse / downed / death. The crouched transition loop reverses torso lean and stops in one-knee idle, without introducing a crouched sprint state or changing gameplay speed. In the ten-second downed preview cycle, downing starts at second one, recovery starts after the three-second physical collapse, and death occurs at second seven unless the developer explicitly presses Revive Downed. A new gallery loop resets the scene as a new preview cycle, not a gameplay revival. No visual phase timestamp was added to network state: late joiners can replay a fresh cosmetic collapse. Uneven-terrain hand/knee support adaptation is not implemented, and the blockout anatomy still limits pose fidelity.

## Test scenarios

- Living locomotion: idle, aim, walk/run, crouch, forward/back/strafe/diagonal, jump/fall/landing and turn steps; measure planted sole drift/penetration, verify pose blending, moving-support contacts, downed/revive, interpolated death handoff and respawn reset.
- Near, distant, shielded and repeated explosions.
- Direct hit and connected-component propagation.
- Loss of anchor/support path and roof/component detachment.
- Collision, movement, line-of-sight and blast queries before/after breach.
- Duplicate event handling and debris cleanup.
- Late join, disconnect and state restoration.
- Performance at normal and maximum intended body/component counts.
- Ragdoll transition, velocity transfer, joint limits, recovery, settle/sleep and cleanup.
- Player and target ragdoll stability under explosive, firearm and environmental impacts.
- Maximum active ragdolls and duplicate/death-event handling.

## Historical brief

The original browser physics implementation brief is preserved in [archive](../archive/physics-engine-implementation-brief.md) for unique historical acceptance material. It is not the active source of status.
