# PROJECT OVERVIEW

## Browser-Based Multiplayer FPS

**Project status:** Planning
**Document purpose:** Master project plan, technical direction and mandatory development guidelines. Keep track of progress
**Primary development environment:** VS Code with GitHub Copilot
**Target platform:** Modern desktop web browsers

---

# 1. Project Vision

The goal is to create a browser-based first-person shooter inspired by the scale, atmosphere and gameplay of the Battlefield series.

The game should combine:

- First-person shooter mechanics.
- Physics-driven gameplay and interactions.
- Structural destruction, including buildings and walls that can be damaged and collapse.
- Online multiplayer, with a shared and consistent game world.
- Semi-realistic environments with a clear cel-shaded visual style.
- Large environments that can evolve from small test arenas into more ambitious maps.
- Strong performance, even as the complexity of the game increases.

The intention is to build the game gradually, starting with a small technical sandbox and expanding it into a complete multiplayer FPS.

## Core design principles

1. **Performance first:** Every major feature must be evaluated for its impact on performance.
2. **Multiplayer from the beginning:** Systems should be designed with networking in mind, even when initially tested in single-player.
3. **Modular architecture:** Features should be independent where practical and easy to extend or replace.
4. **Physics-driven gameplay:** Objects and the environment should react naturally to player actions.
5. **Structural destruction:** Destruction should affect the actual structure of the environment, not just swap an intact model for a damaged one.
6. **Visual clarity:** The art style should make players, enemies, weapons and important objects easy to distinguish.
7. **Incremental development:** Build small, testable features before combining them into larger systems.

---

# 2. Technology and Tools

The project should use technologies that work well together in a browser and support future multiplayer and physics development.

## Main development tools

| Tool               | Purpose                                            |
| ------------------ | -------------------------------------------------- |
| Visual Studio Code | Main development environment                       |
| GitHub Copilot     | AI-assisted planning, coding and implementation    |
| Git + GitHub       | Version control and project history                |
| TypeScript         | Main programming language                          |
| Vite               | Development server and build tooling               |
| Three.js           | 3D rendering and scene management                  |
| Rapier.js          | Physics simulation and collision detection         |
| Node.js            | Multiplayer server runtime                         |
| WebSockets         | Real-time communication between clients and server |
| Vitest             | Unit and system testing                            |
| Playwright         | Browser-based testing                              |

Free tools and asset libraries

- Every tool required to build, run, test, or maintain the project must be available at no cost. Do not make a paid subscription, license, or purchase a requirement for development or for players to access the game.
- Prefer free and open-source tools where practical. Optional paid products may be considered only when a genuinely free alternative keeps the project usable without them.
- Free access can change or have usage limits. Before adopting a tool, confirm that its free offering is sufficient for the project’s intended use, including commercial use if that becomes relevant.
- Use suitable assets from free libraries instead of creating every asset from scratch. This may include 3D models, textures, materials, sound effects, music, animations, fonts, and other game content.
- Check the license and any attribution, modification, redistribution, or commercial-use conditions for each asset. Keep a record of the source and license for every imported asset, and include required credits in the project.
- Do not assume that “free to download” means unrestricted use. If the license is unclear or incompatible with the project, do not use the asset.
- Review imported assets for quality, file size, performance, visual consistency, and suitability for browser delivery before adding them.

## Potential supporting technologies

These may be introduced when needed:

- **Colyseus:** Multiplayer server framework for managing rooms, players and synchronized state.
- **Web Workers:** Move suitable calculations away from the main browser thread.
- **WebGPU:** Explore improved rendering performance when browser support allows it.
- **glTF / GLB:** Standard format for importing 3D models.
- **Blender:** Creating and editing 3D assets.
- **Post-processing tools:** Outlines, lighting and other visual effects.

Do not introduce additional libraries simply because they are available. Every dependency should solve a specific problem.

## Technology rules

- Migrate the prototype to TypeScript before extracting gameplay systems into major modules. Until that migration is complete, plain JavaScript is allowed only for the initial prototype.
- Use TypeScript throughout the project after the migration.
- Keep the rendering engine separate from gameplay logic.
- Keep physics separate from rendering.
- Keep networking separate from local gameplay presentation.
- Avoid unnecessary dependencies.
- Prefer stable, well-supported libraries.
- Document significant technology choices and their trade-offs.

