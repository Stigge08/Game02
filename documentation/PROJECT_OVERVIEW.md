# PROJECT OVERVIEW

## Browser-Based Multiplayer FPS/third person brawler

**Project status:** Planning
**Document purpose:** Master project plan, technical direction and mandatory development guidelines. Keep track of progress
**Primary development environment:** VS Code with GitHub Copilot
**Target platform:** Modern desktop web browsers

---

## Document navigation

- [Game design](GAME_DESIGN.md)
- [Development guidelines](DEVELOPMENT_GUIDELINES.md)
- [Technical architecture](TECHNICAL_ARCHITECTURE.md)
- [Project roadmap](PROJECT_ROADMAP.md)

**Before starting development, read all five project documents.** The [project roadmap](PROJECT_ROADMAP.md) is the source of truth for progress tracking.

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
4. **Physics-driven gameplay:** Objects and the environment should react naturally to player actions as ragdoll users and enemies.
5. **Structural destruction:** Destruction should affect the actual structure of the environment, not just swap an intact model for a damaged one.
6. **Visual clarity:** The art style should make players, enemies, weapons and important objects easy to distinguish.
7. **Incremental development:** Build small, testable features before combining them into larger systems.

---
