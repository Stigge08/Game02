# Character Animation and Ragdolls

**Scope:** the current code-authored blockout character rig, locomotion presentation, foot planting, downed transitions and client-simulated ragdolls. Delivery status and verification evidence are tracked in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).

The same shared rig definition drives offline and online character presentation. This is a presentation/physics system, not a client authority for online movement, damage or life state.

## Current rig and ragdoll implementation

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

During incapacitation the third-person camera transfers to orbit the accepted attacker, or the victim if the attacker is unavailable. Victim focus follows the local ragdoll when present and falls back to the accepted player pose. Spectator yaw/pitch never changes the soldier's gameplay pose. Mouse input takes over the orbit, left-click returns to the victim, and revive/respawn restore normal camera control without a Deploy step.

The punch coils the right shoulder and torso, drives the right arm through the impact pose while the left arm guards, and recovers to the equipped stance. First person uses the same timing with a glove and forearm model. Punch aim uses the current standing or crouching eye height. The server allows a narrow graze around actor bounds without increasing reach or allowing contact through cover. On confirmed actor contact, the client checks its local limb colliders along the unobstructed swing, including when the punch starts inside the gameplay hull, and puts a small impact puff at contact. Downed and limp rigs can also react along the unobstructed swing segment. Teammates show the same cosmetic reaction without gameplay damage.

Confirmed firearm hits also check the struck actor's local limb colliders. The selected part flashes bright and the rest of the body gets a quarter-strength tint. A posed rig recoils at the selected joint after grip and foot placement; a limp rig receives a point impulse on that part, which can move connected joints. This is presentation only: weapon damage is not limb-specific, and blasts still use area reactions.

Downed ragdolls can show the same limb flash and recoil on punches and along the rifle or pistol's server-confirmed tracer segment. The cosmetic check ends at the accepted impact, so cover still blocks it. Bodies do not stop the tracer, take extra damage, or lose bleedout time from the effect.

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

The gameplay boom uses one padded ray, not a camera-volume sweep. Independent orbit is reserved for incapacitation; shoulder swapping, preference persistence across reloads and muzzle-origin projectiles are not implemented. Native captured-input smoke and rendered-frame performance remain unverified; executed camera, Settings and real-server checks are recorded in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).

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
- Ragdoll transition, velocity transfer, joint limits, recovery, settle/sleep and cleanup.
- Player and target ragdoll stability under explosive, firearm and environmental impacts.
- Maximum active ragdolls and duplicate/death-event handling.

## Source ownership

- Shared rig parts, joints, snapshots and server-side registry: [shared/ragdolls.ts](../../shared/ragdolls.ts).
- Rapier ragdoll bodies, joints, foot support and animation controller: [src/game/ragdollPhysics.ts](../../src/game/ragdollPhysics.ts), [src/game/ragdollAnimation.ts](../../src/game/ragdollAnimation.ts) and [src/game/characterFootPlant.ts](../../src/game/characterFootPlant.ts).
- Authored movement keys and tuning: [src/game/characterAnimationClips.ts](../../src/game/characterAnimationClips.ts) and [src/game/characterAnimationTuning.ts](../../src/game/characterAnimationTuning.ts).
- Client meshes and lifecycle presentation: [src/game/ragdoll.ts](../../src/game/ragdoll.ts), [src/presentation/playerView.ts](../../src/presentation/playerView.ts) and [src/presentation/animationGallery.ts](../../src/presentation/animationGallery.ts).
- Automated coverage is colocated in the corresponding test files, especially ragdoll.test.ts, ragdollPhysics.test.ts, ragdollAnimation.test.ts and remotePlayers.test.ts.

Physics collision groups and blast interaction with cosmetic ragdolls remain documented in [physics-destruction.md](physics-destruction.md). Network authority and ragdoll trigger replication are documented in [multiplayer-networking.md](multiplayer-networking.md).