## Current implementation status

The current prototype uses TypeScript, Vite and Three.js. It has a working first-person blockout, cel-shaded visuals, movement, aiming, two weapon states, raycast shooting, ammunition and reload behavior, moving/resetting targets, 3D box collision and a live performance monitor. Collision unit tests and a 10-second benchmark are available; a recorded target-browser baseline and broader gameplay/browser tests remain outstanding. A Rapier sandbox, on by default, tests rigid bodies without replacing the player controller; multiplayer and structural destruction remain future work.

---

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

1. Complete the Step 1 and Step 2 foundations, including TypeScript migration, FPS/frame-time monitoring, reliable collision and testable player/weapon systems.
2. Build a thin multiplayer vertical slice before integrating heavy physics: server connection, player join/leave state, remote player movement and authoritative basic hits.
3. Integrate Rapier.js and establish fixed-timestep physics, with multiplayer ownership and synchronization rules defined first.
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

- [~] Implement hit detection. Player hitscan and target projectile collision are implemented and checked in-browser; automated tests for player hits and target damage remain.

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

The core damage and respawn loop works and player health is modular. Movement and respawn positioning remain in `main.ts`; broader movement validation and automated player-hit and target-damage tests remain. Full weapon animations and the pause menu are deferred and do not block the multiplayer slice.

---

## STEP 3 — Physics Sandbox

**Goal:** Introduce a proper physics simulation and establish how the game world reacts to physical interactions.

### Execution order

Before physics becomes a major gameplay dependency, complete the thin multiplayer slice: connection, join/leave, remote movement and server-authoritative basic hits. The physics sandbox is now the default in all modes (`?physics=0` disables it).

1. **3.1 Physics foundation:** ✅ Done. Integrate Rapier with a fixed timestep, static arena colliders and dynamic boxes. Verify gravity, collisions and stacking without replacing the existing player controller.
2. **3.2 Player interaction:** ✅ Done. Connect player movement to dynamic objects so they can be pushed while preserving movement, jumping and crouching.
3. **3.3 Pickup and throwing:** ✅ Local part done: grabbing, holding and throwing are available by default. Multiplayer ownership and synchronization remain.
4. **3.4 Projectiles and explosives:** ✅ Local part done. Physics mode (default) has physical player and target projectiles, a grenade launcher with impact rounds, and timed hand grenades, including box impulses, cover and blast damage. Multiplayer authority remains future work.
5. **3.5 Performance and multiplayer validation:** Measure physics cost and practical object limits; test synchronized interactions, latency and collision-heavy scenes. ✅ Local performance half done (stress boxes and step timing); multiplayer validation is deferred until physics is synced.

Measure performance and consider server authority throughout, and keep each implementation independently playable and testable. Do not begin large-scale destruction until the physics and multiplayer foundations are stable.

### Physics features

- [x] Integrate Rapier.js. Loaded by default; `?physics=0` skips it.
- [x] Establish a fixed physics timestep. The sandbox uses 60 Hz with bounded catch-up.
- [x] Implement rigid bodies. Three dynamic test boxes fall and stack, another sits in front of a target, and three small lightweight boxes sit on a building roof.
- [x] Add mass, friction and restitution. Each box has its own mass, friction and restitution (heavy stack is grippy and dead; light roof and gate boxes are slippery and bouncy), covered by tests.
- [x] Add static and dynamic colliders. The sandbox mirrors arena box colliders and includes a ground collider.
- [x] Add pushable objects. The player can collide with and push dynamic boxes; multiplayer synchronization remains future work.

- [x] Add objects that can be picked up and thrown. Local pickup, holding, dropping and throwing are done; multiplayer ownership and synchronization are tracked under multiplayer considerations.
- [x] Add physical projectiles. Player guns and targets use physical projectiles locally; multiplayer synchronization is tracked under multiplayer considerations.
- [x] Add explosive objects. Launcher rounds and grenades create local blasts with cover, damage and impulses; multiplayer synchronization is tracked under multiplayer considerations.

- [x] Implement collision reactions. Projectiles impact targets and boxes, explosions push exposed boxes, and boxes moving faster than 3 m/s damage targets they hit (mass × speed × 4, capped at 100, 0.5 s cooldown per box). A black 8 kg box on the left roof kills a target (100 HP) when dropped or thrown onto it.
- [x] Test stacking and object stability. A three-box stack, roof boxes, static wall collision and a 100-box dropped pile settling on the ground are unit-tested.

