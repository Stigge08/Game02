# Solo Checkpoint

**Status:** Current playable round-based graybox prototype.

## Purpose

Solo Checkpoint is a one-human 2v2 round used to test a basic objective loop, team behavior and match feedback without requiring another player.

## Current rules

- One human joins as Blue; the server creates one Blue bot and two Red bots, making a 2v2 session.
- Deploy starts the round.
- Blue and Red contest the central capture point.
- A team captures the point by occupying it without an opposing team member contesting it. Capture takes two uninterrupted seconds.
- The owning team earns one point per second while it controls the uncontested point.
- First team to 60 points wins.
- After the round ends, the results dialog shows the winner, final score, and kills/deaths by actor. The host can restart from the dialog or the Deploy menu. Restart restores the checkpoint map and resets the round state.
- Both spawn areas have a repeatable ammunition station. Resupply uses the same proximity, visibility and capacity rules as the range.
- Bots use authored approach routes and the current basic sparring combat behavior; they do not dynamically plan routes through destroyed walls.
- A downed teammate bot can be revived by a Medic holding E within 2.5 m for three uninterrupted seconds. Bots share the human 15-second bleed-out window rather than dying after three seconds.

This is a solo playtest, not a human-versus-human match mode or a balance test.

## Entry

Start the local server and open the client with:

```text
?mode=checkpoint
```

The room requires the Node server but not a second PC or internet access.

## Code ownership

- Arena, spawns, authored bot routes, capture point and scoring rules: `shared/checkpoint.ts`.
- Mode ID/team definitions: `shared/playSession.ts`.
- Score/menu presentation: `src/presentation/playSession.ts`.
- Authoritative team assignment, bots, round start/restart and room lifecycle: `server/rooms/GameRoom.ts` (`CheckpointRoom`).
- Replicated round state: `shared/gameState.ts` and `shared/protocol.ts`.
