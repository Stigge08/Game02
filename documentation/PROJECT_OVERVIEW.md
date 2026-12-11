# Project Overview

**Project:** Blockout — browser-based multiplayer FPS prototype  
**Current stage:** Technical sandbox / gameplay prototype  
**Target platform:** Modern desktop browsers  
**Primary goal:** Evolve a small, performant browser FPS sandbox into a modular multiplayer game through incremental, testable systems.

## Vision

Build a first-person shooter inspired by the scale and tactical feel of large military shooters, with physics-driven interactions, support-aware structural destruction, online play and a grounded semi-realistic cel-shaded visual identity.

The prototype begins with small arenas and placeholder content. Larger maps, deeper gameplay, tactical AI, vehicles and additional modes are future ambitions, not current delivered scope.

## Design pillars

1. **Performance-conscious:** measure expensive systems and bound simulation, debris and network work.
2. **Multiplayer-aware:** define authority and replication when designing gameplay systems.
3. **Modular and replaceable:** isolate renderer, physics, transport and domain/gameplay responsibilities behind seams where practical.
4. **Meaningful physics and destruction:** interactions should affect world state and gameplay routes, not only visuals.
5. **Readable combat:** distinguish players, targets, weapons and interactable objects clearly.
6. **Incremental delivery:** prefer small verified slices over broad rewrites.

## Scope

### Core prototype
- First-person movement, camera and weapon sandbox.
- Core Rapier physics: rigid objects, player/character collision, projectiles, explosives, structural damage, debris and ragdolls.
- Destruction integrated with movement, cover, debris and ragdoll reactions through the same fixed-step authority.
- Colyseus-based multiplayer experiment with server-authoritative combat/objects.
- Procedural blockout arena and stylized rendering.

### Future scope
- Tactical soldier AI, class/loadout progression, teams/objectives and match flow.
- Vehicles and larger environments.
- Character animation and polished assets.
- Optional independent game modes.

## Non-goals for the current phase

- Production-ready live service, authentication or matchmaking.
- Large open-world streaming.
- Full engineering-grade structural simulation.
- Premature generalized plugin/ECS architecture.

## Navigation

- [Documentation index](INDEX.md)
- [Game design](GAME_DESIGN.md)
- [Technical architecture](TECHNICAL_ARCHITECTURE.md)
- [Development guidelines](DEVELOPMENT_GUIDELINES.md)
- [Roadmap](PROJECT_ROADMAP.md)
- [Verified implementation inventory](../IMPLEMENTATION.md)
