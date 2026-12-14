# Blockout — FPS Prototype

A desktop-browser first-person shooter sandbox built with TypeScript, Vite, Three.js and Rapier. Multiplayer is a work-in-progress Colyseus slice, not a production service.

## Quick start

Requires Node.js 20+.

```sh
npm ci
npm run dev
```

Open the Vite URL (normally `http://127.0.0.1:5173/`) and click **Enter Range** to capture the mouse. `Esc` releases it.

## Commands

| Command                | Purpose                                                     |
| ---------------------- | ----------------------------------------------------------- |
| `npm run dev`          | Browser development server                                  |
| `npm run online`       | Start local client and game server together                 |
| `npm run server`       | Start Colyseus server (default port 2567; `PORT` overrides) |
| `npm run online:share` | Build and share via temporary Cloudflare quick tunnels      |
| `npm test`             | Run Vitest                                                  |
| `npm run check`        | TypeScript checks for client and server                     |
| `npm run build`        | Check and production build                                  |
| `npm run preview`      | Preview production build                                    |

## Controls

When you take damage, a red chevron around the crosshair points toward the incoming shot or blast. It is separate from the hit marker that confirms your own shots.

| Input       | Action                                       |
| ----------- | -------------------------------------------- |
| WASD        | Move                                         |
| Shift       | Sprint                                       |
| Ctrl        | Crouch                                       |
| Space       | Jump                                         |
| Mouse       | Look                                         |
| Right mouse | Aim; switch Bomb / Detonator mode; cancel sentry preview |
| Left mouse  | Fire/use; throw a held object; confirm sentry placement |
| R           | Reload (sticky bombs refill to 5; deployed bombs stay) |
| Mouse wheel or 1 / 2 / 3 / 4 | Cycle/select weapons and sticky bombs |
| E           | Grab/drop nearby objects; pick up inactive sentries or toggle their carried placement preview |
| Q           | Deploy Medic/Support supply kit; toggle Engineer/carried-sentry placement preview |
| F           | Resupply from an ammo crate within 2 m; owner toggles a sentry under the crosshair (nearby revives take priority) |
| Hold F      | Revive the nearest downed player within 2.5 m; on-screen progress confirms the server-side action |
| Respawn button (while downed) | Click, or focus and press Enter / Space; enabled after 3 seconds |
| T (while downed) | Optional early-respawn shortcut after 3 seconds |
| G           | Throw a hand grenade only |
| Hold I      | Inspect world object under crosshair         |
| B           | Start/cancel fixed-view 10-second benchmark  |
| Esc         | Open the Deploy menu and release the mouse   |

Rapier physics is always enabled. The training range contains pushable and throwable boxes, targets, two firearms, launcher rounds and grenades, and structural destruction: every hut and building wall, support and roof is a grid of ~0.5 m bricks that firearms chip and explosives blast apart into small physical pieces, and sections that lose every path to the ground fall. Targets are physical ragdolls that react to every hit and go limp when killed; a stationary practice dummy that never shoots back stands just ahead and to the right of the main spawn. `K` spawns 25 offline stress boxes at a time (up to 500); `L` clears them. The physics HUD reports average/max step time.

Open **Esc → Settings → Camera view → Third person** to inspect your own shared animated character during normal gameplay. First person remains the default; switching back restores the first-person weapon. The shoulder camera contracts against visible world geometry, while shots and pickup reach stay anchored to the player's eye position. The selection survives death, revive and respawn, but resets on reload. Developer Mode is not required; existing movement controls are unchanged.

The Settings menu includes **Bot difficulty**, a 0–100% slider defaulting to 10%. It scales only damage from target-fired weapons for the local player. Target fire, explosions and structural damage remain active at 0%; player weapons are unchanged.

Select Medic and a standard (one player) or upgraded (three players) medical kit in the Deploy menu. A kit heals injured players within 2 m at 10 HP/s. Its steel frame stays unchanged while the inner box fades from white toward dark gray as its initial healing supply is used; lights show unused player charges. A compact readout below Vitals explains healing, full health, range, charge reservations and deployment rejection without covering the crosshair. Once all charges are assigned, the kit remains until recipients finish healing or the depletion timeout expires, then emits a harmless visual burst. One kit per Medic may be active at a time. Every fresh kit has independent player charges; a previously healed player can use a new kit after taking damage.

Select Support and a standard or upgraded Ammo Supply Kit to deploy a portable crate. Press F while looking at a placed crate within 2 m to refill both firearm reserves and sticky bombs; firearm magazines still require R. Standard crates serve one player, upgraded crates three different players, once each per crate. Full ammunition uses no charge. Launcher rounds and hand grenades are already unlimited in this prototype; resupply does not reset explosive cooldowns or detonate/remove deployed bombs. Crates have an olive-drab body, dark gunmetal frame/lid rim/reinforcing ribs, brass cartridge markings and latch, and amber supply lights, distinct from white/red medical packs. The inner body fades to dark olive as stock is spent; hardware stays unchanged. They reuse compact corner feedback. One crate per owner may be active; empty crates disappear with a harmless burst, and others expire after 120 seconds or owner disconnect/respawn. Any player may move a crate with E and throw it with left-click, without changing its owner. Resupply requires an unheld crate and clear line of sight. Compact artillery remains planned.

