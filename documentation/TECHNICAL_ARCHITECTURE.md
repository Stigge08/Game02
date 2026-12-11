# Technical Architecture

This document distinguishes **current repository reality** from the **target direction**. Do not treat target folders/interfaces as implemented until code exists. Source is implementation truth; [IMPLEMENTATION](../IMPLEMENTATION.md) records status.

## Current technology

| Concern | Current technology/location |
|---|---|
| Browser build/dev | Vite; root `index.html`, `src/main.ts` |
| Language | TypeScript |
| Rendering | Three.js |
| Physics | Rapier 3D compat |
| Client multiplayer | Colyseus SDK/WebSocket integration in `src/net/` |
| Server runtime | Node.js + Colyseus, `server/` |
| Shared cross-runtime logic/contracts | `shared/` |
| Tests | Vitest; tests colocated with modules |
| Assets | `public/assets/` |

Root `package.json` declares `dev`, `online`, `server`, `online:share`, `test`, `check`, `build`, and `preview`. Playwright is not listed as a package dependency.

## Actual source boundaries

```text
src/
  main.ts              Browser composition/orchestration hotspot (large)
  game/                Tested gameplay, collision, physics and combat helpers
  net/                 Client connection/status and network helpers
  performanceMonitor.ts

server/
  index.ts              Server entry point
  app.config.ts
  rooms/GameRoom.ts     Room lifecycle/messages/authoritative room state
  rooms/                Simulation, hitscan and pose validation modules
  benchmarks/           Room tick benchmark

shared/
  protocol.ts           Wire protocol and shared network types
  gameState.ts          Shared state
  arena.ts, targets.ts  Arena and target definitions
  physicsBoxes.ts, explosives.ts
  structures.ts, structuralIntegrity.ts, structuralBlast.ts
```

The client/server/shared split is valuable. Preserve it. `src/main.ts` is the primary client coupling hotspot; decompose incrementally, not via wholesale rewrite.

## Authority and runtime boundaries

- **Offline client:** local gameplay simulation and presentation.
- **Online client:** input, rendering and presentation; submits requests and pose updates.
- **Online server:** authoritative player health/death, hit decisions, targets, boxes and explosives within the implemented slice.
- **Shared:** protocol, data and calculations needed by both runtimes. No DOM, Three.js or server-only APIs.
- **Rendering:** Three.js owns meshes/materials/camera presentation, not authoritative outcomes.
- **Physics:** isolate Rapier implementation details progressively; keep one explicit fixed-step owner per simulation.
- **Networking:** Colyseus is transport/room integration; move reusable authoritative rules toward services independent of room lifecycle.

## Target dependency direction

```text
Client composition root
  ├─ presentation (HUD, camera, effects)
  ├─ renderer adapter (Three.js)
  ├─ application/gameplay use cases
  ├─ physics adapter (Rapier)
  └─ network adapter (Colyseus SDK)
         ↓ contracts/domain types

Server composition root
  ├─ Colyseus transport/room adapter
  ├─ authoritative application services
  ├─ simulation/physics adapter
  └─ shared contracts/domain
```

Dependencies point toward engine-neutral rules/contracts. Domain state should not store `THREE.Mesh`, `THREE.Vector3`, Rapier body types or Colyseus schema objects as core representation. Convert at boundaries.

## Replaceability strategy

### Renderer
Keep gameplay state engine-neutral. Define presentation operations for scene entities, camera, materials, animation and effects. Three.js-specific construction, resource lifecycle and conversions live in its adapter. A renderer swap should primarily affect presentation/composition.

### Physics
Expose semantic capabilities (step, body/collider lifecycle, queries, forces, character movement) through a narrow port only where coupling warrants it. Rapier handles/types remain adapter-owned. Keep domain calculations independently testable and adapter integration-tested. Do not introduce generic abstraction prematurely.

### AI
Model AI as perception facts → decision/intent → action request. It must not inspect renderer meshes or bypass server authority. Navigation, perception and action execution are separable. This is target design; tactical bot AI is not currently implemented.

### Models/entities
Separate domain entity data (stable IDs, transform, health, team, equipment, structural state) from network DTOs, render meshes and physics bodies. Adapters map these representations.

### Server/transport
Keep room code focused on lifecycle, message validation/dispatch and replication. Move reusable authoritative rules into tested services gradually. A future transport replacement should not require rewriting combat rules.

### Assets/audio/UI
Centralize asset loading/caching and keep license records. UI/input translates user intent into commands; audio and effects consume state/events rather than deciding hits or damage.

## Migration guardrails

1. Extract responsibilities from `src/main.ts` in small slices, preserving behavior/tests.
2. Do not create empty target directories or move files solely to match a diagram.
3. Add ports/adapters at real seams and avoid parallel competing systems.
4. Keep server authority explicit; clients never become authoritative by convenience.
5. Run checks/tests/build and targeted browser/multiplayer smoke tests; report what actually ran.
6. Do not replace renderer, physics, server or protocol during documentation cleanup/modularization.

See [development workflow](DEVELOPMENT_GUIDELINES.md), [roadmap](PROJECT_ROADMAP.md), and [tracker](../IMPLEMENTATION.md).
