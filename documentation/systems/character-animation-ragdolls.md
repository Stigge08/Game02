# Character Animation and Ragdolls

## Field soldier gameplay presentation

Human players retain the initial step for 100 ms, then ease into sustained cadence by 280 ms. The visual limits are 2.4 cycles per second for forward sprinting, 2.15 for normal forward travel, 1.75 backward and 1.65 sideways. Each cycle includes both boots. The controller extends the stride and shortens the contact window to keep the supporting leg within reach. Bots, crouching and gameplay movement speeds retain their previous timing.

### Team and class equipment

Settings → Tools → Character Rig → Focus offers Class and Team controls after selecting a field soldier clip. Gameplay uses the existing team tint, class loadout and helmet state for local and replicated soldiers on either map source. Equipment shares the base skeleton through locomotion, ladder use, downing and death. It has no additional colliders, damage effects or movement costs.

| Class | Visual identifiers |
| --- | --- |
| [Assault](../../art/characters/field-soldier/assault.png) | Extra magazine pouches and tan helmet tab |
| [Medic](../../art/characters/field-soldier/medic.png) | Compact medical pack, teal cross and trauma pouches |
| [Support](../../art/characters/field-soldier/support.png) | Heavy shoulder protection, two ammunition cases and linked ammunition |
| [Engineer](../../art/characters/field-soldier/engineer.png) | Tool belt and orange identification tabs |
| [Recon](../../art/characters/field-soldier/recon.png) | Low-profile vest, scarf and rangefinder pouch |

Only Medic and Support carry packs. Each kit combines with the matching helmet and carrier geometry once per detail level. Recon replaces the standard carrier. The additional gear uses the same authored mesh at all distances. Inspect clipping and the cost of the new gear in the visual and performance pass.

### Movement and physics

The forward walk rolls from heel contact through weight acceptance to toe-off. Its 0.705 m stance covers half a cycle. Keep the ankle pivot offsets in the runtime aligned with the Blender walk when editing it. The armed torso counters pelvic rotation while the weapon follows the aim direction. Normal bot travel uses the brisk walk, with a transition to running above 3.85 m/s and back below 3.42 m/s.

Ground movement shares one stride phase across walking, running, sprinting, backpedalling, strafing and crouch travel. Distance travelled advances the cycle using the Blender stance lengths, capped at 3.25 cycles per second. Smoothed speed and separate entry and exit thresholds select the gait. During stance each boot follows its support-local contact, with release on swing, large turns or excessive reach. In-place previews use supplied velocity and skip world-space planting.

The client loads the motion GLB once per gameplay rig system. Third-person players, remote players, bots and training targets use independent skeletons and mixers. First-person weapon views stay separate. The procedural rig remains available while loading or if loading fails.

Living Blender soldiers use 15 pose-aligned hit regions. Confirmed hits query reusable shapes outside the physics world and layer directional reactions onto locomotion for 0.34 seconds. These regions do not respond to passive physics contacts. Gameplay movement collision and server damage rules remain unchanged. Knockdown or death creates the connected Rapier rig on demand. Returning to living animation releases it.

The handoff converts each of the 15 bone orientations from Blender bind space to body space and places the bodies from the shared joint anchors. Existing bounded velocities and impact impulses carry through the switch to dynamics. The visible skeleton follows interpolated body rotations and pelvis displacement while downed or dead. Nearby revivals blend back over the configured recovery interval. Teleports bypass the blend. The skin and colliders have different limb lengths, so contact accuracy needs visual review.

Settings → Gameplay → Soldier detail adjusts distance thresholds. Balanced uses full detail through 20 m, medium through 52 m and low beyond that. Performance multiplies distance by 1.65 and High by 0.65. Medium and low sample living animation at up to 30 and 15 Hz respectively while updating root positions each frame. Off-camera living actors sample at up to 5 Hz. Reactions, physical falls and recovery bypass animation throttling. Actors share proxy geometry and the library identifies constant animation tracks once. The three body sections share one skeleton per actor. Geometry, clips and gear material are shared across actors. Eligible remote weapons use the existing instance batches.

