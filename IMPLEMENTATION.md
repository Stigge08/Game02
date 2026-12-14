# Implementation Status

This page records current implementation and executed verification evidence. Historical cleanup notes and earlier results are retained below and in [the archived implementation ledger](documentation/archive/implementation-history-2026-12-14.md); they are not substitutes for verification of later changes.

## Current playable experiences

| Experience | Current state | Main source |
|---|---|---|
| Training Range | Server-backed shared room for local or remote hosting | `src/main.ts`, `server/rooms/GameRoom.ts`, `shared/developmentScenarios.ts` |
| Sparring Range | Playable one-human bot room; manual teammate/enemy spawning, max three bots | `server/rooms/GameRoom.ts`, `server/rooms/sparringBrain.ts`, `shared/playSession.ts` |
| Checkpoint | Playable 2v2 round with bot replacement, capture point and first-to-60 scoring | `shared/checkpoint.ts`, `server/rooms/GameRoom.ts` |
| Base Destruction | Playable 2v2 graybox with bot replacement, structural collapse, respawn lockout and elimination results | `shared/baseDestruction.ts`, `server/rooms/GameRoom.ts`, `src/presentation/playSession.ts` |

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
| Bots | Basic server-owned Sparring Range, Checkpoint and Base Destruction bots | No advanced tactical navigation, dynamic cover or squad AI |
| Developer tools | Authorized server-owned fixture scenarios, legacy-preset export and isolated animation inspection | Arbitrary live map editing/tuning retired; concepts preserved in archive |

## Planned or not implemented

- Class-assigned helmets and three fixed armor profiles — see [class system](documentation/systems/soldier-classes-weapons.md).
- Advanced tactical AI and dynamic navigation.
- Full scoreboard, matchmaking, and human replacement of bots outside Checkpoint and Base Destruction.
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

### Global gameplay rules

Implemented the [global gameplay rules plan](documentation/plans/global-gameplay-settings.md) on `feat/global-gameplay-rules`. All modes use the same authoritative room rules whether hosted locally or remotely.

- The launcher carries one loaded round plus one reserve, hand grenades are capped at two, and each eligible adhesive kit carries up to three charges. Static ammunition stations replenish eligible stock repeatedly after two seconds in visible proximity. Support crates use the same interaction but retain finite stock. Resupply does not fill magazines or recall deployed charges.
- V starts a quick punch. The server checks timing, reach and obstruction using the accepted actor pose; both camera views show the punch and restore equipped presentation afterward.
- The downed/death camera blends into an attacker orbit when available, otherwise it follows the victim. Mouse input takes over the orbit, left-click returns to the victim, and Esc remains available. Early respawn stays optional; revival and the prior gameplay camera preference are preserved.
- The HUD displays the active rather than queued class. Recon can keep multiple independent 30-second last-known markers; recovery respects viewer eligibility and remaining duration.
- Checkpoint freezes the final winner, score and actor kills/deaths for the results dialog. The host can restart; Return to Deploy remains available. The ranges have no new end condition.

`npm test -- --maxWorkers=2` passed **596 tests in 77 files**. The default `npm test` run passed 595 of 596; the animation showcase exceeded its existing five-second timeout. `npm run build` passed both type checks and the production bundle, with Vite's existing large-chunk warning.

No browser, gameplay or two-client playtest was run. Restart the server and reload clients together because the protocol and private snapshot version changed. Owner acceptance remains: check station discoverability and refill feel in each mode, punch animation and balance, native pointer-lock and camera behavior on down/revive/respawn, and Checkpoint results plus recovery and spot visibility over a real connection.

#### Supply presentation follow-up

- [Static station model](src/adapters/rendering/three/supplyStationModel.ts): an olive supply locker with amber ammo symbols and a floor ring. The follow-up moved the display pack from the clipping middle shelf to the lid and made the cabinet solid cover in every mode. Station positions, refill radius and timing are unchanged; visibility is checked above the lid.
- [Transfer animation](src/adapters/rendering/three/supplyTransferEffects.ts): nearby Medical Kit healing and successful station or crate refills send the recipient a source position in existing private feedback. Small, translucent copies of the existing pack models spin, drift toward the player's body and fade. No animation starts for full, blocked, or interrupted resupply. The owner's melee tuning is 45 damage.
- Targeted Vitest runs passed 9 animation and supply-physics tests and 5 room integration tests covering Medical Kit healing, both portable crate variants, static resupply and punch damage. `npm run build` passed both type checks and bundling, with the existing Vite chunk-size warning.
- No gameplay or browser playtest was run. Check the locker silhouette at range, and confirm the miniature packs are visible without obstructing aim while moving, in first and third person.
- For the solid-cover follow-up, all 15 selected room/map tests and 15 character-movement tests passed. These checks cover authoritative shot and physics obstruction in all modes, a successful refill from beside the locker, and the character controller stopping at its edge. `npm run build` passed with the existing chunk-size warning. The visual clipping fix still needs an in-browser look.

