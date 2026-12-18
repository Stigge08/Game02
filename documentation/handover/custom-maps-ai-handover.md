# AI Handover: Game02 Custom Maps and Map Editor

**Status date:** 2026-12-18  
**Repository:** [Stigge08/Game02](https://github.com/Stigge08/Game02)  
**Current custom-map baseline:** [PR #100 — Custom Maps go-live checklist](https://github.com/Stigge08/Game02/pull/100)  
**Baseline branch:** `docs/custom-maps-go-live-checklist`  
**Related stacked work:** [PR #104 — Deploy preview for imported custom maps](https://github.com/Stigge08/Game02/pull/104)

## 1. Mission and intended outcome

The goal is not merely to make JSON import/export work. The goal is to deliver a **stable, production-quality in-game Map Editor and a reliable runtime for maps authored with it**.

The Map Editor is intended to become the standard way Game02 maps are built going forward. A map creator should be able to:

1. Build a complete playable map in the in-game editor using supported assets and gameplay objects.
2. Save and export the map in the supported custom-map format.
3. Reload or import it without losing authored content or metadata.
4. Preview and select it through Deploy.
5. Play it reliably in every supported game mode.
6. Have the same gameplay, physics, destruction, interactions, networking and visual quality as equivalent content on official maps.

The long-term direction is that new maps should be created through this editor workflow, rather than relying on one-off hard-coded map construction. The editor and runtime therefore need to be treated as core game infrastructure, not a temporary prototype.

**Definition of success:** a map made in the editor can be saved, reopened, imported, selected, played, destroyed, reset and played online without special-case bugs or loss of fidelity.

## 2. First assignment: independently review the entire custom-map architecture

**Before attempting to fix the debris issue or adding more features, perform a thorough technical review of the complete custom-maps implementation.** Do not assume the existing architecture is correct simply because substantial work has already been done or tests are green.

Review the end-to-end implementation, not just the destruction subsystem:
- Editor data model, authoring tools, asset catalogue and property editing.
- Map schema, validation, versioning, migration, save/export and import.
- Conversion from editor/map-file data into runtime world definitions.
- Deploy selection, preview, loading, switching, reset and session lifecycle.
- Client rendering and scene construction.
- Server-authoritative world state, physics, collision and bounds.
- Structural definitions, damage, fracture, debris, glass and collapse.
- Teams, spawns, objectives, props, supplies, interactions and AI.
- Multiplayer replication, reconnect and host/client consistency.
- Tests, CI workflows, documentation and the release checklist.

Trace the important data contracts across the whole pipeline. Identify duplicated definitions, special cases, parallel official/custom implementations, hidden ordering dependencies, lifecycle leaks, weak validation boundaries, test-only approximations and places where editor data can be lost or interpreted differently by client and server.

### Required review deliverable

Produce a written architecture assessment before making major refactors. It should include:

1. **Current architecture map:** the main modules and data flow from editor authoring through serialization, import, runtime conversion, server/client world creation and gameplay.
2. **What is sound:** parts that are well-factored, reusable, adequately tested and worth keeping.
3. **Risks and weaknesses:** concrete findings with file paths, relevant functions/contracts and the practical consequences.
4. **Alternative design:** if a different approach would be simpler, safer or more maintainable, describe it. Consider whether the editor schema should be the canonical source of truth, how shared gameplay definitions should be represented, and how to avoid separate official/custom gameplay paths.
5. **Migration proposal:** explain how to move from the current implementation to the proposed design incrementally, preserving existing maps and avoiding a disruptive rewrite.
6. **Test strategy:** specify unit, integration, server/client parity, lifecycle, performance and browser acceptance tests needed to validate the design.
7. **Recommendation and trade-offs:** state whether the current architecture should be retained and improved, selectively refactored, or substantially redesigned. Explain why, including costs, risks and expected benefits.

Be candid and independent. Do not rubber-stamp the current implementation, but do not recommend a rewrite merely because another architecture looks cleaner. Compare proposals against the actual Game02 requirements, current code, multiplayer model, existing assets and future map-authoring workflow.

**Do not begin a broad rewrite immediately.** First present the findings and a phased recommendation. Small diagnostic or test changes are acceptable where necessary to establish facts, but keep them isolated and explain them. The repository owner should be able to review the assessment before a major architectural direction is chosen.

## 3. Non-negotiable architecture principle: official/custom parity

Official maps and custom maps are two sources of world content. They should use the same gameplay systems wherever the feature is supported.

All future:
- gameplay systems and mechanics;
- assets and asset metadata;
- physics and collision;
- structural destruction, fracture and debris;
- weapons, explosives and projectiles;
- pickups, props, objectives and interactions;
- AI, teams and ownership;
- rendering, effects and networking

must support both official and custom maps by default.

Prefer shared runtime systems and canonical definitions. Map-specific adapters or metadata are acceptable where content genuinely differs, but do not build a second, reduced implementation for custom maps. If a feature cannot support both sources, document why and obtain explicit approval before treating it as complete.

Relevant policy is already recorded in:
- [AGENTS.md](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/AGENTS.md)
- [Development Guidelines](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/documentation/DEVELOPMENT_GUIDELINES.md)
- [Asset and License Guidelines](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/documentation/production/assets-and-licenses.md)

## 4. Where the implementation stands

PR #100 is the agreed baseline for custom-map work. Continue the work on its branch unless the repository owner explicitly changes that instruction. Do not commit directly to `main`.

### Editor, file format and deployment

The custom-map work already covers the main authoring-to-runtime path:
- In-game Map Editor authoring and map data.
- Custom-map JSON save/export and import/validation.
- Runtime conversion from the saved custom-map representation.
- Deploy integration and map selection.
- Runtime map loading and lifecycle.
- Generated default ground for imported maps, without serializing it as an authored object.
- Client and authoritative server ground collision.
- Support for Training Range, Checkpoint and Base Destruction.
- Custom-map asset catalogue support, including the official `radar-hq` and `field-outpost` building assets.
- Inspector diagnostics for world objects, structures, ownership, relationships and physics.
- A go-live checklist tracking what has and has not been verified.

The custom-map go-live checklist is the source of truth for release readiness:
[documentation/plans/custom-maps-go-live-checklist.md](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/documentation/plans/custom-maps-go-live-checklist.md)

Sections 1 and 2 have been marked complete by the project owner. Section 3 (Deploy and runtime loading) has been completed and owner-accepted. Section 4 (runtime ground, bounds and physics) is only partially complete. Do not mark remaining checks complete without evidence.

### Runtime ground and physics

The generated ground path is implemented and has passed focused tests and owner browser checks:
- Imported maps receive default ground at the expected height.
- Client and server collision are aligned.
- Duplicate coplanar colliders are avoided where the existing sandbox floor already covers the area.
- Ground was checked in Training Range, Checkpoint and Base Destruction.
- Official-map ground remained unchanged.
- Save/export, reload and re-import regenerate default ground without adding it to authored map data.
- Owner confirmed movement, jumping, crouching, falling and respawning across the playable area.

Still requiring broader verification:
- Dynamic props, explosives, projectiles and settled rubble on imported-map ground.
- Saved playable-bounds enforcement and server authority outside those bounds.
- Small, large, offset and negative-coordinate map bounds.
- Map switching and fresh-session lifecycle.
- Explicitly accepted edge behaviour: a player can fall after walking beyond the ground edge; perimeter walls are not currently required.

### Official building assets in custom maps

Custom map structures can use the existing official HQ and outpost assets:
- `radar-hq`
- `field-outpost`

The custom runtime building-art adapter reuses authored GLB detail while the structural brick renderer controls damage visibility. Existing `structure-group` maps are converted to include the corresponding visual asset and a structural entity linked by `visualEntityId`.

Relevant implementation:
- [Runtime map building art](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/src/adapters/rendering/three/runtimeMapBuildingArt.ts)
- [Runtime map conversion](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/src/adapters/runtimeMapConversion.ts)
- [Fracture renderer](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/src/adapters/rendering/three/fractureRenderer.ts)

### Destruction and debris: active investigation

This is the most important unresolved gameplay issue.

The owner reported that destruction on custom maps did not behave like official-map destruction. Observations included:
- A shot can damage or remove a wall section, but visible debris may not appear.
- Sustained fire and breaches have inconsistent results.
- Explosions can partially damage or collapse structures, but the result is not consistently convincing.
- Glass panes may disappear rather than visibly producing shards.
- Roofs or structural sections may detach/disappear without the expected physical collapse.
- Some shots appear to remove an entire wall or building unexpectedly.
- Earlier visual changes made structures look blocky or unlike the original detailed assets.
- The owner has reported seeing little or no physical debris in the browser, even after earlier fixes.

Do not assume the problem is solved because automated tests pass. The actual in-game behaviour is still the acceptance criterion.

#### Existing production implementation

The custom-map fracture event bridge was extracted into:
- [runtimeMapFractureClient.ts](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/src/game/runtimeMapFractureClient.ts)
- [runtimeMapFracture.ts](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/src/game/runtimeMapFracture.ts)

It connects replicated brick state and fracture messages, handles event ordering/deduplication, updates the integrity and rendering systems, and creates destroyed chips and detached-island debris.

The main game integration is in:
- [main.ts](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/src/main.ts)

The custom-map visual path includes:
- [runtimeMapScene.ts](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/src/adapters/rendering/three/runtimeMapScene.ts)
- [runtimeMapBuildingArt.ts](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/src/adapters/rendering/three/runtimeMapBuildingArt.ts)
- [physicsSandbox.ts](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/src/game/physicsSandbox.ts)

#### Automated regression coverage already added

A saved map fixture created from the editor is used:
- `tests/fixtures/maps/destruction-test-map.game02map.json`

The networked integration test in `server/rooms/GameRoom.test.ts` exercises the production server and client event path. It includes:
- A real server projectile shot against a saved editor-map test wall.
- Replicated brick/fracture events consumed by `RuntimeMapFractureClient`.
- Creation and rendering of destroyed brick chips.
- An authoritative grenade blast against a custom structure.
- Destruction of supports and detachment of a roof island.
- Rapier gravity, ground contact and settling checks using production physics helpers.
- Continued rendering of debris after settling.

Additional focused coverage includes:
- `src/game/runtimeMapFracture.test.ts`: destroyed bricks, detached structures and glass pane shards.
- `server/rooms/GameRoom.test.ts`: end-to-end networked destruction fixture and physics integration.
- `src/adapters/rendering/three/runtimeMapScene.test.ts`: runtime structure visuals/detail behaviour.

The test harness was strengthened because earlier tests checked body creation and gravity but did not prove that debris collided with the actual generated ground and settled.

**Important limitation:** this is automated integration coverage, not a real browser playtest. It does not prove that the rendered debris is visible and convincing in the running game, nor that all map modes and all building assets behave correctly.

## 5. Latest known CI status

At the latest recorded checkpoint (2026-12-18):
- Focused destruction/runtime-map tests passed.
- Targeted GameRoom integration tests passed.
- Type-check passed.
- Production build passed.
- The focused workflow covered 41 tests across six focused test files plus six targeted GameRoom integration tests.
- The full project test suite was not run in that latest workflow.
- Browser verification of the destruction visuals and physical behaviour remains outstanding.

Latest recorded commit on PR #100:
`0f03fd2c2cfdaeae4ffab6fdf10cfb60c07dc5cc`

Latest recorded successful PR workflow:
[GitHub Actions run 50288995180](https://github.com/Stigge08/Game02/actions/runs/50288995180)

Before making further changes, check the actual current PR head and current CI status. These details are a handover snapshot and may have moved.

## 6. Immediate technical task after the architecture review: diagnose the browser/runtime discrepancy

Do not start by adding more features or making speculative changes to destruction parameters.

First reproduce and instrument the current build. Use the existing editor test map and the same test wall/roof/glass assets so the owner can compare the browser result to the automated fixture.

For each destruction event, establish the full pipeline:

1. Was authoritative damage applied to the intended structural bricks?
2. Did the server publish the expected brick-state change and fracture message?
3. Did the client receive both, regardless of event ordering?
4. Did the production fracture coordinator identify the correct destroyed/detached transitions?
5. Were debris pieces created, and how many?
6. Were Rapier bodies and colliders created and kept active?
7. Did the physics world step those bodies?
8. Did they collide with the correct ground/other geometry and settle?
9. Did the renderer receive and draw the pieces?
10. Were the pieces hidden, disposed or cleared by map/session lifecycle code?

Instrument the production path (not only the test) with a development-only diagnostic view/log or inspector output. Prefer counters and stable identifiers over noisy per-frame logging. The diagnostics should make it possible to distinguish:
- no debris created;
- debris created but no physics body;
- body exists but is not simulated;
- body simulates but has no ground contact;
- body settles but is not rendered;
- piece is rendered then prematurely removed.

Also compare the custom-map path with the working official-map path at equivalent stages. Reuse shared systems wherever possible. Fix the earliest stage where the custom path diverges; do not mask the symptom by adding extra debris or arbitrary impulses.

### Owner browser test sequence

Ask the owner to run the current PR build and report the visible result for:
1. One bullet against the test wall.
2. Sustained fire until a breach forms.
3. Grenade against the test wall/structure.
4. Destruction of both supports beneath the test roof.
5. One shot against a test glass pane.

For each, record whether debris is visible, moves physically, collides, settles and remains visible. Keep the tests separate so wall, roof and glass failures are not conflated.

If the owner cannot run a browser test at that point, continue with instrumentation and code-level diagnosis, but clearly label any conclusion that is not browser-verified.

## 7. Release-quality acceptance criteria

Do not call the editor or custom-map runtime stable until all of the following are satisfied.

### Authoring and file contract
- Create maps in the in-game editor.
- Save/export, refresh/restart, import and reopen without losing objects, transforms, teams, groups, names or metadata.
- Validate malformed, unsupported and older map files safely, with useful errors.
- Ensure editor assets have correct previews, labels, placement controls and property editing.
- Ensure map dimensions, bounds and coordinate transforms work for small/large/offset/negative-coordinate maps.

### Runtime and modes
- Imported maps load reliably through Deploy.
- Training Range, Checkpoint and Base Destruction all work with editor-authored maps.
- Spawn points, objectives, teams, props, supplies and other authored gameplay objects work as intended.
- Reset, map switching, reconnect and fresh-session lifecycle do not leave stale physics, rendering, network or inspector state.
- Server remains authoritative for gameplay, bounds, damage and physics-relevant decisions.

### Destruction and physics
- Single shots, sustained fire and explosives damage the intended structural parts.
- Walls visibly form breaches rather than disappearing as a whole.
- Glass produces visible shards.
- Detached roof/building sections become physical debris and collapse convincingly.
- Small chips and large structural pieces are both rendered and physically simulated according to the shared destruction design.
- Debris collides with ground and relevant world objects, settles, and remains visible for the intended lifetime.
- No unexplained whole-building deletion, ghost colliders, invisible blockers or stale debris.
- Custom and official maps use the same destruction rules and equivalent quality.

### Multiplayer and performance
- Host and clients see consistent damage, collapse and map state.
- Joining, leaving, reconnecting and map switching do not desynchronise or leak state.
- Test representative map sizes and object counts.
- No unacceptable frame-time, memory or physics regression.

### Verification
- Focused regression tests pass.
- Full project test suite passes.
- Type-check and production build pass.
- Browser playtests pass across all supported modes.
- Any remaining limitations are documented and explicitly accepted by the owner.

## 8. Working rules for the next AI

1. Read `README.md`, `AGENTS.md`, `documentation/INDEX.md`, `documentation/DEVELOPMENT_GUIDELINES.md`, and the task-specific documentation before implementation. Follow the repository's current instructions if they have changed since this handover.
2. Inspect PR #100's current head and diff before changing anything. Do not assume the commit snapshot above is still current.
3. Continue the agreed custom-map work on PR #100's branch unless the owner explicitly redirects the work. Never commit directly to `main`.
4. Keep changes small, evidence-driven and testable. Do not mix unrelated fixes.
5. Add regression tests for production behaviour, not just helper functions or duplicated test-only simulations.
6. Run the focused tests, type-check and production build. Run the full suite when appropriate; do not claim it passed unless it actually ran.
7. Do not claim browser testing has happened unless it was actually performed or the owner reports it.
8. Keep the go-live checklist accurate. A passing test fixture does not automatically complete a browser/mode/multiplayer acceptance item.
9. Preserve official/custom map parity as a requirement for every new asset and gameplay implementation.
10. Treat the Map Editor as the future standard map-authoring workflow. Avoid one-off hard-coded map content that cannot be represented, saved and played through the editor unless explicitly approved.
11. Complete and present the independent architecture assessment in Section 2 before proposing a major refactor or continuing with a large implementation change.

## 9. Key links

- [PR #100 — Custom Maps baseline](https://github.com/Stigge08/Game02/pull/100)
- [PR #104 — Imported map Deploy preview (stacked work)](https://github.com/Stigge08/Game02/pull/104)
- [Custom Maps go-live checklist](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/documentation/plans/custom-maps-go-live-checklist.md)
- [Physics and destruction system notes](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/documentation/systems/physics-destruction.md)
- [Development guidelines](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/documentation/DEVELOPMENT_GUIDELINES.md)
- [AGENTS.md](https://github.com/Stigge08/Game02/blob/docs/custom-maps-go-live-checklist/AGENTS.md)
- [Latest recorded successful PR CI run](https://github.com/Stigge08/Game02/actions/runs/50288995180)

---

**Handover priority:** first independently assess whether the current custom-map architecture is the right foundation or whether a better incremental design is warranted. Then make the editor-to-playable-map pipeline dependable enough that the team can use it as the normal workflow for all future maps. The immediate gameplay blocker remains the runtime destruction/physics mismatch, followed by the wider stability, mode, multiplayer and performance gates.
