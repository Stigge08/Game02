# Blockout — FPS Prototype

A small, single-player first-person shooter sandbox that runs in a desktop browser. It uses **TypeScript**, **Three.js** for WebGL rendering, and **Vite** for a lightweight local development server and production build.

## Run locally

Requires Node.js 20 or newer.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://127.0.0.1:5173/`). Click **Enter Range** to capture the mouse. Press `Esc` to release it; click the scene to resume.

Physics is on by default (add `?physics=0` to fall back to the lightweight legacy mode without Rapier). Three orange boxes fall and stack against the arena, a lightweight box rests on the central barricade in front of a target, and three small lightweight boxes sit on the left building's roof, and four more balance on the gate beam. A black 8 kg box sits on the left roof's corner by the left target; carry it (`E`), then drop it (`E`) or throw it (`G`) onto a target to kill it in one hit. That target moves over a shorter range in the sandbox so it can keep shooting the box. Walk into boxes to push them. Aim at a nearby unobstructed box and press `E` to pick it up or drop it; press `G` to throw it. Held boxes are dropped on death or if they get too far away, and remain held while paused.

A small test structure stands on the right side of the arena beyond the training gate. Firearms damage its walls, supports and roof offline and online, including `?physics=0`; damaged components darken. A hit also deals 20% of its full damage to each directly connected attached component, without further propagation. A component is supported only while it has a path through intact components to an intact anchored support. Destroyed or unsupported components disappear immediately, opening collision and cover for players, shots, grabs and explosions. Remaining supported components stay in place. The server owns this state online and sends it to late joiners; on disconnect, the last complete server state carries over to offline play. Explosive damage to the structure and physical debris are future steps. The shared definitions are in `shared/structures.ts`.

Both guns fire non-explosive physical bullets that can move boxes. Hits show a second line under the hit message: the damage dealt and the target's remaining HP, or for a box, its ID and the estimated impulse (N·s) and speed change (m/s) from the shot. Targets also fire physical projectiles in the sandbox; their aim remains randomized, their trajectory remains straight, and cover can block them. Press `3` to select the grenade launcher and fire impact-detonated rounds with the left mouse button. Press `G` to throw a grenade with a 2.5-second fuse when not holding a box. Explosions push boxes and damage the player and targets, with distance falloff and cover blocking the blast. The launcher and hand grenades have a short cooldown but unlimited ammunition for testing. Offline these interactions are local; online the server simulates explosives and their effects. `?physics=0` retains the original raycast shooting and does not load the physics engine or enable explosives. Online gun damage and box impulses are decided by the server.

Run `npm test` for gameplay and collision unit tests, `npm run check` for TypeScript checking, and `npm run build` for a checked production build.

## Controls

| Input              | Action                                                       |
| ------------------ | ------------------------------------------------------------ |
| `W A S D`          | Move                                                         |
| `Shift`            | Sprint                                                       |
| `Ctrl`             | Crouch                                                       |
| `Space`            | Jump                                                         |
| Mouse              | Look                                                         |
| Right mouse button | Aim                                                          |
| Left mouse button  | Fire                                                         |
| `R`                | Reload                                                       |
| `1` / `2`          | Switch weapons                                               |
| `E`                | Pick up / drop a nearby box (physics mode)           |
| `G`                | Throw a held box, or a grenade if not holding one (physics mode)  |
| `3`                | Select grenade launcher (physics mode)               |
| Hold `I`           | Inspect the world object under the crosshair                |
| `B`                | Start or cancel a 10-second fixed-view performance benchmark |
| `Esc`              | Release mouse / pause                                        |

Movement and weapon tuning values are grouped in `TUNING` near the top of `src/main.ts`.

Hold `I` and aim at a world object to see its object and material IDs. Search the IDs in `src/main.ts` to find world geometry and the `WORLD_MATERIALS` color definitions; physics box IDs and their position, size, and mass are in `src/game/physicsSandbox.ts`. Grid and marker IDs include their loop coordinate; target part IDs combine the target ID with `-body`, `-head`, `-stripe`, `-base`, or `-post`. Cached materials can be shared by multiple objects, so changing one color can affect them all. Target body, head, stripe and structure component materials are clones, identified as such in the readout; their base colors still come from `WORLD_MATERIALS`. The inspector does not edit values or inspect the weapon and temporary effects.

## Multiplayer (work in progress)

