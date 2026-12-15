# Base Destruction

**Status:** Playable 2v2 on the full six-building-per-team graybox. The [archived proposal](../archive/base-destruction-pre-current-mode-audit.md) preserves earlier design choices.

Open **Base Destruction** in Deploy or use `?mode=base-destruction` on the existing game server. One human can start on Blue with one teammate bot and two Red bots. For a two-client test, open the same mode against the same server and have the second human join before the host deploys.

## Match rules

- The host starts the round by deploying and can choose **Restart round** from the results or Deploy menu. Restart resets the arena and returns players to Deploy; the host deploys again to start the next round. After the host's reservation expires or they leave permanently, another human takes over.
- Results show the winner or draw and both bases' final standing percentages. The host sees restart instructions; other players can return to Deploy while waiting for the host.
- On a win, the results camera orbits the winning base or frames a standing member of the winning team if their base fell. The HUD and Deploy stay out of the shot, but the results controls stay available. Leaving results restores the regular view. Draws keep the regular results view; reduced-motion preferences use a still victory shot.
- New humans take a bot slot on the team with fewer humans, preferring Red on ties. The server removes the bot without awarding a kill and inserts the human at the regular team spawn if eligible. The human does not inherit the bot's character state. A locked team cannot deploy a replacement human; that slot becomes playable next round.
- A disconnected human keeps their actor during the shared 30-second reconnect window. Reconnect recovers that slot. After final leave, a bot returns only if the team can still spawn and the round has not ended.
- The balance board shows each team's percentage of **attached structural bricks still standing across all six buildings**. Buildings have different brick counts, and neutral cover and perimeter walls do not count for either team. Damaged bricks remain in the count; destroyed and detached bricks do not. Engineers can repair surviving bricks on either team, but cannot restore lost percentage.
- Individual buildings and floors can collapse from insufficient support before the round-wide threshold. Their detached bricks count as structural loss. At **75% structural loss**, the server clears the rest of that base's structures and locks that team's respawns. The collapse removes cover and uses non-damaging cosmetic debris. It does not kill survivors. The other team wins when the locked team has no standing actors. If both bases fall, both teams are locked and the last team with standing actors wins; if neither has any in the same resolution update, the result is a draw.
- Like Training Range, destroyed bricks produce chips, while detached sections can stay together after a gentle tip or scatter after a hard landing. Settled rubble is solid, shootable cover, but it does not contribute to either base's standing percentage.
- Medic revive still works until the round ends. A team with only downed actors is eliminated if its base is already lost. Downed players on a locked team cannot use early respawn to give up a revivable life.

## Map and supplies

- Each side has a three-story HQ, two two-story towers, and three single-story buildings: an ammo depot, a medical depot, and an outpost. The layout is mirrored. The HQ façade pilot uses neutral concrete and steel with narrow team-colored opening trim. Its decorative panels are attached to individual bricks and disappear if their brick breaks. The other buildings still use their graybox art.
- Walk up the first HQ exterior flight without jumping while its steps and landing are intact. The assist uses the existing destructible treads, not a separate ramp collider. Other flights still require jumping.
- The green fixture replenishes a teammate's ammo after the normal resupply delay. The light fixture heals living teammates in range. Both need an unobstructed view of the supply, neither is available to enemies, and each shuts off when its roof loses all attached bricks or its fixture is destroyed. Restart restores buildings, supplies and explosive barrels.
- Buildings and cover use the shared damage and support-loss system with a 0.45 m target brick size. Finer breaches remove collision one brick at a time; the base standing percentage still counts attached bricks. Reinforced perimeter walls use slightly larger 0.6 m tiles that take more damage but can still be breached. The arena's movement limits remain separate from these walls.

## Bot limits

The bots fight and patrol ground approaches. The bot in each team's positive-X slot also patrols the first HQ stair landing, falling back to its ground route when the flight or landing is damaged enough to remove a brick. Bots do not climb other flights, deliberately attack bases, repair structures, or dynamically route through breaches.

## Code ownership

- Arena, `BASE_DESTRUCTION_MAP` display descriptor, base membership, spawns and threshold helpers: [`shared/baseDestruction.ts`](../../shared/baseDestruction.ts).
- Authoritative roster, collapse, lockout and result: [`server/rooms/GameRoom.ts`](../../server/rooms/GameRoom.ts).
- Balance board, navigation and result UI: [`src/presentation/playSession.ts`](../../src/presentation/playSession.ts).
