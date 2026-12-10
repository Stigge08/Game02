# Project Roadmap

## Document navigation

- [Project overview](PROJECT_OVERVIEW.md)
- [Game design](GAME_DESIGN.md)
- [Development guidelines](DEVELOPMENT_GUIDELINES.md)
- [Technical architecture](TECHNICAL_ARCHITECTURE.md)

For scope prioritization and the Definition of Done, see the [development guidelines](DEVELOPMENT_GUIDELINES.md).

# 3. Development Roadmap

Development must follow the roadmap below. Each phase should produce a working and testable result before the next phase becomes a major focus.

The roadmap is a guide, not a reason to force features into the project before the underlying architecture is ready.

### Status legend

- `[ ]` Not started or not verified.
- `[~]` Partially implemented; one or more acceptance criteria are still missing.
- `[x]` Implemented and verified against the current code.

Status markers describe the current prototype unless a roadmap item explicitly says otherwise. They should be updated when implementation or validation changes.

### Recommended adjusted sequence

Use this priority order when choosing the next major milestone:

1. Continue validating the Step 1 and Step 2 foundations, including a recorded browser performance baseline, reliable collision and testable player/weapon systems.
2. Extend the existing thin multiplayer slice: server connection, player join/leave state, remote player movement and authoritative basic hits are implemented.
3. Validate and extend the existing fixed-timestep Rapier physics and server-owned box synchronization, including latency and collision-heavy multiplayer scenarios.
4. Implement structural destruction after physics and multiplayer authority are proven.
5. Expand combat, maps and presentation.
6. Optimize, stabilize and prepare deployment.

This keeps networking considerations in the architecture before local gameplay systems become difficult to retrofit.

### Acceptance gates for high-risk systems

- **Performance monitoring:** mark complete only when FPS and frame time are visible or exported, a representative empty/busy scene is recorded, and repeated runs do not show unexplained growth.
- **Collision:** mark complete only when wall, ground and representative object-height collisions behave consistently while walking, jumping, crouching and sprinting.
- **Weapons and hit validation:** mark complete only when ammo, reload timing, raycast/projectile hits and target damage are testable without visual effects and are repeatable in automated or browser tests.
- **Physics:** mark complete only when fixed-timestep behavior, limits for active bodies, collision-heavy performance and multiplayer ownership are defined and measured.
- **Multiplayer:** mark complete only when a second client can join and leave cleanly, remote movement is presented smoothly, important hits or damage are server-authoritative, and packet loss/latency is tested.
- **Structural destruction:** mark complete only when repeatable damage propagates through connected components, debris remains within defined limits and late-joining or reconnecting clients can reconstruct the result.

## STEP 1 — Technical Sandbox

**Goal:** Create a small, simple 3D environment where new technical features can be developed and tested independently.

The sandbox is the foundation of the entire project. It should remain available throughout development as a testing environment.

### Initial features

- [x] Create the project structure.
- [x] Set up TypeScript and Vite. The prototype is migrated to TypeScript and checked with `tsc`.
- [x] Integrate Three.js.
- [x] Create a basic 3D scene.
- [x] Add a first-person camera.
- [x] Implement mouse look.
- [x] Implement WASD movement.
- [x] Add jumping.
- [x] Add gravity.
- [x] Add collision detection. 3D box collisions cover walls, overhead clearance, landing on box tops and ground contact.
- [x] Create a basic ground and surrounding environment.
- [x] Add a simple player controller.
- [x] Implement basic cel-shaded materials.
- [x] Add an FPS and frame-time monitor.

- [~] Establish a basic performance benchmark. A repeatable 10-second run reports average FPS, average frame time and 1% low FPS; record a baseline in the target browser and device.

### Completion criteria

The player can move around a basic 3D environment, look in all directions, jump and interact with the ground through collision and gravity.

The sandbox must run reliably in the target browser and provide a baseline for future performance comparisons. Press `B` while playing to run the benchmark from the current view.

---

## STEP 2 — Core FPS Systems

**Goal:** Establish the basic mechanics of a first-person shooter.

### Player mechanics

- [x] Refine player movement.
- [x] Add sprinting.
- [x] Add crouching.

- [~] Improve jumping and falling. Ground and box-top landings and overhead collision are implemented. Jumping and ground landing were checked in-browser with simulated pointer lock; box-top and overhead checks remain.
- [~] Implement consistent collision behaviour. Walking, sprinting and crouching under the gate were checked in-browser with simulated pointer lock; broader movement and collision checks remain.

- [x] Add player health. The HUD reflects current health.
- [x] Add damage and death. Target projectiles can damage and kill the player; health transitions have unit tests.
- [x] Add respawning. The player returns to spawn with full health after a countdown; the health lifecycle is unit-tested.

