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
| Playable class selection/loadout system | Planned | Class roles are design documentation, not verified gameplay. |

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
| Server-validated hitscan, weapon damage, player HP/death/respawn | Implemented | Server modules and tests; no lag compensation. |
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

Verification levels are defined in [DEVELOPMENT_GUIDELINES.md](documentation/DEVELOPMENT_GUIDELINES.md#4-test): **routine** (focused tests, `npm run check`, `npm run build`) for every change, **branch** (adds the full `npm test`) once per finished feature branch, and **milestone** (adds browser/two-client smoke tests and performance measurements) at roadmap exit gates or on request.

Record each verification below in one or two lines: date, level, commands, result and limits. Do not infer success from the existence of tests or from a TypeScript check. Entries from 2026-12-11 and earlier are in the [verification archive](documentation/archive/implementation-verification-2026-12-11.md).

### Latest verification

- Last recorded full `npm test`: 2026-12-12 — 38 files, 243 tests passed (barrels entry below). No check has been recorded at full milestone level; the last browser and two-client smoke tests (2026-12-11, archived) were partial.

- Burning explosive barrels: **Verified (automated)** on 2026-12-12. A surviving gun hit or blast ignites an explosive barrel; it explodes after 8 s, further damage shortens the burn (1 s per 25 damage), and zero health still detonates instantly. Burn state lives in the shared `ExplosiveBarrels` rules and is replicated as `burning` on box state; a flickering flame shows on the lid. New cases in [barrels.test.ts](shared/barrels.test.ts) and [boxSim.test.ts](server/rooms/boxSim.test.ts); focused tests (38) and the two-client barrel test pass, `npm run check` and `npm run build` pass. Full suite and browser view not re-run for this change.

- Barrels and explosive barrels: **Verified (automated) / partial (browser)** on 2026-12-12. Barrels are entries in the existing physics box list with an upright Rapier cylinder collider, so push, grab/drop/throw and online box replication are unchanged box code ([barrels.ts](shared/barrels.ts), [physicsSandbox.ts](src/game/physicsSandbox.ts)). Explosive barrels (150 HP) survive one firearm hit, detonate on the second, and explode through the sticky bomb blast path (players, targets, boxes, bricks); nearby blasts chain them after a 0.15 s fuse. Online, the server owns damage and detonation and replicates `active` on the box. Two wooden barrels stand at (-6.5/-7.5, 14) and three explosive barrels at (7.5–8.5, 13.5–14.4), behind the main spawn. Tests: rolling cylinder and disabled-box queries ([physicsSandbox.test.ts](src/game/physicsSandbox.test.ts)), threshold/fuse rules ([barrels.test.ts](shared/barrels.test.ts)), centred model ([barrelModels.test.ts](src/adapters/rendering/three/barrelModels.test.ts)), grab/throw, credited detonation and chain reaction ([boxSim.test.ts](server/rooms/boxSim.test.ts)), and a two-client shot-to-chain replication test ([GameRoom.test.ts](server/rooms/GameRoom.test.ts)). `npm run check`: **Passed**. `npm test`: **Passed** — 38 files, 243 tests. `npm run build`: **Passed** (existing Rapier chunk warning). Browser: the offline sandbox loaded with 17 physics bodies, 60 FPS, ~1.0 ms/physics step and no console errors; the headless browser could not capture WebGL output, so barrel visuals and pointer-lock interaction were not verified. Rapier finding: disabled colliders remain in scene queries until the next step, so the sandbox now filters disabled box handles like bricks.

- Sticky bombs bounce off bodies: **Verified (automated) / browser not verified** on 2026-12-12. Sticky bombs use a dedicated `STICKY_BOMB_GROUP` so they collide with ragdolls; a ragdoll or target contact reflects the bomb using the Rapier contact normal plus a minimum outward/sideways speed, and the next world/brick/box contact sticks it. The server applies the same rule to living target hitboxes and other players' bodies; online death ragdolls are client-local, so server bombs pass through them. New tests in [physicsCombat.test.ts](src/game/physicsCombat.test.ts) (standing powered rig, lying ragdoll) and [boxSim.test.ts](server/rooms/boxSim.test.ts) (living target) fail on the previous code and pass now. `npm test`: **Passed** — 36 files, 233 tests. `npm run build`: **Passed** (existing Rapier chunk-size warning). Browser/two-client play with pointer lock not run.
- Sticky-bomb compile repair: **Verified (automated)** on 2026-12-12. Renamed the mutable client backing field so the read-only `heldStickyBomb` getter remains the public API, and added the missing server player guard. `npx vitest run src/game/physicsCombat.test.ts server/rooms/boxSim.test.ts` passed 38/38 tests; `npm run build` passed client/server type checks and Vite production build (existing large Rapier chunk warning). Full `npm test` passed 225/230 tests, with five remaining failures in `GameRoom.test.ts` around client state/message synchronization.
- Sticky bombs and remote detonator: **Implemented in source / partial verification** on 2026-12-12 — right-click switches Bomb / Detonator modes; left-click performs the selected action unless a physics object is held, in which case it throws that object. `E` picks up/drops boxes and sticky bombs; `G` throws hand grenades only. Any player can move a deployed bomb, but only its original thrower can remotely detonate it. Offline Rapier and online server-owned interactions are integrated; holder state is replicated and pickup is validated for reach, line of sight, alive state and exclusivity. Five-bomb ammo/refill and respawn cleanup remain owner-scoped; reload does not clear deployed bombs. Focused protocol, local physics and BoxSim tests pass; browser/two-client interaction and five unrelated GameRoom state-synchronization failures remain unverified.

## Update policy

Use this file as the sole detailed feature status inventory. Feature specs contain requirements and design rationale; roadmap contains sequencing and exit gates. When changing a status, include a source/test/manual-test evidence note and distinguish code present from validated behaviour.
