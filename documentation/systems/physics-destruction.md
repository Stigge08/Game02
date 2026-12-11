# Core Physics and Structural Destruction

**Scope:** current prototype behaviour and next refinement requirements. Delivery status is tracked in [IMPLEMENTATION.md](../../IMPLEMENTATION.md); sequencing is in [PROJECT_ROADMAP.md](../PROJECT_ROADMAP.md).

## Current implementation

- Rapier is used for browser/offline physics and server-owned online physical simulations.
- Fixed-step simulation is used (documented prototype cadence: 60 Hz).
- Dynamic boxes support stacking, mass, friction/restitution, pushing, grabbing/holding, dropping and throwing.
- Local player weapons use physical projectiles; online firearm hits and damage are server validated. Explosives and server-owned boxes are simulated authoritatively online.
- Structural definitions, integrity, connections and support-path calculations are shared modules.
- Explosions apply falloff/cover and structural damage; failed or unsupported components can detach into bounded gameplay debris.
- Online server owns structure/debris state and supplies state for late joiners. Client presentation follows authoritative state.

Physics, character collision, projectiles, explosives, debris, ragdolls and destruction are one core gameplay system. Destruction must not be isolated as a visual-only add-on: it uses the same bodies, colliders, impulses, fixed-step simulation and server authority as the rest of the physics section.

## Ownership and boundary

- **Shared/domain:** structural component IDs/data, integrity/support rules and cross-runtime event/protocol shapes.
- **Physics runtime:** Rapier bodies, colliders, stepping, contact/query details and lifecycle.
- **Gameplay/application:** requests damage/impulses and maps outcomes to game events.
- **Server authority:** validates online requests and owns accepted damage, box/explosive simulation and structural outcomes.
- **Presentation:** meshes, damage tint, transient fragments and debug overlays; cosmetic particles must not become authoritative blockers.

## Rapier documentation verification

Every new or changed physics implementation must be checked against the official [Rapier documentation](https://rapier.rs/docs/) and, where relevant, the JavaScript/TypeScript API guides:

- [Joints guide](https://www.rapier.rs/docs/user_guides/javascript/joints/)
- [Rigid bodies](https://rapier.rs/docs/user_guides/javascript/rigid_bodies/)
- [Colliders](https://rapier.rs/docs/user_guides/javascript/colliders/)
- [Character controllers](https://rapier.rs/docs/user_guides/javascript/character_controller/)
- [Advanced collision detection](https://rapier.rs/docs/user_guides/javascript/advanced_collision_detection/)

Before implementation or API adaptation, verify the installed Rapier version and actual TypeScript declarations. Do not assume API names or behavior from examples, memory or older documentation. When an implementation departs from current documentation or an API warning, record the reason and tested behavior.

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

## Boun­ded prototype rules

- Gameplay debris budget: 32 active bodies.
- Gameplay debris lifetime: up to 30 seconds of simulation.
- Overflow is cosmetic-only, not a gameplay collider.
- Firearms currently do not damage structural components; explosions do.
- Standalone cover remains indestructible in the prototype.
- Current propagation sends 20% of direct blast damage to directly connected attached components without recursive propagation.

These are current prototype rules, not necessarily final balancing values.

## M4 core physics refinement: damage-dependent panel breaches and ragdolls

1. Record baseline client/server timing, body/collider counts, memory and network traffic.
2. Build one test wall from stable-ID connected panels; dimensions remain experimental.
3. Accumulate panel integrity and apply blast distance/cover attenuation. Test repeated and shielded hits.
4. Validate support loss, roof collapse and propagation so connections do not amplify damage unexpectedly.
5. Remove intact collision on failed panels and spawn bounded gameplay debris.
6. Add optional short-lived cosmetic fragments with a separately measured budget.
7. Replicate authoritative panel integrity/support/debris and verify late-join reconstruction.
8. Test normal browsers, busy scenes, cleanup and multiplayer latency before expanding to additional walls.

Ragdolls are a core requirement of this physics implementation, not a later cosmetic or optional effect. M4 includes them alongside structural destruction.

## Ragdoll requirements

Joint types follow the Rapier [JavaScript joint guide](https://www.rapier.rs/docs/user_guides/javascript/joints/):

- Spherical joints for shoulders, hips, pelvis/chest and head connections.
- Revolute joints for elbows and knees, with limited hinge motion.
- Damped joint motors on constrained joints to reduce spinning and settle limbs.

1. Build constrained connected rigid-body player and target rigs using Rapier joints.
2. Separate animated/kinematic gameplay control from the physics-driven ragdoll state.
3. Transfer position and velocity at death or impact transitions so switching state does not visibly snap.
4. Filter self-collision and self-contact combinations that cause instability.
5. Apply server-owned online trigger outcomes; synchronize only permitted ragdoll state and bounded presentation snapshots.
6. Support recovery into a safe animated/gameplay state or settle/sleep behavior for inactive ragdolls.
7. Remove ragdolls after a bounded lifetime and enforce an active-ragdoll budget.
8. Keep ragdoll joints and state out of engine-neutral structural/domain calculations.
9. Active targets must use complete standing rigs with a body, head, pelvis, arms, hands, legs and feet.
10. Every target hand/weapon presentation must clearly identify the target's configured weapon slot.

## Test scenarios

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