### Weapons

- [~] Create a modular weapon system. Weapon state and timing are in a tested module; firing, hit handling and presentation remain in `main.ts`.

- [x] Add a basic firearm.
- [x] Implement shooting.

- [~] Implement hit detection. Local physics projectile collision and server hitscan against players, targets and cover have automated tests; broader end-to-end browser validation remains.

- [x] Add ammunition and reloading. Weapon state and reload timing are tested, and the HUD refresh was verified in-browser.
- [x] Add weapon recoil.

- [~] Add basic weapon animations. Recoil and aim FOV changes exist; a full animation system is deferred until after the multiplayer slice.

- [x] Add projectile support where appropriate. Targets fire visible moving projectiles with randomized aim and collision checks.

### User interface

- [x] Add a crosshair.
- [x] Add health display.
- [x] Add ammunition display. The HUD updates when reloading completes.
- [x] Add basic game information.

- [~] Add a pause menu. Pointer-lock pause feedback exists; a full menu and settings UI are deferred until after the multiplayer slice.

### Completion criteria

A player can move around, use a weapon, hit targets, take damage, die and respawn.

The weapon and player systems must be modular enough to support multiplayer later.

The core damage and respawn loop works and player health is modular. Movement and respawn positioning remain in `main.ts`; broader browser movement and combat validation remain. Full weapon animations and the pause menu are deferred.

---

## STEP 3 — Physics Sandbox

**Goal:** Introduce a proper physics simulation and establish how the game world reacts to physical interactions.

### Execution order

The thin multiplayer slice, server-owned boxes and synchronized explosives are implemented. Rapier is always enabled; the former `?physics=0` mode has been removed. Broader multiplayer physics validation remains.

1. **3.1 Physics foundation:** ✅ Done locally. Rapier uses a fixed timestep, static arena colliders and dynamic boxes; gravity, collisions and stacking have automated tests. The default physics mode uses a Rapier character controller.
2. **3.2 Player interaction:** ✅ Done. Connect player movement to dynamic objects so they can be pushed while preserving movement, jumping and crouching.
3. **3.3 Pickup and throwing:** ✅ Local interactions and server-owned box synchronization are implemented. Multiplayer grab, release and throw are server-handled and covered by simulation and two-client room tests; broader gameplay validation remains.
4. **3.4 Projectiles and explosives:** ✅ Local and server-authoritative online explosives are implemented. Physics mode (default) has physical player and target projectiles, a grenade launcher with impact rounds, and timed hand grenades, including box impulses, cover and blast damage. Server-owned target projectiles also collide with boxes; broader multiplayer gameplay validation remains.
5. **3.5 Performance and multiplayer validation:** ✅ Local stress-box and step-timing measurements are available. Server box interactions have automated tests, and multiplayer combat has been checked under simulated latency; collision-heavy scenes and server performance still need validation.

Measure performance and consider server authority throughout, and keep each implementation independently playable and testable. Do not begin large-scale destruction until the physics and multiplayer foundations are stable.

### Physics features

- [x] Integrate Rapier.js. Loaded for all play modes.
- [x] Establish a fixed physics timestep. The sandbox uses 60 Hz with bounded catch-up.
- [x] Implement rigid bodies. Three dynamic test boxes fall and stack, another sits in front of a target, and three small lightweight boxes sit on a building roof.
- [x] Add mass, friction and restitution. Each box has its own mass, friction and restitution (heavy stack is grippy and dead; light roof and gate boxes are slippery and bouncy), covered by tests.
- [x] Add static and dynamic colliders. The sandbox mirrors arena box colliders and includes a ground collider.
- [x] Add pushable objects. The player can push dynamic boxes locally; online, server-simulated boxes follow validated player poses and are synchronized to clients.
- [x] Add objects that can be picked up and thrown. Local interactions and server-owned box grab, hold, drop and throw are implemented.
- [x] Add physical projectiles. Player guns and targets use physical projectiles locally; online gun hits use server hitscan and target shots use server-owned projectiles.
- [x] Add explosive objects. Launcher rounds and grenades create blasts with cover, damage and impulses locally and through server-authoritative simulation online.
- [x] Implement collision reactions. Projectiles impact targets and boxes, explosions push exposed boxes, and boxes moving faster than 3 m/s damage targets they hit (mass × speed × 4, capped at 100, 0.5 s cooldown per box). A black 8 kg box on the left roof kills a target (100 HP) when dropped or thrown onto it.
- [x] Test stacking and object stability. A three-box stack, roof boxes, static wall collision and a 100-box dropped pile settling on the ground are unit-tested.

### Multiplayer considerations

