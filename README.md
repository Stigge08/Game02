# Blockout — Browser FPS Prototype

A desktop-browser FPS sandbox built with TypeScript, Vite, Three.js and Rapier. Colyseus runs the same prototype gameplay on a local or remote server; it is not a production service.

## Run locally

Requires Node.js 20+.

```sh
npm ci
npm start
```

This starts the game server and Vite together. Open the Vite URL and choose **Enter Range** once the server session is ready. Click the game to capture the mouse; `Esc` opens Deploy and releases it. The room keeps running while the menu is open.

For another device on the same network, run `npm run start:lan` instead and open a **Network** URL printed by Vite. Allow ports 5174 and 2567 through the host firewall if needed. LAN access has no authentication; use it only on a trusted network. Phone gameplay may be limited by desktop-oriented controls.

## Commands

| Command | Purpose |
|---|---|
| `npm start` | Start client and local game server, including development scenarios |
| `npm run start:lan` | Start both servers for access from the local network |
| `npm run dev` | Start only the browser client; requires a running game server |
| `npm run online` | Alias for the combined local launcher |
| `npm run server` | Start only the Colyseus server |
| `npm run online:share` | Share a temporary test session through Cloudflare Quick Tunnels |
| `npm test` | Run Vitest |
| `npm run benchmark` | Run automated progressive performance playtest (requires Playwright Chromium) |
| `npm run check` | Type-check client and server |
| `npm run build` | Type-check and create production build |
| `npm run preview` | Preview the production build |
| `npm run terrain:materials` | Regenerate the legacy experimental procedural terrain textures |
| `npm run terrain:materials:download` | Download the bundled CC0 Poly Haven terrain PBR textures |
| `npm run terrain:foliage` | Generate editable Blender terrain foliage prototypes and their runtime GLB |

## Play modes

The Deploy menu keeps game modes in a persistent sidebar. Choose a mode, select its map from the map gallery, then configure a class and its loadout. The gallery collapses to a compact map summary after selection. Each mode's built-in arena is labeled **Legacy** and remains playable. Create new maps in the Map Editor; approved exports in the [server's official map folder](maps/official/README.md) appear in compatible modes. Browser imports remain separate and never replace an official map.

The Map Editor saves local JSON files. Use **Import Custom Map JSON** in Deploy to add a map to the browser’s local custom-map library. Imported maps remain available across page navigation and appear in every mode they support; incompatible modes are clearly disabled. Selecting a map does not interrupt the current room. Deploy starts a new server-backed session for that map, and the server validates it again before the immutable session begins. Base Destruction maps need Blender-authored structural profiles assigned to both teams.

The three playable modes are:

- **Training Range** — the default server-backed sandbox. Press T to open the controls panel and choose a loadout or, as host, add, freeze, and clear bots and props.
- **Checkpoint** — a 2v2 capture round for one to four humans, with bots filling empty slots. Capture the central point; first team to 60 wins. Open with `?mode=checkpoint`.
- **Base Destruction** — a 2v2 test map with bots that humans can replace. Destroy 75% of the opposing base to collapse it and lock that team's respawns, then eliminate its standing players. Open with `?mode=base-destruction`.

Every mode requires the Node game server. Local sessions do not require a second PC or internet access. Local and remote hosts run the same gameplay implementation. Mode rules and implementation ownership are documented in [documentation/modes/](documentation/modes/README.md).

Development defaults to the current hostname on port 2567. For production, set `VITE_GAME_SERVER_URL` when building, or use an explicit `?server=https://your-game-server` override. HTTPS pages require a secure server endpoint; production never silently falls back to localhost.

Connection failure blocks gameplay and offers Retry. Temporary loss automatically reserves the same session for 30 seconds; same-tab reload recovery uses session storage. The world continues and the player remains vulnerable while disconnected. Expired sessions require an explicit new session. There is no offline fallback or server-restart persistence.

## Controls

