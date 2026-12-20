# Lightweight performance benchmark

Purpose: reveal how Game02 performs as bots and buildings increase, without building a performance platform.

## Run

Node 22+, install normal dependencies and Chromium once:

```sh
npm ci
npx playwright install chromium
npm run benchmark
```

The dedicated workflow runs automatically only when a new pull request targeting `main` opens. Updates, reopened PRs, pushes and merges do not trigger it. Only the repository owner can dispatch or rerun the benchmark job. Local benchmarks require explicit owner approval for that run. It uploads the JSON report and writes a table to the job summary. Superseded PR runs are cancelled.

The benchmark runs on `ubuntu-24.04`, which Playwright 1.58.2 supports for installing Chromium and its Linux dependencies.

Browser console errors include the source URL when Chromium provides it, so missing resources can be identified in the log and report.

Each stage allows up to three minutes after navigation for the selected map to deploy. A failed stage reports its workload, the browser's connection status and whether the client joined the server room.

Local options (environment variables):

| Variable | Default | Description |
|---|---:|---|
| BENCHMARK_CAMERA | ground | Use `orbit` for the aerial route |
| BENCHMARK_MAX_BOTS | 50 | 5–50 |
| BENCHMARK_MAX_BUILDINGS | 50 | 5–50 |
| BENCHMARK_FULL | 0 | Set 1 for the original six progressive stages |
| BENCHMARK_SECONDS | Schedule | Override each custom stage with 2–120 seconds. Official smoke stays capped at 5 seconds. |
| BENCHMARK_SEED | 12345 | Reproducible asset selection and rotation |
| BENCHMARK_DIAGNOSTIC | 0 | Set 1 for the independent sweeps and paired controls below |
| BENCHMARK_RIGS | 1 | Set 0 to omit all client soldier and target rigs in the benchmark build |
| BENCHMARK_DESTRUCTION | 1 | Set 0 to disable scripted structural damage |
| BENCHMARK_HEADLESS | 0 locally, 1 in CI | Set 1 for headless |
| BENCHMARK_CHROMIUM_PATH | unset | Optional custom Chromium executable |

Example short local run:

```sh
BENCHMARK_MAX_BOTS=10 BENCHMARK_MAX_BUILDINGS=10 BENCHMARK_SECONDS=5 npm run benchmark
```

## Scenario

- Local and automatic PR runs start with a 5-second official smoke and measure 10/10, 30/30 and 50/50 bots/buildings for 20, 20 and 30 seconds respectively. The 75 seconds exclude startup, loading and warm-up.
- Use `BENCHMARK_FULL=1 npm run benchmark` or select **full** on manual dispatch for 5/10/20/30/40/50 stages of 30 seconds each. Diagnostics take precedence over full mode. Leave the manual seconds input blank for scheduled durations. Independent caps still apply and duplicate stages are removed.
- Fresh isolated browser context and room per stage. The transient map fixture derives from the existing Map Editor export and uses existing Blender-authored buildings, with a central bot lane. It uses the normal custom-map importer and server validation; it is not an official map or a new authored asset.
- A real Colyseus room runs the normal AI, movement, weapons, damage, replication and Rapier. The benchmark process adds genuine bots through the existing server implementation to exceed the current authored-map limit of 16 without changing the shipped limit or adding a network/admin endpoint.
- Warm-up after the client observes the expected roster; camera follows the selected route in the dedicated benchmark build. The scripted destruction event runs during the measured stage through the authoritative blast and damage paths. No weapon tuning changes.
- The seed fixes fixture content, not all simulation randomness or real-time scheduling. This is a comparable workload, not deterministic replay.

## Ground camera

Local and automatic PR runs default to ground level. Manual GitHub Actions runs can choose either camera and enable diagnostics independently. The automatic job runs only the progressive workload. For the aerial stress test use `BENCHMARK_CAMERA=orbit npm run benchmark`. Add `BENCHMARK_DIAGNOSTIC=1` with either camera for the diagnostic workload. The official training smoke pans from the first non-bot spawn. Custom stages follow a 30-second loop along the reserved central street, looking toward each side and sampling terrain elevation. This moves the spectator camera only. It does not simulate player input or test indoor navigation.