- Before physics becomes a major dependency, establish a thin multiplayer vertical slice covering connection, join/leave state, remote player presentation and authoritative basic hit handling.

- [x] Define which physics calculations run on the server. The server owns the box and explosive simulation (`server/rooms/boxSim.ts`): Rapier at 60 Hz, a kinematic body per player from validated poses, shot impulses, grab/throw, box-to-target damage and blast effects.
- [x] Define which calculations can run locally. Player movement and offline play run locally; online, local boxes are kinematic obstacles that follow the server.
- [x] Establish a strategy for synchronizing physical objects. Box and explosive poses are patched from the server and clients smooth toward them; grabs, throws and explosive launches are request messages the server validates. Prediction of pushes remains to do.
- [x] Avoid relying on identical physics results across different clients. Only the server's results count; clients never send box state or damage.

- [~] Ensure important gameplay interactions can be validated by the server. Shots, box grabs and explosive launches are checked on the server; movement validation is limited.

### Performance testing

- [x] Test increasing numbers of rigid bodies. `K` spawns 25 stress boxes at a time, up to 500; `L` clears them.
- [x] Measure physics update time. The `PHYSICS` HUD line shows average and max ms per step.
- [x] Test collision-heavy situations. Stress batches drop into a pile; grenades and bullets hit them.
- [x] Identify expensive physics operations. Step cost grows faster than linearly with pile size, and grenade blasts loop over every box.
- [x] Establish practical limits for active physical objects. Headless Node measurements (settling pile, 60 Hz): 25 boxes 0.05 ms/step, 100 boxes 0.12, 250 boxes 0.35, 500 boxes 1.24 (max about 2 ms). The 500-box cap uses under 10% of a 16.7 ms frame; browser numbers may differ.

- [~] Record a representative browser baseline. Preliminary offline 10-second fixed-view runs in VS Code's embedded Electron 43 / Chromium 150 browser, Apple M1 Metal renderer, 819 × 614 CSS pixels at 1.25 device-pixel ratio: 12 boxes, 29 and 53 average FPS (1% lows 20 and 29); 112 boxes, 30 average FPS (1% low 20). The physics HUD snapshots at completion were 0.12, 0.09 and 0.21 ms/step respectively, not full-run averages. Embedded results varied and do not meet the 60 FPS target consistently.
- User-reported Mac browser runs, same offline fixed view: both default-box runs and a run after adding 100 stress boxes reported 60 average FPS, 16.7 ms and 56 FPS 1% low. Browser/version and viewport were not recorded; capture them for repeatable comparisons.
- [~] Multiplayer validation (synchronized interactions, latency). Room tests cover box ownership, throws, shot impulses and explosive synchronization. Grenades, launcher rounds, AI shots against boxes and their synchronization have been checked in multiplayer, including simulated latency; collision-heavy browser sessions and server performance still need validation.
- Browser movement smoke test: with simulated mouse capture, the standing player stopped at the training gate, crouched beneath it and cleared it after releasing crouch. A jump peaked at 1.22 m and landed near ground level; beneath the gate, jumping after releasing crouch stopped at 0.285 m and landed. These checks used observed server poses; broader normal-browser and object-height validation remains.

### Completion criteria

Objects behave consistently and can be pushed, moved, thrown and affected by collisions.

Physics performance must be understood before introducing large-scale destruction.

---

## STEP 4 — Structural Destruction

**Goal:** Create a destruction system where buildings and other structures can be damaged and physically collapse.

RE-Do step 4: Consider to rethink this implemenation we have for this and use the physics section we already have in place. Create a whole standalone physics engine with Structural Destruction and physical object and ragdoll that might even replace step 3. see: [STEP_4_BROWSER_PHYSICS_ENGINE.md](STEP_4_BROWSER_PHYSICS_ENGINE.md).

