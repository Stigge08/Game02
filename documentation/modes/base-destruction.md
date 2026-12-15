# Base Destruction

**Status:** Playable 2v2 graybox. The [archived proposal](../archive/base-destruction-pre-current-mode-audit.md) preserves the larger map and later features.

Open **Base Destruction** in Deploy or use `?mode=base-destruction` on the existing game server. One human can start on Blue with one teammate bot and two Red bots. For a two-client test, open the same mode against the same server and have the second human join before the host deploys.

## Match rules

- The host starts the round by deploying and can choose **Restart round** from the results or Deploy menu. Restart resets the arena and returns players to Deploy; the host deploys again to start the next round. After the host's reservation expires or they leave permanently, another human takes over.
- Results show the winner or draw and both bases' final standing percentages. The host sees restart instructions; other players can return to Deploy while waiting for the host.
- On a win, the results camera orbits the winning base or frames a standing member of the winning team if their base fell. The HUD and Deploy stay out of the shot, but the results controls stay available. Leaving results restores the regular view. Draws keep the regular results view; reduced-motion preferences use a still victory shot.
- New humans take a bot slot on the team with fewer humans, preferring Red on ties. The server removes the bot without awarding a kill and inserts the human at the regular team spawn if eligible. The human does not inherit the bot's character state. A locked team cannot deploy a replacement human; that slot becomes playable next round.
- A disconnected human keeps their actor during the shared 30-second reconnect window. Reconnect recovers that slot. After final leave, a bot returns only if the team can still spawn and the round has not ended.
- The balance board shows each team's percentage of **attached structural bricks still standing across both buildings**. The buildings have equal brick counts, so destroying one intact building leaves the team at 50% without locking respawns. Damaged bricks remain in the count; destroyed and detached bricks do not. Engineers can repair surviving bricks on either team, but cannot restore lost percentage.
- At **75% structural loss**, the server clears the rest of that base's structures and locks that team's respawns. The collapse removes cover and uses non-damaging cosmetic debris. It does not kill survivors. The other team wins when the locked team has no standing actors. If both bases fall, both teams are locked and the last team with standing actors wins; if neither has any in the same resolution update, the result is a draw.
- Like Training Range, destroyed bricks produce chips, while detached sections fall together and can shatter on hard landings. Debris uses the active map's brick geometry.
- Medic revive still works until the round ends. A team with only downed actors is eliminated if its base is already lost. Downed players on a locked team cannot use early respawn to give up a revivable life.

## Test map and limits

Each side has a central shelter, a second destructible shelter on its flank closer to midfield, and a standard ammo locker. The layout is mirrored across teams. The mode uses existing infantry combat, fracture, repair, resupply and session recovery. Bots fight and follow fixed routes; they do not deliberately attack bases, repair structures or dynamically navigate breaches. The six-building bases, dedicated team supply buildings, advanced bot objectives, and human replacement in existing bot modes are deferred.

## Code ownership

- Arena, `BASE_DESTRUCTION_MAP` display descriptor, base membership, spawns and threshold helpers: [`shared/baseDestruction.ts`](../../shared/baseDestruction.ts).
- Authoritative roster, collapse, lockout and result: [`server/rooms/GameRoom.ts`](../../server/rooms/GameRoom.ts).
- Balance board, navigation and result UI: [`src/presentation/playSession.ts`](../../src/presentation/playSession.ts).
