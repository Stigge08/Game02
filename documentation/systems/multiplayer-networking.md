# Multiplayer and Networking

**Current stack:** Colyseus on Node.js over WebSocket. Shared protocol/state lives in `shared/`; client networking lives in `src/net/`.

## Current topology and behavior

- Client joins the `game` room; prototype capacity is up to 8 players.
- The `game` host controls training spawns, freeze and clear. The server owns placement and replicates the frozen flag and mirror location; each client animates its own non-combat mirror. `checkpoint` and `base-destruction` share an authoritative 2v2 roster: a new human replaces a bot without taking over its actor state. Final host leave transfers leadership. Bots replicate through the existing soldier pose and lifecycle bridge; private intent is not included.
- `server/rooms/GameRoom.ts` orchestrates room lifecycle, state and messages.
- Server modules separate pose validation, firearm flight and ray queries, target simulation and box simulation.
- Client pose updates are sent at up to 20 Hz and only when changed; remote players are smoothed/interpolated.
- Local camera look updates every render frame; camera position interpolates between fixed movement steps without changing the gameplay pose. Health patches synchronize health directly. Incapacitation gates movement without discarding held movement keys; menu/focus/connection loss still clears input. Human spawn/teleport cylinders retain the controller's 1 cm contact gap to avoid intermittent ground-sweep stalls.
- Server validates pose/movement and weapon requests; owns damage, target state, physical boxes/explosives, structural brick state and ragdoll triggers in every mode.
- Before replication, the server clamps incoming player X/Z positions to the active authored map's playable bounds, or the Legacy arena limits when no authored map is installed. The browser's movement clamp is not required for server enforcement.
- Local testing and remote play use the same rooms and authority. Missing or dropped connections block gameplay; no offline fallback exists.
- Remote blockout avatars use the same animated ragdoll rig as training targets. Clients derive/blend locomotion locally from accepted root poses and validated cosmetic movement/aim/equipment metadata; bone transforms are not streamed.
- There is no authentication/production security model. Temporary tunnel links are trusted testing only.

## Authority contract

**Client responsibilities:** input collection, current human movement simulation, collision mirrors, local presentation, interpolation, requests and nonblocking cosmetic effects.

**Server-authoritative decisions:** accepted pose bounds/rates, shot validation and hits, health/death/respawn, spawn-point eligibility and selection, target behavior/state, box/explosive outcomes, blast effects, structural brick integrity/support and ragdoll triggers (death, impulse, lifetime). Human movement remains client-simulated with server validation, not fully server-simulated.

Never trust client-declared damage, victim IDs or final physical state. Validate origin/reach, rate, ownership, line of sight and action preconditions server-side.

## Source ownership

- `server/app.config.ts` registers the `game`, `practice` and `checkpoint` rooms.
- `server/rooms/GameRoom.ts` owns shared room orchestration; `PracticeRoom` and `CheckpointRoom` specialize capacity and mode.
- `shared/playSession.ts` and `shared/checkpoint.ts` define mode identifiers and checkpoint rules/map data. `shared/spawnPoints.ts` defines the engine-neutral spawn-point contract and shared eligibility/selection rules; each mode supplies its canonical positions and assignment.
- `shared/protocol.ts` owns message names, request/response types and validation helpers; `shared/gameState.ts` owns the Colyseus schema.
- `shared/session.ts` owns private current-session/inventory synchronization and the 30-second reservation; `shared/developmentScenarios.ts` owns repeatable fixture descriptors.
- `src/net/networkClient.ts` connects, sends client intent and translates state patches/messages into presentation callbacks.
- `server/rooms/poseValidation.ts`, `hitscan.ts`, `targetSim.ts` and `boxSim.ts` implement server-side validation and simulation boundaries. `GameRoom.ts` applies authoritative brick damage and broadcasts resulting changes.

Keep shared contracts browser/Node compatible and avoid leaking server-only state. A schema field is persistent replicated state; a room message is an event/request. Do not add a second representation of the same authoritative fact without a concrete late-join or lifecycle requirement.

## Replication principles

