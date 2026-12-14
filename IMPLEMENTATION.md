# Implementation Status

This page is the concise current-state inventory. It is based on source/document inspection during the documentation cleanup; **no test, type-check, build or browser playtest was run as part of this cleanup**. Historical verification records are preserved in [the archived implementation ledger](documentation/archive/implementation-history-2026-12-14.md).

## Current playable experiences

| Experience | Current state | Main source |
|---|---|---|
| Training Range | Playable offline and in shared online room | `src/main.ts`, `server/rooms/GameRoom.ts`, `shared/arena.ts` |
| Sparring Range | Playable one-human bot room; manual teammate/enemy spawning, max three bots | `server/rooms/GameRoom.ts`, `server/rooms/sparringBrain.ts`, `shared/playSession.ts` |
| Solo Checkpoint | Playable one-human 2v2 round with three server-owned bots, capture point and first-to-60 scoring | `shared/checkpoint.ts`, `server/rooms/GameRoom.ts` |

See [mode documentation](documentation/modes/README.md) for entry URLs, rules and source ownership.

## Implemented prototype systems

| Area | Current implementation | Limits / notes |
|---|---|---|
| Browser client | TypeScript, Vite, Three.js; first-/third-person camera | Desktop-browser prototype; visuals remain blockout quality |
| Movement/combat | FPS movement, weapons, reload, health, death/respawn, HUD and hit feedback | Small weapon catalogue; balance is not final |
| Physics | Rapier fixed-step simulation, push/grab/throw objects, projectiles and explosive barrels | Performance must be measured as scale increases |
| Destruction | Brick-grid structure damage, support loss/collapse and client-local nonblocking fracture pieces | Not an engineering-grade structural solver |
| Characters | Shared animated character rigs, foot planting/IK, hit reactions and ragdoll death handoff ([system details](documentation/systems/character-animation-ragdolls.md)) | No first-person full body or final character animation/art |
| Multiplayer | Colyseus rooms, pose validation/interpolation, server-owned combat, targets, boxes, explosives, structural state and round logic | No authentication, matchmaking, reconnect or production operations |
| Class/loadouts | Five class roles, server-validated loadouts, queued next-respawn changes | Current catalogue is prototype-scale; see class system |
| Class equipment | Medical/ammo packs, breach/proximity bombs, binoculars, sentries, artillery and Engineer repair interactions | Medic's separate Q deployable and additional class options are not all defined |
| Bots | Basic server-owned Sparring Range and Checkpoint bots | No advanced tactical navigation, dynamic cover or squad AI |
| Developer tools | Asset/map editor, tuning presets and animation inspection in development builds | Offline-only tools; not a player progression system |

## Planned or not implemented

- Class-assigned helmets and three fixed armor profiles — see [class system](documentation/systems/soldier-classes-weapons.md).
- Advanced tactical AI and dynamic navigation.
- Human-versus-human match flow, full scoreboard and matchmaking.
- Vehicles and larger streamed environments.
- Production authentication, abuse prevention, reconnect/session recovery, monitoring and deployment.
- Final art, full audio and polished character/weapon assets.

Unimplemented ideas that have not been approved for active development are kept in [the archive](documentation/archive/README.md).

## Test and verification

Run from the repository root:

```sh
npm test
npm run check
npm run build
```

The repository contains colocated unit and integration tests across `src/`, `server/` and `shared/`. Test presence is not proof of a passing run. Use the archived ledger for historical command results; record new results here only after executing them on the current code.

### 2026-12-14 room test timing fixes

- `npm test -- server/rooms/GameRoom.test.ts -t 'replicates bot patrol positions|queues .* until respawn'`: passed all three reported cases using default Vitest settings. The bot case also passed five separate repeated runs.
- `npm test`: passed all 575 tests in 74 files with default settings.
- `npm run build`: passed, including type-checks; Vite reported its existing chunk-size warning.
- Test-only changes compare bot replication with actual decisions, wait for early-respawn eligibility and budget for the configured respawn delay. No gameplay/browser/two-client playtest was run or is required for these test-only changes.

The user performs gameplay/browser/two-client playtests unless an agent first requests and receives explicit approval.
