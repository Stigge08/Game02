# Game Design

## Document navigation

- [Project overview](PROJECT_OVERVIEW.md)
- [Development guidelines](DEVELOPMENT_GUIDELINES.md)
- [Technical architecture](TECHNICAL_ARCHITECTURE.md)
- [Project roadmap](PROJECT_ROADMAP.md)

For project vision, see the [project overview](PROJECT_OVERVIEW.md#1-project-vision). For weapon, map, visual and audio tasks and their progress, see the [project roadmap](PROJECT_ROADMAP.md#3-development-roadmap).

## Destruction design

Structural destruction is one of the defining features of the project. It should be designed as a core gameplay system rather than added as a visual effect later.

### Structural behaviour

The destruction system should eventually support:

- Walls being damaged and breached.
- Structural supports being weakened or destroyed.
- Floors and roofs collapsing when their support is removed.
- Buildings partially collapsing.
- Debris affecting the surrounding environment.
- Explosions damaging multiple connected components.
- Destruction changing available routes and cover.

## Map design

### Map design principles

- Maps should support interesting combat and movement.
- Destruction should create new routes and tactical opportunities.
- Cover should be meaningful and interact with destruction.
- Avoid unnecessary geometry and excessive detail.
- Use level-of-detail systems where appropriate.
- Use visibility and occlusion techniques to reduce rendering costs.
- Consider network relevance when deciding which world objects need synchronization.

## Visual identity

The chosen direction is **semi-realistic cel-shading**.

The environments should feel grounded and inspired by modern military shooters, while the rendering style should provide clear shapes, readable colours and stylized lighting.