- Replicate authoritative state/events; clients smooth presentation only.
- Client boxes are always kinematic/presentation obstacles following server snapshots, including across failures; server simulation is canonical.
- Structural brick state must support late-join reconstruction: only changed bricks are replicated (`state.bricks`), and a `fracture` impact message lets clients launch local pieces. See [physics-destruction.md](physics-destruction.md).
- Falling fracture pieces and ragdoll bodies are simulated on each client from server-decided triggers; they never block gameplay.
- The server broadcasts the start of an accepted punch and the bounded impact segment. On contact it applies eligible actor damage or a movable-prop impulse. Ally contact is broadcast for cosmetic feedback only; it sends no damage or hit confirmation. Clients use the same event for animation, surface effects and cosmetic ragdoll reactions without predicting damage or prop motion.
- Cosmetic effects may be client-local when nonblocking and nonauthoritative.
- Player pose metadata includes crouching, grounded state, vertical velocity, aiming and equipped weapon (`-1` unarmed, `0..2` weapon slots). Optional fields preserve legacy fallbacks. The server validates field shapes/ranges and uses crouching to choose the punch origin; the other fields do not decide damage, ammunition, weapon ownership or movement legality. Targets publish server-owned yaw/pitch/aiming and their existing weapon slot.
- For confirmed player damage, the server sends only the horizontal attack bearing to the victim. The HUD rotates the cue relative to current view yaw; it does not receive an attacker position.
- Player and sparring-bot firearms use one bounded server simulation. Every step sweeps the curved trajectory through current cover and actors instead of resolving the hit at trigger time. The server validates intent, aim origin, fire rate and ammunition before launch; the rendered muzzle is not trusted for collision. Cosmetic launch and stop messages share a bullet ID. Clients start a visible round at the held weapon socket and converge to the server's trajectory, suppressing departures already past a point-blank stop. These short-lived visuals are not replayed for late joiners. Existing explosive flight is unchanged.
- Confirmed firearm actor contacts publish the accepted actor ID, local flight segment and impact point. Clients use that event to select a cosmetic limb reaction and tint rather than guessing from a later health update. The limb does not affect damage, cover, or the bullet endpoint.
- Remote intent and target presentation update before the existing fixed physics step; rendering interpolates the resulting rig poses. Online presentation continues while the deploy menu is open without enabling local movement/fire input. Server-owned downed/revive and death/respawn events change presentation ownership; death bodies remain client-local.
- Introduce sequence/reconciliation/compatibility mechanisms only with concrete needs and documented semantics.

## Supply pack interaction

- Medical Kit and Ammo Supply Kit deployment reuse the class-tool request and result messages. Pickup requests may carry a request ID; `packPickupFeedback` echoes that ID privately to the requester with the outcome. Legacy ID-only pickups still work. Holder replication, not the reply or the pending indicator, enables local carry controls.
- Medical/ammunition packs and Recon binoculars are built-in class equipment, not Q-slot alternatives. Loadouts may select one pack variant alongside their deployable; absent pack selection defaults to standard. The server authorizes the class-owned built-in variant independently of selected deployables and rejects mismatched variants/cross-class requests. Holding E only changes client presentation; E + left-click sends the existing deployment/spotting request. Pack limits, charges, physics and spotting visibility remain server-owned.
- The server still validates pickup eligibility, reach and visibility. Online carried and airborne pack models blend toward authoritative transforms over one patch interval, while holder/release state updates immediately. That blend does not predict or change pack ownership, physics, healing, or resupply.
- Medical stock is a shared 100/300 HP pool; ammunition stock is one/three full-loadout equivalents, spent proportionally to actual finite rounds restored. Repeat healing/resupply is allowed. Remaining stock and capacity are resource units rather than unique-player charges; clients render the authoritative fraction. Last refills cannot exceed remaining stock.
- Station and crate selection share one proximity/visibility charge per player. Stations are map-owned and repeatable; they never serialize infinite crate stock. Both sources use the same capped reserve and carried-stock refill. Accepted launches consume stock; rejected launches return authoritative inventory unchanged.
- Private medical and ammunition feedback includes a source position only when that source actually restores health or ammunition. The recipient uses it for bounded cosmetic pack animation; clients do not derive a gameplay outcome from the animation.
- A Medic holds E to send `reviveIntent` for a nearby downed teammate, or null on release, menu/blur or local incapacitation. The server validates Medic class, life, team and 2.5 m reach, owns the three-second progress, and interrupts on release, damage, range/lifecycle/class changes or disconnection. Bots and humans share the 15-second bleed-out window; bots no longer die after three seconds. No proximity-only auto-revive exists. Ammo resupply still starts automatically using authoritative proximity/state.

## Active and queued class loadouts

- Before initial deployment, validated class/tool selections update authoritative state immediately. After `lockClassLoadout`, a valid different selection replaces that player's pending loadout, applied during the next respawn without changing current-life equipment. Selecting the active loadout cancels the pending selection; invalid requests cannot replace it. Temporary drops preserve pending state; final leave/expiry removes it.
- `classLoadoutConfirmed` with `pendingRespawn: true` acknowledges a queued selection only. The client handles it separately from applied confirmations and keeps gameplay bound to the authoritative active class/tools. Applying the pending selection on respawn sends a normal confirmation and updates replicated player state. The Deploy menu labels pending choices for the next respawn.
- Respawn returns directly to gameplay and never opens Deploy automatically. Class changes remain pending until the next spawn; there is no intervening post-spawn class-selection step. Mouse capture remains through downing/death unless explicitly released.
- `respawned` includes the accepted loadout. The local client applies it before restoring spawn presentation, using applied confirmations/session snapshots rather than ordinary pose patches to drive active equipment.