### Multiplayer considerations

- Before physics becomes a major dependency, establish a thin multiplayer vertical slice covering connection, join/leave state, remote player presentation and authoritative basic hit handling.

- [x] Define which physics calculations run on the server. The server owns the box simulation (`server/rooms/boxSim.ts`): Rapier at 60 Hz, a kinematic body per player from validated poses, shot impulses, grab/throw and box-to-target damage.
- [x] Define which calculations can run locally. Player movement, the local grenade/launcher sandbox and offline play run locally; online, local boxes are kinematic obstacles that follow the server.
- [x] Establish a strategy for synchronizing physical objects. Box poses are patched from the server and clients smooth toward them; grabs and throws are request messages the server validates. Launcher rounds, grenades and prediction of pushes are still to do.
- [x] Avoid relying on identical physics results across different clients. Only the server's results count; clients never send box state or damage.
- [ ] Ensure important gameplay interactions can be validated by the server.

### Performance testing

- [x] Test increasing numbers of rigid bodies. `K` spawns 25 stress boxes at a time, up to 500; `L` clears them.
- [x] Measure physics update time. The `PHYSICS` HUD line shows average and max ms per step.
- [x] Test collision-heavy situations. Stress batches drop into a pile; grenades and bullets hit them.
- [x] Identify expensive physics operations. Step cost grows faster than linearly with pile size, and grenade blasts loop over every box.
- [x] Establish practical limits for active physical objects. Headless Node measurements (settling pile, 60 Hz): 25 boxes 0.05 ms/step, 100 boxes 0.12, 250 boxes 0.35, 500 boxes 1.24 (max about 2 ms). The 500-box cap uses under 10% of a 16.7 ms frame; browser numbers may differ.
- [ ] Multiplayer validation (synchronized interactions, latency) is deferred.

### Completion criteria

Objects behave consistently and can be pushed, moved, thrown and affected by collisions.

Physics performance must be understood before introducing large-scale destruction.

---

## STEP 4 — Structural Destruction

**Goal:** Create a destruction system where buildings and other structures can be damaged and physically collapse.

Structural destruction is one of the defining features of the project. It should be designed as a core gameplay system rather than added as a visual effect later.

### Destruction foundations

- [ ] Define destructible object types.
- [ ] Create a structural integrity system.
- [ ] Divide structures into logical components.
- [ ] Define connections between structural components.
- [ ] Implement damage propagation.
- [ ] Implement component detachment.
- [ ] Implement collapse conditions.
- [ ] Add physical debris.
- [ ] Add damage from explosions.
- [ ] Add damage from weapons and projectiles.

### Structural behaviour

The destruction system should eventually support:

- Walls being damaged and breached.
- Structural supports being weakened or destroyed.
- Floors and roofs collapsing when their support is removed.
- Buildings partially collapsing.
- Debris affecting the surrounding environment.
- Explosions damaging multiple connected components.
- Destruction changing available routes and cover.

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
- [x] Display other players in the world. Simple blockout avatars with snapshot interpolation; they are not yet hittable and have no animations.
- [ ] Synchronize basic player animations.
- [x] Implement a simple multiplayer test environment. `npm run server` plus `?online=1` in two tabs, with an on-screen status and player count; two-client behaviour is also covered by in-process tests.

- [~] Add basic server-side state management. `GameRoom` holds a player map (id, position, yaw, pitch); the server clamps positions to the arena, limits movement speed and normalizes angles; it is covered by unit and in-process room tests.

### Gameplay synchronization

- [~] Synchronize weapon actions. Hitscan shots are sent to the server and validated; other players do not yet see muzzle flashes or tracers, and grenades are not synced.

- [x] Validate hits on the server. Server raycast against players, AI targets and arena cover with origin, fire-rate and damage checks (no lag compensation yet).
- [x] Synchronize player health and damage. Server-owned health, damage from other players and server-owned AI target projectiles.
- [x] Synchronize deaths and respawns. Server decides death, 2.5 s respawn at a random spawn point; dead avatars are hidden; kills and deaths are tracked.
- [ ] Synchronize important physical interactions.
- [ ] Synchronize structural destruction.

