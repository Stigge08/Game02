# Custom Maps Go-Live Checklist

This checklist covers the complete **Map Editor → local map file → imported playable map** feature in Game02. It is the release gate for the custom-map feature as a whole, not just the default-ground change.

## Release scope

The initial release is a local-authoring and local-import prototype:

- Players create and edit maps in the Map Editor.
- Maps are saved as versioned JSON files on the player's device and imported through Deploy.
- Imported maps can be selected in the supported game modes and are validated again by the server before a session starts.
- The map runtime provides the visuals, gameplay markers, collision and mode-specific behavior required by the authored content.

This does **not** mean public map hosting, a central map browser, automatic sharing/downloads, multiplayer map editing, or production service deployment. Those require separate decisions and work.

## 1. Map Editor authoring

- [x] Editor opens and closes reliably from the intended Tools entry point; unsaved changes prompt before closing.
- [x] Asset Library contains the intended supported assets; previews and variants match the selected asset.
- [x] Place, select, multi-select, box-select, duplicate and delete work.
- [x] Move, rotate, scale, mirror and numeric transforms behave correctly; building assets remain upright where required.
- [x] Grouping, nested hierarchy, group transforms, deletion and duplication preserve child transforms and IDs.
- [x] Team Ownership inheritance and child overrides work for objects, groups, spawn points and team-owned buildings.
- [x] Spawn Point assignments (Inherit, Team 1, Team 2 and Bot-only) are clear and behave as documented.
- [x] Supply markers and objective markers expose the correct settings and previews.
- [x] Available Modes correctly reports content compatibility for Training Range, Checkpoint and Base Destruction.
- [x] Playable bounds Auto Fit/manual editing, padding and visible outline behave as intended.
- [x] Editor camera, viewport, panels, scrolling, Split Preview and narrow-window layout receive a final browser UX review.
- [x] The unresolved selected-object Split View width/layout issue in the Map Editor plan is verified fixed or explicitly accepted before release.

## 2. Map file, save/load and compatibility

- [x] Save a new map to a local JSON file.
- [x] Save changes repeatedly to the same file where the browser supports the File System Access API.
- [x] Verify the download fallback in a browser without the save picker, including its overwrite limitations.
- [x] Reload the page, import the saved JSON and verify all assets, transforms, groups, ownership, markers, settings and bounds.
- [x] Verify legacy map formats (versions 1–5) migrate to the current format without losing supported content.
- [x] Verify current-format files round-trip without changing IDs, transforms, hierarchy or marker settings.
- [x] Invalid JSON, unsupported versions, malformed metadata, non-finite transforms, duplicate IDs, invalid parent references and cyclic groups are rejected safely with a useful error.
- [x] Unknown or missing asset IDs are handled safely; importing a map must not crash or silently substitute an unrelated asset.
- [x] Importing or selecting a map does not mutate the source file or replace an official map.

Owner acceptance: Sections 1 and 2 were confirmed complete by the project owner. The checks are marked complete based on that acceptance; this documentation update does not claim additional automated verification.

## 3. Deploy and runtime loading

- [x] Imported maps appear in the map gallery and show the correct name/preview/compatibility state.
- [x] Incompatible maps are disabled with a clear reason; compatible maps can be selected in each supported mode.
- [x] Changing map or mode does not leave stale selections, duplicate UI listeners, stuck connection states or stale room state.
- [x] Starting a session sends the selected map data/reference through the expected path; the server independently validates it.
- [x] The server constructs an immutable session map and rejects invalid or unsupported runtime content.
- [x] A failed map load or failed join returns the player to a recoverable Deploy state with a useful error.
- [x] Official maps continue to load and play exactly as before.

Owner acceptance: Section 3 was completed through Deploy-flow browser testing. The final compatibility-notice correction was confirmed: changing modes clears stale custom-map selection state, and the warning is shown only when a selected map is actually incompatible with the active mode.

## 4. Runtime world, ground, bounds and physics

- [x] Imported maps render a default flat ground surface at the expected ground height.
- [x] Matching client collision and authoritative server collision support players and physics objects.
- [x] Ground generation avoids duplicate coplanar colliders where the existing sandbox floor already covers the map.
- [x] Browser checks confirmed ground support in Training Range, Checkpoint and Base Destruction, and the official map ground remains unchanged.
- [x] Save/export, reload and re-import a map, then verify the default ground is regenerated without being serialized as an authored object.
- [x] Verify player movement, jumping, crouching, falling and respawning across the complete playable area.
- [ ] Verify dynamic props, explosives, projectiles and settled rubble interact correctly with imported-map ground.
- [ ] Verify the server enforces the saved playable bounds and clients cannot gain an authority advantage by moving outside them.
- [ ] Verify maps with small, large, offset and negative-coordinate bounds.
- [ ] Verify ground, physics and bounds remain correct after switching maps and starting a fresh session.
- [x] Confirm the accepted edge behavior: walking beyond the physical ground edge can result in falling. Perimeter walls/barriers are not part of this release unless separately approved.

## 5. Gameplay markers and mode behavior

