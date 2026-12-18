# Checkpoint

**Status:** Current playable round-based graybox prototype.

## Purpose

Checkpoint is a 2v2 capture round that works solo or with up to four humans. Open the same mode against the same server to join a room with an open slot.

## Current rules

- The first human joins Blue as host and three bots fill the remaining slots. New humans join the team with fewer humans, preferring Red on ties. The server removes the replaced bot without awarding a kill or transferring its state.
- The host starts the round by deploying. A disconnect reserves the same slot for 30 seconds; on final leave, an open slot is backfilled by a bot if the round hasn't ended. If the host leaves permanently, another human takes over.
- Blue and Red contest the central capture point.
- A team captures the point by occupying it without an opposing team member contesting it. Capture takes two uninterrupted seconds.
- An uncontested point only scores while at least one standing member of the owning team is inside it. One teammate scores at 1 point per second, two at 1.5, and three or more at the cap of 2. Downed players neither capture, contest, nor contribute to the scoring rate. An empty point keeps its current owner but stops scoring.
- The server updates capture and scoring during active rounds whether or not any bot slots are occupied, on both built-in and authored maps.
- First team to 60 points wins.
- After the round ends, the results dialog shows the winner, final score, and kills/deaths by actor. The host can restart from the dialog or the Deploy menu. Players who join after the result wait in Deploy until restart restores the map and roster and resets the round state.
- Both spawn areas have a repeatable ammunition station. Resupply uses the same proximity, visibility and capacity rules as the range.
- Spawn screens, roofs, dividers and perimeter walls are destructible, as is the thinner east shortcut. Restart restores all structural bricks; breaking walls does not change the arena limits.
- Bots use authored approach routes and the current basic sparring combat behavior; they do not dynamically plan routes through destroyed walls.
- A downed teammate bot can be revived by a Medic holding E within 2.5 m for three uninterrupted seconds. Bots share the human 15-second bleed-out window rather than dying after three seconds.

## Custom runtime maps

- Import a Map Editor JSON file from Deploy while viewing Checkpoint. A custom map requires exactly one capture objective and at least one player-usable spawn assigned to each team, directly or through an owning group. Unassigned spawns may be extras but cannot meet that minimum.
- The server constructs the capture point from the authored position, radius and occupancy height. Scoring duration and first-to-60 rules remain the shared Checkpoint rules.
- Team-owned Blender-authored structural profiles use the same server-side damage/collider system and replicate their component visibility to clients. Authored ammo and medical supplies can be placed; team assignment restricts use where configured.
- Authored bounds are enforced by the server. Custom rooms are immutable after creation; import an edited JSON file to start a new session.
- Bots use direct authored-spawn-to-objective approaches in custom maps. Full navigation around arbitrary obstacles and destroyed structures remains future AI work.

## Entry

Start the local server and open the client with:

```text
?mode=checkpoint
```

The room requires the Node server but not a second PC or internet access.

## Code ownership

- Arena, `CHECKPOINT_MAP` display descriptor, spawns, authored bot routes, capture point and scoring rules: `shared/checkpoint.ts`.
- Mode ID/team definitions: `shared/playSession.ts`.
- Score/menu presentation: `src/presentation/playSession.ts`.
- Authoritative team assignment, bots, round start/restart and room lifecycle: `server/rooms/GameRoom.ts` (`CheckpointRoom`).
- Replicated round state: `shared/gameState.ts` and `shared/protocol.ts`.
