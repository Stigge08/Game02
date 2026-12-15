# Sparring Range

**Status:** Archived. The playable room was replaced by the unified [Training Range](../modes/training-range.md). The following describes the retired room.

## Purpose

Sparring Range adds basic soldier opponents and teammates to a Training Range-like test session. It is intended for quick combat and bot-behavior checks, not team-balance testing.

## Current rules

- One human player per room.
- Spawn teammate or enemy bots from the Deploy menu.
- Maximum of three active bots.
- Teammate bots attempt to follow the human player; enemy bots patrol and engage using the current basic sparring behavior.
- Bots use server-owned actor state, movement/combat decisions and normal damage/death lifecycle.
- Downed bots share the human 15-second bleed-out window. Only a Medic can revive a teammate: hold E within 2.5 m for three uninterrupted seconds.
- The development-only sparring diagnostic can show a bot's current intent and whether an opponent is visible.
- Training targets are not part of this room's firing target set.
- The shared Training Range ammunition station is available to players and bots under the same refill rules; bots do not seek it out.

Advanced navigation, dynamic pathfinding through destruction, tactical cover selection and squad coordination are not implemented.

## Entry

Start the local server and open the client with:

```text
?mode=practice
```

This room requires the Node server but not a second PC or internet access.

## Code ownership

- Mode ID and authored patrol points: `shared/playSession.ts`.
- URL/menu behavior and bot controls: `src/presentation/playSession.ts`.
- Bot decision logic: `server/rooms/sparringBrain.ts`.
- Room limits, bot lifecycle, authority and simulation: `server/rooms/GameRoom.ts` (`PracticeRoom`).
- Current AI scope: [AI system](../systems/ai-system.md).