#### Early respawn keyboard shortcut

- Space and Enter now request early respawn from the visible downed prompt without depending on button focus or pointer lock. Removed T from both input and prompt text. The three-second eligibility, clickable button and normal jump binding are unchanged.
- The targeted menu and server respawn run passed 13 tests; `npm run build` passed with the existing Vite chunk-size warning. No browser playtest was run; verify Space in-game once the respawn button becomes available.

#### Middle-click camera switch and punch feedback

- Pressing the mouse wheel switches the existing camera mode during live gameplay without changing wheel-scroll weapon selection. This does not override the downed or artillery camera.
- First- and third-person punch animations share a timed wind-up, strike and recovery. The server still deals 45 damage on an eligible actor hit. It nudges the first exposed movable world prop without damaging it, and fixed surfaces stop the swing and show a small impact effect. Downed and limp cosmetic ragdolls react only within the unobstructed swing segment.
- `npm test -- --maxWorkers=2` passed all 609 tests in 78 files, including the middle-click input, punch timing, prop, cover and ragdoll checks. `npm run build` passed both type checks and bundling, with the existing Vite chunk-size warning.
- Restart the server and reload clients together for the updated punch impact event. No browser playtest was run; check the camera switch, punch feel in both views and the visibility of the impact effect in-game.

#### Limb-specific punch reactions

- Confirmed punch hits now find the struck limb on the local rig. Posed limbs recoil after the normal grip and foot placement solve; limp bodies receive a stronger point impulse rather than a whole-body shove. A brief neutral puff marks contact. The server still deals 45 damage to eligible opponents and sends only cosmetic feedback for teammate contact.
- 73 selected ragdoll animation, ragdoll physics and room tests passed, including a struck armed forearm recoiling independently and a teammate receiving the impact without a damage confirmation. Both type checks and the production build passed with the existing chunk-size warning.
- No gameplay or browser playtest was run. Restart the server and reload the client, then check arm, leg and torso contact and the relative recoil strength in-game.

#### Invincible practice dummy

- The stationary Training Range target `target-practice` stays at full health across damage sources while still showing punch and firearm reactions. Other targets remain damageable. The proximity-bomb tests retain a damageable fixture to verify blast damage.
- 22 selected target and punch tests passed. `npm run build` passed both type checks and bundling, with the existing Vite chunk-size warning. No browser playtest was run.

#### Own firearm tracers

- The first-person rifle and pistol tracers now start at the visible muzzle instead of projecting down the center of the camera as a dot. The shooter and observers receive the same accepted endpoint. The shot origin, damage and movement collision rules are unchanged.
- 15 selected camera, tracer and room tests passed. The checks include screen-space visibility, point-blank muzzle clamping and the same cover-limited endpoint for shooter and observer. Both type checks and the production build passed with the existing Vite chunk-size warning.
- Restart the server and reload the client, then check both weapons in first person. No browser playtest was run.

#### Soft enemy separation

- Human and bot movement share a short-range horizontal separation rule. Living opponents and Training Range targets, including the invincible dummy, resist direct movement and give a gentle outward nudge; teammates and downed/dead bodies remain pass-through. Existing world collision, hit detection and human pose validation are unchanged.
- 99 tests passed across the separation, character movement, ragdoll and room suites. Both type checks and the production build passed with the existing Vite chunk-size warning.
- No gameplay or browser playtest was run. After restarting the server and reloading the client, walk into and strafe around the practice dummy and a hostile bot, then verify teammates and downed bodies remain pass-through. Human separation uses replicated positions, so feel under network delay still needs owner verification.

#### Point-blank punches and firearm limb impacts

- Punches use the standing or crouching eye height and retain their aim at point-blank contact, even if the ray starts inside the target's gameplay hull. Actor bounds allow an 18 cm graze, with a cover check to the contact point and the same maximum reach and damage.
- Confirmed firearm contacts now identify the actor and ray for cosmetic recoil and a bright struck-limb flash with a quarter-strength body tint. The server still owns health and uses the existing firearm hitboxes and damage.
- 11 focused tests passed for crouched shin recoil, point-blank and grazing punches, cover, the invincible dummy, and firearm flash strength. The broader run passed 77 suites; an outdated effect assertion and timing failures in the remaining two suites were resolved on an isolated rerun (24 tests passed). The production build passed with the existing Vite chunk-size warning.
- Restart the server and reload the client together for the updated weapon effects. No browser playtest was run. Check crouched punches aimed at the dummy's legs from arm's length and point-blank, then shoot its arms and shins to check the contrast and recoil.

#### Cosmetic downed-limb impacts

- Downed ragdolls reuse the limb highlight and recoil on punches and along accepted firearm tracer segments. This is client-only: no new damage, hit confirmation, bleedout, or projectile blocking.
- Seven focused ragdoll and room tests passed, including hits bounded by the impact point and a firearm ray passing through a downed actor without changing their health or bleedout. No browser playtest was run.
- Merge verification: `npm test -- --maxWorkers=1` passed all 625 tests in 79 files, and `npm run build` passed both type checks and production bundling with the existing Vite chunk-size warning.