- [~] Handle players joining an already-running game. Late joiners see the players already present (tested); AI targets and health are synced; physics objects are not.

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

### Weapons and combat

- [x] Add multiple weapon types.
- [x] Implement weapon switching.

- [~] Add different firing modes. Full-auto and semi-auto cooldown behavior exist, but there is no general firing-mode system.

- [ ] Add grenades and explosives.
- [x] Add weapon balancing parameters.

- [~] Improve weapon animations and effects. Recoil and muzzle flashes exist, but a complete system does not.
- [~] Improve hit feedback. Hit markers and transient target color changes exist, but combat feedback is not complete.

- [ ] Add damage indicators.

### Gameplay systems

- [ ] Add teams.
- [ ] Add objectives.
- [ ] Add capture points.
- [ ] Add basic game modes.
- [ ] Add score tracking.
- [ ] Add kill notifications.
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
- [ ] Add destructible structures.
- [ ] Add different terrain types.

### Expanded environments

- [ ] Create modular building components.
- [ ] Add larger building complexes.
- [ ] Add roads and open areas.
- [ ] Add vegetation and environmental details.
- [ ] Add more complex terrain.
- [ ] Introduce larger maps.
- [ ] Investigate level streaming and world partitioning.

### Map design principles

- Maps should support interesting combat and movement.
- Destruction should create new routes and tactical opportunities.
- Cover should be meaningful and interact with destruction.
- Avoid unnecessary geometry and excessive detail.
- Use level-of-detail systems where appropriate.
- Use visibility and occlusion techniques to reduce rendering costs.
- Consider network relevance when deciding which world objects need synchronization.

### Completion criteria

The game supports increasingly large environments without unacceptable performance degradation.

---

## STEP 8 — Graphics, Animation and Audio

**Goal:** Establish the final visual identity and improve the overall presentation.

The chosen direction is **semi-realistic cel-shading**.

The environments should feel grounded and inspired by modern military shooters, while the rendering style should provide clear shapes, readable colours and stylized lighting.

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

- [ ] Explosions.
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
- [ ] Test multiple simultaneous players.
- [ ] Test reconnecting after disconnection.
- [ ] Test browser compatibility.
- [ ] Test different hardware configurations.

- [~] Test under simulated network latency. `?latency=&jitter=&loss=` simulates a slow or lossy link on the client; no real-network or server-side latency testing yet.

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

# 4. Mandatory Development Guidelines

These guidelines apply to every major implementation.

GitHub Copilot must read and follow this document before planning or implementing a major feature.

If a requested implementation conflicts with these guidelines, Copilot must identify the conflict and propose a solution before proceeding.

## 4.1 Before every major implementation

Copilot must:

1. Read this project overview.
2. Inspect the existing project structure and relevant source files.
3. Understand how the proposed feature fits into the current architecture.
4. Identify systems, dependencies and existing features that may be affected.
5. Define the implementation goal and expected result.
6. Identify potential performance implications.
7. Identify multiplayer and synchronization implications.
8. Define how the feature will be tested.
9. Check whether an existing system can be reused or extended.
10. Present a short implementation plan before making significant changes.

Do not start rewriting or replacing existing systems without first understanding why they exist and what depends on them.

## 4.2 During implementation

Copilot must:

- Keep systems modular and maintainable.
- Prefer small, focused changes.
- Avoid unnecessary dependencies.
- Avoid duplicated logic.
- Avoid premature complexity.
- Use clear naming and consistent coding conventions.
- Add comments where they explain important decisions or non-obvious behaviour.
- Avoid putting unrelated functionality into the same class or module.
- Avoid expensive operations inside the rendering loop.
- Avoid unnecessary memory allocation during frequent updates.
- Avoid unnecessary physics calculations.
- Avoid unnecessary network traffic.
- Keep gameplay logic independent from rendering where practical.
- Design new gameplay systems to support multiplayer.
- Preserve existing functionality unless a change is explicitly intended.

Do not implement large features as one uncontrolled code change. Divide them into smaller steps that can be tested independently.

## 4.3 After implementation

Copilot must:

1. Verify that the feature works as intended.
2. Run relevant tests.
3. Check for regressions in existing features.
4. Check browser console errors and warnings.
5. Measure performance where relevant.
6. Compare performance against the existing baseline.
7. Check memory usage and object cleanup where relevant.
8. Check networking behaviour where relevant.
9. Update documentation if architecture or behaviour has changed.
10. Report what was implemented, what was tested and any known limitations.

