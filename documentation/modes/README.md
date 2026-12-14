# Play Modes

This folder is the documentation home for every selectable play experience. It describes gameplay intent and points to the source files that own the actual rules.

## Current modes

| Mode | Entry | Experience |
|---|---|---|
| [Training Range](training-range.md) | Default | Physics, weapons, targets and destruction sandbox |
| [Sparring Range](sparring-range.md) | `?mode=practice` | One human with manually spawned teammate/enemy bots |
| [Solo Checkpoint](solo-checkpoint.md) | `?mode=checkpoint` | One human and three bots in a 2v2 capture round |
| [Base Destruction](base-destruction.md) | `?mode=base-destruction` | Mirrored 2v2 destruction round with human replacement of bots |

Every mode uses the same server-backed gameplay path with a local or remote endpoint. Sparring Range and Solo Checkpoint each allow one human; Base Destruction allows up to four humans and Training Range up to eight.

## Where modes are defined in code

There is no single mode-definition file. The current implementation is intentionally split by responsibility:

| Responsibility | Source of truth |
|---|---|
| Mode IDs, team type/helper and Sparring patrol points | `shared/playSession.ts` |
| Checkpoint map, spawn points, bot routes, capture point and scoring rules | `shared/checkpoint.ts` |
| Base Destruction map, structural ownership, spawn points and collapse threshold | `shared/baseDestruction.ts` |
| URL parsing, Deploy-menu navigation and mode-specific UI | `src/presentation/playSession.ts` |
| Room registration and room lifecycle | `server/app.config.ts` |
| Authoritative mode behavior, bots, teams and round lifecycle | `server/rooms/GameRoom.ts` |
| Client scene/network composition | `src/main.ts` |

Do not add another mode registry or duplicate scoring/map rules in documentation. Update the matching mode page when user-facing behavior changes, and update this table only if code ownership changes.

## Future ideas

Unapproved or unimplemented concepts belong in [the archive](../archive/README.md), not in the active mode list. Promote an archived concept only after the project owner chooses to pursue it.
