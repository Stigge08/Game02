# Training Range

**Status:** Current playable default sandbox.

## Purpose

The Training Range is the main systems test environment for movement, weapons, targets, physical objects, explosives, class equipment and structural destruction. It always uses the existing server-backed room.

## Current experience

- WASD/mouse first-person movement with optional third-person camera view.
- Pushable, throwable and inspectable physics objects.
- Firearms, launcher rounds, hand grenades and class-specific equipment.
- Moving/firing training targets plus a stationary non-firing practice dummy.
- Brick-grid structures that take firearm/explosive damage and lose support; detached fracture pieces are local, nonblocking presentation.
- Server-owned development scenarios for physics/stress/dummy/cover checks, legacy tuning export and isolated animation inspection.

Training targets are test actors, not tactical soldier bots. Use Sparring Range or Solo Checkpoint to test bot combat.

## Entry

Run `npm start` and open the default game URL to join the `game` room. It supports up to eight players. Development fixtures use `?scenario=<id>` with server authorization; gameplay never falls back to an offline simulation.

## Code ownership

- Shared arena geometry: `shared/arena.ts`, `shared/structures.ts`, `shared/fracture.ts`.
- Room behavior: `server/rooms/GameRoom.ts` in its default `range` mode.
- Client scene and sandbox composition: `src/main.ts`.
- Shared gameplay rules are documented in the relevant [system pages](../INDEX.md).
