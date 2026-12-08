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

- Use TypeScript throughout the project.
- Keep the rendering engine separate from gameplay logic.
- Keep physics separate from rendering.
- Keep networking separate from local gameplay presentation.
- Avoid unnecessary dependencies.
- Prefer stable, well-supported libraries.
- Document significant technology choices and their trade-offs.

---

# 3. Development Roadmap

Development must follow the roadmap below. Each phase should produce a working and testable result before the next phase becomes a major focus.

The roadmap is a guide, not a reason to force features into the project before the underlying architecture is ready.

## STEP 1 — Technical Sandbox

**Goal:** Create a small, simple 3D environment where new technical features can be developed and tested independently.

The sandbox is the foundation of the entire project. It should remain available throughout development as a testing environment.

### Initial features

- [ ] Create the project structure.
- [ ] Set up TypeScript and Vite.
- [ ] Integrate Three.js.
- [ ] Create a basic 3D scene.
- [ ] Add a first-person camera.
- [ ] Implement mouse look.
- [ ] Implement WASD movement.
- [ ] Add jumping.
- [ ] Add gravity.
- [ ] Add collision detection.
- [ ] Create a basic ground and surrounding environment.
- [ ] Add a simple player controller.
- [ ] Implement basic cel-shaded materials.
- [ ] Add an FPS and frame-time monitor.
- [ ] Establish a basic performance benchmark.

### Completion criteria

The player can move around a basic 3D environment, look in all directions, jump and interact with the ground through collision and gravity.

The sandbox must run reliably in the target browser and provide a baseline for future performance comparisons.

---

## STEP 2 — Core FPS Systems

**Goal:** Establish the basic mechanics of a first-person shooter.

### Player mechanics

- [ ] Refine player movement.
- [ ] Add sprinting.
- [ ] Add crouching.
- [ ] Improve jumping and falling.
- [ ] Implement consistent collision behaviour.
- [ ] Add player health.
- [ ] Add damage and death.
- [ ] Add respawning.

### Weapons

- [ ] Create a modular weapon system.
- [ ] Add a basic firearm.
- [ ] Implement shooting.
- [ ] Implement hit detection.
- [ ] Add ammunition and reloading.
- [ ] Add weapon recoil.
- [ ] Add basic weapon animations.
- [ ] Add projectile support where appropriate.

### User interface

- [ ] Add a crosshair.
- [ ] Add health display.
- [ ] Add ammunition display.
- [ ] Add basic game information.
- [ ] Add a pause menu.

### Completion criteria

A player can move around, use a weapon, hit targets, take damage, die and respawn.

The weapon and player systems must be modular enough to support multiplayer later.

---

## STEP 3 — Physics Sandbox

**Goal:** Introduce a proper physics simulation and establish how the game world reacts to physical interactions.

### Physics features

- [ ] Integrate Rapier.js.
- [ ] Establish a fixed physics timestep.
- [ ] Implement rigid bodies.
- [ ] Add mass, friction and restitution.
- [ ] Add static and dynamic colliders.
- [ ] Add pushable objects.
- [ ] Add objects that can be picked up and thrown.
- [ ] Add physical projectiles.
- [ ] Add explosive objects.
- [ ] Implement collision reactions.
- [ ] Test stacking and object stability.

### Multiplayer considerations

- [ ] Define which physics calculations run on the server.
- [ ] Define which calculations can run locally.
- [ ] Establish a strategy for synchronizing physical objects.
- [ ] Avoid relying on identical physics results across different clients.
- [ ] Ensure important gameplay interactions can be validated by the server.

### Performance testing

- [ ] Test increasing numbers of rigid bodies.
- [ ] Measure physics update time.
- [ ] Test collision-heavy situations.
- [ ] Identify expensive physics operations.
- [ ] Establish practical limits for active physical objects.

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

The first multiplayer version should be simple. The important part is establishing the architecture before gameplay systems become too dependent on local-only behaviour.

### Initial multiplayer features

- [ ] Set up the Node.js game server.
- [ ] Establish WebSocket communication.
- [ ] Implement player connections.
- [ ] Implement player disconnections.
- [ ] Synchronize player positions.
- [ ] Synchronize player rotations.
- [ ] Display other players in the world.
- [ ] Synchronize basic player animations.
- [ ] Implement a simple multiplayer test environment.
- [ ] Add basic server-side state management.

### Gameplay synchronization

- [ ] Synchronize weapon actions.
- [ ] Validate hits on the server.
- [ ] Synchronize player health and damage.
- [ ] Synchronize deaths and respawns.
- [ ] Synchronize important physical interactions.
- [ ] Synchronize structural destruction.
- [ ] Handle players joining an already-running game.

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

- [ ] Add multiple weapon types.
- [ ] Implement weapon switching.
- [ ] Add different firing modes.
- [ ] Add grenades and explosives.
- [ ] Add weapon balancing parameters.
- [ ] Improve weapon animations and effects.
- [ ] Improve hit feedback.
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

- [ ] Create small test arenas.
- [ ] Add cover and obstacles.
- [ ] Add simple buildings.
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
- [ ] Implement cel-shaded materials.
- [ ] Add controlled outlines.
- [ ] Improve lighting and shadows.
- [ ] Add atmospheric effects.
- [ ] Create consistent weapon materials.
- [ ] Improve player models and animations.
- [ ] Add visual damage to structures.
- [ ] Improve destruction and debris effects.

### Effects

- [ ] Muzzle flashes.
- [ ] Bullet impacts.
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
- [ ] Test under simulated network latency.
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

The immediate objective is **STEP 1 — Technical Sandbox**.

Do not start implementing the full game, large maps, advanced destruction or complex multiplayer gameplay yet.

First establish a reliable foundation:

1. Set up the project and development environment.
2. Create a basic Three.js scene.
3. Implement first-person mouse look.
4. Implement WASD movement.
5. Add gravity, jumping and collision.
6. Add basic cel-shaded visuals.
7. Add performance monitoring.
8. Establish a repeatable test environment.

Once this foundation is stable, introduce the next systems incrementally.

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