See [destruction design](GAME_DESIGN.md#destruction-design).

### Execution order

The initial milestones started with one separate, small test structure. The two existing buildings have since been converted to hollow destructible structures at the user's request; standalone cover remains unchanged. Develop offline and server-authoritative online behavior alongside each playable milestone. Structures must change real cover and collision, not just their appearance. Keep each milestone independently testable and review it before proceeding.

1. **4.1 Preparation and baseline:** ✅ Initial preparation done. Client and server simulation baselines, test scenarios and provisional budgets are recorded below. Full network, collision-heavy and server load measurements remain necessary before heavy destruction.
2. **4.2 Test structure and component data:** ✅ A test structure with shared component, material, integrity and connection data is rendered and solid offline and online. Its data is independent of Three.js and Rapier; tests cover spawns, movement, shots and blasts.
3. **4.3 Integrity and connections:** ✅ A shared, tested integrity model applies direct damage followed by 20% of the full hit to each directly connected attached component, without recursive propagation. Integrity clamps at zero; detached components receive no further damage. Intact components are supported only through intact paths to intact anchors; cycles and disconnected graphs are handled.
4. **4.4 Weapon damage and state synchronization:** ✅ Originally implemented with firearm damage, later changed at the user's request: only explosives damage structural components, while intact components still block firearms. Components darken with damage. Current and late-joining clients receive integrity and support state. Automated tests cover explosive damage, cover, impact ordering and late joining. Broader normal-browser and multiplayer play testing remains.
5. **4.5 Detachment and breaches:** ✅ Destroyed or unsupported components detach; their original static cover is removed. Physical debris may continue to block movement, shots, grabs and explosions until it moves or expires. The server synchronizes support state for current and late-joining clients. On disconnect the last complete server structure state carries over to offline play.
6. **4.6 Supports and partial collapse:** ✅ Components without an intact path to an anchor detach, including roofs or connected chains, while components with remaining support stay attached. Tests cover alternative anchors, cascades and synchronized collapse for current and late-joining clients.
7. **4.7 Explosion damage:** ✅ Grenades and launcher rounds damage multiple exposed components with surface-distance falloff. Direct and one-hop propagated damage are applied together before support is recalculated, using pre-blast cover. Offline and server-authoritative online paths apply the blast once; tests cover falloff, cover, ordering and multiplayer damage.
8. **4.8 Physical debris and cleanup:** ✅ Detached components become Rapier bodies, limited to 32 at once and removed after 30 seconds of simulation; overflow is cosmetic only. The server owns online debris and synchronizes its pose and lifetime for current and late clients. Tests cover falling, collision, player and box interactions, shots, cover, cleanup and late joining. The former legacy mode was removed.
9. **4.9 End-to-end and performance validation:** 🟡 In progress. Automated tests cover simulated-latency structure/debris updates and late joining, route reopening, and five full-capacity debris creation/cleanup cycles. An eight-player embedded-browser run exercised support failure and collapse; the measurements and their limitations are below. Verify weapon and blast gameplay, changed routes, latency and late joining in normal browsers, including busy scenes and cleanup, before marking Step 4 complete.

For online milestones, persistent structural and gameplay-relevant debris state must be sufficient to reconstruct an already damaged world for late joiners; transient effects may use compact events. Decide exact integrity values, budgets and cleanup behavior during their respective milestones based on tests and measurements rather than treating unmeasured numbers as requirements.

### 4.10 Smaller, damage-dependent wall destruction

These are planned steps, not implemented behavior. Prototype one wall before converting the remaining walls, with local and server-authoritative behavior tested together. Keep firearms from damaging structures and leave standalone cover unchanged. Complete the outstanding Step 4.9 baseline and browser validation needed for a meaningful comparison.

- [ ] **4.10.1 Baseline and scenarios:** Record comparable client and server measurements for the current wall and define tests for close, distant, shielded and repeated explosions, support loss, late joining and cleanup.
- [ ] **4.10.2 Panel prototype:** Divide one wall into a fixed grid of connected gameplay panels with stable IDs. Start around 1 m wide by 1.2 m tall, adjusting edge panels for the wall and openings; final dimensions are subject to testing. Verify intact geometry, collision and support without changing neighboring structures.
- [ ] **4.10.3 Damage and support:** Give panels accumulated integrity and apply exposed blast damage with distance falloff. Verify that close or repeated blasts can create different breaches from distant or shielded blasts. Review the existing 20% per-neighbor propagation for amplification across the grid, and test remaining support and roof collapse.
- [ ] **4.10.4 Breaches and gameplay debris:** Remove intact collision for failed or unsupported panels and use bounded physical debris. Test movement, shots and blast cover before and after detachment and cleanup, including cosmetic-only overflow at the existing 32-body cap and 30-second lifetime.
- [ ] **4.10.5 Multiplayer and late joining:** Synchronize authoritative panel integrity, support and gameplay debris; verify current and late-joining clients agree under simulated latency, including disconnect and cleanup.
- [ ] **4.10.6 Cosmetic fragments:** Add short-lived, non-blocking fragments whose amount can vary with damage. Set and test cosmetic budgets; clients need not reproduce identical cosmetic fragments or replay them for late joiners.
- [ ] **4.10.7 Validate and tune:** Exercise the prototype in normal browsers and busy scenes, including repeated explosions and cleanup. Compare client frame and physics timings, server load, memory, collider counts and network traffic with the baseline; adjust panel sizes, integrity, propagation and cosmetic budgets from results.
- [ ] **4.10.8 Expand:** After reviewing the prototype and measurements, apply the approach to the remaining building walls and test structure. Recheck entrances, supports, collapse, multiplayer synchronization and performance; update documentation and record remaining limitations.

### Preparation and measurements

- The test structure is at approximately `(8.5, 0, 2.5)`, right of the training gate; its south side is open. It has four anchored supports, three walls and a roof. Component integrity and debris material physics values are provisional.
- The two formerly solid buildings now have front entrances, four supports, five wall sections and a roof each. Standalone cover is still indestructible. Explosives damage all three structures; firearms no longer do. Automated tests cover both buildings offline and online, late joining, spawn clearance and independent support failure; normal-browser play testing remains.
- Client baseline before the structure: user-reported Mac runs at the same offline view were 60 average FPS / 16.7 ms / 56 FPS 1% low, with both default boxes and 100 additional stress boxes. Browser/version and viewport were not recorded. Embedded-browser runs are recorded in Step 3.
- Server baseline: `npx tsx server/benchmarks/roomTick.ts` runs 180 warmup and 600 measured 30 Hz room ticks with 12 boxes and two or eight stationary players. On Apple M1, macOS arm64, Node 20.19.0, two pre-structure runs measured means of 0.106–0.113 ms (2 players) and 0.080–0.081 ms (8 players); p95 was 0.279–0.280 ms and 0.139–0.143 ms respectively. AI fire, networking, state encoding and real-time scheduling were excluded.
- After adding the intact structure, two runs under the same server benchmark measured means of 0.115–0.121 ms (2 players) and 0.084–0.103 ms (8 players); p95 was 0.251–0.314 ms and 0.167–0.236 ms respectively. These short measurements vary and do not establish full multiplayer capacity. Two embedded-browser default-view runs after the change measured 54 and 60 average FPS (1% lows 57 and 56) at 819 × 614 CSS pixels, 1.25 device-pixel ratio; repeat in the user's normal browser for a comparable result.
- After adding integrity synchronization, one run of the same benchmark measured 0.110 ms mean / 0.234 ms p95 with two players and 0.085 ms mean / 0.161 ms p95 with eight players. It does not exercise structural shots or network encoding; the result is not a destruction load test.
- After adding detachment, one run of the same benchmark measured 0.106 ms mean / 0.274 ms p95 with two players and 0.080 ms mean / 0.117 ms p95 with eight players. It excludes structural shots, network encoding and debris, so it is not a destruction load test.
- With eight detached components, `npx tsx server/benchmarks/roomTick.ts --debris` measured 0.112 ms mean / 0.245 ms p95 (two players) and 0.111 ms mean / 0.268 ms p95 (eight players) on the same Apple M1/Node 20 environment. This excludes networking, state encoding, AI fire and real-time scheduling; it does not test the 32-body cap.
- Step 4.9 isolated server run on Apple M1/macOS arm64, Node 20.19.0: with eight stationary players and no debris, 0.086 ms mean / 0.138 ms p95; with 32 bodies, 0.145 ms mean / 0.217 ms p95, below the provisional 8 ms p95 target. The latter used the eight test-structure components plus 24 synthetic bodies, and reported 56 rigid bodies and 93 colliders. Warmup was 180 ticks and sampling 600 ticks at a simulated 30 Hz; AI fire, networking, state encoding and real-time scheduling were excluded. Process heap and RSS samples fluctuate with garbage collection and are not a leak test.
- After converting the buildings, the same isolated eight-player benchmark measured 0.104 ms mean / 0.238 ms p95 without debris, and 0.156 ms mean / 0.269 ms p95 with 32 debris bodies (56 bodies and 109 colliders). The debris run still uses eight test-structure components and 24 synthetic bodies, not collapsing buildings. These short runs vary and exclude AI fire, networking, state encoding and real-time scheduling; client rendering, real collapses and memory stability remain to be measured.
- An eight-player embedded VS Code Electron/Chrome 150 run at 1223 × 555 CSS pixels and 1.25 DPR used simulated 120 ms delay, up to 30 ms jitter and 5% droppable pose loss. Seven scripted clients destroyed the four supports; all eight components detached and eight debris bodies were synchronized. A four-second pre-collapse sample averaged 16.67 ms/frame (17.6 ms p99); a six-second sample during and after collapse averaged 16.67 ms/frame (17.7 ms p99). The browser physics readout was 0.10 ms/step (0.20 ms max) at the end. JavaScript heap samples were 21.67 MB before, 24.64 MB at the interval boundary and 21.74 MB after; these short, unforced-GC samples do not establish memory stability.
- In the same embedded run, one observer's WebSocket payloads totaled 4,686 bytes over four seconds before collapse and 21,908 bytes over six seconds during and after it (both directions, all message types, excluding transport overhead). The samples include other live game activity and do not isolate destruction traffic or establish a network budget. The browser reported no JavaScript errors during the run. Embedded browser results and simulated pointer lock are not a substitute for normal-browser gameplay validation.
- `src/game/physicsDebris.test.ts` exercises five cycles of 32 bodies with body/collider counts returning to baseline; it advances expiry directly rather than running five real-time collapses. `server/networkClient.test.ts` checks delayed snapshots and late joining, and prevents delayed structural state from arriving after disconnect.
- Initial planning budgets, to validate and revise with measurements: aim for 60 FPS and under 16.7 ms per frame; target no more than 8 ms p95 for the isolated eight-player server simulation tick. The 32-body gameplay debris cap is implemented but is not a proven production capacity.
- Remaining scenarios include normal-browser weapon/blast and movement checks, busy physics scenes, real-time repeated collapses and cleanup, and longer client/server memory and network measurements under latency. Step 3's collision-heavy multiplayer and full server-load measurements remain open.

### Destruction foundations

- [~] Define destructible object types. The test structure and two buildings define support, wall and roof components; broader types remain.

- [x] Create a structural integrity system. The shared model tracks component integrity and support.

- [~] Divide structures into logical components. The test structure and both sandbox buildings are divided into components.

- [x] Define connections between structural components. Test connections, one-hop damage and anchor-path support are defined and tested.
- [x] Implement damage propagation. Firearm and blast damage reach directly connected components only.
- [x] Implement component detachment. Destroyed and unsupported components lose their static cover and can become physical debris.

- [~] Implement collapse conditions. Support loss causes detachment and falling debris for the test structure and sandbox buildings; broader structures remain.

- [x] Add physical debris.
- [x] Add damage from explosions.

- [~] Add damage from weapons and projectiles. Grenades and launcher rounds damage components; firearms do not. Other sources remain undecided.

See [structural behaviour](GAME_DESIGN.md#structural-behaviour).

### Important technical principles

- Destruction must be based on a simplified structural model, not necessarily a full engineering simulation.
- Structural connections and integrity should be represented as data.
- Avoid simulating every fragment as an active rigid body indefinitely.
- Use simplified collision shapes where possible.
- Remove, combine or deactivate debris when it is no longer relevant.
- Establish limits for simultaneous destruction and active debris.

### Multiplayer considerations

- The server must determine authoritative structural damage and collapse results.
- Clients should receive compact destruction events or state updates.
- All players must see a consistent result.
- Avoid sending every fragment's physics state continuously.
- Design destruction events so that late-joining players can reconstruct the current state of the environment.

### Completion criteria

A test structure can be damaged, weakened and collapsed in a predictable and repeatable way.

The system must work within defined performance limits and be suitable for future multiplayer synchronization.

---

## STEP 5 — Multiplayer Foundation

**Goal:** Establish real online multiplayer as early as possible, rather than treating it as a final feature.

**Recommended timing:** Implement the initial multiplayer features below as a thin vertical slice after Step 2 and before beginning Step 3 physics integration.

The first multiplayer version should be simple. The important part is establishing the architecture before gameplay systems become too dependent on local-only behaviour.

### Initial multiplayer features

- [x] Set up the Node.js game server. Colyseus in `server/`, started with `npm run server`.
- [x] Establish WebSocket communication. The browser game connects with `?online=1` and the Colyseus SDK; verified in headless Chrome and in-process tests.
- [x] Implement player connections. The client joins the `game` room; the server creates a player entry and clients are told about remote joins.
- [x] Implement player disconnections. Leaving removes the player on the server and clients are told about remote leaves; automatic reconnection is not implemented.
- [x] Synchronize player positions. The client sends its position at 20 Hz, the server validates and stores it, and other clients interpolate it.
- [x] Synchronize player rotations. Yaw and pitch are sent, validated and shown on the remote avatar (head pitch, body yaw).
- [x] Display other players in the world. Simple blockout avatars use snapshot interpolation and can be hit by server-validated shots; they have no movement animations.
- [ ] Synchronize basic player animations.
- [x] Implement a simple multiplayer test environment. `npm run online` starts the local server and client; `?online=1` joins the room with an on-screen status and player count. Two-client behaviour is covered by in-process tests, and a remote guest joined through a temporary tunnel.
- [x] Add basic server-side state management. `GameRoom` holds players, targets, target projectiles and boxes; the server validates player poses and owns combat and box state, with unit and room tests.

### Gameplay synchronization

- [~] Synchronize weapon actions. Hitscan shots and explosive launches are sent to the server and validated; other players see firearm tracers, firearm and launcher muzzle flashes, explosives and explosions. Firearm tracers use the server's first hit, and the shooter receives no duplicate effect. Automated tests cover accepted and rejected shots and tracer endpoints; broader browser play testing and other weapon actions remain.

- [x] Validate hits on the server. Server raycast against players, AI targets and arena cover with origin, fire-rate and damage checks (no lag compensation yet).
- [x] Synchronize player health and damage. Server-owned health, damage from other players and server-owned AI target projectiles.
- [x] Synchronize deaths and respawns. Server decides death, 2.5 s respawn at a random spawn point; dead avatars are hidden; kills and deaths are tracked.

- [~] Synchronize important physical interactions. Server-owned boxes support pushing, shot impulses, grabbing and throwing; grenade and launcher effects are synchronized. Broader multiplayer validation remains.
- [~] Synchronize structural destruction. Server-owned component integrity, support and physical debris are synchronized, including late joins; broader multiplayer validation remains.
- [~] Handle players joining an already-running game. Late joiners see existing players, live explosives, current structure integrity/support and active debris (tested), and room state includes AI targets and boxes; reconstructing moved boxes and the full world for late joiners needs dedicated testing.

### Networking principles

- The server should be authoritative for important gameplay decisions.
- Clients should not be trusted to determine their own damage, kills or destruction results.
- Use interpolation to smooth remote player movement.
- Investigate prediction and reconciliation for local player movement.
- Avoid sending unnecessary data.
- Use appropriate update rates for different types of information.
- Test under simulated latency and packet loss.

### Completion criteria

Multiple players can join the same environment, move around, see each other and interact with a shared game world.

The architecture must support future combat, physics and destruction synchronization.

---

## STEP 6 — Gameplay and Combat

**Goal:** Turn the technical sandbox into an actual playable FPS.

Read through reference: [soldier_classes_and_weapon_framework](soldier_classes_and_weapon_framework.md) , [AI_SYSTEM.md](AI_SYSTEM.md), [vehicle_roster_and_design_goals.md](vehicle_roster_and_design_goals.md)

### Weapons and combat

- [x] Add multiple weapon types.
- [x] Implement weapon switching.

- [~] Add different firing modes. Full-auto and semi-auto cooldown behavior exist, but there is no general firing-mode system.
- [~] Add grenades and explosives. Timed hand grenades and impact launcher rounds work locally and are synchronized and server-authoritative online; broader gameplay validation remains.

- [x] Add weapon balancing parameters.

- [~] Improve weapon animations and effects. Recoil and muzzle flashes exist, but a complete system does not.
- [~] Improve hit feedback. Hit markers and transient target color changes exist, but combat feedback is not complete.
- [~] Add damage indicators. Local damage produces a flash and toast; a fuller combat indicator system remains.

### Gameplay systems

- [ ] Add teams.
- [ ] Add objectives.
- [ ] Add capture points.
- [ ] Add basic game modes.

- [~] Add score tracking. Online player kills and deaths are tracked; match and objective scoring remain.
- [~] Add kill notifications. The shooter receives hit/kill feedback; a full kill feed is not implemented.

- [ ] Add match start and end conditions.
- [ ] Add a basic scoreboard.

### Optional later features

- [ ] Add vehicles.
- [ ] Add vehicle physics.
- [ ] Add vehicle damage and destruction.
- [ ] Add AI-controlled characters.
- [ ] Add more advanced team mechanics.

### Completion criteria

Players can join a match, fight each other, use different weapons, interact with objectives and complete a basic game mode.

---

## STEP 7 — Maps and Environment

**Goal:** Evolve the project from small arenas into larger and more complex environments.

Map scale should increase gradually. Large maps should only be introduced when the rendering, physics and networking systems can support them.

### Initial environments

- [x] Create small test arenas.
- [x] Add cover and obstacles.
- [x] Add simple buildings.
- [ ] Add indoor and outdoor spaces.

- [~] Add destructible structures. Both sandbox buildings and the test structure support destruction; broader map work remains.

- [ ] Add different terrain types.

### Expanded environments

- [ ] Create modular building components.
- [ ] Add larger building complexes.
- [ ] Add roads and open areas.
- [ ] Add vegetation and environmental details.
- [ ] Add more complex terrain.
- [ ] Introduce larger maps.
- [ ] Investigate level streaming and world partitioning.

See [map design principles](GAME_DESIGN.md#map-design-principles).

### Completion criteria

The game supports increasingly large environments without unacceptable performance degradation.

---

## STEP 8 — Graphics, Animation and Audio

**Goal:** Establish the final visual identity and improve the overall presentation.

See [visual identity](GAME_DESIGN.md#visual-identity).

### Visual direction

- [ ] Establish a consistent colour palette.
- [ ] Create stylized but believable environments.
- [x] Implement cel-shaded materials.
- [x] Add controlled outlines.
- [ ] Improve lighting and shadows.
- [ ] Add atmospheric effects.
- [ ] Create consistent weapon materials.
- [ ] Improve player models and animations.
- [ ] Add visual damage to structures.
- [ ] Improve destruction and debris effects.

### Effects

- [x] Muzzle flashes.

- [~] Bullet impacts. Hit markers and tracers exist, but no impact particles or surface effects exist.
- [~] Explosions. Local blasts have a simple temporary visual; synchronized and more developed effects remain.

- [ ] Smoke.
- [ ] Dust.
- [ ] Sparks.
- [ ] Environmental destruction effects.
- [ ] Impact and damage effects.

### Audio

- [ ] Weapon sounds.
- [ ] Footsteps.
- [ ] Impact sounds.
- [ ] Explosion sounds.
- [ ] Environmental ambience.
- [ ] Positional audio.
- [ ] Destruction sounds.

### Visual performance

- Avoid unnecessarily expensive shaders.
- Limit dynamic lights where possible.
- Use instancing for repeated objects.
- Use texture atlases where appropriate.
- Keep particle counts under control.
- Profile post-processing effects.
- Ensure visual effects do not obscure important gameplay information.

### Completion criteria

The game has a consistent visual identity, readable gameplay and an improved audio-visual experience without compromising performance.

---

## STEP 9 — Optimization, Stability and Release

**Goal:** Prepare the game for reliable use in real browsers and multiplayer environments.

### Performance

- [ ] Profile CPU and GPU usage.
- [ ] Profile rendering and physics separately.
- [ ] Optimize draw calls.
- [ ] Optimize geometry and materials.
- [ ] Optimize collision detection.
- [ ] Optimize structural destruction.
- [ ] Optimize network traffic.
- [ ] Optimize memory usage.
- [ ] Implement object pooling where beneficial.
- [ ] Implement effective cleanup of inactive objects.

### Stability

- [ ] Test long-running sessions.
- [ ] Test repeated destruction events.

- [~] Test multiple simultaneous players. Two-client room tests and a remote two-player connection have been exercised; broader player-count and long-session testing remain.

- [ ] Test reconnecting after disconnection.
- [ ] Test browser compatibility.
- [ ] Test different hardware configurations.

- [~] Test under simulated network latency. `?latency=&jitter=&loss=` simulates client-side delay and pose loss, with unit and client tests; gameplay and box interactions under latency still need validation.

- [ ] Fix memory leaks and unstable behaviour.

### Release preparation

- [ ] Create a deployment pipeline.
- [ ] Deploy the multiplayer server.
- [ ] Deploy the browser client.
- [ ] Add basic server monitoring.
- [ ] Add error reporting.
- [ ] Document setup and installation.
- [ ] Document server configuration.

### Completion criteria

The game can be deployed, accessed through a browser and played reliably by multiple users.

---

## Current implementation status

The prototype uses TypeScript, Vite, Three.js and Rapier. Offline play includes movement, two firearms, moving targets, health and respawn, physical boxes, pickup and throwing, a grenade launcher and hand grenades. Rapier physics is always enabled.

Online play uses a Colyseus server for player state, server-validated hits, health and respawns, AI targets and projectiles, and authoritative box and explosive simulation. Clients smooth remote player, box and explosive state. Server AI projectiles check static cover, dynamic boxes and players. A remote two-player connection has been exercised, and multiplayer explosive and AI-box interactions have been checked, including with simulated latency; broader collision-heavy physics and server performance validation remain.

Known limitations include limited pose validation rather than server-authoritative player movement, and no server-side ammunition or reload validation.

Unit and room integration tests cover the local systems and multiplayer slice. Embedded-browser and user-reported Mac browser performance measurements and movement checks are recorded above, but complete target-browser baseline details and broader browser tests remain outstanding. The test structure and both sandbox buildings have synchronized explosive damage, support-driven detachment and bounded physical debris; firearms do not damage them. End-to-end and performance validation remain.

# 11. Current Development Focus

The local physics sandbox, thin multiplayer slice and server-owned box and explosive synchronization are implemented. Continue strengthening the foundation before large-scale destruction, maps or more complex gameplay:

1. Record browser/version and viewport for repeatable performance measurements, and validate movement, object-height and vertical collisions more broadly.
2. Test synchronized box pushing, grabbing, throwing and shot interactions with multiple players under latency and in collision-heavy scenes; measure server performance.
3. Profile browser performance if representative measurements fall short of the target.
4. Expand browser and integration coverage for combat, late joining and multiplayer gameplay; evaluate reconnection and local movement prediction.
5. Continue extracting movement, weapon firing and UI logic from `main.ts` into testable modules.

---
