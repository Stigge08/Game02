# Blockout — FPS Prototype

First-person shooter sandbox that runs in a desktop browser. It uses **TypeScript**, **Three.js** for WebGL rendering, and **Vite** for a lightweight local development server and production build.

## Run locally

Requires Node.js 20 or newer.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://127.0.0.1:5173/`). Click **Enter Range** to capture the mouse. Press `Esc` to release it; click the scene to resume.

Rapier physics is always enabled; the old `?physics=0` mode has been removed. Three orange boxes fall and stack against the arena, a lightweight box rests on the central barricade in front of a target, and three small lightweight boxes sit on the left building's roof, and four more balance on the gate beam. A black 8 kg box sits on the left roof's corner by the left target; carry it (`E`), then drop it (`E`) or throw it (`G`) onto a target to kill it in one hit. That target moves over a shorter range in the sandbox so it can keep shooting the box. Walk into boxes to push them. Aim at a nearby unobstructed box and press `E` to pick it up or drop it; press `G` to throw it. Held boxes are dropped on death or if they get too far away, and remain held while paused.

The two buildings are hollow and enterable from the front; a small test structure stands beyond the training gate. Explosions damage their walls, supports and roofs offline and online; firearms are blocked by intact components but do not damage them. Standalone cover remains indestructible. Damaged components darken. Each direct blast hit also deals 20% of its damage to directly connected attached components, without further propagation. Explosions apply distance falloff and cover, and resolve all structural hits together. A component remains supported only while it has a path through intact components to an intact anchored support. Destroyed or unsupported components become physical debris that can block movement, shots, grabs and blasts; remaining supported components stay in place. Up to 32 debris bodies exist at once and expire after 30 seconds of simulation; overflow is a short cosmetic-only effect. The server owns structure and physical debris online, including state for late joiners. On disconnect, the last complete structure state and active debris carry over to offline play. The shared definitions are in `shared/structures.ts`.

Both guns fire non-explosive physical bullets that can move boxes. Hits show a second line under the hit message: the damage dealt and the target's remaining HP, or for a box, its ID and the estimated impulse (N·s) and speed change (m/s) from the shot. Targets also fire physical projectiles in the sandbox; their aim remains randomized, their trajectory remains straight, and cover can block them. Press `3` to select the grenade launcher and fire impact-detonated rounds with the left mouse button. Press `G` to throw a grenade with a 2.5-second fuse when not holding a box. Explosions push boxes and damage the player and targets, with distance falloff and cover blocking the blast. The launcher and hand grenades have a short cooldown but unlimited ammunition for testing. Offline these interactions are local; online the server simulates explosives and their effects. Online gun damage and box impulses are decided by the server.

Run `npm test` for gameplay and collision unit tests, `npm run check` for TypeScript checking, and `npm run build` for a checked production build.

## Controls

| Input              | Action                                                           |
| ------------------ | ---------------------------------------------------------------- |
| `W A S D`          | Move                                                             |
| `Shift`            | Sprint                                                           |
| `Ctrl`             | Crouch                                                           |
| `Space`            | Jump                                                             |
| Mouse              | Look                                                             |
| Right mouse button | Aim                                                              |
| Left mouse button  | Fire                                                             |
| `R`                | Reload                                                           |
| `1` / `2`          | Switch weapons                                                   |
| `E`                | Pick up / drop a nearby box (physics mode)                       |
| `G`                | Throw a held box, or a grenade if not holding one (physics mode) |
| `3`                | Select grenade launcher (physics mode)                           |
| Hold `I`           | Inspect the world object under the crosshair                     |
| `B`                | Start or cancel a 10-second fixed-view performance benchmark     |
| `Esc`              | Release mouse / pause                                            |

Movement and weapon tuning values are grouped in `TUNING` near the top of `src/main.ts`.

Hold `I` and aim at a world object to see its object and material IDs. Search the IDs in `src/main.ts` to find world geometry and the `WORLD_MATERIALS` color definitions; physics box IDs and their position, size, and mass are in `src/game/physicsSandbox.ts`. Grid and marker IDs include their loop coordinate; target part IDs combine the target ID with `-body`, `-head`, `-stripe`, `-base`, or `-post`. Cached materials can be shared by multiple objects, so changing one color can affect them all. Target body, head, stripe and structure component materials are clones, identified as such in the readout; their base colors still come from `WORLD_MATERIALS`. The inspector does not edit values or inspect the weapon and temporary effects.

## Multiplayer (work in progress)

`npm run online` starts both the game server and the Vite dev server in one terminal (Ctrl+C stops both); then open the printed URL with `?online=1` in two tabs. `npm run server` alone starts a Colyseus game server on port 2567 (`PORT` overrides it) with a `game` room of up to 8 players. The server clamps reported positions to the arena, limits movement speed and syncs each player's position and yaw/pitch to the room.

To share the game outside your network, install [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) and run:

```sh
npm run online:share
```

The command builds the game, starts local-only servers and two temporary Cloudflare quick tunnels, then prints one link to share and open yourself. Keep the terminal open; Ctrl+C stops the servers and tunnels. The link changes each time. Anyone with the link can join; this prototype has no authentication, so share it only with people you trust. Quick tunnels are for testing and depend on Cloudflare availability.

Open the game with `?online=1` (for example `http://127.0.0.1:5173/?online=1`) to connect; add `&server=http://host:port` to use another server. The client sends its pose at 20 Hz, and only when it changed. Other players appear as simple coloured blockout avatars (body, head and gun) that face where they look; their motion is smoothed by rendering about 0.1 s in the past. A small HUD line (right side) shows `ONLINE: N players` or `OFFLINE: ...`; the game stays playable offline if the server is unreachable or the connection drops. To try it, open the game in two browser tabs with `?online=1`.

