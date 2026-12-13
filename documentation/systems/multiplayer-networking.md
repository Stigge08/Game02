# Multiplayer and Networking

**Current stack:** Colyseus on Node.js over WebSocket. Shared protocol/state lives in `shared/`; client networking lives in `src/net/`.

## Current topology and behavior

- Client joins the `game` room; prototype capacity is up to 8 players.
- `practice` and `checkpoint` are separate one-human rooms for local solo playtesting. The server owns team assignment, AI, combat and round state. Bots replicate through the existing soldier pose and lifecycle bridge; private intent is not included in normal replication. The Sparring Range developer diagnostic can be requested only for bots belonging to that room's human occupant.
- `server/rooms/GameRoom.ts` orchestrates room lifecycle, state and messages.
- Server modules separate pose validation, hitscan, target simulation and box simulation.
- Client pose updates are sent at up to 20 Hz and only when changed; remote players are smoothed/interpolated.
- Server validates pose/movement and online weapon requests; owns online damage, target state, physical boxes/explosives, structural brick state and ragdoll triggers.
- Client can continue offline if the server is unavailable or connection drops; automatic reconnect/session recovery is not implemented.
- Remote blockout avatars use the same animated ragdoll rig as training targets. Clients derive/blend locomotion locally from accepted root poses and validated cosmetic movement/aim/equipment metadata; bone transforms are not streamed.
- There is no authentication/production security model. Temporary tunnel links are trusted testing only.

## Authority contract

**Client responsibilities:** input collection, local presentation, interpolation, requests, offline simulation and cosmetic effects.

**Server-authoritative online decisions:** accepted pose bounds/rates, shot validation and hits, health/death/respawn, target behavior/state, box/explosive outcomes, blast effects, structural brick integrity/support and ragdoll triggers (death, impulse, lifetime).

Never trust client-declared damage, victim IDs or final physical state. Validate origin/reach, rate, ownership, line of sight and action preconditions server-side.

## Existing module responsibilities

- `shared/protocol.ts`: wire messages/shared protocol and spawn definitions.
- `shared/gameState.ts`: shared state types.
- `src/net/networkClient.ts`: browser connection integration.
- `server/rooms/GameRoom.ts`: room orchestration.
- `server/rooms/poseValidation.ts`, `hitscan.ts`, `targetSim.ts`, `boxSim.ts`: validation and authoritative simulation boundaries.

Keep shared contracts browser/Node compatible and avoid leaking server-only state.

## Replication principles

- Replicate authoritative state/events; clients smooth presentation only.
- Online local boxes are kinematic/presentation obstacles following server snapshots; server simulation is canonical.
- Structural brick state must support late-join reconstruction: only changed bricks are replicated (`state.bricks`), and a `fracture` impact message lets clients launch local pieces. See [physics-destruction.md](physics-destruction.md).
- Falling fracture pieces and ragdoll bodies are simulated on each client from server-decided triggers; they never block gameplay.
- Cosmetic effects may be client-local when nonblocking and nonauthoritative.
- Player pose metadata includes crouching, grounded state, vertical velocity, aiming and equipped weapon (`-1` unarmed, `0..2` weapon slots). Optional fields preserve legacy fallbacks. The server validates field shapes/ranges, but these fields do not decide damage, ammunition, weapon ownership or movement legality. Targets publish server-owned yaw/pitch/aiming and their existing weapon slot.
- For confirmed player damage, the server sends only the horizontal attack bearing to the victim. The HUD rotates the cue relative to current view yaw; it does not receive an attacker position.
- Remote intent and target presentation update before the existing fixed physics step; rendering interpolates the resulting rig poses. Online presentation continues while the deploy menu is open without enabling local movement/fire input. Server-owned downed/revive and death/respawn events change presentation ownership; death bodies remain client-local.
- Introduce sequence/reconciliation/compatibility mechanisms only with concrete needs and documented semantics.

## Known gaps

- Automatic reconnect and session recovery.
- Lag compensation/rewind for hitscan.
- Complete native-input visual verification of player animation, including impaired transport and extreme support/aim cases.
- Production authentication, abuse prevention, monitoring and deployment hardening.
- Real network/load tests beyond in-process tests and temporary tunnel smoke testing.

## Validation

Automated tests cover protocol, validation, hitscan, simulations and room behavior (test presence is not a pass result). Perform a two-client browser scenario for join/leave, movement, shots, damage, death/respawn, grabs/throws/explosives, structural changes, latency simulation and late joining. Record actual commands and outcomes in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).