Do not consider a feature complete merely because the code compiles.

## 4.4 Performance is mandatory

Performance must be considered during planning, implementation and testing.

Every major feature must be evaluated for its impact on:

- Frame rate.
- Frame time.
- CPU usage.
- GPU usage.
- Memory usage.
- Physics simulation time.
- Network traffic.
- Server performance.

If a feature causes a significant performance regression, investigate and address the cause before continuing to add complexity.

Do not sacrifice performance for visual or technical complexity without understanding the trade-off.

---

# 5. Performance Targets and Monitoring

The following targets are initial goals, not guaranteed performance specifications. They must be validated against representative hardware and browsers.

| Metric             | Initial target                                              |
| ------------------ | ----------------------------------------------------------- |
| Frame rate         | Aim for stable 60 FPS                                       |
| Frame time         | Aim for under 16.7 ms per frame                             |
| Main-thread stalls | Avoid sustained stalls above 50 ms                          |
| Physics            | Stable fixed-timestep simulation                            |
| Memory             | No continuous unexplained growth                            |
| Networking         | Smooth player movement under realistic latency              |
| Server             | Stable performance with increasing player and object counts |

## Performance rules

- Establish a baseline before adding complex systems.
- Measure performance after every major implementation.
- Compare results against the previous baseline.
- Test both empty and busy scenes.
- Test worst-case situations, not only normal gameplay.
- Measure physics separately from rendering.
- Measure client and server performance separately.
- Use profiling tools rather than guessing.
- Avoid optimizing without evidence, but never ignore measurable regressions.

Performance results should be recorded in a simple development log when a major feature changes the baseline.

---

# 6. Architecture Principles

The architecture must support the long-term vision without making early development unnecessarily complicated.

## 6.1 Separation of responsibilities

Keep the following systems separate:

- Rendering.
- Player controls.
- Gameplay.
- Physics.
- Weapons and combat.
- Destruction.
- Networking.
- Audio.
- User interface.
- World and map management.

Systems should communicate through defined interfaces rather than depending directly on each other's internal implementation.

## 6.2 Rendering

- Three.js is responsible for displaying the world.
- Rendering objects should not contain authoritative gameplay logic.
- Avoid tightly coupling gameplay code to Three.js classes.
- Rendering quality should be scalable.
- Use instancing and level-of-detail techniques when appropriate.

## 6.3 Physics

- Rapier.js is responsible for physical simulation.
- Use a fixed timestep for physics.
- Separate physics bodies from visual meshes.
- Use simplified collision geometry where possible.
- Avoid creating unnecessary active rigid bodies.
- Keep physics interactions predictable and testable.

## 6.4 Multiplayer

- The server is authoritative for important gameplay state.
- The client is responsible for input and presentation.
- Validate important gameplay actions on the server.
- Use interpolation and prediction where appropriate.
- Keep network messages compact.
- Synchronize only the information that needs to be shared.
- Design late-joining players to receive the relevant current world state.

## 6.5 Destruction

- Represent structural integrity and connections as data.
- Separate structural calculations from visual effects.
- Keep authoritative destruction decisions on the server.
- Synchronize destruction events and relevant resulting state.
- Use performance limits for debris and active physics.
- Design destruction so that it can scale from small objects to larger structures.

## 6.6 Testing

Systems should be testable independently wherever possible.

For example:

- Player movement should be testable without a multiplayer server.
- Structural integrity should be testable without rendering.
- Weapon damage calculations should be testable without visual effects.
- Network message handling should be testable without a complete game scene.

---

# 7. Project Structure

The project structure should evolve as the game grows. Start simple, but preserve clear separation between client, server and shared systems.

A possible initial structure:

```text
project/
│
├── client/
│   ├── src/
│   │   ├── core/
│   │   ├── rendering/
│   │   ├── player/
│   │   ├── physics/
│   │   ├── gameplay/
│   │   ├── weapons/
│   │   ├── destruction/
│   │   ├── networking/
│   │   ├── audio/
│   │   ├── ui/
│   │   └── world/
│   │
│   └── public/
│       └── assets/
│
├── server/
│   └── src/
│       ├── core/
│       ├── networking/
│       ├── players/
│       ├── gameplay/
│       ├── physics/
│       └── destruction/
│
├── shared/
│   └── src/
│       ├── types/
│       ├── constants/
│       ├── messages/
│       └── configuration/
│
├── tests/
│
├── docs/
│
├── PROJECT_OVERVIEW.md
├── package.json
└── README.md
```

