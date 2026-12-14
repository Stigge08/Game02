# Soldier and Bot AI

## Current implementation

The current bot system is a small server-owned sparring prototype, not a full tactical AI framework.

- `server/rooms/sparringBrain.ts` contains the shared decision logic used by Sparring Range and Solo Checkpoint.
- `server/rooms/GameRoom.ts` owns bot creation, team assignment, actor lifecycle, simulation and authoritative firing.
- Sparring Range allows the human player to spawn up to three teammate/enemy bots. Teammates attempt to follow the player; enemies use authored patrol behavior and engage visible opponents.
- Solo Checkpoint creates three bots to complete a 2v2 session. Bots follow authored approach routes and contest the objective.
- The current behavior includes field-of-view and line-of-sight checks, delayed target acquisition, short last-seen memory and the existing soldier weapon/damage lifecycle.
- Developer-only Sparring diagnostics can display a bot's current intent and whether an opponent is visible.
- Training targets are separate test actors, not soldier bots.

The current bot implementation does not provide dynamic pathfinding through destructible geometry, advanced cover selection, squad coordination, climbing/mantling, hearing-based perception or tactical use of class equipment.

The Settings slider labelled **Bot difficulty** currently scales damage from target-fired weapons against the local player. It is not a full AI difficulty profile and does not change sparring bot intelligence.

## Future direction

When expanding AI, build on the current brain and room integration rather than replacing it wholesale.

- Keep perception, decision/intent and action execution distinct.
- Bots must act on information they have actually perceived; no hidden-position tracking or firing through cover.
- Reuse player movement, weapons, damage, interaction and equipment rules.
- Keep online decisions and outcomes server-authoritative.
- Add navigation, cover, squad behavior and additional difficulty profiles only when a playable scenario requires them.
- Keep debug information development-only and read-only.
- Bound bot count, decision frequency, perception queries and diagnostic traffic.

## Source ownership

- Decision logic: `server/rooms/sparringBrain.ts`.
- Room behavior and bot lifecycle: `server/rooms/GameRoom.ts`.
- Mode IDs/team helpers/patrol points: `shared/playSession.ts`.
- Checkpoint routes: `shared/checkpoint.ts`.
- Mode descriptions: [Sparring Range](../modes/sparring-range.md) and [Solo Checkpoint](../modes/solo-checkpoint.md).

Detailed implementation status and verification evidence belong in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).
