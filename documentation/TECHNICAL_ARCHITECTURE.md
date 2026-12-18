# Technical Architecture

The current source tree is authoritative. This document describes the architecture that exists today, not an unimplemented target architecture.

## Technology

| Technology | Responsibility |
|---|---|
| TypeScript | Browser client, Node server and shared rules/contracts |
| Vite | Browser development and production build |
| Three.js | Client rendering and presentation |
| Rapier | Server gameplay physics; client movement, collision mirrors and nonblocking cosmetics |
| Colyseus | Room lifecycle and realtime state/messages |
| Vitest | Unit and integration tests |

## Current boundaries

```text
src/
  main.ts                 browser composition, scene and gameplay orchestration
  game/                   client gameplay/physics helpers and tests
  presentation/           menus, HUD, camera, equipment and visual presentation
  adapters/rendering/     Three.js models and rendering adapters
  net/                    browser networking client and helpers
server/
  index.ts, app.config.ts server bootstrap and room registration
  rooms/GameRoom.ts       room lifecycle, validation and simulation orchestration
  rooms/                  focused simulation/validation helpers and tests
  benchmarks/             repeatable server/client physics benchmarks
shared/
  protocol.ts             wire messages and shared protocol definitions
  gameState.ts            replicated room/player state
  session.ts              private synchronization and inventory recovery contract
  developmentScenarios.ts repeatable server-owned range fixtures
  playSession.ts          mode IDs, team types/helpers and sparring patrol
  checkpoint.ts           checkpoint map, spawn/routes and round rules
  other domain modules    weapons, classes/loadouts, explosives, structures, fracture, physics and ragdolls
```

## Mode ownership

Mode selection and behavior intentionally span a small number of layers:

- `shared/playSession.ts` defines the objective mode IDs, team helpers and Training Range bot patrol points.
- `shared/checkpoint.ts` owns Checkpoint arena geometry, spawn points, bot routes, capture point and scoring rules.
- `src/presentation/playSession.ts` parses the URL mode, builds the Deploy-menu links and presents mode-specific UI.
- `server/rooms/GameRoom.ts` owns room-specific bot, team, round and authoritative gameplay behavior. `PracticeRoom` and `CheckpointRoom` specialize the shared room.
- `src/main.ts` composes the selected scene, network callbacks and presentation.
- [Shared map eligibility](../shared/runtimeMapEligibility.ts) evaluates player spawns, objective count and team-owned structural content. The Map Editor supplies facts from authored objects; Deploy conversion and server admission check the same rules against the validated runtime definition. The server independently validates untrusted map data before allocating the world. Official maps keep their existing construction path.

See [modes/README.md](modes/README.md) for the mode registry. Do not create a second, competing mode catalogue or move rules out of their current owner without a concrete refactor.

## Authority and dependencies

- Every playable session connects to an existing Colyseus room, whether hosted locally or remotely. No offline gameplay simulation or connection-failure fallback exists.
- Clients collect input, simulate current human movement, send requests and interpolate presentation. The server validates accepted poses/actions and owns combat, health, explosives, structural state, bots and round outcomes. This is not fully server-simulated human movement.
- Gameplay readiness requires synchronized authoritative state, initialized client physics and the active session's installed scene and colliders. The client continues receiving authoritative updates during asset loading but keeps Deploy blocked until that world is ready. Cancelling or switching sessions invalidates pending loads. A world-load failure leaves the failed room and returns to Deploy with an error and Retry, not playable fallback geometry.
- Reconnection reserves the same player identity for 30 seconds; private snapshots restore current pose, inventory, life state and active/queued loadouts before fresh input.
- `shared/` contains cross-runtime contracts and engine-neutral rules. It must not import DOM, Three.js, Rapier or server-framework types.
- Three.js and Rapier implementation details remain in client/server adapters and simulation modules.
- Colyseus rooms coordinate connections, state and messages; focused modules hold reusable validation and simulation behavior.

## Refactoring rules

`src/main.ts` is a large composition/orchestration hotspot. Extract one proven responsibility at a time, retaining current module seams and tests. Introduce interfaces only when they isolate a real dependency or test boundary. Do not create empty target folders, a generalized ECS/plugin architecture or a wholesale source migration without a demonstrated need.

For physics work, consult the official [Rapier documentation](https://rapier.rs/docs/) and installed declarations before changing body, collider, joint, stepping, force/impulse or cleanup behavior.