| Input | Action |
|---|---|
| WASD | Move |
| Mouse | Look |
| Shift / Ctrl / Space | Sprint / crouch / jump |
| Left mouse | Fire or use the equipped item |
| Right mouse | Aim; class-tool-specific secondary action |
| Middle mouse (wheel press) | Switch between first- and third-person while playing |
| R | Reload from carried reserve |
| 1 / 2 / 3 or mouse wheel | Select regular weapons; scroll to adjust zoom while aiming with a magnifying Bolt-Action Rifle scope |
| E | Interact, pick up/move objects, use built-in class equipment; hold for repair or Medic teammate revive |
| Q | Equip or preview the current class deployable |
| G | Throw a carried hand grenade |
| V | Quick punch; hit characters, nudge movable props, or strike cover |
| I (hold) | Inspect the object under the crosshair |
| Tab (hold) | Show the live match scoreboard; release to dismiss in every mode |
| T | Toggle Training Range controls panel (Training Range only) |
| B | Start/cancel the fixed 10-second benchmark; completed runs download a JSON report |
| Esc | Open Deploy / Settings |

During active gameplay, Tab is captured by the scoreboard and does not move focus through browser-page controls. Deploy, Settings and dialogs retain normal Tab navigation.

The visual controls reference is available from **Settings → Controls**. Its keyboard and mouse bindings are shared with gameplay input definitions in `src/application/controlBindings.ts`; the generated reference lives in `src/presentation/controlBindings.ts`.

Interaction priority and class-tool details are described in the relevant [mode and system documentation](documentation/INDEX.md). In Training Range, changing your loadout while alive applies immediately with full ammo. In objective modes, changes after first deployment are queued for the next respawn. Respawn returns directly to gameplay.

Stand within view and reach of a supply station or a deployed Support ammo crate to replenish reserves and carried explosives. While downed, move the mouse to take over the camera or left-click to return to your character. After three seconds, press Space or Enter or click the Respawn button to request an early respawn.

## Current prototype

- Rapier physics with pushable, throwable objects, explosive barrels, projectiles and destructible brick-grid structures.
- Structural damage changes cover and routes; detached fracture pieces are client-local, nonblocking presentation.
- Range bots, the local mirror and developer-only targets use the shared animated character/ragdoll foundation.
- Five class roles and class-configured loadouts, including medical/ammunition packs, breach/proximity bombs, sentries, artillery, binoculars and repair interactions.
- First-/third-person camera selection, server-owned development scenarios, legacy-preset export and isolated animation inspection.
- A local Map Editor-to-runtime workflow for immutable custom-map test sessions, including Blender-authored structural destruction, team-owned integrity, authored spawns, supplies, objectives and playable bounds.

The game is still a prototype. It has no production authentication, matchmaking, durable server-restart recovery, vehicle gameplay or production deployment. Advanced tactical AI, final art/audio and broader map content remain unfinished.

## Documentation

Start at the [Documentation Index](documentation/INDEX.md). It identifies the single owner for each topic, current mode documentation, system specifications and archived concepts.

## Test and verification

Run `npm test`, `npm run check` and `npm run build` locally. GitHub Actions also runs the test suite and production build on every branch push and pull request targeting `main`. Test-file presence is not proof that tests passed; check the Actions result for the exact commit. Current evidence and limitations are tracked in [IMPLEMENTATION.md](IMPLEMENTATION.md).

### Performance benchmark

Install the benchmark browser once, then run:

```sh
npx playwright install chromium
npm run benchmark
```

Local runs and GitHub Actions default to the ground camera. Use `BENCHMARK_CAMERA=orbit npm run benchmark` for the aerial route. The benchmark uses a temporary production-mode client build and a loopback-only server. The default schedule measures 5 seconds on the official Training Range, then 20 seconds each at 10/10 and 30/30 bots/buildings and 30 seconds at 50/50. Use `BENCHMARK_FULL=1 npm run benchmark` for all six progressive stages. On your Mac the Chromium window runs headed by default; keep it visible and use consistent power/display settings. GitHub Actions runs the headless benchmark automatically only when a new pull request targeting `main` opens. Manual runs require explicit owner approval. FPS on hosted software rendering is not comparable to the M1 60 FPS target.

The GitHub Actions summary and default local `benchmark-results/ground/report.json` contain frame timing, server tick and physics timing, draw calls, triangles, body/debris counts, memory and runtime errors. Timings are informational, not pass/fail thresholds. See [Performance benchmark details](documentation/plans/performance-benchmark.md).