Select Engineer and a Light, Standard or Heavy Sentry Gun Kit. Q previews supported, level ground within 3 m; left-click places it, Q/right-click cancel, and Escape cancels before opening the menu. Owner F deactivates/reactivates; anyone can E-pick up an inactive or empty sentry and re-place it through the preview. Moving preserves its original owner, health, rounds and age. Canceling a carried preview keeps it held; it is never thrown. Each owner has one sentry, with 100 HP, a 120-second lifetime and a 1-second activation delay. Light fires 10-damage bullets at 8/s with 160 rounds and 12 m range; Standard uses 15 damage, 4/s, 80 rounds and 12 m. Heavy fires **impact shells** at 1/s with 30 rounds and 16 m range. Its normal launcher blast can damage nearby players (including the owner), the sentry itself, and exposed props and structures.

Sentries acquire only visible training targets, never players. Point the placement marker toward the lane you want to cover: the head turns up to 90° left/right and 45° up/down from its placement heading, and must line up before it fires. Travelling bullets stop at the first impact, can damage bricks and explosive barrels, and never directly damage players. Normal barrel explosions can still injure players/owners. Player firearms and explosions can destroy sentries. Losing support disables firing and releases the body; it must be repositioned before activation. Empty sentries remain movable/destroyable until expiry. No sentry resupply or repair is available; the Repair Tool remains planned. Placement reasons, state, ownership, HP and rounds use compact corner feedback without covering the crosshair.

The Nebulizer menu is shared by initial deployment, pausing and respawn; returning to it opens the Deploy tab. Settings lives in a tab, and the Deploy action stays at the top while the menu scrolls. In development builds, enable **Developer Mode** on the Deploy tab to reveal **Developer Settings**. Developer tools have Options, Weapons and Map Editor sub-tabs. The offline Map Editor supports search, multi-select placement and dragging placed assets to move them; **Reset Placements** removes developer placements. It includes physics boxes, an explosive cuboid physics box for direct comparison with explosive barrels, wooden and explosive barrels, non-firing powered ragdolls, destructible brick-grid house placeholders and cover. New spawnable assets register their metadata with the developer asset catalogue and then appear in the editor automatically. Developer tuning presets are named and saved in this browser; **Promote & Export Defaults** also downloads validated JSON for review before changing source defaults. Asset spawning and weapon tuning are blocked while connecting to or playing on a server.

## Multiplayer prototype

Run `npm run online`, then open the printed URL with `?online=1` in two tabs. The room supports up to 8 players in the current prototype. For a custom server, append `&server=http://host:port`.

The server validates poses and owns important online hit, health, target, box and explosive outcomes. Clients interpolate remote avatars and server-synchronized objects. Local play remains available if the online server is unavailable.

Optional simulated client conditions: `&latency=120&jitter=30&loss=5` (milliseconds and percent; this is selected client-event simulation, not true transport impairment).

To share outside your network, `npm run online:share` uses temporary Cloudflare quick tunnels. Keep its terminal open. Anyone holding the URL can join; there is no authentication. Use only for trusted testing, not production.

## Solo playtesting

Run `npm run online` and open the printed Vite URL in Chrome. The Deploy menu offers three separate experiences:

- **Training Range** is the original sandbox. The ordinary `?online=1` URL still opens the shared multiplayer range.
- **Sparring Range** (`?online=1&mode=practice`) lets you spawn teammates or enemies and remove selected bots from Deploy. There is a three-bot limit. Blue teammate bots try to follow you; red enemies patrol. The original targets are still available but do not shoot in this room. In development builds, enable Developer Mode to inspect bot intent and visibility.
- **Solo Checkpoint** (`?online=1&mode=checkpoint`) opens a separate graybox map with one blue ally and two red opponents. Deploy to start. Clear the central ring of enemies to capture it and earn points; the first side to 60 wins. After the result, press Esc and choose **Restart round**, then deploy again. Restarts restore the destructible shortcut and reset the score, spawns and equipment.

Both bot modes are one-human rooms on the local game server. They require the Node process, but not an internet connection or a second PC. Bots use authored routes and one carbine behavior; they do not dynamically plan routes through a breach. This is a solo playtest, not a balance test or a replacement for the shared multiplayer room.

## Animation inspection (development builds)

Enable **Developer Mode**, open **Developer Settings → Animations**. Twenty-four labelled, non-firing rigs demonstrate movement, aiming, turning, downed/revive and death/respawn in an isolated preview world, including small-hop and high-jump landing comparisons. Drag to orbit, scroll to zoom, or select a rig under **Focus**. **Pause**, **Restart** and **1x / 0.5x / 0.25x** playback support close inspection without pointer lock. Moving rigs reset at their lane boundaries; these resets are not gameplay transitions. Closing the view releases its preview resources. Gallery code is disabled/excluded in production builds and never changes multiplayer state.

