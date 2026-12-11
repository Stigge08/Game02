# Game Design

This document owns gameplay intent and cross-system principles. Detailed requirements belong in linked feature specs; status belongs in [IMPLEMENTATION](../IMPLEMENTATION.md).

## Core experience

A browser FPS sandbox evolving toward multiplayer combat in tactical, readable environments. The intended visual identity is grounded/semi-realistic environments with stylized cel-shading and clear silhouettes.

## Combat and readability

- Player, target, weapon, projectile and environmental states should remain visually distinguishable.
- Feedback communicates hits, damage, health and state without obscuring play.
- Weapon roles should feel distinct; balance values remain tuning decisions.
- Gameplay rules should be testable independently of visual effects where practical.

See [soldier classes and weapons](systems/soldier-classes-weapons.md).

## Physics and interaction

Physical interactions should create understandable outcomes and remain bounded by performance budgets. Physics is a gameplay capability, not a mandate to simulate every object. Use simplified colliders and limits when appropriate.

The current sandbox includes movable/pushable boxes, grab/drop/throw and explosive impulses. More ambitious ragdolls and large-scale physical simulation remain future requirements.

## Structural destruction

Destruction should be systemic: integrity, connections and support determine failure; removed components can alter cover, movement and routes. Separate structural state and authoritative decisions from rendering and cosmetic fragments. Firearms currently do not damage structural components; explosions do.

The original requirements brief is retained at [physics and destruction](archive/physics-engine-implementation-brief.md). The panel-based wall proposal is tracked in the [roadmap](PROJECT_ROADMAP.md).

## Maps and environments

- Build small test spaces first and preserve a technical sandbox.
- Provide useful cover, traversable routes and clear sightlines.
- Destruction should create tactical changes, not visual noise.
- Avoid excessive geometry and synchronize only state that needs to be shared.
- Scale map size and environmental detail only after profiling rendering, physics and networking.

## Modes and expansion

The core remains FPS-oriented. Teams, objectives, capture points, vehicles, advanced AI and larger maps are staged additions. Potion Brawler is an optional separate mode concept and must consume shared capabilities without imposing third-person/melee assumptions on core FPS.

See [AI](systems/ai-system.md), [vehicles](systems/vehicles.md) and [Potion Brawler](modes/potion-brawler.md).