This is a suggested starting point, not a requirement to create every folder immediately.

Only introduce folders and modules when they have a clear purpose.

---

# 8. Copilot Implementation Workflow

Every major feature must follow this workflow:

## PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT

### 1. PLAN

Copilot reads this document and inspects the existing code.

It identifies:

- What needs to be built.
- Which existing systems are affected.
- How the feature should be implemented.
- Performance considerations.
- Multiplayer considerations.
- How the result will be tested.

### 2. REVIEW

Present the proposed implementation plan before making significant changes.

Identify architectural risks, missing requirements and potential alternatives.

### 3. IMPLEMENT

Implement the agreed feature in small, controlled steps.

Do not introduce unrelated changes.

### 4. TEST

Verify the feature, test existing functionality and evaluate performance.

Fix issues before moving forward.

### 5. DOCUMENT

Update relevant documentation and this roadmap if necessary.

Report:

- What changed.
- Which files were affected.
- What tests were performed.
- Performance impact.
- Known limitations.
- Suggested next step.

Only proceed to the next major feature once the current implementation has been reviewed and accepted.

---

# 9. Rules for Scope and Feature Prioritization

The long-term ambition is a Battlefield-inspired multiplayer game, but the project must not attempt to build everything at once.

Prioritize features according to their importance to the underlying architecture.

### High priority

- Reliable player movement.
- Stable rendering.
- Physics foundation.
- Multiplayer architecture.
- Structural destruction foundation.
- Performance monitoring.

### Medium priority

- Weapons and combat.
- More advanced destruction.
- Larger environments.
- Visual effects.
- Game modes.

### Later priority

- Vehicles.
- Large-scale maps.
- Advanced AI.
- Complex environmental simulation.
- Advanced visual effects.
- Large player counts.

Do not introduce large-scale features simply to make the game look more complete. The technical foundation must be ready first.

---

# 10. Definition of Done

A major feature is only considered complete when:

- [ ] It meets the agreed requirements.
- [ ] It integrates with the existing architecture.
- [ ] It does not break existing functionality.
- [ ] Relevant tests pass.
- [ ] Performance has been evaluated.
- [ ] Multiplayer implications have been addressed.
- [ ] Known limitations are documented.
- [ ] The implementation has been reviewed.

A feature that works in isolation but breaks the wider game is not complete.

---

# 11. Current Development Focus

The immediate objective is to **finish the technical and core foundations** required by STEP 1 and STEP 2.

Do not start implementing large maps, advanced destruction, complex multiplayer gameplay or extensive combat systems yet.

First establish a reliable, measured foundation:

1. Complete the TypeScript migration and split further gameplay systems into coherent modules.
2. Verify object-height and vertical collision behavior in the browser.
3. Keep the extracted health, damage, death and respawn lifecycle tested; extract movement and respawn positioning as needed for multiplayer.
4. Record repeatable target-browser performance baselines using the FPS/frame-time monitor and benchmark.
5. Extract the remaining player, weapon firing and UI logic from `main.ts` into a small, testable architecture.
6. Add broader browser and unit tests for movement, combat and target behavior.
7. Establish a repeatable test environment.

Once these foundations are stable, build a thin multiplayer vertical slice before Rapier physics. The first multiplayer milestone should prove connection, join/leave behavior, remote player movement and basic authoritative hit handling.

---

# 12. Final Instruction to GitHub Copilot

This document defines the project's overall direction and development rules.

Before every major implementation:

- Read this document.
- Inspect the existing code.
- Follow the architecture and performance principles.
- Consider multiplayer compatibility.
- Plan before implementing.
- Test after implementing.
- Document significant changes.

Do not blindly follow a feature request if it introduces architectural problems, unnecessary complexity or unacceptable performance costs.

If a requested feature conflicts with the project direction, explain the issue and suggest a better approach.

**The objective is not simply to make a game that works today. It is to build a solid technical foundation that can gradually evolve into a performant, multiplayer FPS with physics-driven structural destruction and a distinctive semi-realistic cel-shaded visual style.**
