# Lightweight performance benchmark

Purpose: reveal how Game02 performs as bots and buildings increase, without building a performance platform.

## Run

Node 22+, install normal dependencies and Chromium once:

```sh
npm ci
npx playwright install chromium
npm run benchmark
```

The dedicated GitHub Actions workflow runs automatically on all pull requests and pushes to main, and can be dispatched manually. It uploads the JSON report and writes a table to the job summary. Superseded PR runs are cancelled.

The benchmark runs on `ubuntu-24.04`, which Playwright 1.58.2 supports for installing Chromium and its Linux dependencies.

Browser console errors include the source URL when Chromium provides it, so missing resources can be identified in the log and report.

Each stage allows up to three minutes after navigation for the selected map to deploy. A failed stage reports its workload, the browser's connection status and whether the client joined the server room.

Local options (environment variables):

| Variable | Default | Description |
|---|---:|---|
| BENCHMARK_MAX_BOTS | 50 | 5–50 |
| BENCHMARK_MAX_BUILDINGS | 50 | 5–50 |
| BENCHMARK_SECONDS | 30 | 2–120 seconds per progressive stage |
| BENCHMARK_SEED | 12345 | Reproducible asset selection and rotation |
| BENCHMARK_DESTRUCTION | 1 | Set 0 to disable scripted structural damage |
| BENCHMARK_HEADLESS | 0 locally, 1 in CI | Set 1 for headless |
| BENCHMARK_CHROMIUM_PATH | unset | Optional custom Chromium executable |

Example short local run:

```sh
BENCHMARK_MAX_BOTS=10 BENCHMARK_MAX_BUILDINGS=10 BENCHMARK_SECONDS=5 npm run benchmark
```

## Scenario

- Short official training-map smoke, then increasing 5/10/20/30/40/50 stages capped independently by the requested maxima.
- Fresh isolated browser context and room per stage. The transient map fixture derives from the existing Map Editor export and uses existing Blender-authored buildings, with a central bot lane. It uses the normal custom-map importer and server validation; it is not an official map or a new authored asset.
- A real Colyseus room runs the normal AI, movement, weapons, damage, replication and Rapier. The benchmark process adds genuine bots through the existing server implementation to exceed the current authored-map limit of 16 without changing the shipped limit or adding a network/admin endpoint.
- Warm-up after the client observes the expected roster; camera follows an orbit in the dedicated benchmark build. The scripted destruction event runs during the measured stage through the authoritative blast and damage paths. No weapon tuning changes.
- The seed fixes fixture content, not all simulation randomness or real-time scheduling. This is a comparable workload, not deterministic replay.

## Metrics and interpretation

JSON schema v1 records frame count, FPS, 1% low (reciprocal of mean of slowest 1% of frame intervals), p95 frame time, draw calls and triangles, client physics body/debris peaks, server active dynamic bodies at stage end, server simulation tick mean/p95/rate, server physics step mean, process RSS/heap, optional client JS heap, structural damage and runtime errors. Renderer and pixel dimensions are reported.

The browser frame measurement uses actual rendered-frame intervals. Server tick cost excludes Colyseus patch encoding and transport; server RSS includes the benchmark harness and Vite build process, and the reported browser heap is a Chromium estimate rather than total browser memory. The bots are server-owned, not individual network clients. This does not certify 50 simultaneous human connections or all map layouts. Low FPS on software rendering is expected; use the same local M1 device and graphics settings for hardware comparisons. No performance threshold is enforced until a baseline exists.

Crashes, map/load/connection failures, incorrect roster, no valid frame/tick samples, or failed controlled destruction fail the workflow, while performance values are informational. Partial completed-stage reports and the failure reason are preserved.

The normal `B` in-game benchmark and existing `benchmark:m4` / `benchmark:fracture` commands remain unchanged. No runtime monitoring service, database, regression gate, or automatic optimization is included.
