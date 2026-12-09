# Technical Architecture

## Document navigation

- [Project overview](PROJECT_OVERVIEW.md)
- [Game design](GAME_DESIGN.md)
- [Development guidelines](DEVELOPMENT_GUIDELINES.md)
- [Project roadmap](PROJECT_ROADMAP.md)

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

[Current implementation status](PROJECT_ROADMAP.md#current-implementation-status)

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