Ground reports go under `benchmark-results/ground/` and aerial reports under `benchmark-results/`, with the same optional terrain and diagnostic subdirectories. Compare matching camera, map, seed, duration and graphics settings. The increased fog and clipping distances change the visible workload even on the original orbit.

## Diagnostic comparisons

With explicit approval for one run, use `BENCHMARK_DIAGNOSTIC=1 npm run benchmark`. The usual official smoke runs first. Custom stages override the individual rig and blast flags:

1. Hold bots at five and increase buildings, then hold buildings at five and increase bots. Share the 5/5 baseline. Keep rigs enabled and omit the scripted blast.
2. At the two requested maxima together, cross rigs on/off with scripted blast on/off. Reuse any identical sweep stage. Default caps give 15 custom stages.

Read `benchmark-results/ground/diagnostic/report.json` (under `terrain/diagnostic/` for terrain mode). Compare rows with matching counts and only one changed flag. `destruction` controls the single scripted event, while normal gameplay damage remains enabled. `blastMs` measures synchronous server work outside the tick, including any fallback damage. Check actual damaged bricks. `rigs` controls the entire client rig system, including live avatars, meshes and death physics. Check `rigsPeak` for the observed count. Server AI and hit detection remain enabled. This comparison cannot isolate corpse-only costs.

## Metrics and interpretation

JSON schema v3 records frame count, FPS, 1% low (reciprocal of mean of slowest 1% of frame intervals), p95 frame time, draw calls and triangles, client physics body/debris peaks, server active dynamic bodies at stage end, server simulation tick mean/p95/rate, server physics step mean, process RSS/heap, optional client JS heap, structural damage and runtime errors. Renderer and pixel dimensions are reported.

The terminal counts frames over 50 ms. Each stage's `spikes` object records p99, counts over 33⅓ and 50 ms, and the five longest frames above 50 ms with elapsed time and CPU timings. It also counts observed JavaScript heap drops of at least 1 MiB and how often those drops coincide with frames over 50 ms. Missing heap data yields null. A drop can indicate collection, but Chromium's sampling and rounding cannot establish cause. Check a browser performance trace before attributing stalls to garbage collection.

Phase summaries give mean, p95 and max milliseconds. Server method times are inclusive totals per tick including idle zeros. For example, `tickSparring` includes `visibleOpponent` and `moveBots`, and `tickBoxes` includes the box simulation step. Client times are CPU wall time per frame. `updateMs` covers pre-render work including `simulationMs` for the sandbox step and callbacks. `rigMs` overlaps those phases and covers remote interpolation, rig preparation and mesh synchronization. `renderMs` measures CPU render submission including any stalls, not GPU execution. Do not sum overlapping phases. Compare sample counts before interpreting tail percentiles.

The browser frame measurement uses actual rendered-frame intervals. Server tick cost excludes Colyseus patch encoding and transport; server RSS includes the benchmark harness and Vite build process, and the reported browser heap is a Chromium estimate rather than total browser memory. The bots are server-owned, not individual network clients. This does not certify 50 simultaneous human connections or all map layouts. Low FPS on software rendering is expected; use the same local M1 device and graphics settings for hardware comparisons. No performance threshold is enforced until a baseline exists.

Crashes, map/load/connection failures, incorrect roster, no valid frame/tick samples, or failed controlled destruction fail the workflow, while performance values are informational. Partial completed-stage reports and the failure reason are preserved.

The normal `B` in-game benchmark and existing `benchmark:m4` / `benchmark:fracture` commands remain unchanged. No runtime monitoring service, database, regression gate, or automatic optimization is included.

## Terrain and second-client checks

Run a bounded benchmark on the official Training Range followed by a jungle-painted custom fixture with five bots and controlled destruction.

```sh
BENCHMARK_TERRAIN=1 BENCHMARK_TWO_CLIENTS=1 BENCHMARK_MAX_BOTS=5 BENCHMARK_MAX_BUILDINGS=5 BENCHMARK_SECONDS=30 npm run benchmark
```

The terrain flag adds a flat painted heightfield to the transient custom fixture and directs output to `benchmark-results/ground/terrain/report.json`. The two-client flag joins a second page after the timed interval, checks that both pages are connected to the expected map, checks the peer bot count and verifies two connections in the authoritative room. A successful stage records `peerVerified`. FPS measures the first viewport alone. This workload does not cover every generated relief, biome, resolution or graphics preset.
