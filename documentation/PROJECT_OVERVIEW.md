# Project Overview

**Project:** Blockout — browser-based multiplayer FPS prototype  
**Target:** Modern desktop browsers  
**Current state:** Playable technical prototype with offline sandbox and a developing multiplayer slice; not released or feature-complete.

## Vision

Build a browser FPS inspired by large-scale military shooters, with physics-driven interactions, meaningful structural destruction, online multiplayer and grounded environments presented through semi-realistic cel-shading. Grow from small test arenas toward larger environments only as technical foundations prove stable.

## Core pillars

1. **Responsive, readable combat** — movement, weapons and feedback should be understandable and testable.
2. **Physical interaction** — world objects react within bounded simulation costs.
3. **Meaningful destruction** — structural damage changes cover/routes, not merely visuals.
4. **Multiplayer consistency** — important shared outcomes are authoritative and clients reconstruct relevant state.
5. **Replaceable technology boundaries** — rendering, physics, networking, AI and presentation should be replaceable without rewriting core rules.
6. **Performance-aware growth** — measure before scaling bodies, players, map size or effects.
7. **Incremental delivery** — keep the sandbox runnable and implement small verified slices.

## Scope

The current core is an FPS sandbox and multiplayer prototype. Potion Brawler is a separate optional concept, not a current core mode. AI soldiers, vehicles, teams/objectives, capture modes, large maps, production deployment and a full animation/audio layer remain future work unless the implementation tracker explicitly says otherwise.

## Constraints

- Browser delivery and TypeScript are the current baseline.
- Prefer free tools/assets; verify and record licenses and attribution.
- Keep gameplay rules independent from renderer-specific objects and UI where practical.
- Consider authority, object limits and performance before adding features.
- Do not adopt dependencies or abstractions without a concrete need.

## Navigation

Start at [INDEX](INDEX.md). Current status is [IMPLEMENTATION](../IMPLEMENTATION.md); sequencing is in [PROJECT_ROADMAP](PROJECT_ROADMAP.md).