## Assault breach-charge authority

- New breach-charge throws and remote detonation require the player's accepted Assault class and equipped Breach Kit. Recon's Proximity Bomb Kit uses the same carried-stock accounting for its own bombs. The legacy free-reload request rejects; use resupply instead. Wrong-class throws and remote requests are explicitly rejected through the existing explosive-rejection message.
- Q only selects the local charge/detonator presentation; actual throws, stock consumption and detonation still use the existing server-owned explosive path. Any class may physically pick up and move an already deployed charge through the portable-object path; ownership and detonation credit do not transfer.
- The server owns backing-first attachment and support-local movement for both adhesive bomb variants. Support removal/disable returns breach charges to `in-flight` without losing remote detonation. Armed proximity bombs explode immediately; unarmed ones fall and restart arming after their next contact.

## Recon proximity-bomb authority

- Recon's `proximity-bomb-kit` sends `explosive` intent with kind `proximityBomb`; the server validates the accepted kit, origin/direction, free hands, cooldown, stock and projectile cap. The removed Recon ground-mine kit is not a valid loadout. Ground mines remain deferred.
- Reuse adhesive charge surface attachment, pickup/drop/rethrow and original-owner cleanup. Picking up disarms the sensor; after another surface contact it rearms for 1.5 seconds. The 60-second lifetime is not reset by carrying.
- The server checks its accepted living/non-downed actor centers, original-owner/team filtering, 1.5 m range and physics cover before triggering. Living training targets also trigger the sensor; dead or occluded targets do not. There is no client victim/impact/detonation request for proximity bombs. Remote charge detonation explicitly excludes them. The normal authoritative blast still applies collateral and structural damage.
- Explosive snapshots replicate `qx/qy/qz/qw` and `armed` along with position, kind, holder, original owner and lifecycle, so late joiners receive current orientation and sensor state. Clients interpolate authoritative rotations and render the distinct sensor asset and flashing status. Restart server and clients together after this schema change.

## Engineer sentry authority

- `sentryAction` carries a bounded request ID and either placement point/yaw/variant (plus held-device ID when repositioning), or a grab/toggle ID. No client damage, victim or final transform is accepted.
- The server validates the accepted player pose, stored Engineer variant for new deployment, hand exclusivity, owner cap, footprint/support/clearance and interaction visibility/reach. The owner's pickup disables the sentry before it moves; other players can pick up only disabled sentries. Re-placement restarts arming without refreshing resources or lifetime. The legacy owner-only toggle message has no gameplay key binding.
- Pickup immediately opens the carrier's ground-placement preview and hides their carried model. Other clients still see the held device. Preview cancellation does not drop it or restore its resources.
- A bounded per-client result cache makes repeated request IDs idempotent; `sentryFeedback` reports accepted/rejected outcomes. Client-incarnation prefixes avoid request collisions after reload. `state.sentries` replicates variant, original owner/holder, body transform, base-relative yaw/pitch joint angles, HP, rounds, age and lifecycle presentation state. Clients smooth these joint angles for display only.
- The server acquires living visible training targets and hostile non-downed soldiers (bots or humans) within the placement arc at 10 Hz. It excludes the original owner and their teammates, respects friendly/physical blockers, slews the joints, confirms sustained alignment and emits finite, bounded travelling shots along the authoritative bore direction. Each swept segment reuses the authoritative firearm first-impact resolver, damaging hostile soldiers, structures, boxes/barrels and sentries. Friendly soldier impacts block bullets without friendly damage.
- Heavy shells use a server-owned swept launcher-radius collider and normal explosion resolution at the first impact, with no separate direct damage. They replicate as launcher rounds, use a `sentry-shell` firing effect, and broadcast the existing explosion event.
- Sentry shot positions share projectile replication; firing effects identify the sentry, not the owner's first-person weapon. Late joiners receive current devices/projectiles, never old firing events. Removal covers expiry, destruction, final owner leave/respawn and room disposal; carrier downing/drop releases the device.

## Artillery authority

