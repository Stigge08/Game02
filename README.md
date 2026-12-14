# Blockout — Browser FPS Prototype

A desktop-browser FPS sandbox built with TypeScript, Vite, Three.js and Rapier. Colyseus provides a local multiplayer prototype; it is not a production service.

## Run locally

Requires Node.js 20+.

```sh
npm ci
npm run dev
```

Open the Vite URL and choose **Enter Range**. Click the game to capture the mouse; `Esc` opens Deploy and releases it.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the browser client |
| `npm run online` | Start client and local game server |
| `npm run server` | Start only the Colyseus server |
| `npm run online:share` | Share a temporary test session through Cloudflare Quick Tunnels |
| `npm test` | Run Vitest |
| `npm run check` | Type-check client and server |
| `npm run build` | Type-check and create production build |
| `npm run preview` | Preview the production build |

## Play modes

The Deploy menu links to the three current experiences:

- **Training Range** — the default physics/combat sandbox. Run offline or join the shared `game` room with `?online=1`.
- **Sparring Range** — one-human local-server room with manually spawned teammate/enemy bots. Open with `?online=1&mode=practice`.
- **Solo Checkpoint** — one-human local-server 2v2 round against three server-owned bots. Capture the central point; first team to 60 wins. Open with `?online=1&mode=checkpoint`.

The practice and checkpoint rooms require the local Node server. They do not require a second PC or internet access. Mode rules and implementation ownership are documented in [documentation/modes/](documentation/modes/README.md).

## Controls

| Input | Action |
|---|---|
| WASD | Move |
| Mouse | Look |
| Shift / Ctrl / Space | Sprint / crouch / jump |
| Left mouse | Fire or use the equipped item |
| Right mouse | Aim; class-tool-specific secondary action |
| R | Reload or refill adhesive bombs |
| 1 / 2 / 3 or mouse wheel | Select regular weapons |
| E | Interact, pick up/move objects, use built-in class equipment; hold for repair |
| Q | Equip or preview the current class deployable |
| G | Throw a hand grenade |
| I (hold) | Inspect the object under the crosshair |
| B | Start/cancel the fixed 10-second benchmark |
| Esc | Open Deploy / Settings |

Interaction priority and class-tool details are described in the relevant [mode and system documentation](documentation/INDEX.md). Online class changes after first deployment are queued for the next respawn. Respawn returns directly to gameplay.

## Current prototype

- Rapier physics with pushable, throwable objects, explosive barrels, projectiles and destructible brick-grid structures.
- Structural damage changes cover and routes; detached fracture pieces are client-local, nonblocking presentation.
- Targets and sparring soldiers use the shared animated character/ragdoll foundation.
- Five class roles and class-configured loadouts, including medical/ammunition packs, breach/proximity bombs, sentries, artillery, binoculars and repair interactions.
- First-/third-person camera selection and a development-only asset editor, tuning tools and animation inspection.

The game is still a prototype. It has no production authentication, matchmaking, reconnect/session recovery, human-versus-human match mode, vehicle gameplay or production deployment. Advanced tactical AI, final art/audio and broader map content remain unfinished.

## Documentation

Start at the [Documentation Index](documentation/INDEX.md). It identifies the single owner for each topic, current mode documentation, system specifications and archived concepts.

## Test and verification

Run `npm test`, `npm run check` and `npm run build`. Test-file presence is not proof that tests passed. Current evidence and limitations are tracked in [IMPLEMENTATION.md](IMPLEMENTATION.md).