Online combat: the client reports each shot (weapon slot, eye position, direction); the server rejects shots from a position far from the player's known eye, applies a fire-rate limit, raycasts against other players, the AI targets and the static arena geometry (`shared/arena.ts`), and decides the damage from its own weapon table (the client never sends damage or a victim). Players have 100 HP, a kill shows `PLAYER DOWN`, and a dead player respawns after 2.5 s at a random spawn point (`SPAWN_POINTS` in `shared/protocol.ts`); the HUD line shows your kills and deaths. The four AI targets (`shared/targets.ts`) are owned by the server while online: it moves them, applies damage and respawns, and fires their slow projectiles at the nearest living player (static cover and server boxes block them); clients only draw them. Offline, the original local targets and damage are used unchanged. While connected, local sources of player damage are ignored. Boxes are simulated by the server (`server/rooms/boxSim.ts`) and synced to all clients: walk into them to push them, shoot them for an impulse, `E` grabs or drops a box and `G` throws it (the server checks reach, line of sight and one box per player; held boxes drop on death or leaving), and a fast heavy box damages AI targets. The server validates and simulates hand grenades and launcher rounds, synchronizes their positions, and broadcasts explosions; it applies blast damage and box impulses, including self-damage. Local boxes are kinematic obstacles that follow the server snapshots, so pushes show about one round trip late. Stress boxes (`K`/`L`) are offline only.

Other players see a brief muzzle flash for server-accepted firearm and launcher shots. Firearm tracers end at the server's first player, target, wall, box or debris hit; launcher rounds use their synchronized projectile visuals instead. The shooter sees their existing local effects, without a duplicate server effect.

To test poor connections add `&latency=120&jitter=30&loss=5` (added delay in ms, extra random ms, and percent of droppable pose updates lost). It delays outgoing poses and gameplay requests, plus incoming remote poses, structural changes and debris snapshots; it drops some pose updates and shows `SIM ...` on the HUD line. Other incoming state and messages are not delayed. It simulates selected client events, not the transport; real packet loss would show up as extra delay.

## Physics stress test

Press `K` to drop 25 extra 0.5 m boxes (up to 500) and `L` to clear them. The `PHYSICS` readout shows average and max ms per physics step. Headless measurements: 100 boxes ~0.12 ms/step, 250 ~0.35, 500 ~1.24.

For a repeatable server-side starting point, run `npx tsx server/benchmarks/roomTick.ts`. Add `--debris` to include eight detached components, or `--debris=32` to fill the debris budget with eight components and 24 synthetic bodies. It samples room simulation ticks with two and eight stationary players and the default boxes after a warmup, reporting body counts and process memory samples. AI fire, networking, state encoding and real-time scheduling are excluded; it is not a full multiplayer load test.

## Next steps: smaller wall destruction

These are proposed improvements, not implemented behavior. Progress remains tracked in the [structural destruction roadmap](PROJECT_ROADMAP.md#step-4--structural-destruction).

- Divide walls into a fixed grid of connected gameplay panels with stable IDs. Prototype panels around 1 m wide by 1.2 m tall, adjusting edges for walls and doors; determine final sizes through testing.
- Give each panel accumulated integrity. Blast proximity, strength and cover determine its damage: a close or repeated explosion can detach more panels, while distant or shielded panels can remain. Stronger damage changes which panels fail, not the fixed size of the grid. Review the existing 20% per-neighbor damage propagation so extra panel connections do not cause unintended collapse.
- A failed or unsupported panel loses its intact collider and can become physical debris; supports and roofs should still collapse when their connections fail. Add smaller, short-lived cosmetic fragments whose amount can vary with damage; they do not block gameplay. Firearms still do not damage structures, and standalone cover stays unchanged.
- Keep the server authoritative for panel damage, support and gameplay debris, including reconstruction for late joiners. Cosmetic fragments can be client-local. Retain the current 32-body, 30-second gameplay debris limit unless measurements support a separate change; overflow remains cosmetic-only.
- Prototype one wall first, then test blast distance, cover, repeated damage, support loss, collision and cleanup locally and online. Measure browser and server performance and network traffic, including collider and state costs, before expanding to other walls or choosing final panel sizes and cosmetic budgets.

## Prototype notes

- The arena, cover, weapons, and target dummies are simple procedural placeholders, styled with cel shading and geometric outlines.
- Offline shooting uses Rapier projectiles for player weapons and target shots and the player uses a Rapier character controller. The training gate ahead of spawn is low enough to pass beneath while crouching.
- The live FPS/frame-time readout is at the upper-right of the gameplay HUD, below “TRAINING SIMULATION”; it is hidden on the start screen. Press `B` for a 10-second fixed-view benchmark. A centered status banner shows the countdown and explains that movement, mouse look, aiming, and firing are paused; press `B` again to cancel. Controls resume automatically when the run finishes or is cancelled. Average FPS, average frame time, and 1% low FPS remain on-screen, and the measurements are logged to the browser console. Repeat with the same browser, window size, and view when comparing runs.
- Targets fire visible moving projectiles with randomized aim; cover blocks their shots. The player respawns after a short countdown. Targets register hits and briefly reset; there is no scoring or ragdoll system.
- Player health, damage and the respawn countdown are handled by the testable `src/game/playerHealth.ts` module; movement and respawn positioning remain in `src/main.ts`.
- Pointer lock requires a user gesture and works best in a desktop browser. This prototype does not target touch input.
- Asset research and licensing notes are in [`ASSETS.md`](./ASSETS.md).
