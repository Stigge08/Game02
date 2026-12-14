# Implementation Status

This page records current implementation and executed verification evidence. Historical cleanup notes and earlier results are retained below and in [the archived implementation ledger](documentation/archive/implementation-history-2026-12-14.md); they are not substitutes for verification of later changes.

## Current playable experiences

| Experience | Current state | Main source |
|---|---|---|
| Training Range | Server-backed shared room for local or remote hosting | `src/main.ts`, `server/rooms/GameRoom.ts`, `shared/developmentScenarios.ts` |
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
| Multiplayer | Always-connected rooms, pose validation/interpolation, server-owned outcomes, bounded reconnect and same-tab reload recovery | No authentication, matchmaking, server-restart/cross-device persistence or production operations |
| Class/loadouts | Five class roles, server-validated loadouts, queued next-respawn changes | Current catalogue is prototype-scale; see class system |
| Class equipment | Medical/ammo packs, breach/proximity bombs, binoculars, sentries, artillery and Engineer repair interactions | Medic's separate Q deployable and additional class options are not all defined |
| Bots | Basic server-owned Sparring Range and Checkpoint bots | No advanced tactical navigation, dynamic cover or squad AI |
| Developer tools | Authorized server-owned fixture scenarios, legacy-preset export and isolated animation inspection | Arbitrary live map editing/tuning retired; concepts preserved in archive |

## Planned or not implemented

- Class-assigned helmets and three fixed armor profiles — see [class system](documentation/systems/soldier-classes-weapons.md).
- Advanced tactical AI and dynamic navigation.
- Human-versus-human match flow, full scoreboard and matchmaking.
- Vehicles and larger streamed environments.
- Production authentication, abuse prevention, durable server-restart/cross-device recovery, monitoring and deployment.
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

### 2026-12-14 unified gameplay Phase 0

