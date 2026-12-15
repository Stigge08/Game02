# Unified Local and Online Gameplay Migration Plan

**Status:** Unified client/server implementation delivered; automated verification and owner-playtest evidence are tracked in [IMPLEMENTATION.md](../../IMPLEMENTATION.md). Browser/two-client acceptance remains owner-run.
**Planning branch:** `plan/unify-local-online-gameplay`
**Phase 0 branch:** `docs/unified-gameplay-phase-zero`
**Implementation branch:** `feat/unified-server-gameplay`

The project owner has reviewed the direction and confirmed the recovery and developer-tool scope below. The goal is one maintained gameplay implementation for testing and ordinary play, not merely automatic connection to the existing online path.

## Decision

Game02 should use one networked gameplay path in every play session. The browser client always connects to a Colyseus room. The room may be hosted by a local development server or by a remote server; this hosting choice must not select a different gameplay implementation.

Remove the `?online=1` opt-in once the unified path is ready. Keep `?server=` as an optional server-address override for development/testing and remote hosting. Keep `?mode=` for selecting Training Range, Sparring Range or Solo Checkpoint.

This is a migration, not a rewrite. Preserve the existing client/server/shared boundaries and move only the remaining offline-only gameplay behavior that is required for parity.

## Why change (historical Phase 0 baseline)

The pre-migration client had two gameplay paths:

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
- Initial connection failure is visible and offers Retry. Temporary connection loss automatically attempts to recover the existing session; expiry offers an explicit fresh join. Neither case may silently switch into offline gameplay or a different room.
- Connection and authoritative state synchronization must both complete before gameplay input is enabled.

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