`npm run online` starts both the game server and the Vite dev server in one terminal (Ctrl+C stops both); then open the printed URL with `?online=1` in two tabs. `npm run server` alone starts a Colyseus game server on port 2567 (`PORT` overrides it) with a `game` room of up to 8 players. The server clamps reported positions to the arena, limits movement speed and syncs each player's position and yaw/pitch to the room.

Open the game with `?online=1` (for example `http://127.0.0.1:5173/?online=1`) to connect; add `&server=http://host:port` to use another server. The client sends its pose at 20 Hz, and only when it changed. Other players appear as simple coloured blockout avatars (body, head and gun) that face where they look; their motion is smoothed by rendering about 0.1 s in the past. A small HUD line (right side) shows `ONLINE: N players` or `OFFLINE: ...`; the game stays playable offline if the server is unreachable or the connection drops. To try it, open the game in two browser tabs with `?online=1`.

Online combat: the client reports each shot (weapon slot, eye position, direction); the server rejects shots from a position far from the player's known eye, applies a fire-rate limit, raycasts against other players, the AI targets and the static arena geometry (`shared/arena.ts`), and decides the damage from its own weapon table (the client never sends damage or a victim). Players have 100 HP, a kill shows `PLAYER DOWN`, and a dead player respawns after 2.5 s at a random spawn point (`SPAWN_POINTS` in `shared/protocol.ts`); the HUD line shows your kills and deaths. The four AI targets (`shared/targets.ts`) are owned by the server while online: it moves them, applies damage and respawns, and fires their slow projectiles at the nearest living player (static cover and server boxes block them); clients only draw them. Offline, the original local targets and damage are used unchanged. While connected, local sources of player damage are ignored. Boxes are simulated by the server (`server/rooms/boxSim.ts`) and synced to all clients: walk into them to push them, shoot them for an impulse, `E` grabs or drops a box and `G` throws it (the server checks reach, line of sight and one box per player; held boxes drop on death or leaving), and a fast heavy box damages AI targets. The server validates and simulates hand grenades and launcher rounds, synchronizes their positions, and broadcasts explosions; it applies blast damage and box impulses, including self-damage. Local boxes are kinematic obstacles that follow the server snapshots, so pushes show about one round trip late. Stress boxes (`K`/`L`) are offline only.

To test poor connections add `&latency=120&jitter=30&loss=5` (ms each way, extra random ms, and percent of pose updates lost). It delays your outgoing poses and shots and incoming remote poses, targets and projectiles, drops some pose updates, and shows `SIM ...` on the HUD line. It simulates the link on the client only; the transport itself is reliable, so real packet loss would show up as extra delay.

## Physics stress test

Press `K` to drop 25 extra 0.5 m boxes (up to 500) and `L` to clear them. The `PHYSICS` readout shows average and max ms per physics step. Headless measurements: 100 boxes ~0.12 ms/step, 250 ~0.35, 500 ~1.24.

For a repeatable server-side starting point, run `npx tsx server/benchmarks/roomTick.ts`. It samples room simulation ticks with two and eight stationary players and the default boxes after a warmup. AI fire, networking, state encoding and real-time scheduling are excluded; it is not a full multiplayer load test.

## Prototype notes

- The arena, cover, weapons, and target dummies are simple procedural placeholders, styled with cel shading and geometric outlines.
- By default, shooting uses Rapier projectiles for player weapons and target shots and the player uses a Rapier character controller; with `?physics=0`, shooting uses Three.js raycasting and player collision uses lightweight 3D box checks. The training gate ahead of spawn is low enough to pass beneath while crouching.
- The live FPS/frame-time readout is at the upper-right of the gameplay HUD, below “TRAINING SIMULATION”; it is hidden on the start screen. Press `B` for a 10-second fixed-view benchmark. A centered status banner shows the countdown and explains that movement, mouse look, aiming, and firing are paused; press `B` again to cancel. Controls resume automatically when the run finishes or is cancelled. Average FPS, average frame time, and 1% low FPS remain on-screen, and the measurements are logged to the browser console. Repeat with the same browser, window size, and view when comparing runs.
- Targets fire visible moving projectiles with randomized aim; cover blocks their shots. The player respawns after a short countdown. Targets register hits and briefly reset; there is no scoring or ragdoll system.
- Player health, damage and the respawn countdown are handled by the testable `src/game/playerHealth.ts` module; movement and respawn positioning remain in `src/main.ts`.
- Pointer lock requires a user gesture and works best in a desktop browser. This prototype does not target touch input.
- Asset research and licensing notes are in [`ASSETS.md`](./ASSETS.md).
