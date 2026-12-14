# Training Range

**Status:** Current playable default sandbox.

## Purpose

The Training Range is the main systems test environment for movement, weapons, targets, physical objects, explosives, class equipment and structural destruction. It can be used offline or as the shared online room.

## Current experience

- WASD/mouse first-person movement with optional third-person camera view.
- Pushable, throwable and inspectable physics objects.
- Firearms, launcher rounds, hand grenades and class-specific equipment.
- Moving/firing training targets plus a stationary non-firing practice dummy.
- Brick-grid structures that take firearm/explosive damage and lose support; detached fracture pieces are local, nonblocking presentation.
- Developer-only asset placement, physics stress tools, tuning presets and animation inspection.

Training targets are test actors, not tactical soldier bots. Use Sparring Range or Solo Checkpoint to test bot combat.

## Entry

The default game URL opens Training Range. Add `?online=1` to join the shared `game` room. The online room supports up to eight players in the current prototype.

## Code ownership

- Shared arena geometry: `shared/arena.ts`, `shared/structures.ts`, `shared/fracture.ts`.
- Room behavior: `server/rooms/GameRoom.ts` in its default `range` mode.
- Client scene and sandbox composition: `src/main.ts`.
- Shared gameplay rules are documented in the relevant [system pages](../INDEX.md).
