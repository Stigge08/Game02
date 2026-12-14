# Project Overview

## What the project is

Blockout is a desktop-browser first-person shooter prototype focused on readable combat, physical interaction, destructible environments and multiplayer experimentation.

The current game is a working sandbox with three selectable experiences: Training Range, Sparring Range and Solo Checkpoint. It is not yet a full Battlefield-style match game or a production multiplayer service.

## Current foundations

- TypeScript/Vite browser client using Three.js rendering and Rapier physics.
- Colyseus/Node server for shared online rooms and one-human bot playtest rooms.
- Cross-runtime gameplay contracts and rules in `shared/`.
- Physical props, firearms/projectiles, explosives, brick-grid destruction, ragdolls and class equipment.
- Automated tests colocated with client, server and shared modules.

## Direction

Continue developing a readable, performance-conscious FPS. Prioritize correctness and integration of movement, combat, physics/destruction and server authority before expanding into large maps, vehicles or production services.

The game should grow through small, independently testable slices. Keep optional or speculative modes separate from the current core.

## Out of scope for the current prototype

Production matchmaking/authentication, durable server-restart/cross-device recovery, large-world streaming, vehicles and a complete human-versus-human match experience are not implemented. Bounded live-room and same-tab reload recovery are supported. See [IMPLEMENTATION.md](../IMPLEMENTATION.md) for current evidence and [PROJECT_ROADMAP.md](PROJECT_ROADMAP.md) for sequencing.
