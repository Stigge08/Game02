# Unified Local and Online Gameplay Migration Plan

**Status:** Proposed architecture direction, approved for planning; implementation has not started.
**Branch:** `plan/unify-local-online-gameplay`

## Decision

Game02 should use one networked gameplay path in every play session. The browser client always connects to a Colyseus room. The room may be hosted by a local development server or by a remote server; this hosting choice must not select a different gameplay implementation.

Remove the `?online=1` opt-in once the unified path is ready. Keep `?server=` as an optional server-address override for development/testing and remote hosting. Keep `?mode=` for selecting Training Range, Sparring Range or Solo Checkpoint.

This is a migration, not a rewrite. Preserve the existing client/server/shared boundaries and move only the remaining offline-only gameplay behavior that is required for parity.

## Why change

The current client has two gameplay paths:

- Training Range runs without a server by default and can optionally join the shared `game` room with `?online=1`.
- Sparring Range and Solo Checkpoint require a local server and connect because a mode is present in the URL.
- `src/main.ts` conditionally creates `NetworkClient` only when online is enabled or a server-only mode is selected. It contains many offline-versus-online branches.
- `src/net/networkClient.ts` treats networking as opt-in and documents `?online=1`.
- `src/presentation/playSession.ts` adds `online=1` to the bot-mode links.
- `npm run online` already starts both the Node game server and Vite client for local development.

This split increases the chance that a feature behaves differently in local and multiplayer sessions, and requires duplicated behavior or extra conditionals.

## Target architecture

```text
Browser client
  - input, rendering, audio, HUD and interpolation
  - sends player intent / requests
  - displays replicated authoritative state
             |
             | Colyseus WebSocket (always)
             v
Game server / selected room
  - room and mode lifecycle
  - validates player actions and owns gameplay outcomes
  - bots and team/round rules
  - authoritative combat, damage, explosives and structural state
             |
       host location varies
        /             \
 local Node server   remote Node server
 development         hosted multiplayer
```

The room and mode determine gameplay rules. The server address determines where the session runs. Neither should enable or disable a separate local simulation path.

### Session and URL behavior

- No `online` query parameter.
- No parameter: connect to the default local development server address during local development, or to the configured production server address in a deployed build.
- `?server=<url>`: optional explicit server override for development, testing and remote environments.
- `?mode=practice` and `?mode=checkpoint`: continue selecting the existing specialized rooms/experiences.
- Training Range joins the `game` room by default.
- Connection failure is visible and recoverable (retry/reconnect behavior to be designed); it must never silently switch into a different offline gameplay implementation.

Production server URL configuration must not rely on a localhost default. Use a build/runtime configuration mechanism appropriate to the existing Vite setup.

## Important browser constraint

A normal browser page cannot start a Node.js server process on the player's machine. Therefore:

- During development, `npm run online` can continue to launch Vite and the local server together; the client connects automatically without `?online=1`.
- A deployed browser game connects to a hosted server, including for solo/bot sessions if those are offered.
- Truly offline standalone play would require a separately installed/running local service or a packaged desktop launcher (for example, a future wrapper). It cannot be promised by simply removing a query parameter.

The project owner must decide later whether a packaged local-server launcher is worth supporting. It is not required for this migration.

## Migration phases

### Phase 0 — Baseline and inventory

1. Confirm the current main branch and passing baseline: `npm test`, `npm run check`, `npm run build`.
2. Map all offline-only branches in `src/main.ts` and related client modules.
3. Classify each behavior as:
   - gameplay outcome that must move to or be requested from the server;
   - client-side presentation/cosmetic behavior that can remain local;
   - development-only tool that can remain client-local and be explicitly restricted to local development.
4. Identify every URL, menu, test, script and documentation reference to `online=1`.
5. Record which room currently owns each gameplay responsibility and identify missing server behavior before changing the client.

**Deliverable:** a source-backed parity checklist. Do not remove the offline path in this phase.

### Phase 1 — Make connection selection explicit and unconditional

1. Introduce one server-URL resolver with a clear development default and production configuration.
2. Always construct and connect the network client for playable sessions.
3. Keep the existing room/mode selection behavior; do not combine this work with a room redesign.
4. Replace the opt-in/offline status model with clear connecting, connected and connection-error states.
5. On connection failure, show a useful error and retry option; do not fall back to local gameplay.
6. Remove `online=1` generation from mode navigation and update the local development instructions.