### Base Destruction graybox

- The [new mode](documentation/modes/base-destruction.md) uses the existing server-backed damage, fracture and lifecycle paths. Both sides start with two roster slots and can fill empty ones with basic bots; humans replace bots without bypassing respawn eligibility.
- The server uses attached structural brick counts for the balance board and triggers final collapse at 75% loss. Collapse clears remaining cover and locks respawns without damaging survivors. The winner/draw follows standing actors on locked teams.
- Fixed client debris using Training Range brick IDs to look up geometry in Base Destruction. The focused fracture and base tests passed (9 tests), including chip placement and a detached base roof shattering on landing.
- Fixed the shared objective results dialog being hidden by the downed overlay, and kept Deploy open after the round reset respawns players. All 70 room integration tests passed, including Base Destruction restart and starting the next round; the production build passed. Owner browser check: restart from the results and deploy again.
- Moved the results dialog outside the click-through HUD and stopped gameplay key handlers from intercepting its controls. Verified the markup, 16 menu/input tests, and the production build. Owner browser check: click **Return to Deploy** while downed and while standing.
- Polished the objective results dialog with a clearer outcome, final Base Destruction standings, and role-specific restart guidance. Markup checks, 18 focused menu/input/base-rule tests, and the production build passed. Rendered review remains with the owner.
- Added a presentation-only Base Destruction victory camera. It prioritizes the standing winning base, falls back to a standing winner, respects reduced motion, and keeps Deploy and the HUD out of the shot. All 29 focused camera/view/menu/base tests and the production build passed. In-browser framing and fallback are still for owner review.
- `npm test -- --maxWorkers=1` passed all 631 tests across 80 files, including the threshold, collapse, host transfer, replacement, reconnect, draw and restart checks. `npm run build` passed both type checks and production bundling with the existing Vite chunk-size warning.
- Controlled two-client browser check: a second human replaced a Red bot. Both clients showed Red at 26% with 27 of 104 bricks left, then 0% and respawn lockout on the next brick. Both showed the Blue win and the winning-base shot with Deploy hidden. The downed guest returned to Deploy, and the host restarted from results, restoring both bases and all actors in round 2. A local fixture drove damage and elimination; the integrated browser rejected pointer lock on redeploy.
- Owner playtest: both clients restarted and returned to combat without refreshing or rejoining. The owner reported that the collapsed-winner camera fallback appeared to work. The full map, dedicated team supplies, and structural bot tactics remain deferred.
- Merge verification: `npm test -- --maxWorkers=2` passed all 634 tests across 81 files on the isolated Base Destruction branch. `npm run build` passed both type checks and production bundling with the existing Vite chunk-size warning.
- Two-building map test: added a flanking shelter per team using the existing fracture grid and team brick counts. The room test and owner playtest confirmed that losing one building leaves 50% standing without locking respawns, crossing 75% total loss triggers collapse and respawn lockout, and restart restores both buildings. All 89 targeted room, recovery, base-rule, debris and victory-camera tests passed; the production build passed with the existing Vite chunk-size warning. The tactical value of the flank remains to be evaluated before expanding the map.

### Client round transitions

- Extracted client Deploy, restart request routing and post-reset respawn presentation into [`roundTransitions.ts`](src/presentation/roundTransitions.ts). Server authority, result rendering and world cleanup stay with their existing owners. A focused round/respawn run passed 30 tests; the client transition, menu and input run passed 20 tests. The production build passed with the existing Vite chunk-size warning. No browser playtest was run for this refactor.
- Centralized the downed prompt, countdown, and early-respawn requests in [`downedPresentation.ts`](src/presentation/downedPresentation.ts), with shared timing constants and unchanged server validation. The filtered lifecycle and room run passed 28 tests, the complete selected unit suites passed 27 tests, and the production build passed. No browser playtest was run.
- Owner smoke test: the Checkpoint and Base Destruction flows worked as intended. Checkpoint was tested as a solo room, not as a shared two-client match.
- Merge verification: `npm test -- --maxWorkers=1` passed all 641 tests after a bot-separation assertion failed in the parallel run and passed in isolation. The production build passed.

### Checkpoint bot replacement

- Checkpoint uses the same authoritative slot assignment, bot replacement, and host transfer as Base Destruction. Checkpoint's capture and scoring rules are unchanged. Ten targeted objective, room, and recovery tests passed, including joining through normal matchmaking, bot removal without kill credit, host transfer, and a late join that cannot restart the finished round but deploys after reset. The production build passed. Owner browser check: open Checkpoint twice against the same server, confirm the second human appears on Red, and test restart and redeploy together.
- Merge verification: the owner reported that the two-tab Checkpoint playtest worked. `npm test -- --maxWorkers=1` passed all 642 tests across 83 files, and `npm run build` passed both type checks and production bundling with the existing Vite chunk-size warning.