**Aim / raise / lower / pitch sweep** alternates carrying and braced aiming. **Jump / directional lean** demonstrates airborne forward/backward/side lean. The **game speed** walking/strafe lanes use the actual base player speeds; **Sprint / aim / lower rifle** compares lowered sprint carry against aimed sprinting.

Inspect **Crouch idle** for the one-knee stance and **Crouch walk** for the same low height with centered hips, raised heels and planted toes. **Crouch idle / forward / backward / stop** reverses movement and torso lean, then settles into one-knee idle; it does not add crouched sprinting. **Collapse / downed / death** shows stomach-down hands-and-knees support followed by death, unless you explicitly press **Revive Downed** during the downed interval. Each loop starts a fresh preview; it is not an automatic revival. Hand/knee support is authored for flat ground; uneven-terrain adaptation remains future polish.

## Current limitations

- Procedural blockout arena and 15-part characters. Targets, remote players and the optional local third-person body share original keyframed locomotion with foot planting/IK, aiming and animation-to-death-physics handoff; anatomy and visual polish remain blockout-level. No first-person full body. See [verification and remaining checks](IMPLEMENTATION.md).
- Basic sparring soldiers are separate from the training targets; advanced tactical AI is not implemented.
- Teams and capture scoring are limited to the bot modes. No human-versus-human match mode, vehicle gameplay, matchmaking or production deployment.
- No automatic reconnect or lag compensation; server pose and ammunition/reload validation remain limited.
- Brick-level destruction of all structures and constrained player/target ragdolls are core M4 physics work; see [physics and destruction](documentation/systems/physics-destruction.md). `npm run benchmark:m4 -- --breach --ragdolls` and `npm run benchmark:fracture` measure server and client physics cost.
- Training targets are full procedural rigs with body, head, limbs, hands and feet. Each firing bot randomly receives the carbine, sidekick or launcher when it spawns or respawns and uses that exact player weapon's fire behavior. The stationary practice dummy keeps a non-firing launcher.
- No complete audio/presentation layer.

## Documentation

Start at [Documentation Index](documentation/INDEX.md).

- [Project overview](documentation/PROJECT_OVERVIEW.md)
- [Game design](documentation/GAME_DESIGN.md)
- [Technical architecture](documentation/TECHNICAL_ARCHITECTURE.md)
- [Development guidelines](documentation/DEVELOPMENT_GUIDELINES.md)
- [Roadmap](documentation/PROJECT_ROADMAP.md)
- [Implementation status and verification ledger](IMPLEMENTATION.md)
- [Asset sources/licenses](documentation/production/assets-and-licenses.md)

## Centralized gameplay tuning

Future implementations must reuse or extend the appropriate canonical tuning owner rather than scattering gameplay constants across implementation files. Before adding a tunable value, search for an existing owner. If none exists, add it to a domain-specific tuning module and route relevant instances through it. Keep tuning data separate from object placement, identity and runtime logic. Avoid duplicating values between client and server; shared values must preserve server authority.

- Physics asset properties (mass, dimensions, friction, restitution, collider dimensions and material IDs): `shared/physicsAssetTuning.ts`.
- Sentry variants, health, rounds, cadence, range, turret travel/alignment, activation/lifetime, support and travelling-shot budgets: [shared/sentry.ts](shared/sentry.ts).
- Character animation, contact/IK, hit reactions and death-handoff limits: [characterAnimationTuning.ts](src/game/characterAnimationTuning.ts); shared body dimensions/joint limits remain in [shared/ragdolls.ts](shared/ragdolls.ts).
- First-/third-person camera distance, shoulder offset, obstruction padding, smoothing and FOV: [playerViewTuning.ts](src/presentation/playerViewTuning.ts).
- Base player walking/sprinting/crouching speeds: [playerMovementTuning.ts](src/game/playerMovementTuning.ts), reused by the main client, actual-speed gallery lanes and animation regressions. Other player movement and target-shot tuning remains in the existing `TUNING` configuration near the top of `src/main.ts`; migrate it only as part of a relevant, incremental system change.
- Weapons (damage, cadence, reload, recoil, spread and projectile properties), explosives (blast radius, damage, impulse, falloff and fuse), and other domains: use their existing canonical source until a dedicated domain-specific tuning module is established. Do not create competing copies.
- Planned modules such as `shared/weaponTuning.ts`, `shared/explosiveTuning.ts` and `shared/movementTuning.ts` are examples of possible future owners, not files that currently exist.

Centralization is incremental: do not perform broad unrelated migrations merely to move constants. See [Development Guidelines](documentation/DEVELOPMENT_GUIDELINES.md#centralized-tuning-and-configuration) for the mandatory contributor rule.