- Completed the source-backed [parity inventory and migration recommendations](documentation/plans/unified-local-online-gameplay.md#phase-0-findings-and-parity-checklist), including offline branches, existing server owners, developer-tool replacements, URL/status references and recovery gaps.
- Audited clean `main` at `afa446f600d7d14c048726b2d9b113fea6612059`, matching remote `main`. On that unchanged revision, `npm test` passed 575 tests in 74 files, `npm run check` passed, and `npm run build` passed with Vite's large-chunk warning.
- That Phase 0 deliverable changed documentation only; at that point offline Training Range and opt-in online behavior remained. The subsequent whole-plan migration is recorded separately below.
- The owner confirmed server-owned scenario replacements, existing client movement/server pose validation, and automatic recovery including same-tab reloads. The world will continue during disconnection; the proposed reservation is 30 seconds. Recovery scope excludes server-restart persistence.
- No browser/gameplay/two-client playtest, tunnel or performance benchmark was run. Those migration verification cases remain listed in the plan for after implementation.

### Unified gameplay implementation

- Implemented on `feat/unified-server-gameplay`, created from the latest fetched `main` at `afa446f600d7d14c048726b2d9b113fea6612059`. No commits were created.
- All three modes now connect to their existing Colyseus rooms without an online opt-in. `npm start` starts the local server and Vite together; explicit server overrides and production `VITE_GAME_SERVER_URL` configuration use the same gameplay path.
- Removed browser gameplay outcomes and the unused `PhysicsCombat` engine/port/tests. Unique regression cases were migrated to authoritative tests, including attachment/support loss, pickup/expiry, impact, AI ownership/movement, sentry safety and cosmetic-cover behavior. Server-used physics helpers remain.
- Added synchronized readiness, actionable retry/ended controls, finite 30-second recovery reservations, same-tab reload tokens, authoritative inventory/current-life/pose/loadout reconstruction, exact brick restoration and stale-work/action-replay protection. Remembered weapon selection is separate from the unarmed menu pose. Drop releases held/continuous interactions without removing identity, bots or round progression.
- Added canonical shared development fixtures and matchmaking metadata/isolation. Server-owned physics fixtures retain explosive cuboids, barrels, stress batches, dummies and destructible cover. Legacy live-authoring ideas are archived; legacy preset strings remain exportable and untouched by separately stored personal preferences. Browser weapon overrides no longer change gameplay.
- Added production Node 20 WebSocket compatibility through the shared server bootstrap, preserving native implementations. Automated subprocess coverage exercises actual startup and recovery without a test-only shim.
- Final `npm test`: **580 tests passed in 77 files**. `npm run check` passed. `npm run build` passed with Vite's existing large-chunk warning.
- Bounded `npm start` smoke: Vite and game server both returned HTTP 200; an actual Node client synchronized `game/physics`, `practice/standard` and `checkpoint/standard`, including private inventory. Both launcher services were stopped afterward. Mocked sharing-launcher tests passed; no public tunnel was opened.
- Documentation checks: changed-file whitespace passed; local Markdown link-target validation passed. These checks do not establish browser or external-link behavior.

#### Owner acceptance still needed

No agent browser/gameplay/two-client playtest was run; those require explicit owner approval.

1. Use `npm start` with no online flag. Deploy in all three modes; check movement/camera, firing/reload, health/downing/revive/respawn, class changes and objective/bot behavior.
2. In two Training Range clients, compare boxes, packs, bombs, sentries, artillery and destructible cover; verify no divergent outcomes or ghost entities.
3. Drop transport while carrying/repairing/operating a device. Confirm the world continues, the player remains vulnerable, held/continuous actions stop, and recovery requires fresh input without replay.
4. Reload the same tab while injured, reloading or awaiting a queued class change. Check accepted pose, remembered weapon, resources, current life, bots/round and exact brick reconstruction. Test expiry/server restart leading to explicit new-session controls rather than silent replacement.
5. Inspect physics/stress fixtures, explosive cuboid versus barrel shape/behavior, non-firing dummies/cover and the isolated animation gallery. Confirm legacy weapon presets cannot override canonical balance.

Remaining limits: no durable server-restart/cross-device recovery, production authentication or fully server-simulated human movement. Rendered performance and real-network behavior remain owner verification work; no performance improvement is claimed.

### Gameplay regression fixes after unification

- Preserved the uncommitted migration on `fix/gameplay-spawn-revive-sentries`, based on the same fetched `main` revision. No commits were created.
- [Class/spawn and revival authority](server/rooms/GameRoom.ts): respawn events carry the accepted class/tools atomically. Ordinary class-state patches no longer overwrite active client equipment. Revival requires a live Medic holding E within 2.5 m of a downed teammate for three seconds; releasing E cancels. Non-Medics are rejected server-side and receive no revive prompt. Bots now retain the same 15-second bleedout window as humans, rather than dying exactly when a three-second revive could complete.
- [Sentry authority](src/game/sentryPhysics.ts): sentries acquire hostile soldiers as well as range targets, exclude owners/allies as candidates, and apply direct-bullet damage through authoritative first-impact resolution. Friendly soldiers still intercept direct bullets without friendly damage. Existing explosive blast behavior is unchanged.
- [Sentry presentation](src/presentation/sentryVisuals.ts): a carrier sees only the placement preview, while observers retain the held model; placed models become visible again.
- [Client movement/input](src/main.ts): camera position interpolates between fixed movement steps while look updates every render. Server health patches synchronize health directly rather than reapplying local damage/death inference. Incapacitation gates movement without clearing held movement keys; focus/menu/connection loss still clears input.
- [Character spawn collision](src/game/physicsPlayer.ts): construction and teleports include the existing 1 cm controller contact gap. A bounded cold-ground reproduction stalled on 27 of 60 steps without that margin and zero with it; this is collision evidence, not a frame-rate benchmark. Regression tests require horizontal progress at every step after both construction and session teleport. Collider shape and general movement tuning are unchanged.
- Final `npm test`: **591 tests passed in 77 files**. `npm run build` passed both client/server type checks and production bundling, with Vite's existing large-chunk warning. Changed-file whitespace checks passed.
- No browser/gameplay/two-client playtest was run. The reported nonlethal-shot movement interruption and original class-presentation race were not independently reproduced in a browser; their input/ordering paths were hardened and still require owner acceptance.

#### Owner regression checks

Restart the game server and reload clients together because the respawn/revive protocol changed. Start fresh sessions, rather than relying only on an already-warmed room.

1. In Training and Sparring Range, move immediately after joining, then respawn and check initial movement again.
2. Keep W held while taking nonlethal damage; confirm uninterrupted movement without releasing/repressing it.
3. Die, select each desired class before respawn and confirm the spawned tools match the selection.
4. In Checkpoint, hold E as Medic to revive a downed teammate; release partway and confirm cancellation. Check that proximity alone and other classes cannot revive.
5. Place a sentry against an enemy, verify friendly direct-bullet interception, then pick it up and re-place it using only the local preview.

No unresolved design decisions were introduced. Native input, visual behavior and rendered performance remain owner verification, not claims established by the automated suite.

#### Owner acceptance for merge

After the regression fixes, the owner reported "all is good now" and approved committing the feature branch, merging into `main` and pushing. This records general owner acceptance; it does not establish that every migration recovery/two-client check above was individually exercised. No additional agent browser playtest was run.
