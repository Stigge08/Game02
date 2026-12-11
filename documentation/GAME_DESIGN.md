# Game Design

This document owns the high-level gameplay pillars and shared design intent. Detailed requirements belong in system specifications; actual delivery status belongs in [IMPLEMENTATION.md](../IMPLEMENTATION.md).

## Core experience

A desktop-browser FPS prototype that combines readable gunplay, physical interactions, destructible cover and multiplayer experimentation. The initial experience is a compact sandbox rather than a complete match-based shooter.

## Design pillars

- **Combat readability:** clear silhouettes, hit feedback and useful HUD information.
- **Physics as gameplay:** objects and explosive effects should produce understandable, bounded physical consequences.
- **Destruction changes decisions:** breaches and support loss should alter cover and routes.
- **Multiplayer consistency:** online outcomes should be decided by the authoritative server, not trusted client claims.
- **Performance is part of design:** gameplay scope must fit a bounded browser/server budget.
- **Modular features:** optional modes should consume shared capabilities rather than fork core systems.

## Structural destruction

Intended long-term behaviour includes damaged walls, weakened supports, partial collapse, debris and new routes. Current prototype implementation is component-based integrity/support with bounded debris; fine-grained wall panel grids and damage-dependent breach sizing remain planned. See [physics and destruction](systems/physics-destruction.md).

## Map principles

- Provide meaningful movement, cover and sightlines.
- Destruction should create tactical changes, not merely decoration.
- Keep geometry and network relevance proportional to gameplay value.
- Use visibility, LOD and simplified collision where measurements justify them.
- Grow from compact test arenas toward larger environments only after core systems are measured.

## Visual identity

The chosen direction is grounded/semi-realistic environments with cel-shaded materials, outlines and clear color separation. Current procedural blockout visuals are temporary; the final asset, animation, lighting and audio production remains future work.

## Feature specifications

- [AI](systems/ai-system.md)
- [Weapons and soldier classes](systems/soldier-classes-weapons.md)
- [Vehicles](systems/vehicles.md)
- [Optional Potion Brawler](modes/potion-brawler.md)
