# Unified Asset Browser — Implementation Plan

## Goal

Replace the existing Developer Settings **Animations** tab with a unified **Asset Browser** for inspecting all registered game assets. The browser combines a searchable gallery, isolated 3D previews, type-specific inspection and animation playback. It must use the live asset/configuration sources and existing preview infrastructure rather than creating duplicate asset definitions or a parallel loading pipeline.

## Workflow and guardrails

- Follow PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT.
- Keep the current Animations tab intact during development. Build the new browser alongside it and migrate/reuse only the functionality and components that are actually needed.
- Switch the Developer Settings entry from Animations to Asset Browser only after parity and acceptance checks pass; then remove obsolete code while retaining unique behavior.
- Developer-only and excluded from production builds, consistent with the existing isolated animation gallery.
- Preview worlds are isolated from authoritative gameplay, multiplayer state and server-owned development scenarios.
- Create implementation work on a feature branch; never commit directly to `main`.
- Do not run browser/gameplay/two-client playtests without explicit user approval.

## Scope

### 1. Asset discovery and registry

Audit current asset sources and loaders, then provide a browser-facing catalog built from canonical registrations/configuration. Discover and classify every supported registered asset; avoid hardcoded parallel inventories.

Initial categories, populated only where actual assets exist:

- Characters and character equipment
- Weapons and attachments
- Helmets and armor
- Barrels/containers and destructible objects
- Deployables and class equipment
- Vehicles
- Environment props
- Effects/particles
- Other registered assets

Each catalog entry should expose a stable identifier, display name, asset type/category, source/reference, preview capabilities, associated representations and relevant metadata. Handle unsupported preview formats, missing assets and load failures gracefully.

#### Category ownership and maintenance

- Every asset added to the catalog must resolve to an intentional category. Do not leave an asset unclassified or rely on an accidental catch-all.
- The category type and current classification rules are owned by `src/presentation/assetBrowserCatalog.ts`: extend `AssetCategory` when adding a category and add the corresponding rule to `getAssetCategory(id, source)`.
- Classification can use a stable asset ID, its source folder, or both. Prefer a folder rule for a whole, consistently organised asset family; use an ID rule for exceptions or assets whose folder does not describe their role.
- `other` is a valid category only when the asset has been reviewed and genuinely does not fit another category. It must not be used to hide missing classification rules.
- When adding a category, update the category labels/filter options in `src/presentation/assetBrowser.ts` and `src/presentation/mapEditor.ts`, and add regression tests in `src/presentation/assetBrowserCatalog.test.ts`.
- For a new asset, check that it appears in the intended category in both Asset Browser and Map Editor. A catalog entry's category is metadata; it does not change the asset's gameplay behavior or folder location.

### 2. Gallery

- Responsive grid/list of asset cards.
- Lightweight rotating 3D preview on each card where the asset is renderable.
- Name/type and optional concise metadata.
- Search by name/identifier and category/subcategory filters.
- Loading, empty and error states.
- Selecting a card opens its inspection detail view.
- Avoid creating a full expensive renderer per visible card; share/reuse infrastructure and keep gallery preview work bounded.

### 3. Default class-loadout filter

Provide a class filter that can switch between **All assets** and each class (Assault, Medic, Support, Engineer, Recon).

When a class is selected, show the assets included in that class's actual default loadout, including applicable:

- Primary and secondary weapons
- Class-specific helmet and armor
- Built-in equipment and deployables
- Other default equipment/visual representations

Distinguish default loadout items from optional/alternative equipment where the underlying configuration provides that distinction. Derive results from canonical class/loadout definitions; do not maintain a duplicate hardcoded mapping. Include linked first-person and third-person model representations in the asset detail context without falsely treating duplicate representations as separate loadout slots.

### 4. Detail/inspection window

Selecting an asset opens a larger isolated inspection view with:

- Interactive orbit/rotate, zoom and reset camera
- Auto-rotation toggle
- Play/pause/restart where relevant
- Playback speed and loop controls where supported
- Fit-to-view framing and consistent preview lighting/background
- Searchable/usable animation selector when animations are associated
- Clear asset identity, type, source and loading/validation status

Use a type-driven details layout. Common metadata is shared; specialized sections render only when applicable.

Suggested type-specific fields:

| Type | Dynamic details |
|---|---|
| Character | Rig/skeleton, animation set, equipment/compatibility |
| Weapon | Weapon type, attachments, first-/third-person representations, associated animations |
| Helmet/armor | Armor profile/type, class compatibility, mesh/materials |
| Barrel/destructible | Physics/collision and destruction configuration where exposed |
| Deployable | Deployment/interaction configuration and physics |
| Effect | Effect family, duration/looping and playback controls |
| Environment prop | Mesh/materials, collision, physics and destruction |
| Vehicle | Mesh, physics and supported animation/interaction metadata |

Do not invent inspector properties that are not available in the source/configuration.

### 5. Animation inspection

