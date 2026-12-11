# Blockout — Browser FPS Prototype

A TypeScript browser-based FPS sandbox with Three.js rendering, Rapier physics and an experimental Colyseus multiplayer server. This is an evolving prototype, not a production-ready multiplayer release.

## Quick start

Requires Node.js 20+.

```sh
npm install
npm run dev
```

Open the Vite URL (normally `http://127.0.0.1:5173/`). Click **Enter Range** to capture the mouse; press `Esc` to release it.

## Useful commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start browser client |
| `npm run server` | Start Colyseus server (default port 2567; `PORT` overrides) |
| `npm run online` | Start client and server together |
| `npm run online:share` | Build and expose temporary Cloudflare quick-tunnel links for testing |
| `npm test` | Run Vitest suite |
| `npm run check` | Type-check client and server |
| `npm run build` | Type-check and create production client build |
| `npm run preview` | Preview the production build |

## Controls

| Input | Action |
|---|---|
| WASD | Move |
| Shift / Ctrl / Space | Sprint / crouch / jump |
| Mouse | Look |
| Right / left mouse | Aim / fire |
| R | Reload |
| 1 / 2 / 3 | Select weapon slot (3: launcher) |
| E | Pick up or drop nearby physics box |
| G | Throw held box; otherwise throw grenade |
| I (hold) | Inspect world object under crosshair |
| B | Run/cancel 10-second fixed-view benchmark |
| K / L | Add 25 stress boxes / clear stress boxes (offline) |
| Esc | Release pointer / pause |

## Multiplayer smoke test

Run `npm run online`, then open the printed client URL in two browser tabs with `?online=1`. The prototype supports up to 8 room occupants. It has no authentication; temporary share links are for trusted testing only. Add `&server=http://host:port` to select a different server.

Optional client simulation parameters: `&latency=120&jitter=30&loss=5` (selected outgoing requests/pose updates and incoming snapshots are simulated; this is not transport-level packet loss).

## Documentation

Start at [Documentation Index](documentation/INDEX.md).

- [Project vision and scope](documentation/PROJECT_OVERVIEW.md)
- [Gameplay design](documentation/GAME_DESIGN.md)
- [Current architecture and target boundaries](documentation/TECHNICAL_ARCHITECTURE.md)
- [Implementation status and evidence](IMPLEMENTATION.md)
- [Roadmap and milestone gates](documentation/PROJECT_ROADMAP.md)
- [Developer/AI workflow](documentation/DEVELOPMENT_GUIDELINES.md)
- [Physics and destruction](documentation/systems/physics-destruction.md)
- [Multiplayer and authority](documentation/systems/multiplayer-networking.md)
- [AI specification](documentation/systems/ai-system.md)
- [Soldier classes and weapons](documentation/systems/soldier-classes-weapons.md)
- [Vehicles](documentation/systems/vehicles.md)
- [Optional Potion Brawler mode](documentation/modes/potion-brawler.md)
- [Assets and licenses](documentation/production/assets-and-licenses.md)

Detailed live tuning values currently remain in `src/main.ts`; the object inspector and physics sandbox implementation are described in the relevant system docs. Avoid treating prototype-specific controls or values as permanent design decisions.