**Acceptance:** Training Range, Sparring Range and Solo Checkpoint all attempt to join their intended server room without an online query flag. A missing server produces a clear connection error, not offline gameplay.

### Phase 2 — Reach gameplay parity behind the server connection

1. Compare Training Range offline behavior with current `GameRoom` behavior.
2. For every gameplay-affecting offline-only behavior, add the required server request, validation, authoritative simulation/state and replication.
3. Reuse shared rules and existing room simulation modules where appropriate; do not create a second server implementation for each mode.
4. Keep visual-only effects, interpolation, local input, camera and nonblocking debris client-side.
5. Keep developer tools explicitly development-only; decide case-by-case whether an editor action needs a server request or should remain a local authoring tool.
6. Add focused room/protocol tests for each migrated behavior before removing its offline counterpart.

**Acceptance:** every player-visible gameplay outcome used in the supported modes follows the same server-backed code path. Differences are caused by mode rules/configuration, not an offline-versus-online switch.

### Phase 3 — Remove the legacy offline gameplay path

1. Remove offline simulation branches only after their server-backed replacements are covered by tests.
2. Remove `onlineSettings` and the `online=1` parameter handling.
3. Remove obsolete offline-only networking fallbacks and duplicated state handling.
4. Preserve client-local presentation and development tools where justified.
5. Simplify the connection lifecycle and UI around the single networked session model.

**Acceptance:** no playable mode starts a separate offline gameplay simulation; no code or documentation requires `online=1`.

### Phase 4 — Verification and documentation

1. Run focused tests, then `npm test`, `npm run check` and `npm run build`.
2. Verify local development startup using `npm run online` with no query flag.
3. Ask the project owner to perform browser playtests for all three modes and a two-client Training Range session.
4. Verify that connection loss is visible and does not create divergent local state.
5. Update README, mode docs, networking/architecture docs and `IMPLEMENTATION.md` based on actual verified behavior.
6. Update the roadmap only if migration work changes milestone sequencing.

## Acceptance criteria for the complete migration

- All playable sessions connect to a Colyseus server.
- Training Range, Sparring Range and Solo Checkpoint use their existing intended rooms/mode rules without `?online=1`.
- Local development uses the same server-backed gameplay path as remote hosting.
- Bots run server-side in both solo/bot and multiplayer sessions.
- Gameplay outcomes are not duplicated between an offline client simulation and an online server simulation.
- Client-side presentation remains responsive and local where it does not determine authoritative outcomes.
- Server connection failures are explicit; there is no silent offline fallback.
- Tests cover migrated request validation, server outcomes and replication.
- README and canonical architecture/networking/mode documentation describe the implemented behavior accurately.

## Non-goals

- Rewriting the game engine, renderer, physics engine or room system.
- Moving every visual calculation or cosmetic effect to the server.
- Implementing production authentication, matchmaking, reconnect/session recovery or deployment as part of this migration.
- Building a desktop launcher or promising offline browser play.
- Changing existing mode rules, bot difficulty design, weapons, destruction behavior or game balance.

## Risks and decisions to resolve during implementation

- **Player movement and physics boundary:** current online play validates and replicates client poses, while some local physics remains client-side. Phase 0 must distinguish accepted pose validation from fully server-simulated movement; do not describe the current system as fully server-simulated.
- **Training Range parity:** the offline sandbox may contain interactions that the current `game` room does not yet support. Inventory these before deleting any code.
- **Latency and responsiveness:** local prediction/presentation may still be needed, but must not become a second source of gameplay truth.
- **Connection lifecycle:** retry, intentional disconnect, server switching and room rejoin semantics need focused design and tests.
- **Server configuration:** local defaults must not leak into production builds.
- **Developer tools:** asset editing and physics tuning are not ordinary player gameplay and may need a distinct local-development path.

## Implementation discipline

Follow the repository workflow: PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT. Create a fresh branch from the latest `main` for each implementation phase. Do not start Phase 1 until the project owner has reviewed and approved this plan. Keep each phase small and independently testable; do not combine this migration with unrelated gameplay features.