- Populate the dropdown from the selected asset's actual associated animation clips/sets; never hardcode a presumed universal animation list.
- Support every available animation exposed by the asset/rig association.
- Offer **Third Person** and **First Person** preview modes when supported by the asset.
- First-person mode shows the appropriate arms/weapon/viewmodel; third-person shows the corresponding full character/equipment representation.
- Where a clip is shared, preserve the selection across representations when valid; explain/disable unsupported combinations rather than silently showing unrelated content.
- Playback controls: play/pause, restart, loop, speed, and timeline/scrubbing if the existing animation system permits.
- Migrate the current isolated animation gallery's useful rig setup, controls and preview behaviors into reusable components/services; preserve unique behavior until verified parity.

### 6. Effects preview

Provide a specialized preview path for registered effects (particles, explosions, smoke, fire, muzzle flashes, impacts, destruction and environmental effects as available).

- Independent trigger/replay, pause if supported, loop and playback speed.
- Adjustable intensity only if the effect exposes a real parameter.
- Isolated scene, consistent background and clear duration/status.
- Do not trigger effects in gameplay or mutate server-owned state.

### 7. Shared preview infrastructure and lifecycle

Build on existing Three.js/animation gallery infrastructure. Generalize only where the audit demonstrates a shared responsibility.

- Dedicated isolated preview scene/camera/light/background.
- Asset-specific camera framing and automatic scale-to-fit.
- Shared/lightweight gallery rendering; full detail renderer on selection.
- Reuse existing model, material, animation and effect loaders.
- Explicit lifecycle cleanup for geometries, materials, textures, animation mixers, render targets, listeners and preview resources.
- Avoid leaking GPU resources or keeping inactive detail previews running.
- Preview errors must not break Developer Settings or the game scene.
- Keep Three.js implementation in client presentation/rendering layers; do not move engine types into `shared/`.

### 8. Developer Settings migration

- Add the new Asset Browser entry and mount it alongside the legacy Animations tab during implementation.
- Keep the old tab unchanged initially, as requested.
- Reuse/migrate only necessary functions and components; avoid duplicate preview logic.
- After functional parity, replace the old tab in navigation and delete superseded code/tests only after checking for unique coverage.
- Continue excluding the dev tool from production builds.

## Phased implementation

1. **Audit:** inspect current animation gallery, character/weapon/equipment/effect registries and loaders, class/loadout canonical configuration, dev-settings navigation, tests and build gating. Document what can be discovered today and any genuine gaps.
2. **Catalog contract:** define a lightweight typed browser catalog/adapters over canonical asset sources; tests prove stable IDs, type classification and class-loadout association without duplicate authored inventories.
3. **Preview service:** factor reusable isolated scene/preview lifecycle from current gallery, with robust cleanup and capability-aware framing.
4. **Gallery UI:** add category/search filters, rotating lightweight cards, loading/error/empty states and selection.
5. **Class filter:** derive class default assets from current canonical loadouts; test each class mapping and default-vs-alternative handling.
6. **Dynamic detail panels:** common inspector plus type-specific fields based on actual metadata/capabilities.
7. **Animation modes:** populate actual clip dropdown and add first-/third-person selection and playback controls; migrate existing gallery behavior.
8. **Effects inspector:** add supported independent effect preview/replay controls.
9. **Migration:** verify legacy feature parity, switch Developer Settings to Asset Browser, remove old tab only after acceptance.
10. **Verification/documentation:** focused unit/component tests, `npm test`, `npm run check`, `npm run build`; update menu/developer-tools documentation and `IMPLEMENTATION.md` with observed evidence. Report manual owner playtests separately.

## Acceptance criteria

- The Asset Browser lists every supported asset discoverable from canonical registrations/configuration and reports unsupported/missing previews clearly.
- Search and category filters work and gallery previews rotate without unbounded rendering/resource use.
- Class filter returns each class's actual configured default-loadout assets and does not invent optional gear.
- Clicking any catalog item opens a dynamic inspector appropriate to its asset type.
- Animation selector lists all real clips associated with the selected asset/representation.
- First-person and third-person modes show the correct supported representation and clip; unsupported cases are explicit.
- Effects are independently previewable and do not touch gameplay.
- Preview scenes/resources are isolated and disposed correctly; no gameplay, server state or multiplayer behavior changes.
- Existing Animations tab remains available during development; replacement occurs only after parity is verified.
- Developer tool remains excluded from production build.
- Relevant tests, type-check and build are run and reported accurately; owner playtests are not claimed unless performed.

## Non-goals

- Runtime asset editing or saving changes to canonical game assets.
- Creating missing art, rigs, animations or effects.
- A new asset pipeline, duplicate asset registry or general plugin/ECS architecture.
- Gameplay balance or authoritative server changes.
- Arbitrary live-world mutation from the browser inspector.

## Risks / audit questions

- Some assets may be procedural, loaded by scene code, or lack stable metadata; catalog adapters may need narrowly scoped registration hooks.
- A weapon's first-/third-person representation may not share the same rig/clip mapping; capability associations must reflect source truth.
- Effect previews may require a distinct lifecycle/trigger adapter from mesh previews.
- Large galleries can cause GPU churn; use bounded card previews and deterministic cleanup.
- The class configuration may expose fixed/default and optional items differently; preserve its semantics rather than infer defaults from the full equipment catalogue.
