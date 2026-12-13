# Game Design

This document owns the high-level gameplay pillars and shared design intent. Detailed requirements belong in system specifications; actual delivery status belongs in [IMPLEMENTATION.md](../IMPLEMENTATION.md).

## Core experience

A desktop-browser FPS prototype that combines readable gunplay, physical interactions, destructible cover and multiplayer experimentation. The initial experience is a compact sandbox rather than a complete match-based shooter.

## Design pillars

- **Combat readability:** clear silhouettes, hit feedback and useful HUD information.
- **Core physics gameplay:** movement, collisions, objects, projectiles, explosives, debris, ragdolls and destruction all produce understandable, bounded consequences.
- **Destruction is physics-driven:** breaches and support loss alter cover, routes and movement through the same simulation ownership.
- **Multiplayer consistency:** online outcomes should be decided by the authoritative server, not trusted client claims.
- **Performance is part of design:** gameplay scope must fit a bounded browser/server budget.
- **Modular features:** optional modes should consume shared capabilities rather than fork core systems.

## Structural destruction

Core behaviour includes damaged walls, weakened supports, partial collapse, debris, ragdolls and new routes. Every structure breaks brick by brick into small physical pieces, and ragdolls react to the killing hit; both are M4 physics work. They must share the existing fixed-step simulation, collision model and server authority rather than becoming separate visual or gameplay systems. See [physics and destruction](systems/physics-destruction.md).

## Map principles

- Provide meaningful movement, cover and sightlines.
- Destruction should create tactical changes, not merely decoration.
- Keep geometry and network relevance proportional to gameplay value.
- Use visibility, LOD and simplified collision where measurements justify them.
- Grow from compact test arenas toward larger environments only after core systems are measured.

The Training Range remains a systems sandbox. The separate Checkpoint graybox is the first match layout: mirrored sheltered spawns, covered approaches, a central capture courtyard and an optional destructible shortcut. Playtest the layout and the effect of the breach before investing in final art. The first round format is solo 2v2 with bots; use it to test flow, not to infer human balance.

## Visual identity

The chosen direction is grounded/semi-realistic environments with cel-shaded materials, outlines and clear color separation. Current procedural blockout visuals are temporary; the final asset, animation, lighting and audio production remains future work.

## Feature specifications

- [AI](systems/ai-system.md)
- [Weapons and soldier classes](systems/soldier-classes-weapons.md)
- [Vehicles](systems/vehicles.md)
- [Optional Potion Brawler](modes/potion-brawler.md)
