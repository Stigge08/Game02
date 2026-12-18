# Base Destruction

**Status:** Playable 2v2 on the full six-building-per-team map. The [archived proposal](../archive/base-destruction-pre-current-mode-audit.md) preserves earlier design choices.

Open **Base Destruction** in Deploy or use `?mode=base-destruction` on the existing game server. One human can start on Blue with one teammate bot and two Red bots. For a two-client test, open the same mode against the same server and have the second human join before the host deploys.

## Match rules

- The host starts the round by deploying and can choose **Restart round** from the results or Deploy menu. Restart resets the arena and returns players to Deploy; the host deploys again to start the next round. After the host's reservation expires or they leave permanently, another human takes over.
- Results show the winner or draw and both bases' final standing percentages. The host sees restart instructions; other players can return to Deploy while waiting for the host.
- On a win, the results camera orbits the winning base or frames a standing member of the winning team if their base fell. The HUD and Deploy stay out of the shot, but the results controls stay available. Leaving results restores the regular view. Draws keep the regular results view; reduced-motion preferences use a still victory shot.
- New humans take a bot slot on the team with fewer humans, preferring Red on ties. The server removes the bot without awarding a kill and inserts the human at the regular team spawn if eligible. The human does not inherit the bot's character state. A locked team cannot deploy a replacement human; that slot becomes playable next round.
- A disconnected human keeps their actor during the shared 30-second reconnect window. Reconnect recovers that slot. After final leave, a bot returns only if the team can still spawn and the round has not ended.
- The balance board shows each team's percentage of **attached structural bricks still standing across all six buildings**. Buildings have different brick counts. Window panes, neutral cover and perimeter walls do not count for either team. Damaged structural bricks remain in the count; destroyed and detached bricks do not. Engineers can repair surviving bricks on either team, but cannot restore lost percentage.
- Individual buildings and floors can collapse from insufficient support before the round-wide threshold. Their detached bricks count as structural loss. At **75% structural loss**, the server clears the rest of that base's structures and locks that team's respawns. The collapse removes cover and uses non-damaging cosmetic debris. It does not kill survivors. The other team wins when the locked team has no standing actors. If both bases fall, both teams are locked and the last team with standing actors wins; if neither has any in the same resolution update, the result is a draw.
- Like Training Range, small isolated stubs left by a breach or collapse break apart so players won't catch on them. Small detached groups and scattered bricks from hard landings are nonblocking debris. Larger sections that settle intact are solid, shootable cover, but do not contribute to either base's standing percentage.
- Medic revive still works until the round ends. A team with only downed actors is eliminated if its base is already lost. Downed players on a locked team cannot use early respawn to give up a revivable life.

## Map and supplies