### Training Range
- [ ] Human initial deployment and respawn use only eligible authored Spawn Points.
- [x] Inherit, Team 1 and Team 2 points are usable; Bot-only points are not selected for human players (automated eligibility tests and owner-confirmed Team 2-only deployment).
- [ ] Empty or invalid eligible spawn sets fail safely rather than silently using an unrelated hardcoded spawn.
- [ ] Bots and host-controlled props/tools continue to work on imported maps.

### Checkpoint
- [ ] Team 1 and Team 2 authored spawn assignments resolve correctly for humans and bots.
- [ ] Objective marker position, capture radius and occupancy height are applied by the live mode.
- [ ] Capture, scoring, round completion, respawn and bot replacement work on imported maps.
- [x] Missing or invalid objective/spawn content is rejected before the match starts (automated editor, Deploy and server admission tests).

### Base Destruction
- [ ] Team 1 and Team 2 spawn assignments resolve correctly.
- [ ] Team-owned structural profiles create the expected server-authoritative destructible collision and client visuals.
- [ ] Damage, integrity aggregation, collapse threshold, respawn lockout and round completion use the existing canonical Base Destruction rules.
- [ ] Team ownership inheritance and overrides produce the correct team aggregation.
- [ ] Attached supplies follow their parent structure lifecycle; standalone supplies remain independent.
- [ ] Maps without valid team structures or required spawns are rejected as incompatible.

## 6. Multiplayer, replication and recovery

- [ ] Two clients joining the same imported-map session see the same map, spawn locations, structures and gameplay markers.
- [ ] Server authority is preserved for movement validation, collision, damage, objectives, structure state and match outcomes.
- [ ] Late join/session state includes the complete runtime map and current mutable gameplay state.
- [ ] Map data is validated and bounded before allocating physics/rendering resources; oversized or pathological files cannot cause unbounded work.
- [ ] Disconnect, reconnect, cancelled join and expired-session paths do not leave stale map or room state.
- [ ] Switching to another map starts a clean session and does not leak colliders, meshes, listeners or replicated state from the previous map.

## 7. Performance, stability and accessibility

- [ ] Test a small representative map and a large, dense map with many assets, structures and markers.
- [ ] Measure startup/load time, frame rate, memory and server simulation cost; agree acceptable budgets before release.
- [ ] Repeatedly import, start, leave and switch maps to check for resource leaks or steadily degrading performance.
- [ ] Map Editor controls and import errors are understandable without relying on developer console output.
- [ ] Verify the supported desktop browser/window sizes and document known control/browser limitations.
- [ ] No uncaught runtime errors or unhandled promise rejections during the release test pass.

## 8. Final release gate

- [ ] Review the complete feature diff and confirm no unrelated changes.
- [ ] Run the full `npm test` suite.
- [x] Run `npm run check` (combined test branch).
- [x] Run `npm run build` (combined test branch).
- [ ] Complete the browser tests above for every supported mode.
- [ ] Complete a two-client test for imported-map multiplayer behavior.
- [ ] Update the owning Map Editor/mode/system documentation and `IMPLEMENTATION.md` with actual verification evidence and known limitations.
- [x] Confirm the exact supported map-format version and document import compatibility: the [Map Editor](fullscreen-map-editor.md) writes v6 and migrates v1–v5 in memory. Server runtime definitions use a separate v1 contract.
- [ ] Confirm release scope and known limitations; do not describe local JSON import as public map sharing or production hosting.
- [ ] Mark the implementation PR(s) ready for review and merge only after the release gate is satisfied.
- [ ] Pull the merged branch and perform a final smoke test using a clean checkout.

## Current evidence and known remaining work

The default-ground increment has passed its focused tests (10 tests), client/server TypeScript checks and production build. Owner browser testing confirmed ground support in all three modes and unchanged official-map ground. The owner has now also accepted the save/export → reload → re-import check, including regeneration of default ground without serializing it as an authored object, and the player movement/jumping/crouching/falling/respawning check across the playable area. The physical ground-edge falling behavior was also accepted; perimeter barriers remain out of scope. The full test suite remains pending.

The Deploy and runtime-loading acceptance checks in Section 3 have been completed by the owner through browser testing, including the compatibility-notice correction. On the combined test branch, the owner also confirmed official → imported → official switching, visible wall chips and falling roof sections on the imported test map, and an imported objective-round restart that restored cover, supplies and authored barrels with no leftover rubble. These results do not establish all ground, bounds, glass, or multiplayer behavior.

The combined branch passed 207 tests across 12 affected suites, `npm run check`, and `npm run build`. The full suite, remaining runtime and per-mode browser checks, two-client recovery/replication, performance, and release review are still open. See [IMPLEMENTATION.md](../../IMPLEMENTATION.md#custom-maps--integrated-playtest-candidate) for the combined evidence. The broader feature is **not ready for go-live**.

Earlier owner observation (2026-12-17): barrels did not react and windows broke as a single piece. The later debris and round-reset confirmation does not verify all dynamic props, explosives, projectiles, and settled rubble against imported-map ground or confirm glass shards. Keep the Section 4 physics item open for a focused retest.

