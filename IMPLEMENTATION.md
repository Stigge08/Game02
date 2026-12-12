# Implementation Status

**Repository:** [Stigge08/Game02](https://github.com/Stigge08/Game02)  
**Status basis:** source tree, README and existing roadmap/specification reviewed for the documentation consolidation.  
**Execution caveat:** browser and multiplayer smoke tests remain separate manual verification steps.

## Status vocabulary

- **Implemented** — source behavior is present based on repository documentation/source inspection.
- **Partial** — a related foundation exists, but the complete intended capability does not.
- **Planned** — specification or roadmap only; no verified gameplay implementation.
- **Test present** — one or more corresponding test files exist. This does not mean they were executed in this review.
- **Not verified** — this review did not establish the claim from executable test output.

## Browser client and core FPS

| Capability | Status | Evidence / limits |
|---|---|---|
| TypeScript + Vite browser application | Implemented | Root package/config and `src/main.ts`. |
| Three.js scene/rendering | Implemented | Main client and project architecture. |
| First-person camera, pointer lock, mouse look | Implemented | README controls and main client. Desktop-browser oriented; no touch target. |
| WASD, sprint, crouch, jump, gravity and collision | Implemented | Roadmap Step 1/2 and client gameplay modules. |
| Health, damage, death/respawn | Implemented | `src/game/playerHealth.ts`; test file exists. |
| Firearms, firing, ammo/reload, recoil and switching | Implemented | `src/game/weapon.ts` and `src/game/weapon.test.ts`; current firearm tuning is sourced from `shared/weapons.ts`. Prototype-scale, not a finalized arsenal. |
| Shared weapon catalogue | Partial | `shared/weapons.ts` defines stable IDs, categories, damage types, firing modes, damage, cadence, ammunition, range, handling profiles and model references for the two existing firearms. The client and server consume the same definitions; full arsenal and selection UI remain planned. |
| HUD, crosshair, health/ammo and hit feedback | Implemented | Prototype UI. |
| Cel-shading and outlines | Implemented | Basic stylized prototype rendering; final art direction/content is unfinished. |
| World inspection/performance HUD and fixed-view benchmark | Implemented | README describes `I`, `B`, FPS/frame-time/1% low display. |
| Shared soldier class definitions, default weapons and class-tool foundation | Partial | `shared/soldierClasses.ts` defines five roles. `shared/soldierLoadouts.ts` defines class-specific `toolOptions`, available/default option ID arrays and per-class equipment limits; every class receives the Sidekick and a preferred available primary (Arc Carbine fallback while the catalogue lacks SMGs/LMGs/precision rifles). `src/presentation/classSelection.ts` displays available/default tools and sends selection changes. `PlayerState` replicates the server-validated class and equipped option IDs; `GameRoom` validates loadout ownership, locks the loadout on match entry and validates tool-action requests. The action acknowledgement remains validation-only for class tools. Stage 5.2A now adds an online server-authoritative downed/revive lifecycle: lethal damage downs instead of immediately killing, 15-second bleed-out, early respawn after 3 seconds, 3-second uninterrupted revive within 2.5 metres, and 80 HP restored. All players are prototype teammates until teams exist; clients use hold F to revive the nearest downed player and T while downed to request early respawn. The local health adapter can restore partial revive health. Offline parity, remote downed animation, and Medical Kit gameplay are not implemented yet. `shared/portableDeployables.ts` defines engine-neutral lifecycle transitions, and the server sticky-bomb simulation now consumes those transitions and replicates original owner, holder, placement mode and lifecycle. This is the first reference integration only: class-tool deployables (medical packs, crates, mines, breach charges, sentries and artillery) are not spawned or simulated yet. Focused protocol/loadout/room and lifecycle tests are present. New Stage 5.2A lifecycle and two-client room tests were added in this branch, but no test, type-check, build or browser verification has been executed in this editing session. |

## Core physics and destruction

| Capability | Status | Evidence / limits |
|---|---|---|
| Rapier integration and fixed-step simulation | Implemented | Client and server simulation modules; fixed-step described as 60 Hz. |
| Dynamic boxes, stacking, mass/friction/restitution | Implemented | `src/game/physicsSandbox.ts`, shared/server physics modules and associated tests. |
| Push, grab, hold, drop and throw boxes | Implemented | Offline and validated server-owned online interactions. Held boxes and sticky bombs suppress weapon visibility/firing; left-click throws the held object, while `G` remains hand grenade only. |
| Physical bullets/projectiles and explosive interactions | Implemented | Client helpers and server hitscan/projectile/explosive simulation. |
| Sticky bombs and remote detonator | Implemented in source / not yet verified | Right-click switches Bomb / Detonator modes; left-click throws or detonates unless a physics object is held, in which case left-click throws that object. Any player can pick up, move and drop (`E`) or throw (left-click) any deployed sticky bomb; `G` is reserved for hand grenades. Only its original thrower can remotely detonate it. Bombs bounce off ragdolls, targets and other players' bodies and stick to the next surface. Five rounds refill on reload/respawn; reload leaves deployed bombs in place and respawn clears that player's bombs. Online holder state, pickup validation, movement, ammo and detonation are server-owned. Focused local physics, server simulation, room integration and protocol tests added; commands and browser/two-client smoke still need execution. |
| Brick fracture grid on all structures | Implemented | [shared/fracture.ts](shared/fracture.ts) splits every support, wall and roof into ~0.5 m bricks (1,128) with face adjacency, per-brick integrity, ground-support detachment and blast falloff/cover; [shared/fracture.test.ts](shared/fracture.test.ts), [shared/structures.test.ts](shared/structures.test.ts). Replaces the component-level integrity, structural blast and 3x2 wall-panel modules. |
| Firearm and explosive brick damage with cover | Implemented | Firearms chip the first brick hit (40% of weapon damage); blasts damage exposed bricks within 2.5 m. Offline: [src/main.ts](src/main.ts) + [physicsCombat.test.ts](src/game/physicsCombat.test.ts); online: [GameRoom.ts](server/rooms/GameRoom.ts) + [GameRoom.test.ts](server/rooms/GameRoom.test.ts). |
| Small-piece fracture debris (primitives, collision groups, CCD) | Implemented, client-local | [src/game/fractureDebris.ts](src/game/fractureDebris.ts): deterministic cuboid/ball/cylinder/cone chips, compound detached islands that shatter on contact-force events, `DEBRIS_GROUP`, CCD, 256-piece budget, 20 s lifetime; instanced rendering in [fractureRenderer.ts](src/adapters/rendering/three/fractureRenderer.ts). Pieces never block gameplay by owner decision (see [physics spec](documentation/systems/physics-destruction.md)). |
| Server-authoritative brick state online | Implemented | Server owns brick damage/support, disables brick colliders, rebuilds shot blockers, replicates changed bricks (`state.bricks`) and broadcasts `fracture` impacts; late joiners reconstruct from the map. Server-side gameplay debris was removed. |
| Ragdoll framework for players/targets | Implemented prototype / partial | One shared 15-part rig ([shared/ragdolls.ts](shared/ragdolls.ts)) with anchors derived from shared joint points, limited spherical/revolute joints, damping motors, joint contacts disabled, `RAGDOLL_GROUP`, CCD, velocity transfer and hit impulses ([ragdollPhysics.ts](src/game/ragdollPhysics.ts), [ragdollPhysics.test.ts](src/game/ragdollPhysics.test.ts)). Online: server decides deaths and replicates trigger data; clients simulate. 8-rig/12-second budget. Recovery animation is not implemented. |
| Targets as powered ragdolls (single model) | Implemented | Every target's only visible body is the shared ragdoll rig: while alive the pelvis follows the target path (kinematic) and joint position motors hold a standing pose, so hits shove the struck part and it springs back; death turns the same body limp with the hit impulse; respawn snaps it upright ([ragdollPhysics.ts](src/game/ragdollPhysics.ts), [ragdoll.ts](src/game/ragdoll.ts)). Firing bots randomly receive one of the player's three cloned weapons at spawn/respawn and use its exact projectile and cadence rules; the server replicates the slot. Gameplay hitboxes ([shared/targets.ts](shared/targets.ts) `TARGET_HITBOXES`) match the rig on client and server. The old `TargetRig` model was removed. |

## Multiplayer

| Capability | Status | Evidence / limits |
|---|---|---|
| Node.js + Colyseus room server | Implemented | `server/index.ts`, `server/rooms/GameRoom.ts`; local `npm run server`. |
| Client connection, join/leave and pose replication | Implemented | Client/server modules; pose update is change-filtered at up to 20 Hz per README. |
| Pose validation and remote avatar interpolation | Implemented | Server validation modules and client remote-player module. |
| Server-validated hitscan, weapon damage, player HP/death/respawn | Partial | Server owns health and final death/respawn. Stage 5.2A adds online downed state, bleed-out, early respawn and revive; automated tests are present but not run here. Offline parity, remote downed animation and two-client browser verification remain outstanding. |
| Server-owned targets, boxes, explosives and online structural state | Implemented | Server room simulation modules. |
| Two-client local/tunnel smoke path | Implemented as prototype workflow | README documents `npm run online` and temporary sharing; this is not production deployment. |
| Authentication, matchmaking, production operations | Planned | No authentication; quick tunnel explicitly testing-only. |
| Automatic reconnect/session recovery | Planned | Roadmap notes reconnect not implemented. |
| Player movement/weapon animations and lag compensation | Planned | Remote avatars are blockout; roadmap explicitly leaves animations and lag compensation. |
| Teams, objectives, capture points, match lifecycle, scoreboard | Planned | Roadmap Step 6. |

## AI, content and modes

| Capability | Status | Evidence / limits |
|---|---|---|
| Server-owned training targets | Implemented | Four moving/shooting targets plus a stationary, non-firing `target-practice` dummy at (5, 8) near the main spawn for studying hit reactions ([shared/targets.ts](shared/targets.ts), [targetSim.ts](server/rooms/targetSim.ts)). These are target dummies, not tactical bots. |
| Perception/FOV, memory, hearing, cover, squad coordination, navigation AI | Planned | [AI system specification](documentation/systems/ai-system.md); no tactical AI verified. |
| Vehicles and vehicle physics/damage | Planned | [Vehicle roster](documentation/systems/vehicles.md) and roadmap. |
| Larger maps, terrain variety, modular buildings and streaming | Planned | Roadmap Steps 7–8. |
| Optional Potion Brawler third-person PvE mode | Concept only | [Mode specification](documentation/modes/potion-brawler.md); not part of core prototype. |
| Audio, full animation, polished character/weapon models | Planned | Roadmap Step 8. |
| Production deployment, monitoring and release pipeline | Planned | Roadmap Step 9. |

## Tests and verification

Test files are present beside several gameplay, networking, server and shared modules (for example collision, weapon, health, pose, protocol, structural integrity/blast, room, hitscan and box simulation tests).

Run from repository root:

```sh
npm test
npm run check
npm run build
```

Record date, command and pass/fail summary below after running. Do not infer success from the existence of tests or from a TypeScript check.

### Latest verification

- Medic downed/revive foundation: **Partial / not verified** on 2026-12-12. Added server-owned downed state, 15-second bleed-out, early respawn after 3 seconds, 3-second revive within 2.5 m, interruption on damage to either participant or range loss, 80 HP restoration, kill credit on final death, network messages/state replication, held-F revive and T early-respawn controls. Tests cover lifecycle transitions, online early respawn, successful two-client revive, damage interruption and range interruption. `npm test`, `npm run check`, `npm run build` and browser/two-client smoke tests were not run in this editing session. Offline parity and Medical Kit effects remain outstanding.


- Burning explosive barrels: **Verified (automated)** on 2026-12-12. A surviving gun hit or blast ignites an explosive barrel; it explodes after 8 s, further damage shortens the burn (1 s per 25 damage), and zero health still detonates instantly. Burn state lives in the shared `ExplosiveBarrels` rules and is replicated as `burning` on box state; a flickering flame shows on the lid. New cases in [barrels.test.ts](shared/barrels.test.ts) and [boxSim.test.ts](server/rooms/boxSim.test.ts); focused tests (38) and the two-client barrel test pass, `npm run check` and `npm run build` pass. Full suite and browser view not re-run for this change.

- Barrels and explosive barrels: **Verified (automated) / partial (browser)** on 2026-12-12. Barrels are entries in the existing physics box list with an upright Rapier cylinder collider, so push, grab/drop/throw and online box replication are unchanged box code ([barrels.ts](shared/barrels.ts), [physicsSandbox.ts](src/game/physicsSandbox.ts)). Explosive barrels (150 HP) survive one firearm hit, detonate on the second, and explode through the sticky bomb blast path (players, targets, boxes, bricks); nearby blasts chain them after a 0.15 s fuse. Online, the server owns damage and detonation and replicates `active` on the box. Two wooden barrels stand at (-6.5/-7.5, 14) and three explosive barrels at (7.5–8.5, 13.5–14.4), behind the main spawn. Tests: rolling cylinder and disabled-box queries ([physicsSandbox.test.ts](src/game/physicsSandbox.test.ts)), threshold/fuse rules ([barrels.test.ts](shared/barrels.test.ts)), centred model ([barrelModels.test.ts](src/adapters/rendering/three/barrelModels.test.ts)), grab/throw, credited detonation and chain reaction ([boxSim.test.ts](server/rooms/boxSim.test.ts)), and a two-client shot-to-chain replication test ([GameRoom.test.ts](server/rooms/GameRoom.test.ts)). `npm run check`: **Passed**. `npm test`: **Passed** — 38 files, 243 tests. `npm run build`: **Passed** (existing Rapier chunk warning). Browser: the offline sandbox loaded with 17 physics bodies, 60 FPS, ~1.0 ms/physics step and no console errors; the headless browser could not capture WebGL output, so barrel visuals and pointer-lock interaction were not verified. Rapier finding: disabled colliders remain in scene queries until the next step, so the sandbox now filters disabled box handles like bricks.

- Sticky bombs bounce off bodies: **Verified (automated) / browser not verified** on 2026-12-12. Sticky bombs use a dedicated `STICKY_BOMB_GROUP` so they collide with ragdolls; a ragdoll or target contact reflects the bomb using the Rapier contact normal plus a minimum outward/sideways speed, and the next world/brick/box contact sticks it. The server applies the same rule to living target hitboxes and other players' bodies; online death ragdolls are client-local, so server bombs pass through them. New tests in [physicsCombat.test.ts](src/game/physicsCombat.test.ts) (standing powered rig, lying ragdoll) and [boxSim.test.ts](server/rooms/boxSim.test.ts) (living target) fail on the previous code and pass now. `npm test`: **Passed** — 36 files, 233 tests. `npm run build`: **Passed** (existing Rapier chunk-size warning). Browser/two-client play with pointer lock not run.
- Sticky-bomb compile repair: **Verified (automated)** on 2026-12-12. Renamed the mutable client backing field so the read-only `heldStickyBomb` getter remains the public API, and added the missing server player guard. `npx vitest run src/game/physicsCombat.test.ts server/rooms/boxSim.test.ts` passed 38/38 tests; `npm run build` passed client/server type checks and Vite production build (existing large Rapier chunk warning). Full `npm test` passed 225/230 tests, with five remaining failures in `GameRoom.test.ts` around client state/message synchronization.
- Sticky bombs and remote detonator: **Implemented in source / partial verification** on 2026-12-12 — right-click switches Bomb / Detonator modes; left-click performs the selected action unless a physics object is held, in which case it throws that object. `E` picks up/drops boxes and sticky bombs; `G` throws hand grenades only. Any player can move a deployed bomb, but only its original thrower can remotely detonate it. Offline Rapier and online server-owned interactions are integrated; holder state is replicated and pickup is validated for reach, line of sight, alive state and exclusivity. Five-bomb ammo/refill and respawn cleanup remain owner-scoped; reload does not clear deployed bombs. Focused protocol, local physics and BoxSim tests pass; browser/two-client interaction and five unrelated GameRoom state-synchronization failures remain unverified.

- Documentation/source review: completed during documentation Phase A.
- Relative Markdown file-target audit: **17 Markdown files checked; 0 broken local file targets** (anchor fragments were not validated).
- `npm test`: **Passed** on 2026-12-11 — 35 test files and 201 tests passed after the brick fracture and ragdoll rebuild (see the dated entry below).
- `npm run check`: **Passed** on 2026-12-11 — client and server TypeScript checks passed.
- `npm run build`: **Passed** on 2026-12-11 — type checks and Vite production build passed; Vite reported a large chunk warning for the Rapier bundle.
- Browser smoke test: **Partial** on 2026-12-11 — Vite served [http://127.0.0.1:5173/](http://127.0.0.1:5173/), the Blockout page/HUD/physics status rendered after the HUD, browser-input and Three.js rendering extraction, and the browser reported approximately 60 FPS. Pointer lock was unavailable to the automated browser session, so movement/combat controls were not verified.
- Two-client multiplayer startup smoke: **Partial** on 2026-12-11 — `npm run online` started Vite and the Colyseus server; two browser tabs at `?online=1` both initialized and reported `ONLINE: 2 players`. One tab measured 60 FPS and the other 21 FPS under the running two-client/target-fire load. Pointer-lock movement and interactive combat were not fully verified.
- HUD extraction: **Partial** on 2026-12-11 — [src/presentation/hud.ts](src/presentation/hud.ts) now owns HUD formatting, aiming/death classes and toast presentation; [src/main.ts](src/main.ts) retains composition/orchestration and delegates to it. Focused tests are in [src/presentation/hud.test.ts](src/presentation/hud.test.ts).
- Browser input adapter: **Partial** on 2026-12-11 — [src/adapters/input/browserInput.ts](src/adapters/input/browserInput.ts) now owns browser event registration, key state and pointer-lock state; [src/main.ts](src/main.ts) retains gameplay action decisions. Focused tests are in [src/adapters/input/browserInput.test.ts](src/adapters/input/browserInput.test.ts).
- Three.js rendering adapter: **Partial** on 2026-12-11 — [src/adapters/rendering/three/world.ts](src/adapters/rendering/three/world.ts) now owns scene/camera/renderer creation and viewport resizing; [src/main.ts](src/main.ts) retains rendering consumers and gameplay orchestration. Focused tests are in [src/adapters/rendering/three/world.test.ts](src/adapters/rendering/three/world.test.ts).
- Server player lifecycle: **Partial** on 2026-12-11 — [server/application/playerLifecycle.ts](server/application/playerLifecycle.ts) now owns plain player damage/death and respawn state transitions; [server/rooms/GameRoom.ts](server/rooms/GameRoom.ts) retains Colyseus transport, broadcasts and respawn scheduling. Focused tests are in [server/application/playerLifecycle.test.ts](server/application/playerLifecycle.test.ts).
- Phase C adapter contracts: **Partial** on 2026-12-11 — [src/application/ports/network.ts](src/application/ports/network.ts) defines the browser network boundary and [src/application/ports/physics.ts](src/application/ports/physics.ts) defines physics contracts; the Colyseus network client and Rapier sandbox/player/grab/debris implementations explicitly use or implement these contracts. [server/application/combatRules.ts](server/application/combatRules.ts) now owns server fire-rate and explosive-cooldown requests, while `GameRoom` retains transport and broadcasting.
- Developer invincibility and held-object controls: **Implemented in source / verification pending** — local Vite development builds default to invincible; the checkbox reflects the state. Online health remains server-authoritative and ignores client invincibility. Carrying a box or sticky bomb hides the weapon, blocks firing/reload/switching, and uses left-click to throw; `G` is reserved for hand grenades.
- Menu and development diagnostics: **Partial** on 2026-12-11 — [src/presentation/menu.ts](src/presentation/menu.ts) provides an ESC pause menu, scene reload, session-only mouse sensitivity, build-gated development diagnostics, offline invincibility and offline weapon tuning. Browser smoke verified ESC opening, settings, dev tuning and reset reload; production dev controls remain build-gated. Multiplayer weapon and health authority remain server-owned.
- M4 core physics benchmark: **Executed** on 2026-12-11 — `npm run benchmark:m4 -- --debris=32 --ragdolls` reported 32 debris bodies, a peak of 8 ragdolls and the six-collider north-wall panel split. For 2 players: 50 rigid bodies, 108 colliders, mean 3.792 ms/tick, p99 61.984 ms/tick. For 8 players: 56 rigid bodies, 114 colliders, mean 0.897 ms/tick, p99 4.391 ms/tick. Counts exclude ragdolls after their 12-second benchmark cleanup. *Superseded: server debris/ragdoll physics and the `--debris` options were removed in the brick rebuild below.*
- M4 browser multiplayer smoke: **Partial** on 2026-12-11 — two tabs at `?online=1` loaded physics and connected to one room as 2 players at 60 FPS. The dynamic ragdoll module loaded; interactive death/ragdoll/late-join screenshots were not fully verified with pointer lock.
- Structural weapon damage: **Partial verification** on 2026-12-11 — offline and server shot paths now damage the nearest supported structure component for both firearm rules and explosions apply structural/blast damage. Full browser weapon-to-breach screenshots remain follow-up smoke work. *Superseded by brick-level damage below.*
- Full target-rig replacement: **Implemented presentation / partial verification** on 2026-12-11 — [src/game/targetRig.ts](src/game/targetRig.ts) builds complete four-target presentations with a body, head, pelvis, arms, hands, legs and feet. [shared/targets.ts](shared/targets.ts) assigns each target a carbine, sidekick or launcher slot. Focused tests are in [src/game/targetRig.test.ts](src/game/targetRig.test.ts). *Superseded by powered ragdoll targets below.*
- Ragdoll stabilization: **Partial verification** on 2026-12-11 — standing targets now receive visible hit lean/recoil from projectile direction before death; spawning uses zero initial vertical lift; ragdoll limbs use spherical joints instead of fixed joints. Projectile/ragdoll/target focused tests pass, and an offline browser reload reached 60 FPS with physics initialized.
- Rapier joint-guide implementation: **Superseded** on 2026-12-11 — the earlier rig's spherical motors never ran (see the brick/ragdoll rebuild entry below).
- Brick fracture and ragdoll rebuild: **Verified (automated) / partial (browser)** on 2026-12-11.
  - `npm test`: **Passed** — 35 files, 201 tests (adds fracture, fracture-debris, ragdoll-physics tests; removes wall-panel, component-integrity, structural-blast, server-debris and server-ragdoll tests).
  - `npm run check`: **Passed**. `npm run build`: **Passed** (existing Rapier chunk-size warning; fracture/ragdoll modules stay in lazily loaded chunks).
  - Rapier 0.21 finding: spherical joints are returned as base `ImpulseJoint` at runtime, so the previous rig's spherical damping never executed; limits/motors now use the raw joint set and are verified against the runtime by tests.
  - `npm run benchmark:fracture` (Apple M1, Node 20, isolated): 1,128 brick colliders + 256 pieces + 8 ragdolls (388 bodies, 1,644 colliders) — mean 1.53 ms, p95 2.51 ms, p99 2.88 ms, max 3.23 ms per 60 Hz step. Headless worst single step after a building-roof collapse: 5.07 ms.
  - `npm run benchmark:m4 -- --breach --ragdolls`: 223 bricks broken (905 intact), 8 ragdolls in bookkeeping. 2 players: 18 bodies, 1,171 colliders, mean 0.346 ms/tick, p99 0.667 ms. 8 players: 24 bodies, 1,177 colliders, mean 0.390 ms/tick, p99 1.266 ms. One-off 223-brick breach: 0.67–2.13 ms.
  - Offline browser smoke (Vite :5173, emulated pointer lock): no console errors, 60 FPS, carbine hits reported `STRUCTURE DAMAGED`, grenade volley breached the hut at 0.3–1.4 ms/step. A headless replay of the same volley breached the west/north walls (55 pieces) while the roof stayed supported.
  - Two-client online smoke (`npx tsx server/index.ts` + two `?online=1` tabs): both online, a grenade kill exercised server ragdoll triggers, no console errors, steady 60 FPS at 0.3–0.9 ms/step. One hidden, throttled tab logged a single 52.8 ms physics step during the kill/fracture burst that did not reproduce headlessly. A late-joining Node client received all 118 changed bricks (55 destroyed).
  - Not verified: real pointer-lock play by a human, visual quality of chips/ragdolls at full resolution.
- Player weapon models and behavior on targets, plus mouse-wheel switching: **Verified (automated) / partial (browser)** on 2026-12-11.
  - `BrowserInputAdapter` handles wheel direction only while pointer locked, `WeaponSystem.cycleWeapon` wraps across all three weapons, and the browser smoke changed Carbine → Sidekick → Carbine at 60 FPS.
  - Each firing target receives a random player weapon slot at initial spawn and on respawn. The online server owns and replicates the slot; visuals and firing rules switch together without rebuilding the ragdoll body. The stationary practice target retains a non-firing launcher.
  - Focused tests verify all three random slots, respawn rerolls, held-weapon replacement, per-slot projectile stats/fire interval, launcher explosion callbacks and GameRoom blast integration.
  - `npm test`: **Passed** — 35 files, 217 tests. `npm run check` and `npm run build`: **Passed**. Offline browser smoke loaded the randomized rigs with no console errors at 60 FPS and 1.06 ms average physics-step time.
- Bot difficulty setting: **Implemented / automated verification** on 2026-12-11.
  - Settings provides a 0–100% bot-damage slider, default 10%.
  - Offline scaling distinguishes target launcher explosions from player explosives. Online clients send a validated whole-percent preference and the server applies it per victim, so authority and player weapons remain unchanged.
  - At 0%, explosions and structural/box effects still occur but target weapons deal no player health damage. Tests cover the shared scaler, menu input, protocol bounds and a 0% GameRoom integration.
  - `npm test`: **Passed** — 35 files, 214 tests. `npm run check` and `npm run build`: **Passed**.
  - Browser smoke: Settings opened, the slider showed 10% on initial load, and changing it updated the live output to 0% without console errors.
- Powered ragdoll targets and practice dummy: **Verified (automated) / partial (browser)** on 2026-12-11.
  - `npm test`: **Passed** — 34 files, 210 tests (adds powered-rig stand/sway/recover, root-follow/kill/revive and budget-exclusion tests, practice-target/loadout tests, wheel cycling, launcher projectile/explosion tests and target-launcher GameRoom integration; removes the old `TargetRig` tests). `npm run check` and `npm run build`: **Passed**.
  - Offline browser smoke (emulated pointer lock): no console errors, 60 FPS, ~1–2 ms physics steps with five powered rigs; the practice dummy stood as a ragdoll, two carbine hits killed it, the same body collapsed limp, and it stood again after the 5-second respawn.
  - Online hit reactions use the recent shot ray (own shots or replicated tracers) passing the target; kill impulses come from the server ragdoll trigger. Online target reactions were not browser-verified in this pass.
  - Offline target motion now uses the shared `TARGET_DEFS` parameters (the centre target's offline sweep changed from 0.65 m to the server's 1.15 m).

## Update policy

Use this file as the sole detailed feature status inventory. Feature specs contain requirements and design rationale; roadmap contains sequencing and exit gates. When changing a status, include a source/test/manual-test evidence note and distinguish code present from validated behaviour.
