# Authoritative match scoreboard

Hold Tab during gameplay, use the touch hold control, or open the scoreboard from Deploy. Training Range groups its session roster by Blue, Red and Unassigned, using the current server team assignment. The session summary counts humans and bots separately. Checkpoint shows team capture scores separately from personal contribution scores. Base Destruction shows standing integrity against the initial totals for the active map. Player and bot labels use stable session IDs because the game has no replicated display names.

Training Range marks a downed actor and shows the remaining server bleed-out time. An enemy down immediately awards a kill and its points. Clearing a bot does not grant another kill.

In Training Range, open Deploy and choose **View Match Scoreboard**. Use **Join Blue Team** or **Join Red Team** to switch while standing. An unassigned player joins Blue first. The server updates your team in place and preserves your session stats. Both the host and guests can switch. Soldier models, including your third-person model and Training Range mirror, take the new team color when the server confirms the change.

## What earns credit

| Stat | Server attribution |
|---|---|
| Kills and deaths | The hostile actor receives the kill when the enemy is downed. If a revive succeeds, the attacker keeps the kill and loses 25% of its point award. Deaths count on bleed-out or early respawn. |
| Assists | Other hostile attackers who applied damage during the ten seconds before the down get one assist on confirmed death. A revive clears the hit history without awarding assists. |
| Damage | Effective health lost after protection and the zero-health clamp. Self damage, friendly damage, range target fixtures and hits on already downed actors earn no credit. |
| Healing | Effective health restored by a deployed medical pack to another eligible player. Fixed stations, overheal and self-healing earn no points. |
| Revives | One event after a successful revive. Interrupted attempts earn nothing. |
| Ammo | Actual units added to reserves or carried explosive inventory by another player's crate. For this policy one round or carried explosive counts as one unit. Station and self-resupply earn nothing. |
| Repairs | Integrity restored to friendly bricks or friendly or player-owned sentries. Neutral and hostile bricks earn nothing. |
| Checkpoint | Occupants share newly earned team capture points equally. Each eligible occupant at a completed capture records one capture. Contests, partial captures and mere proximity earn nothing. |
| Base Destruction | Actual damage to directly hit enemy bricks, capped by both the applied damage and the brick's remaining integrity. Automatic detachment does not earn extra credit. |

Training Range accepts another unassigned player as a support recipient. Objective modes require a teammate for credit. The score weights live in [contributionScore.ts](../../server/application/contributionScore.ts). The server sums weighted raw values and floors the total. These points have no effect on the modes' win conditions.

Player stats replicate with the existing room schema and survive respawn and same-session recovery. Starting a new objective round resets all contributions. The server freezes a separate roster on round end so later joins, departures and menu navigation cannot alter it. The Checkpoint results dialog reads the same frozen rows as the live scoreboard. Base Destruction shows the outcome and frozen rows on the scoreboard. Training Range has no competitive outcome or final roster. Ping is omitted.

For owner acceptance, compare the live values on two clients and repeat on an official and an imported map. Check successful and interrupted support actions, reconnect, round restart, and the desktop and phone layouts. Restart the server and reload both clients together for the replicated schema change.
