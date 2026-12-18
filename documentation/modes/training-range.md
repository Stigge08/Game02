# Training Range

**Status:** Current playable default sandbox.

## Purpose

The Training Range is the main systems test environment for movement, weapons, bot combat, physical objects, explosives, class equipment and structural destruction. It replaces the separate Sparring Range and uses the existing server-backed room.

## Current experience

- WASD/mouse first-person movement with optional third-person camera view.
- Pushable, throwable and inspectable physics objects.
- Firearms, launcher rounds, hand grenades and class-specific equipment.
- A static ammunition station at the southwest edge of the range replenishes reserves and eligible explosives after 0.5 seconds in visible proximity.
- Fresh rooms place each human at a server-selected inherited Training Range spawn point. Respawns use the same shared spawn-point resolver and spawn set. Standard seeded sessions still add one teammate, two enemies and three mixed barrels at randomized, checked locations; starter bot classes are random. Humans share the teammate's side once training combat begins. The host can also add teammate/enemy bots and props at validated world positions; those sandbox placement actions are separate from player spawn selection.
- Buildings, cover, the gate and perimeter walls use fine brick grids that take firearm/explosive damage and can lose support. Falling pieces are nonblocking; settled rubble can be stood on or shot apart.
- Server-owned development scenarios for physics/stress/dummy/cover checks, legacy tuning export and isolated animation inspection.

## Training controls

- Press **T** once while deployed to open the panel with a real mouse cursor. Press **T** again or click **Close**, then click the range to recapture the mouse. Hold **Tab** to view the live scoreboard; release it to dismiss.
- Everyone has the full Deploy loadout picker: all classes, primary weapons, launchers, applicable optics, and each class's available equipment and deployables. Changing the server loadout while alive applies immediately and refills magazines, reserves and carried explosives, without restoring health or moving the player. Optic-only changes remain local.
- Both the Deploy and T views show the selected class and its equipment first, with the other classes below in their usual order.
- The host can add a **Teammate**, **Enemy**, **Enemy standing still**, **Mirror Player**, **Wooden barrel**, or **Explosive barrel**. These controls are available in both the official Training Range and imported Training Range maps. Choose a class or **Random** for soldiers. **Spawn ahead** finds the closest open placement in a fan in front of you. Repeat it without moving until there is no more space or you hit the item limit. **Place in world** arms a preview: after capturing the mouse, aim and left-click to place or right-click to cancel. The server validates both placement paths.
- **Freeze bots** holds the living bots' poses, movement, aim, and firing. They can still be damaged, downed, or killed. A standing enemy remains idle when the other bots are unfrozen.
- Both placement controls use the active map's playable bounds, including on imported and folder-official maps outside the legacy arena. A spot still needs clear, supported space for the whole item. Starting a new placement clears the previous placement notice.
- **Mirror Player** places a single marked, non-combat mirror. It copies each viewer's own movement, stance, aim and held weapon locally; it does not block movement or shots.
- **No enemies / Clear** removes all spawned bots, the mirror, and spawned barrels, including burning barrels. In imported maps this includes bots created from Bot-only spawn markers; it does not remove authored map assets, supplies, structures, or human players.
- The first player is the host. Control transfers when the host finally leaves; brief reconnects keep the host slot. The range supports eight bots and six spawned barrels of each kind.

## Entry

Run `npm start` and open the default game URL to join the `game` room. It supports up to eight humans. Old `?mode=practice` URLs open the default range. The old targets and dummy are available only in explicitly selected, server-authorized development fixtures, not the live range. Gameplay never falls back to an offline simulation.

## Code ownership

- Shared arena geometry and its `TRAINING_RANGE_MAP` display descriptor: `shared/arena.ts`; destructible structures: `shared/structures.ts`, `shared/fracture.ts`.
- Room behavior: `server/rooms/GameRoom.ts` in its default `range` mode.
- Training Range player spawn records and the shared assignment, eligibility and selection contract are in `shared/spawnPoints.ts`. `shared/protocol.ts` retains `SPAWN_POINTS` as a compatibility projection for existing callers and tests. Bot/prop placement choices and placement sizes remain in `shared/trainingRange.ts`.
- Training panel and client scene: `src/presentation/trainingMenu.ts`, `src/main.ts`.
- Shared gameplay rules are documented in the relevant [system pages](../INDEX.md).


## Map Editor authoring note

The local Map Editor's Training Range content check uses the unified **Spawn Point** marker only. Inherit from parent, Team 1 and Team 2 assignments are player-usable; Bot-only is a dedicated bot location and does not satisfy the Training Range player-spawn requirement. Legacy Player/Team/Bot spawn markers in imported custom-map files migrate to the unified Spawn Point type. The live Training Range uses the same authored spawn-point data as the objective modes, but its player eligibility rule is different: every authored Inherit, Team 1 or Team 2 spawn is available to Training Range players regardless of team ownership; Bot-only locations remain reserved for bots. Checkpoint and Base Destruction continue enforcing team-specific spawn assignments. Imported custom Training Range maps use their authored player spawns and Bot-only locations in a dedicated immutable server room. They start without the official Training Range starter boxes or barrels; the host can still add barrels through the Training controls. Custom Training Range sessions currently do not create the official fixed target roster; authored target markers are a future runtime entity.
