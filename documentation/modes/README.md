# Play Modes

This folder is the documentation home for every selectable play experience. It describes gameplay intent and points to the source files that own the actual rules.

## Current modes

| Mode | Entry | Experience |
|---|---|---|
| [Training Range](training-range.md) | Default | Physics, weapons and destruction sandbox with host-controlled bots and props |
| [Checkpoint](solo-checkpoint.md) | `?mode=checkpoint` | 2v2 capture round with human replacement of bots |
| [Base Destruction](base-destruction.md) | `?mode=base-destruction` | Mirrored 2v2 destruction round with human replacement of bots |

Every mode uses the same server-backed gameplay path with a local or remote endpoint. Checkpoint and Base Destruction allow up to four humans, and Training Range up to eight.

## Where modes are defined in code

There is no single mode-definition file. The current implementation is intentionally split by responsibility:

| Responsibility | Source of truth |
|---|---|
| Mode IDs, team type/helper and Sparring patrol points | `shared/playSession.ts` |
| Training spawn choices and limits | `shared/trainingRange.ts` |
| Checkpoint map, spawn points, bot routes, capture point and scoring rules | `shared/checkpoint.ts` |
| Base Destruction map, structural ownership, spawn points and collapse threshold | `shared/baseDestruction.ts` |
| Mode-specific map display metadata | `shared/arena.ts` (`TRAINING_RANGE_MAP`), `shared/checkpoint.ts` (`CHECKPOINT_MAP`), and `shared/baseDestruction.ts` (`BASE_DESTRUCTION_MAP`) — each stays beside its map definition |
| URL parsing, Deploy-menu navigation and map-selection presentation | `src/presentation/playSession.ts` |
| Isolated 3D map preview built from shared map geometry | `src/presentation/mapPreview.ts` |
| Room registration and room lifecycle | `server/app.config.ts` |
| Authoritative mode behavior, bots, teams and round lifecycle | `server/rooms/GameRoom.ts` |
| Client scene/network composition | `src/main.ts` |

Do not add another mode registry or duplicate scoring/map rules in documentation. Update the matching mode page when user-facing behavior changes, and update this table only if code ownership changes.

## Future ideas

Unapproved or unimplemented concepts belong in [the archive](../archive/README.md), not in the active mode list. Promote an archived concept only after the project owner chooses to pursue it.
