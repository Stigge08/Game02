# Physics and Structural Destruction

**Scope:** current prototype behaviour and next refinement requirements. Delivery status is tracked in [IMPLEMENTATION.md](../../IMPLEMENTATION.md); sequencing is in [PROJECT_ROADMAP.md](../PROJECT_ROADMAP.md).

## Current implementation

- Rapier is used for browser/offline physics and server-owned online physical simulations.
- Fixed-step simulation is used (documented prototype cadence: 60 Hz).
- Dynamic boxes support stacking, mass, friction/restitution, pushing, grabbing/holding, dropping and throwing.
- Local player weapons use physical projectiles; online firearm hits and damage are server validated. Explosives and server-owned boxes are simulated authoritatively online.
- Structural definitions, integrity, connections and support-path calculations are shared modules.
- Explosions apply falloff/cover and structural damage; failed or unsupported components can detach into bounded gameplay debris.
- Online server owns structure/debris state and supplies state for late joiners. Client presentation follows authoritative state.

## Ownership and boundary

- **Shared/domain:** structural component IDs/data, integrity/support rules and cross-runtime event/protocol shapes.
- **Physics runtime:** Rapier bodies, colliders, stepping, contact/query details and lifecycle.
- **Gameplay/application:** requests damage/impulses and maps outcomes to game events.
- **Server authority:** validates online requests and owns accepted damage, box/explosive simulation and structural outcomes.
- **Presentation:** meshes, damage tint, transient fragments and debug overlays; cosmetic particles must not become authoritative blockers.

Avoid multiple fixed-step owners or client-authoritative damage. Keep Rapier handles and Three.js meshes out of engine-neutral shared state.

## Boun­ded prototype rules

- Gameplay debris budget: 32 active bodies.
- Gameplay debris lifetime: up to 30 seconds of simulation.
- Overflow is cosmetic-only, not a gameplay collider.
- Firearms currently do not damage structural components; explosions do.
- Standalone cover remains indestructible in the prototype.
- Current propagation sends 20% of direct blast damage to directly connected attached components without recursive propagation.

These are current prototype rules, not necessarily final balancing values.

## Planned refinement: damage-dependent panel breaches

1. Record baseline client/server timing, body/collider counts, memory and network traffic.
2. Build one test wall from stable-ID connected panels; dimensions remain experimental.
3. Accumulate panel integrity and apply blast distance/cover attenuation. Test repeated and shielded hits.
4. Validate support loss, roof collapse and propagation so connections do not amplify damage unexpectedly.
5. Remove intact collision on failed panels and spawn bounded gameplay debris.
6. Add optional short-lived cosmetic fragments with a separately measured budget.
7. Replicate authoritative panel integrity/support/debris and verify late-join reconstruction.
8. Test normal browsers, busy scenes, cleanup and multiplayer latency before expanding to additional walls.

## Test scenarios

- Near, distant, shielded and repeated explosions.
- Direct hit and connected-component propagation.
- Loss of anchor/support path and roof/component detachment.
- Collision, movement, line-of-sight and blast queries before/after breach.
- Duplicate event handling and debris cleanup.
- Late join, disconnect and state restoration.
- Performance at normal and maximum intended body/component counts.

## Ragdolls

A constrained ragdoll system for players/targets is a future capability, not a current verified feature. It should use dedicated character/physics integration, explicit transition and velocity transfer, collision filtering, recovery and cleanup. Do not make the structural system or general gameplay model own ragdoll-specific joints.

## Historical brief

The original browser physics implementation brief is preserved in [archive](../archive/physics-engine-implementation-brief.md) for unique historical acceptance material. It is not the active source of status.