- Artillery placement uses the accepted Support loadout and the existing sentry supported-ground/clearance query. Placement fixes the chassis heading and assigns the owner as initial operator; the player's gameplay origin stays beside the gun, not at the aiming camera.
- `artillery-action` carries bounded request/owner IDs plus exit, aim, target, move or place intent; the former public mount action is rejected. E sends move intent to directly deactivate and pick up a deployed gun. Aim/target accept bounded finite yaw/pitch, never a client impact/damage point. The server validates life/team, exclusive occupancy, reach/visibility and free hands, then predicts the first ballistic impact using its own collision world. A bounded request-result cache makes duplicate confirmations idempotent.
- Target confirmation releases the operator immediately. The server owns the short warning, automatic salvo, cooldown, stock and shell collision/damage; exiting does not stop firing. Pickup clears the target and pending salvo without restoring resources. Aiming pose requests cannot move the player and force crouching. Carried guns follow accepted player poses with disabled colliders; carrying permits movement but, like aiming, rejects personal shots/explosives and other occupied-hand actions.
- Supported re-placement retains ownership, HP, rounds and age and automatically returns the carrier to aiming. Preview cancellation/menu changes are client presentation only and retain the carried gun. Lifecycle release restores its last grounded anchor without restarting a salvo; moving guns are excluded from support-loss checks.
- Replicated devices include chassis heading, barrel aim, HP, rounds, operator, moving state and locked warning point. Artillery shells join existing projectile replication; first impact reuses the ordinary authoritative explosion/structural paths. Late joiners receive current state, not old shot/removal effects.
- `deployable-depleted` is cosmetic-only for sentries/artillery. Depletion removes the body/device/operator but not in-flight rounds; artillery's one-active-device allowance becomes available again. Expiry, damage, support loss, owner respawn/final leave and room disposal clean up the appropriate state.

## Connection and session recovery

- Resolve `?server=` first, then `VITE_GAME_SERVER_URL`, then the development hostname/port default. Validate supported protocols and reject insecure endpoints from HTTPS pages. A production build without a configured/explicit endpoint reports an error, never a localhost fallback.
- One lifecycle distinguishes disconnected, connecting, synchronizing, online, reconnecting, error and ended. Physics initialization plus full authoritative synchronization gate gameplay; joining the transport alone is insufficient.
- The initial room join/reconnect handshake is bounded to 20 seconds. A stalled request exits the joining state into the existing recovery UI (Retry for a fresh join, or Start New Session when an expired recovery token was used); if a timed-out request later returns a room, the stale room is immediately left.
- Installed Colyseus automatic recovery reserves the same player for 30 seconds. The room continues ticking; disconnected players remain vulnerable. Drop stops repair/revive participation, releases held objects/packs/devices and exits artillery operation, but preserves identity, owned bots, team, deployed devices, resources and round.
- Full state plus a versioned private snapshot restores accepted pose, current life/health and attacker context, firearm/launcher stock and reload, carried grenades/adhesive stock, active/pending loadouts, eligible unexpired spots, ended Checkpoint results and exact brick integrity. Clear old mirrors before replay; reset bricks to pristine before applying the changed-brick snapshot. Apply accepted pose before fresh pose sends.
- Same-tab reload recovery stores the token only in session storage, scoped by protocol version/endpoint/mode/scenario. Rotated tokens are persisted after synchronization, not the SDK's early reconnect callback. Blocked storage disables reload recovery with a warning; live in-memory recovery remains available.
- Gameplay intents are not buffered for replay. Transport/simulation generations invalidate delayed work from obsolete connections. Recovered sessions require fresh input; initial class/difficulty defaults are not resent over recovered state.
- Deliberate leave/mode/scenario navigation clears recovery. Invalid/expired reservations or server restart lead to explicit ended state and a deliberate new-session action, not silent `joinOrCreate`.
- Recovery is limited to the running original room. No durable server-restart, cross-device or account recovery is provided.

## Automated test boundaries

- `server/rooms/GameRoom.test.ts`: in-process Colyseus room integration, state changes, authority and replication.
- `server/rooms/poseValidation.test.ts` and `hitscan.test.ts`: server input and hit validation.
- `server/rooms/boxSim.test.ts`: authoritative physical objects, explosives and blast outcomes.
- `src/net/netConditions.test.ts` and `networkStatus.test.ts`: client network-condition simulation and connection-status presentation.

The bot patrol integration test compares distinct replicated positions with actual brain decisions over an observed sample, rather than assuming a fixed wall-clock window contains enough updates. The class-switch integration cases wait for authoritative early-respawn eligibility and allow time for the configured respawn delay.

Run the relevant focused suite, then the full checks when appropriate. A test file existing does not establish that it currently passes; executed results belong in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).

## Known gaps

- Owner browser/two-client verification of automatic recovery, same-tab reload and visual resynchronization.
- Lag compensation for firearm launch and projectile interactions.
- Complete native-input visual verification of player animation, including impaired transport and extreme support/aim cases.
- Production authentication, abuse prevention, monitoring and deployment hardening.
- Real network/load tests beyond in-process tests and temporary tunnel smoke testing.

## Validation

Automated tests cover protocol, validation, hitscan, simulations and room behavior (test presence is not a pass result). Perform a two-client browser scenario for join/leave, movement, shots, damage, death/respawn, grabs/throws/explosives, structural changes, latency simulation and late joining. Record actual commands and outcomes in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).