**Completed:** see the [Phase 0 findings](#phase-0-findings-and-parity-checklist). No gameplay code was changed.

### Phase 1A — Make connection selection explicit and unconditional

1. Introduce one server-URL resolver with a clear development default and production configuration.
2. Always construct and connect the network client for playable sessions.
3. Keep the existing room/mode selection behavior; do not combine this work with a room redesign.
4. Replace the opt-in/offline status model with one connection/readiness lifecycle, including synchronizing, reconnecting and session-ended states.
5. On connection failure, show a useful error and retry option; do not fall back to local gameplay.
6. Remove `online=1` generation from mode navigation and update the local development instructions.

**Acceptance:** Training Range, Sparring Range and Solo Checkpoint all attempt to join their intended server room without an online query flag. A missing server produces a clear connection error, not offline gameplay.

### Phase 1B — Recover the authoritative session

This is an approved scope expansion from the original proposal, which excluded automatic reconnect/session recovery.

1. Define the authoritative private recovery snapshot before enabling resume: accepted player pose, current life state, firearm inventory/reload state, explosive stock, selected weapon, active and pending loadouts, and current held/operator state.
2. Use Colyseus server reconnection reservations and SDK automatic reconnect. Recover the same room and player identity, not a new `joinOrCreate` session.
3. Support same-tab page reload with a scoped reconnect token in session storage. Clear the record on intentional leave, mode/server switch or confirmed expiry; do not put tokens in URLs or logs.
4. Recommend a finite **30-second reservation**. The world continues and the disconnected player remains vulnerable. Stop continuous interactions and safely release held objects/operators; preserve bots, deployed devices and round state through their normal lifecycles.
5. Disable buffering/replay of gameplay actions, invalidate delayed work from old connection generations, and keep request IDs unique across reloads while server idempotency caches survive.
6. Wait for authoritative world and private-state reconciliation before enabling input. Apply the accepted server pose before sending new poses; do not resend initial defaults over an existing session.
7. Test successful recovery, repeated recovery/token rotation, reload, cancellation, expiry, consented leave, and server restart. An expired or missing original room produces explicit session-ended feedback and a deliberate fresh-join action.

**Acceptance:** a temporary interruption or same-tab reload resumes current server state without duplicate bots, free resources, stale poses, replayed actions, local gameplay fallback or an accidental new room. Recovery does not persist across server restarts.

### Phase 2 — Reach gameplay parity behind the server connection

1. Compare Training Range offline behavior with current `GameRoom` behavior.
2. For every gameplay-affecting offline-only behavior, add the required server request, validation, authoritative simulation/state and replication.
3. Reuse shared rules and existing room simulation modules where appropriate; do not create a second server implementation for each mode.
4. Keep visual-only effects, interpolation, local input, camera and nonblocking debris client-side.
5. Replace gameplay-affecting developer mutations with repeatable, server-owned scenarios/presets using the existing room simulations. Retire live client gameplay editing only after its unique testing use cases have replacements. Retain isolated animation inspection and read-only presentation tools.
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
- Temporary disconnects and same-tab reloads recover the original live room within a bounded reservation, with authoritative state reconciliation and no action replay.
- Developer gameplay scenarios exercise the same simulation as ordinary sessions; retained isolated presentation tools cannot change gameplay outcomes.
- Tests cover migrated request validation, server outcomes and replication.
- README and canonical architecture/networking/mode documentation describe the implemented behavior accurately.

## Non-goals

- Rewriting the game engine, renderer, physics engine or room system.
- Moving every visual calculation or cosmetic effect to the server.
- Implementing production authentication, matchmaking, server-restart persistence, cross-device recovery or deployment as part of this migration.
- Replacing current human pose validation with fully server-simulated human movement.
- Building a desktop launcher or promising offline browser play.
- Changing existing mode rules, bot difficulty design, weapons, destruction behavior or game balance.

## Original implementation risks

- **Player movement and physics boundary:** current online play validates and replicates client poses, while some local physics remains client-side. Phase 0 must distinguish accepted pose validation from fully server-simulated movement; do not describe the current system as fully server-simulated.
- **Training Range parity:** the offline sandbox may contain interactions that the current `game` room does not yet support. Inventory these before deleting any code.
- **Latency and responsiveness:** local prediction/presentation may still be needed, but must not become a second source of gameplay truth.
- **Connection lifecycle:** the recovery policy below is agreed; its snapshot contracts, cancellation and room cleanup still require implementation and tests.
- **Server configuration:** local defaults must not leak into production builds.
- **Developer tools:** asset editing and physics tuning are not ordinary player gameplay and may need a distinct local-development path.

## Implementation outcome

- Every mode uses its existing room without an online opt-in flag; `npm start` starts the local server and browser together. Endpoint validation, production configuration and explicit failure/retry replace offline fallback.
- Connection and private synchronization gate gameplay. SDK live recovery and same-tab stored-token recovery reserve the original player for 30 seconds; drop releases continuous/held interactions but leaves the world, bots and round running.
- Authoritative pose, inventory/reload, health/lifecycle, active/queued loadouts and exact bricks reconstruct before fresh input. Gameplay intents are not replayed; stale transport/simulation work is invalidated.
- Browser gameplay outcomes, live mutations and stale weapon-preset application are retired. Shared descriptors provide authorized standard/quiet/invincible/physics/stress fixtures through the existing simulations. Presentation, client human movement, collision mirrors, animation inspection and nonblocking cosmetics remain local.
- Unique retired live-authoring ideas and legacy preset data are preserved for review rather than silently discarded.
- Current behavior is owned by the architecture/networking/mode/UI documents. The inventory below is historical evidence of the original split, not current setup instructions.

## Phase 0 findings and parity checklist (historical)

### Baseline

Audited clean `main` at `afa446f600d7d14c048726b2d9b113fea6612059`; a remote-main lookup returned the same revision. On that unchanged revision, this session executed:

- `npm test`: 575 tests passed in 74 files.
- `npm run check`: passed.
- `npm run build`: passed with Vite's large-chunk warning.

No browser/gameplay/two-client playtest, tunnel or performance benchmark was run. Existing passing tests do not establish unified-session or recovery behavior that has not been implemented.

### Gameplay responsibilities

Most ordinary gameplay already has a server counterpart. The principal gaps are session readiness/recovery, canonical configuration, developer test content and removal of duplicated client orchestration.

| Responsibility | Client branch/source | Existing server owner | Required disposition |
|---|---|---|---|
| Connection and entry | [network construction](../../src/main.ts#L254), [mode-only entry gate](../../src/main.ts#L2989), [opt-in resolver](../../src/net/networkClient.ts#L130) | [room registration](../../server/app.config.ts) | Always connect; gate every mode on initialized client mirrors and authoritative state. |
| Failure and disconnect | [fallback cleanup](../../src/main.ts#L282), [client leave handling](../../src/net/networkClient.ts#L595) | [immediate actor/owned-bot cleanup](../../server/rooms/GameRoom.ts#L1691) | Never promote server mirrors to local authority. Separate temporary drop from final leave and retain the original seat/state during recovery. |
| Human movement and physical pushing | [local movement](../../src/main.ts#L2265), [pose stream and physics mode switch](../../src/main.ts#L3420) | [accepted pose validation](../../server/rooms/GameRoom.ts#L229), [BoxSim actor proxies](../../server/rooms/boxSim.ts) | Preserve current client movement/server validation. Server owns resulting box outcomes. Resume from accepted pose, not stale local position. |
| Firearms, reload, impacts | [reload requests](../../src/main.ts#L1735), [local/server firing paths](../../src/main.ts#L2029) | [cadence/inventory validation](../../server/rooms/GameRoom.ts#L725), [hit/impulse resolution](../../server/rooms/GameRoom.ts#L747) | Keep immediate nonblocking visuals; remove local gameplay outcomes. Add authoritative private inventory synchronization for recovery/correction. |
| Health, death, revive, respawn | [local damage/lifecycle](../../src/main.ts#L2173), [status-dependent respawn](../../src/main.ts#L2880), [server presentation callbacks](../../src/main.ts#L579) | [damage/lifecycle](../../server/rooms/GameRoom.ts#L884), [lifecycle tick](../../server/rooms/GameRoom.ts#L990) | Server decides all life transitions; client keeps presentation only. Recover the current life, not the pre-drop life. |
| Training targets | [local target simulation or server presentation](../../src/main.ts#L2801), [local target damage](../../src/main.ts#L2100) | [TargetSim](../../server/rooms/targetSim.ts), [target state replication](../../server/rooms/GameRoom.ts#L1164) | Retain server target updates and local rig rendering; delete local motion/fire/health/respawn decisions. |
| Boxes and explosive barrels | [grab/throw paths](../../src/main.ts#L1989), [interaction paths](../../src/main.ts#L3245), [local physics tick](../../src/main.ts#L3434) | [BoxSim](../../server/rooms/boxSim.ts), [room physics tick](../../server/rooms/GameRoom.ts#L1296) | Keep kinematic client mirrors; remove client physical gameplay authority and status-driven dynamic fallback. |
| Grenades, launcher, breach/proximity bombs | [fire/launch/detonate](../../src/main.ts#L2029), [grenade input](../../src/main.ts#L3310), [local proximity tick](../../src/main.ts#L3590) | [explosive validation](../../server/rooms/GameRoom.ts#L667), [physics/proximity outcomes](../../server/rooms/GameRoom.ts#L1296) | Use existing server ownership, arming, attachment and collateral behavior; remove alternate client outcomes. |
| Blast damage and structural integrity | [local brick damage](../../src/main.ts#L1457), [local blast](../../src/main.ts#L1912), [physics damage callbacks](../../src/main.ts#L4517) | [authoritative explosion](../../server/rooms/GameRoom.ts#L1244), room brick/support updates | Client applies server integrity/collider changes and cosmetic debris only. Recovery must also restore pristine bricks after a missed reset. |
| Medical/ammunition packs | [availability/deployment](../../src/main.ts#L2443), [local stock/heal/resupply tick](../../src/main.ts#L3490) | [class-tool validation](../../server/rooms/GameRoom.ts#L420), [pack simulation](../../server/rooms/GameRoom.ts#L1296), [pickup](../../server/rooms/GameRoom.ts#L1505) | Remove client simulation instances; keep authoritative snapshot visuals/interpolation and feedback. |
| Sentries | [snapshot source](../../src/game/sentryClient.ts#L61), [direct local actions](../../src/game/sentryClient.ts#L156), [local firing tick](../../src/main.ts#L3496) | [request validation/cache](../../server/rooms/GameRoom.ts#L330), [sentry simulation](../../server/rooms/GameRoom.ts#L1296) | Keep placement queries, previews and mirrored colliders; remove local deployment/fire/repair outcomes. |
| Artillery/field tools | [local deployment/store](../../src/main.ts#L2517), [action paths](../../src/main.ts#L2565), [shell/device tick](../../src/main.ts#L3590) | [actions](../../server/rooms/GameRoom.ts#L539), [field-tool tick](../../server/rooms/GameRoom.ts#L593) | Remove local device/shell outcome stores; retain view/trajectory preview. Do not activate deferred mines as parity work. |
| Repair | [request versus direct repair](../../src/main.ts#L2395) | [repair validation/tick](../../server/rooms/GameRoom.ts#L481) | Keep aim/progress preview; server changes integrity. Cancel intent on drop and require fresh input after resume. |
| Classes, loadouts, spotting | [local active selection](../../src/main.ts#L180), [connection defaults](../../src/main.ts#L258), [online-only spotting](../../src/main.ts#L2488) | [active/queued loadouts](../../server/rooms/GameRoom.ts#L392), [team spotting](../../server/rooms/GameRoom.ts#L633) | UI drafts are not active equipment. Recover pending selections privately; do not overwrite them with reconnect defaults. |
| Bots, teams, Checkpoint | [mode/menu presentation](../../src/presentation/playSession.ts) | [mode requests](../../server/rooms/GameRoom.ts#L173), [bots](../../server/rooms/GameRoom.ts#L1055) | Keep existing shared room implementation/subclasses. Recovery must not rerun initial joining and duplicate bots or reset scoring. |
| Reload/reset, menu and benchmark | [Reset Scene reload](../../src/main.ts#L994), [pointer-lock-dependent local tick](../../src/main.ts#L3434) | Rooms keep ticking; Checkpoint has an explicit round reset | Reload will recover, not reset, a session. Rename the UI action accordingly; provide explicit fresh isolated scenario/session reset. Menu/benchmark stops input, not the world. |
| Cosmetics, mirrors, diagnostics | [cosmetic blast](../../src/main.ts#L1893), [snapshot following](../../src/main.ts#L3649), [animation gallery](../../src/presentation/animationGallery.ts) | Server decides outcome triggers, not local bones/fragments | Retain rendering, camera, animation/IK, interpolation, nonblocking debris/ragdolls and diagnostic tools. Local physics alone is not evidence of duplicate gameplay authority. |

### Concrete consistency and recovery gaps

- **Startup tuning drift:** [startup preset application](../../src/main.ts#L1235) configures browser weapons even online. [Preset defaults](../../src/presentation/tuningPresets.ts#L10) give the Sidekick 34 damage, 5 shots/second and a 1.1-second reload; the [canonical catalogue](../../shared/weapons.ts#L69) gives 100, 4.2 and 0.5. Remove browser-only gameplay overrides and preserve personal settings/old preset data for review. Do not arbitrarily rebalance the catalogue to hide the discrepancy.
- **Private recovery state:** firearm inventories and queued loadouts are server-private maps, not complete [replicated player state](../../shared/gameState.ts#L3). Existing ammo-supply replies are not a general recovery snapshot. Missed respawn/loadout events cannot be the only restoration mechanism.
- **Current recovery cleanup:** the room removes player/owned bots on leave, and the client does not integrate SDK drop/resume events. Simply turning on connection unconditionally would not provide session recovery.
- **Scene metadata:** [box snapshots](../../shared/gameState.ts#L91) contain identity, transforms and lifecycle, not every arbitrary developer asset archetype or custom map. Replacement scenarios need matching descriptors, IDs, colliders and brick indices before gameplay.
- **Existing reuse:** [BoxSim imports](../../server/rooms/boxSim.ts#L1) and [room initialization](../../server/rooms/GameRoom.ts#L1455) already reuse physics classes from the client source tree. Remove obsolete client callers, not files still used by the server; wholesale folder relocation is unnecessary.

### Developer-tool decisions

| Tool/use case | Replacement or retention |
|---|---|
| Invincibility and enemy-fire toggle | Explicit server-approved scenario configuration using normal damage/target code; unavailable on ordinary servers. |
| Weapon sliders and browser gameplay presets | Prefer source-reviewed canonical tuning. Any later scenario tuning has one validated server-accepted definition, also used by client prediction/presentation. Preserve/export old preset data; never silently apply it online. |
| Spawn/move boxes, barrels, explosive cuboids and stress batches | Bounded reproducible server-owned fixtures with stable IDs. Preserve explosive cuboid versus barrel comparisons, object-count arrangements and normal grab/throw/blast behavior. |
| Spawn/move dummies, cover and destructible houses | Shared scenario placements with matching client/server geometry, collision and integrity. Retire live editing only once these testing uses are replaced. |
| Map catalogue/drafts | Reuse useful metadata for scenario selection/authoring; no new runtime editor/admin framework. Retained visual drafts cannot inject gameplay colliders into a live session. Preserve unique unused ideas in the archive. |
| Reset Scene | Separate reload/recovery from explicit fresh isolated scenario/session creation. Never reset other players' shared room implicitly. |
| Animation gallery | Keep isolated and development-only, using the actual rig modules. It is not a second combat/round implementation. |
| Object/material inspection, camera, FPS/physics readouts | Keep personal presentation and read-only diagnostics. Distinguish client frame/physics measurements from server tick measurements. |
| Existing Node benchmarks | Keep [room simulation](../../server/benchmarks/roomTick.ts) and [cosmetic physics](../../server/benchmarks/clientFracture.ts) benchmarks and their stated exclusions. Neither is an alternate playable engine. |

The existing [asset catalogue](../../src/presentation/assetCatalog.ts) and [live placement handlers](../../src/main.ts#L4001) identify the unique replacement cases. Scenario authorization must be server-side and explicitly enabled, off by default. A development client build, a client-supplied join option or a loopback-looking endpoint is not authorization. Prefer startup scenarios through existing rooms over unrestricted mutation commands.

### URL and status inventory

Implementation must update these active references together:

- [Client opt-in resolver](../../src/net/networkClient.ts#L130), its import/use in [client composition](../../src/main.ts#L46), [mode navigation](../../src/presentation/playSession.ts#L31), and [static menu links](../../index.html#L252). Current Training Range navigation drops `server`; the unified navigation must preserve it for every mode.
- [Local launcher](../../scripts/online.mjs#L20), [share launcher](../../scripts/onlineShare.ts), [share test](../../scripts/onlineShare.test.ts#L67), [resolver tests](../../server/networkClient.test.ts#L20), and the incidental flag in [network-condition tests](../../src/net/netConditions.test.ts#L54).
- [README](../../README.md#L33), [mode index](../modes/README.md#L9), [Training Range](../modes/training-range.md), [archived Sparring Range](../archive/sparring-range.md), [Solo Checkpoint](../modes/solo-checkpoint.md#L27), [documentation index](../INDEX.md), and this plan.
- [Status labels](../../src/net/networkStatus.ts), their tests, status definitions in both the [network port](../../src/application/ports/network.ts) and [client implementation](../../src/net/networkClient.ts), related [HUD styles](../../src/style.css), and canonical architecture/networking/UI/status docs.

Keep historical `online=1` references in the [archived implementation ledger](../archive/implementation-history-2026-12-14.md) as past evidence, not current instructions.

### Recovery implementation cautions

The installed Colyseus SDK/core already expose automatic retry, `onDrop`, `onReconnect`, `allowReconnection`, full-state synchronization and token-based reload recovery. See the official [room recovery](https://docs.colyseus.io/room/reconnection) and [SDK lifecycle](https://docs.colyseus.io/sdk/connection) references. Use these facilities instead of building another transport/retry system.

- Disable gameplay message buffering and invalidate delayed [network simulator](../../src/net/netConditions.ts) callbacks across connection generations. Existing send closures capture room references; checking status only when scheduling is insufficient.
- Simple sentry/artillery request counters restart after a page reload while server idempotency caches can survive. New requests need incarnation-safe IDs; old actions must not be replayed.
- The installed SDK fires its reconnect callback before updating the exposed token and before the subsequent full-state message. Do not persist a stale token or mark gameplay ready in that callback; synchronize first and test repeated recovery plus reload after recovery.
- Automatic SDK resume retains the Room/listeners; token-based reload recovery returns a new Room that needs binding once. Test both paths and their cancellation.
- Keep personal browser settings separate from authoritative gameplay configuration. A production build may use an explicit `server` override, including the sharing launcher; without an override/configured endpoint it must show a configuration error, not default to localhost.
- Full-state recovery must account for world changes, pristine structure resets and life transitions while absent. Restore private state without exposing opponents' hidden inventory.

### Recommended order and verification gates

1. Record this inventory and scope before modifying gameplay.
2. Remove startup client-only tuning drift; test canonical configuration with empty and legacy browser presets.
3. Implement Phase 1A readiness/failure safety, endpoint configuration and navigation/script changes.
4. Define/test recovery snapshots, then implement Phase 1B reservation, automatic retry, reload recovery, cancellation and cleanup.
5. Replace developer mutation use cases with server-owned scenarios. This work can proceed independently after the approved inventory, but removals depend on it.
6. Remove duplicate client outcomes by feature family only after corresponding server and client contract tests exist.
7. Run focused tests, then full test/check/build; update owning docs and perform the owner's browser/two-client checklist.

Existing [room tests](../../server/rooms/GameRoom.test.ts) cover ordinary combat, classes, equipment, bots/rounds, destruction, observers and late join. Existing [client integration tests](../../server/networkClient.test.ts) cover live joins/leaves, hits, impairment and brick replication. Keep these tests and server-used helper coverage; migrate unique offline regression assertions before deleting obsolete path-specific tests.

New tests must prove behavior, not just status text: all modes blocked outside readiness; no local outcomes on failure; same room/session/team/bots/round after recovery; current inventory/life/loadout/pose after reload; interruption during grab/repair/artillery; no replay/duplicate spending; reservation capacity/expiry; intentional leave/server restart; repeated token rotation; old asynchronous work cancellation; bounded and server-authorized scenarios with matching geometry.

Owner playtests remain required after implementation: all three modes without opt-in, two-client Training Range combat/equipment/destruction and late join, missing server, interruption/reload/recovery/expiry, disconnected damage/death, menu/benchmark continuation, replacement scenarios, and retained presentation tools. No agent browser/gameplay/two-client run without explicit approval.

## Implementation discipline

Follow the repository workflow: PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT. Create a fresh branch from the latest `main` for implementation work. The project owner approved whole-plan implementation after Phase 0 review. Preserve the historical inventory while recording actual automated outcomes and remaining owner playtests in the implementation ledger; do not confuse source inspection with browser verification.
