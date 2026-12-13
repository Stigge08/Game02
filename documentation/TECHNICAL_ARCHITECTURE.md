# Technical Architecture

This document records the repository's **current** architecture and a conservative **target** direction. The current source tree is authoritative; target diagrams are not claims that those layers already exist.

## Current technology

| Technology | Current responsibility |
|---|---|
| TypeScript | Client, server and shared source |
| Vite | Browser development server and build |
| Three.js | Browser rendering/scene |
| Rapier | Client/offline and server-owned rigid-body simulation |
| Node.js | Multiplayer server runtime |
| Colyseus | Room lifecycle and realtime transport |
| Vitest (project scripts) | Unit/module tests |

## Current repository boundaries

```text
src/
  main.ts                  # browser composition/orchestration hotspot
  game/                    # gameplay, physics and domain helpers with colocated tests
  net/                     # client networking and connection-state helpers
  performanceMonitor.ts
  style.css
server/
  index.ts, app.config.ts   # server bootstrap/config
  rooms/GameRoom.ts         # room lifecycle/orchestration
  rooms/*                  # focused simulation, validation and hitscan modules
  benchmarks/
shared/
  protocol.ts, gameState.ts # cross-runtime protocol/state
  arena.ts, targets.ts
  physicsBoxes.ts, explosives.ts
  structures.ts, fracture.ts  # structure definitions; brick grid, support and blast rules
  ragdolls.ts                # shared ragdoll rig, triggers and server registry
```

The client/server/shared split is already useful. Keep pure cross-runtime logic in `shared/`; it must not import DOM, Three.js, browser-only APIs or server framework objects.

## Current coupling and constraints

- `src/main.ts` is the primary client responsibility hotspot and should be extracted incrementally.
- `src/game/` and `server/rooms/` already contain separately testable modules; do not duplicate them during restructuring.
- Colyseus room code is the online lifecycle/authority boundary. Server simulations validate gameplay and own online combat/physical state.
- Offline gameplay remains local; online physics/gameplay is not deterministic lockstep. Server outcomes are authoritative and clients render/interpolate snapshots.
- The four training targets are not a tactical AI subsystem.
- Living character motion is shared by targets, remote players and the optional local third-person body: `characterAnimationClips.ts`, `characterPose.ts`, `characterFootPlant.ts` and `ragdollAnimation.ts` contain engine-neutral keyframes, state/blending and constrained IK. `characterAnimationTuning.ts` owns animation/contact/reaction tuning. `ragdollPhysics.ts` adapts support queries and submits kinematic poses before the existing world step; `ragdoll.ts` interpolates presentation and transfers the visible pose to dynamic bodies on death. Network animation metadata is cosmetic, not a new authority boundary.
- [playerMovementTuning.ts](../src/game/playerMovementTuning.ts) owns the unchanged base walking/sprinting/crouching speeds. The main client, actual-speed animation inspection lanes and regression tests consume these values; other movement configuration remains in the composition root.
- [playerView.ts](../src/presentation/playerView.ts) owns first-/third-person camera presentation, visible-world boom obstruction and eye-origin reticle convergence; [playerViewTuning.ts](../src/presentation/playerViewTuning.ts) owns camera configuration. The main client feeds actual gameplay feet/yaw/pitch to the shared local rig before physics, then follows the interpolated scene with the camera. Interaction reach and projectile origins remain player-eye based; shoulder-camera offsets never enter replicated gameplay positions or server authority.

## Target dependency direction

```text
Browser composition root
  -> application/use cases and engine-neutral domain
  -> ports/contracts
  -> Three.js renderer | Rapier physics | browser input | Colyseus client adapters

Node composition root
  -> authoritative application services/domain
  -> ports/contracts
  -> Colyseus room/transport adapter | Rapier server simulation

shared/
  -> protocol DTOs, pure rules and data genuinely used by both runtimes
```

Dependencies should point toward engine-neutral rules/contracts. Renderer, physics and transport details should be contained at boundaries. Do not let gameplay state depend on `THREE.Mesh`, `THREE.Vector3`, Colyseus schema objects or DOM types.

## Replaceability contracts (target)

### Physics documentation verification

All current and future Rapier physics work must be checked against the official [Rapier documentation](https://rapier.rs/docs/) before implementation. This includes bodies, colliders, character controllers, collision queries, joints, motors, fixed stepping, CCD, sleeping and cleanup.

Use the installed package's current JavaScript/TypeScript declarations as the implementation truth, and use the official guide for joint design and lifecycle semantics. Relevant references include:

- [Joints](https://www.rapier.rs/docs/user_guides/javascript/joints/)
- [Rigid bodies](https://rapier.rs/docs/user_guides/javascript/rigid_bodies/)
- [Colliders](https://rapier.rs/docs/user_guides/javascript/colliders/)
- [Character controllers](https://rapier.rs/docs/user_guides/javascript/character_controller/)
- [Collision detection](https://rapier.rs/docs/user_guides/javascript/advanced_collision_detection/)

- **Rendering:** Three.js owns scene objects/materials/camera implementation. Gameplay publishes transforms, render descriptions or events; rendering converts them to meshes.
- **Physics:** a physics adapter owns Rapier body/collider handles and stepping. Gameplay requests semantic operations and consumes queries/events. One explicit fixed-step owner per simulation; no competing loops.
- **AI:** future AI should consume perception snapshots and emit intents/action requests. It must not read meshes or directly bypass server authority.
- **Models:** separate engine-neutral entity/domain state from network DTOs, render objects and physics bodies. Use IDs and conversion/mapping at adapters.
- **Networking/server:** Colyseus should handle room lifecycle, transport, validation/dispatch and replication. Authoritative use cases decide combat outcomes; transport replacement should not rewrite domain rules.
- **Assets/audio/UI:** asset loading and presentation effects remain adapters/services. UI and audio consume state/events; they do not decide health, hits or authoritative world outcomes.

## Suggested future organization (incremental)

Do not create empty folders or move every file to fit a diagram. Introduce seams when extracting a concrete responsibility from `src/main.ts` or another proven hotspot.

```text
src/
  app/                 # bootstrap and session composition
  application/          # use cases and ports
  domain/               # engine-neutral rules/data
  adapters/
    rendering/three/
    physics/rapier/
    networking/colyseus/
    input/browser/
    audio/browser/
  presentation/          # HUD, camera, effects
  game/                 # migrate existing tested modules by responsibility
  net/                  # keep or fold into adapter only when justified
server/
  app/
  transport/colyseus/
  rooms/                # thin lifecycle/dispatch
  application/
  simulation/
  adapters/physics/rapier/
shared/
  contracts/
  domain/
  config/
```

## Architecture decision rule

Before introducing an abstraction, identify the concrete dependency it isolates, the replacement/use case, and the tests that prove behavior is preserved. Avoid generalized plugin systems, ECS, workers or engine-agnostic abstractions without a demonstrated need.

## Related documents

- [Implementation status](../IMPLEMENTATION.md)
- [Development workflow](DEVELOPMENT_GUIDELINES.md)
- [Roadmap](PROJECT_ROADMAP.md)
- [Physics/destruction system](systems/physics-destruction.md)