The lower body follows accepted feet positions, facing and velocity. Separate upper-body tracks blend combat poses over locomotion. Both map sources use existing ground probes for ankle placement and slope alignment. Climbers face the ladder and advance their cycle by vertical displacement. The server supplies mounted state and active reload duration. Neither field grants the client movement or firing authority.

The right palm carries the held model and its muzzle. The left arm reaches for a support marker when available. The pistol uses the final two-handed draw pose. Reloads and switches use generic hand gestures. Individual magazines, stowed weapons and class-specific outfits remain future work. The inspector still shows the source animations without equipment.

## Field soldier bind rig

The [Blender reference](../production/assets-and-licenses.md#field-soldier-reference) is staged separately from gameplay. Metres, +Y forward and +Z up in Blender become −Z forward and +Y up in Three.js. The boot soles rest at zero and the helmet crown reaches 1.771 m. The 62 bones include a floor root, the 15 named ragdoll counterparts, two extra spine segments, neck, clavicles, toes, 30 finger joints and nine attachment bones. Matching names identify counterparts only. The A-pose and joint offsets still need explicit mapping to physics before handoff.

- Animate the root for global displacement and pelvis for weight transfer. Fingers use thumb, index, middle, ring and little with 01–03 and a side suffix. In Blender enable the Bones viewport overlay and use the Body, Fingers and Attachments collections.
- Bind-pose socket axes match game axes. Use `socket_weapon-right` or `socket_weapon-left` for grip alignment, `socket_helmet`, `socket_armor`, `socket_pack`, `socket_belt`, `socket_sling` and `socket_thigh-left` or `socket_thigh-right` for gear. Verify each equipment offset with its actual asset before runtime use.
- Seven skinned sections share the skeleton and a vertex-colour palette. Keep BallisticHelmet and PlateCarrier independently removable. Runtime toon shading must preserve the GLB colour attribute. The 23,744-triangle reference has no lower-detail variants. The bind file stays unanimated.

### Field soldier locomotion

Open Character Rig → Focus → Field soldier to inspect the [motion library](../production/assets-and-licenses.md#field-soldier-motion-library). The inspector loads the animated GLB separately and pauses its procedural simulation while inspecting Blender actions. Speed, Pause, Restart and orbit controls work on individual clips. Select All animations to return to the procedural showcase.

- Idle, Walk, Backpedal, StrafeLeft, StrafeRight, Run, Sprint, Crouch, CrouchWalk and Fall loop.
- Lower and Rise link Idle and Crouch. Jump, Fall and Land share airborne boundary poses. TurnLeft and TurnRight pivot 90 degrees. WalkToLeft and WalkToRight end at the start of the corresponding strafe. Single plays hold their final pose until restarted or switched.
- Motion is in place. The floor root remains fixed, including during jumps. Gameplay supplies displacement and facing. The inspector also exposes standalone turns and directional transitions for review.

### Combat and ladder clips

In Settings → Tools → Character Rig → Focus, choose a clip under Field soldier. Raise moves from Idle to Aim. Aim loops with breathing. Fire, Reload and Melee start and finish in Aim. SwitchWeapon moves from a rifle grip to a two-handed sidearm grip. Restart replays a single action. The hands are posed without props. These timings only control the preview.

ClimbUp and ClimbDown alternate opposite hands and feet. Each cycle represents 0.56 m of travel across two nominal 0.28 m rungs. The inspector lowers the grid for boot clearance. Exact rung contact on scaled ladders needs visual review.

### Follow-up TODOs

Continue feature development. Keep the existing benchmark for regression tracking and address serious regressions as they appear. These follow-ups can wait until the relevant assets and systems stabilize.

- [ ] Polish foot placement, movement cadence and transitions for players and bots.
- [ ] Refine faces and rugged uniform details.
- [ ] Animate carried equipment and hand interactions as described below.
- [ ] Profile client animation, rendering, physics, building costs and memory allocations separately.
- [ ] Use profiling results to decide whether to reduce bone updates, add geometry LODs, cull occluded objects or simplify intact buildings and fracture only damaged regions.
- [ ] Verify visuals in the browser and repeat the M1 ground benchmark against the 60 FPS target.

### Carried equipment and hand interactions (future feature)

After locomotion and combat animation are established, show actual loadout items on the soldier. Use Blender clips and animation events to transfer items between equipment sockets and hands. Add item-specific anchors and support-hand inverse kinematics for two-handed grips.

- Draw and stow a slung rifle or holstered sidearm.
- Take a grenade from the chest rig, pull the pin and throw it. Retrieve a spare magazine from a pouch during reloads.
- Show depleted equipment slots and handle dropped or slung weapons during ragdoll transitions.

Keep inventory, ammunition and projectile release server-authoritative. Apply the same presentation to official and imported maps.

## Current scope

**Scope:** the shared soldier body, locomotion presentation, foot planting, downed transitions and client-simulated ragdolls. Delivery status and verification evidence are tracked in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).

The same shared rig definition drives offline and online character presentation. This is a presentation/physics system, not a client authority for online movement, damage or life state.

## Runtime performance

Procedural fallback soldiers share instanced draws with per-instance colours. Eligible opaque held-weapon meshes share batches by source geometry and material. Local meshes, sockets and ray targets keep their original hierarchy. Each batch supports 64 instances and falls back to the original meshes for excess actors.

For the procedural fallback at a 60 Hz simulation rate, powered poses and kinematic targets update at 60 Hz through 30 metres, 30 Hz through 65 metres and 20 Hz farther away. The next update consumes accumulated time. Teleports, downed transitions and recovery bypass throttling. Dynamic bodies still use the full physics timestep. A settled death rig can sleep after all parts remain below 0.06 m/s and 0.15 rad/s for over 0.6 seconds. Impulses wake the bodies. The existing transient ragdoll cap and server-owned life state remain unchanged.

## Current rig and ragdoll implementation

Joint types follow the Rapier [JavaScript joint guide](https://www.rapier.rs/docs/user_guides/javascript/joints/). One rig definition in [shared/ragdolls.ts](../../shared/ragdolls.ts) drives both offline and online ragdolls:

- 15 physics parts: box pelvis/chest/hands/feet, capsule limbs, ball head; masses total ~57 kg.
- The [visible soldier torso](../../src/game/soldierBodyGeometry.ts) has a shaped chest, shoulders, neck, waist and pelvis. Existing rig transforms drive it for living and fallen actors. The original chest and pelvis raycast volumes remain in use for local aiming and inspection; colliders, hitboxes and held-weapon poses are unchanged.
- Recon light and Support heavy have re-fitted plates, shoulder straps and side bands at the existing chest socket. Other armor assets are unchanged. Check both fitted sets on the Training Range mirror in idle, aim and crouch, then inspect a downed body for gaps at the shoulders or heavy-plate clipping at the waist before extending the fit to other classes.
- Joint anchors are derived from one shared rest-pose point per joint, so both anchors coincide by construction (the previous rig's chest/pelvis anchors were ~1 m apart).
- Spherical joints (spine, neck, shoulders, wrists, hips, ankles) with per-axis angular limits; revolute elbows/knees with one-directional limits.
- Zero-target velocity motors on every joint as mass-scaled damping, plus body angular damping, so limbs settle instead of spinning.
- Contacts disabled between jointed pairs; parts start separated by small gaps; non-adjacent parts still collide to avoid limb interpenetration.
- CCD on all parts; `RAGDOLL_GROUP` so ragdolls never push players or stop shots.
- Spawn transfers the victim's yaw and velocity (local player) and applies the killing impulse to the chest (shot direction or radial blast). Later blasts push existing ragdolls.
- Online: the server decides deaths and records only trigger data (position, yaw, velocity, impulse, weapon slot, lifetime) in `state.ragdolls`; every client simulates the rig. Late joiners older than 1 second spawn without replaying the impulse. The local player's own ragdoll uses local velocity.
- Settle/sleep is used for inactive death ragdolls. Downed rigs now recover cosmetically from physics onto hands and knees; there is no player-controlled physics get-up mechanic. Respawn restores standing animation ownership. Timed death bodies are removed after 12 seconds.

- **Procedural fallback and rig inspector.** Living parts are position-based kinematic bodies driven by animation before the existing physics step. Hit impulses produce bounded, decaying pose reactions instead of letting physics drag planted feet. Death switches the same connected bodies to dynamic simulation with damping, coherent bounded velocities and a once-only killing impulse. Powered rigs are persistent and outside the death-ragdoll budget/lifetime.
- Every firing target randomly receives one of the player's carbine, sidekick or launcher slots when it initially spawns and on each respawn. The server replicates that slot; the matching cloned model, projectile, rate and damage rule follow it. The stationary practice dummy does not fire.
- **Shared living locomotion.** Original code-authored keys in [characterAnimationClips.ts](../../src/game/characterAnimationClips.ts) and the engine-neutral [ragdollAnimation.ts](../../src/game/ragdollAnimation.ts) controller cover idle, aim, walk/run, crouch, jump/fall/landing, directional blends, stationary turn steps and downed presentation. Actual root displacement drives gait phase; blocked movement does not walk in place. Quaternion blending, hysteresis and bounded pelvis offsets keep transitions independent of the gameplay root.
- **Foot contacts and IK.** [characterFootPlant.ts](../../src/game/characterFootPlant.ts) stores support-local stance anchors and solves legs using the shared rig lengths and angular limits. The Rapier adapter rejects sensors, cosmetic bodies and disabled/removed supports; moving-support displacement is excluded from gait travel. Contacts release on airborne/downed/death transitions and reset on respawn/teleport. Tuning and measurable acceptance values live in [characterAnimationTuning.ts](../../src/game/characterAnimationTuning.ts).
- **Character colliders are not foot support.** Both support acquisition and support-local resolution reject player gameplay collision cylinders. Solid rays starting inside that cylinder previously produced false support above the floor, lifting standing legs and moving planted feet with the character. The filter affects only animation support queries; gameplay collision and character movement are unchanged.
- **Timing and lifecycle.** Targets, remote players and the optional local third-person body submit intent once per fixed step; mesh transforms interpolate between physics poses. Death transfers the last visible pose into the same bodies before releasing animation ownership. Aiming follows world yaw/pitch and equipment state. Existing online downed/revive and death/respawn use the same actor rig; no new get-up gameplay or first-person full body was added. Replicated animation metadata remains cosmetic; server health, hit validation and movement authority are unchanged. See [multiplayer-networking.md](multiplayer-networking.md) and the executed evidence/remaining visual checks in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).
- Target gameplay hitboxes (`TARGET_HITBOXES` in [targets.ts](../../shared/targets.ts)) match the rig (top ≈ 1.74 m) and are used by server firearm sweeps and box impacts.
- The non-firing `target-practice` dummy at (5, 8) near the main spawn mirrors the local player's third-person poses for inspection. It turns opposite the player's facing, cycles through directional movement and jump poses in place, and copies crouch, aim, punch, and the equipped third-person weapon slot. The server still owns its stationary hitbox and hit reactions; the mirror varies per viewer and never moves or fires a gameplay actor. It previews the current third-person weapon models and animations, not first-person-only effects.

During incapacitation the third-person camera transfers to orbit the accepted attacker, or the victim if the attacker is unavailable. Victim focus follows the local ragdoll when present and falls back to the accepted player pose. Spectator yaw/pitch never changes the soldier's gameplay pose. Mouse input takes over the orbit, left-click returns to the victim, and revive/respawn restore normal camera control without a Deploy step.

The punch coils the right shoulder and torso, drives the right arm through the impact pose while the left arm guards, and recovers to the equipped stance. First person uses the same timing with a glove and forearm model. Punch aim uses the current standing or crouching eye height. The server allows a narrow graze around actor bounds without increasing reach or allowing contact through cover. On confirmed actor contact, the client checks its local limb shapes along the unobstructed swing, including when the punch starts inside the gameplay hull, and puts a small impact puff at contact. Downed and limp rigs can also react along the unobstructed swing segment. Teammates show the same cosmetic reaction without gameplay damage.

Confirmed firearm hits also check the struck actor's local limb shapes. The selected part flashes bright and the rest of the body gets a quarter-strength tint. A posed rig recoils at the selected joint after grip and foot placement; a limp rig receives a point impulse on that part, which can move connected joints. This is presentation only: weapon damage is not limb-specific, and blasts still use area reactions.

Downed ragdolls can show the same limb flash and recoil on punches and along the rifle or pistol's server-confirmed flight path. The cosmetic check ends at the accepted impact, so cover still blocks it. Bodies do not stop the bullet, take extra damage, or lose bleedout time from the effect.

### Jump and landing presentation

Both knees tuck substantially higher during ascent and remain bent in the fall pose. Landing compression scales with the maximum downward speed observed during the airborne interval (a proxy for jump/fall height); deeper impacts lower and shift the visual pelvis to bend the planted legs through constrained IK. Compression is capped, blends back to locomotion and cancels on another jump. Teleports/respawns clear impact history. Gameplay jump height, collision and damage rules are unchanged. All tuning remains in `characterAnimationTuning.ts`.

Forward/backward and lateral lean remain responsive during ascent and falling, with a small direction-dependent airborne pelvis pitch. Foot contacts remain released in the air; the approved knee tuck is unchanged. Crouched landing retains moving toe support or the stationary one-knee stance while the controller passes through its landing state.

The developer gallery includes small-hop, normal-jump, high-jump and directional airborne comparisons, using ballistic paths derived from the existing physics gravity. See [IMPLEMENTATION.md](../../IMPLEMENTATION.md) for executed tests and browser evidence.

### Gait cadence and aiming presentation

Walking blends into a distinct tactical jog at higher velocity. Sprinting has higher knee recovery, stronger forward posture and a longer flight window. Distance-driven full-cycle strides and stance windows are authored together: longer cycle distances do not require feet to travel beyond the constrained rig's reach during stance. Standing diagonals use normalized directional stride weights rather than accelerating the cycle. Pure crouch strafing now matches the approved straight-crouch cadence; straight forward/backward and equal-diagonal crouch timing remain unchanged.

Standing movement reuses toe support for natural heel lift. Lateral movement can plant the medial toe edge, derived from the shared foot box, so ankle-limited roll does not lift the actual contact point. The IK clearance calculation and contact tests use that same forward/lateral sole point. Free standing feet blend their Cartesian swing targets, and walk/run profiles blend stride, stance windows and poses without resetting phase. Existing angular limits and contact drift/height/penetration gates are unchanged.

Equipped weapons use a carrying pose separately from the explicit aim input. Aiming smoothly raises the rifle, braces the torso and tilts the head toward the stock while retaining world yaw/pitch alignment and planted feet. Non-aiming sprinting lowers the rifle; aiming restores its shouldered orientation. These poses do not change aim rays, firing, movement speed or server gameplay authority.

The authored Arc Carbine attaches at its primary grip and provides an off-hand target under the handguard for the living rig. It uses the Sidekick's ready and aim posture as a baseline, lowering the right arm and turning the rifle slightly across the chest at low ready. The left elbow stays bent near a right angle and looking up does not raise the rifle. Aiming raises the rifle and extends the right arm for more clearance between the optic and the face; sprinting keeps the diagonal carry. The local player, remote players, bots and practice mirror all use the same fit. These rigs also share the authored Sidekick resting mesh, anchored at its primary grip without a rifle off-hand target, so the pistol retains its existing grip poses. Sidekick slide and reload clips run only in first person. Other weapons retain their existing models and grip poses.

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
- A new downed intent starts full dynamic ragdoll physics for three seconds. The last interpolated visible pose transfers into physics; a bounded, yaw-relative cosmetic chest impulse starts the collapse. The impulse is a fallback, not replicated killing-hit direction.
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