- Each side has a radar-command HQ, two two-story towers, and three single-story buildings: an ammo depot, a medical depot, and an outpost. The original modular kit still provides ribbed metal on towers, olive slats at ammo depots, and pale enameled panels at medical depots.
- The two field outposts share one [Blender-authored building](../production/assets-and-licenses.md#blender-first-destructible-buildings) with lime-plastered walls, an exposed brick base, and dark timber under the clay-tiled gable roof and side canopy. The front entrance and open sides remain clear. Small front and rear unit plates show the team color, separate from the yellow hazard markings and neutral building materials. Structure and attached art come from the same scene and use the same brick damage and support rules as the other buildings.
- Both HQs use one mirrored [Blender-authored Radar HQ](../production/assets-and-licenses.md#blender-first-destructible-buildings) in the Field Outpost style. The main bay stays open under an asymmetric clay-tiled roof with the radar on the long pitch. The west service tower still meets the eave. Warm plaster, a brick plinth, dark timber, and small team plates replace the old kit finish. The radar and other details follow their parent bricks.
- The two-story office is centered against the back of the bay. The sheltered front door serves the ground floor. A west-to-east exterior stair runs along the rear wall to a guarded landing and the open second-floor doorway. Its sloped destructible core supports ordinary walking without jumping or a special movement assist. The second floor has front and rear observation windows. A separate office terrace has low masonry cover and an opening on the east side for the ladder; the tiled bay roof is not the ladder destination.
- **Office ladder:** Face the rungs and walk forward (**W**) to mount at ground level. Hold **W** to climb onto the terrace. At the top, face in toward the terrace and back toward the opening (**S**) to mount for descent. Release the movement keys to hold position, or press **Space** to let go. The room validates the approach, sweeps movement while mounted, and releases climbers if required ladder or landing bricks break. The watchtower ladders are still decorative.
- Both HQ office floors and the rear observation window of each outpost use the same breakable glass. The first shot stops at the glass and shatters it; follow-up shots can pass above the sill. Blasts can also shatter panes. The frames and sills take damage independently. Shards are cosmetic, and pane loss does not reduce a base's standing percentage. A round restart restores the panes.
- Each team has one static ammo locker under the front-west corner of its radar HQ roof and one in its ammo depot. The HQ's L-shaped cover shields the locker from the center lane and the east side, leaving the rear open for resupply. Lockers replenish teammates' ammo after the normal resupply delay and require a clear line of sight. When the main bay or ammo depot loses all attached roof bricks, its locker disappears in a cosmetic explosion and stops blocking movement and shots. The medical fixture still heals living teammates and shuts off if its roof or fixture is lost. Restart restores buildings, supplies and explosive barrels.
- Buildings and cover use the shared damage and support-loss system with a 0.45 m target brick size. Finer breaches remove collision one brick at a time; the base standing percentage still counts attached bricks. Reinforced perimeter walls use slightly larger 0.6 m tiles that take more damage but can still be breached. The arena's movement limits remain separate from these walls.

## Custom runtime maps

- Import a Map Editor JSON file from Deploy while viewing Base Destruction. Each team needs at least one player-usable spawn assigned directly or through an owning group and at least one assigned Blender-authored structural asset with integrity-bearing components. Unassigned spawns may be extras but cannot meet that minimum.
- A Blender asset with a generated `.structure.ts` profile becomes a destructible building automatically when placed and assigned a team. All non-pane components from every Team 1 or Team 2 building contribute to that team's single standing total; panes and attached supplies do not.
- The same 75% team-wide structural-loss threshold, full-team structure detachment and respawn lock apply regardless of the number or names of authored buildings. The balance board uses server-replicated totals from the selected map rather than the official six-building constants.
- Ammo and medical supply markers can be placed and team-owned. A supply nested under a structural parent follows that building's lifecycle and becomes unavailable when the parent has no remaining integrity-bearing components.
- Custom rooms use authored spawn points, bot-only locations, map bounds and structural geometry. Checkpoint-specific objectives are not part of this mode. A running custom map is immutable; editing requires creating another session from an updated JSON file.
- Only assets with authored structural profiles create structural collision. Other visual-only GLBs do not automatically become solid or destructible.

## Bot limits

The bots fight and patrol ground approaches. They do not route up to the HQ's upper floor or terrace, climb ladders, deliberately attack bases, repair structures, or dynamically route through breaches.

## Code ownership

- Arena, `BASE_DESTRUCTION_MAP` display descriptor, base membership, spawns and threshold helpers: [`shared/baseDestruction.ts`](../../shared/baseDestruction.ts).
- Ladder anchors and support bricks derived from the exported HQ: [`shared/baseHqLadders.ts`](../../shared/baseHqLadders.ts). Server-owned ladder motion: [`server/rooms/hqLadder.ts`](../../server/rooms/hqLadder.ts).
- Authoritative roster, collapse, lockout and result: [`server/rooms/GameRoom.ts`](../../server/rooms/GameRoom.ts).
- Balance board, navigation and result UI: [`src/presentation/playSession.ts`](../../src/presentation/playSession.ts).
