# Game Design

This document owns high-level gameplay intent. Current delivery status belongs in [IMPLEMENTATION.md](../IMPLEMENTATION.md), and playable mode rules belong in [modes/](modes/README.md).

## Core experience

A desktop-browser FPS sandbox where gunplay, physical objects, explosives and structural destruction interact in a readable, bounded simulation. The current build supports solo sandbox play, bot sparring and a small solo checkpoint round.

## Design pillars

- **Readable combat:** clear silhouettes, weapon feedback and useful HUD information.
- **Physical consequences:** objects, explosives, ragdolls and structures respond through coherent simulation rules.
- **Meaningful destruction:** damage and support loss change cover and movement routes, not just appearance. Structures are destructible by design; stronger structures resist more damage instead of being invulnerable.
- **Multiplayer consistency:** online gameplay outcomes are decided by the server; clients present and interpolate the result.
- **Performance by design:** bound bodies, debris, lifetimes, simulation work and network updates.
- **Incremental development:** build on existing systems and validate each slice before expanding scope.

## Maps and modes

The Training Range is the systems sandbox, including manually configured teammate/enemy bot scenarios. Solo Checkpoint is the first round-based graybox: two teams contest a central point in a compact arena, with bots filling the remaining roster. The current mode rules and source ownership are listed in [modes/README.md](modes/README.md).

## Visual direction

The current prototype uses procedural blockout geometry, cel-shaded materials and outlines. This is a working visual style, not final production art. Character/weapon models, animation polish, lighting, effects and audio remain areas for iteration.

## Scope discipline

Do not treat archived concepts, roadmap ideas or future-facing system sections as implemented features. New mode or system ideas should reuse the existing gameplay, physics and networking foundations rather than fork them.
