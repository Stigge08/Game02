# Production UI, Responsive Menus and Match Scoreboard

**Status:** Approved direction / implementation plan. This document defines the next coordinated UI milestone; it does not claim that the planned behavior exists.

## Goal

Turn the current prototype menu and overlays into a coherent, production-quality interface that is fast to navigate, keyboard- and touch-accessible, and responsive from narrow portrait phones through desktop displays.

The experience should take inspiration from the clarity and information hierarchy of Battlefield-style interfaces without copying their branding or relying on decorative complexity.

The milestone covers the launch/deploy flow, Settings, controls reference, in-game overlays, and a hold-to-view match scoreboard. All interface areas must be responsive; mobile responsiveness is a core acceptance requirement, not a follow-up polish phase.

## Current implementation constraints

- The current shared Deploy/pause menu has Deploy and Settings tabs. Settings has Player and Tools subtabs. Deploy has responsive mode cards, a mode-specific map preview, and class/loadout selection.
- Options, Asset Browser and Character Rig are always visible under Settings > Tools; no Developer Mode toggle or client-side visibility gate remains.
- The Training Range currently uses Tab for its controls/loadout panel. Objective modes have round-end results dialogs but no live hold-Tab scoreboard.
- Launch / Deploy now shows the selected mode's authored map as a rotating, touch/mouse-draggable 3D preview before class/loadout. The preview is built from shared gameplay box and fracture-brick definitions; it does not maintain duplicate layout data. Each current mode has one map; the selector does not fabricate alternatives.
- Map IDs and display metadata are exported beside each mode's shared map definition, while `src/presentation/playSession.ts` selects and presents the compatible map.
- Checkpoint already has authoritative team capture score and per-actor kills/deaths. Its round result freezes the winner, team scores and actor kills/deaths.
- Base Destruction exposes base integrity/round outcome, not a Checkpoint-style team capture score.
- Replicated player state already contains team, class, bot, kills and deaths. The UI must consume these existing sources rather than maintain competing copies.
- Existing menu and result behavior must be preserved unless this plan explicitly replaces it. The server remains authoritative for all gameplay and match outcomes.

## Product and interaction principles

1. **Fast path first:** a returning player can deploy into their last-used mode and class without navigating multiple screens.
2. **One interface system:** menus, settings, dialogs, results and scoreboard share typography, spacing, surfaces, button hierarchy, icons and focus behavior.
3. **Responsive by design:** no feature may depend on hover, a wide viewport, or a mouse-only interaction.
4. **Gameplay state stays authoritative:** presentation reads state; it does not invent team, roster, class, objective or round state.
5. **No hidden Developer Mode:** remove the Developer Mode toggle and every visibility gate attached to it. Player settings and all existing Tools subtabs (Options, Asset Browser, Character Rig) are visible in Settings at all times. This does not bypass server-side scenario restrictions or expose privileged server operations.
6. **Progressive disclosure:** show the most important action and information first; secondary settings and details remain easy to find without overwhelming the launch screen.
7. **Accessible interaction:** keyboard navigation, visible focus, semantic labels, adequate contrast, reduced-motion support and touch-sized targets are required.

## Information architecture

### Launch / Deploy

Use one clear launch surface with:

- A prominent primary action: **Deploy** or **Resume**, depending on whether the player is already in a session and the current round state.
- Mode selection for Training Range, Checkpoint and Base Destruction, with concise descriptions and clear selected state.
- Class/loadout selection, including the selected class icon, primary weapon and available equipment summary.
- A visible route to Settings and Controls.
- Connection/session status and recovery actions that distinguish retrying a connection from deliberately starting a new session.

Remember the last-used mode, map and class locally where appropriate. The primary action should use those choices when still valid. Do not silently create a new session, discard a recoverable session, or bypass the existing synchronized-session/deploy flow. A new session or leaving a room must remain an explicit action.

Mode selection is available on the Launch / Deploy surface, not as an in-game HUD element. While deployed, changing mode or map requires opening Deploy and making an explicit selection; the world continues running while the menu is open.

Avoid unnecessary intermediate screens: mode, map, class and loadout should be changeable from the Deploy flow without a long wizard. The quick Deploy/Resume action should bypass selectors when the remembered combination remains valid.


### Progressive Deploy disclosure

- Keep Training Range, Checkpoint and Base Destruction in a persistent left-side vertical navigation panel throughout Deploy. Highlight the current mode; changing mode uses the existing safe server-session transition and updates the mode-scoped map gallery.
- Enter Deploy with no map selected. The map gallery is the main content and each real map card uses its grounded preview/artwork, name, description and factual player-capacity/map-characteristic tags.
- Selecting a map collapses the gallery into a compact thumbnail/name/summary and reveals class selection. A Change Map action returns to the gallery. Class details and class-specific configuration must not appear before a map is selected.
- Present the selected class with the existing class artwork, role, strengths/trade-offs and equipment. Group weapon/optic, class equipment and protection options; only the selected class exposes its detailed configuration.
- Keep the Deploy action unavailable until a map is selected and the server session is ready. Remember the existing class/loadout preferences.
- On small screens, retain always-visible mode navigation in a compact horizontal mode strip and stack the map/class content; preserve touch targets and avoid horizontal page overflow.
- Load the stylesheet from the HTML document head so mode navigation's full-page session transition does not briefly paint unstyled HTML while the application module loads.

### Mode-specific map selection

After a player chooses a mode, provide a map-selection step scoped to that mode. Each mode owns its own available-map collection; do not show one global map catalogue that mixes maps regardless of compatibility.

**Current content constraint:** the project currently has one authored map for each playable mode (Training Range, Checkpoint and Base Destruction). The first implementation must therefore present the single compatible map as a clear selected map preview/card, not fabricate extra choices or add a meaningless carousel. The selector establishes the scalable flow for future maps without implying that a map catalogue already exists.

Each map entry should be sourced from canonical mode/map metadata and may present, when the data exists:
- Map artwork or a representative in-game preview.
- Map name and concise description.
- Supported mode(s), player capacity/scale and other useful characteristics.
- A clear selected state and confirmation/continue action.

Do not duplicate map rules, spawn points, objective definitions, structural ownership or other gameplay configuration in presentation metadata. Keep the selector's display metadata separate from authoritative mode/map gameplay definitions, with a stable map identifier linking them. Do not invent player counts, map features or compatibility claims that are not grounded in the source.

Remember the last valid mode, map and class/loadout together. A returning player using **Resume / Deploy** should return directly to that valid combination. Explicitly choosing a different mode opens only that mode's map choices; choosing a map proceeds to class/loadout and then Deploy. If only one map exists for the selected mode, it should already be selected and the player should be able to continue immediately.

Changing map while in a session is an explicit transition: it must follow the existing safe session-leave/new-session flow and synchronized server readiness. Never hot-swap a live room's map, silently discard a recoverable session, or imply that selecting a map pauses the authoritative world. If a map becomes unavailable, fall back to a valid selection and make that change visible rather than silently deploying somewhere else.

All map cards, previews, selection states and continue actions must work at mobile portrait/landscape sizes, with touch targets and no hover-only information.

### Settings

Replace the current flat Player/Tools arrangement with clear categories:

- **Controls:** actual current bindings, mouse sensitivity, inversion and supported input preferences. Remapping is a later capability unless a reliable remapping system is added as part of implementation.
- **Gameplay:** camera preference, target/bot difficulty where applicable, and gameplay preferences already supported.
- **Video:** only options that the renderer actually supports; do not add nonfunctional switches.
- **Audio:** expose only implemented audio controls. Empty or fake controls are not acceptable.
- **Interface:** HUD and accessibility settings that exist or are implemented in this milestone.
- **Tools:** Options, Asset Browser and Character Rig, always visible and reachable without a Developer Mode toggle.

Do not create placeholder controls that imply a setting works when it does not. Categories may be introduced incrementally around real settings.

### Controls legend

Provide a visual controls reference from both the launch menu and in-game pause/deploy UI. It must be generated from, or directly share, the canonical input binding definitions so the legend cannot drift from actual behavior.

Group actions by movement, combat, weapons, interaction, class equipment and interface. Show context-sensitive and class-specific behavior clearly. Do not copy illustrative key suggestions from earlier discussion into the final legend unless they match actual bindings.

The legend must reflow to compact rows/cards on narrow screens. It must remain readable without horizontal scrolling.

### In-game overlays and dialogs

Standardize:

- Pause / Deploy
- Class and loadout selection
- Settings
- Controls legend
- Connection and recovery dialogs
- Destructive confirmations (for example, starting a new session or leaving a match)
- Existing round-end results dialogs

Escape should have predictable behavior: open the in-game menu from gameplay, close the current non-destructive overlay where appropriate, and never accidentally dismiss a critical action or cause a gameplay shortcut to fire behind a modal. Preserve current server/session semantics. Opening the menu releases gameplay input but does not pause the authoritative world.

Use a consistent modal stack/focus policy, restore focus to the invoking control, prevent background interaction when a modal is active, and support Escape/back navigation without trapping the user.

## Live scoreboard

### Desktop interaction

- Hold **Tab** to show the live scoreboard; release Tab to dismiss it immediately.
- It is an overlay, not a pause screen. The match continues and the scoreboard must not take pointer lock or interfere with mouse look.
- Handle key repeat, window blur, focus loss and modal states so the scoreboard cannot become stuck open.
- Tab must have one consistent meaning in every mode. Move the current Training Range Tab panel to an alternative, documented shortcut and retain a visible menu route to it. Choose the replacement after reviewing actual input conflicts.

### Mobile and touch interaction

- Since phones/tablets do not have a physical Tab key, provide a visible scoreboard control while playing.
- Support press-and-hold using pointer/touch down and release/cancel/leave events. It must close on touch release, pointer cancellation, window blur, or transition to a menu.
- Make the control touch-sized and place it where it does not obscure movement/aim controls or essential HUD information.
- Also provide a scoreboard access route from the pause/deploy menu for devices or accessibility tools where hold interaction is unsuitable.

### Scoreboard content

Show both teams with a clear team score/round-state header and a roster table. Each player row includes:

- A consistent class icon derived from the player's actual class ID.
- Player name (local player clearly highlighted as **You**), and bot/player distinction where useful.
- Personal score.
- Kills and deaths.
- Optional objective/support contribution columns only when real or explicitly simulated values are available.

Use the same canonical class icon mapping as class selection and other UI surfaces. Do not use arbitrary emoji as the final class icon system. Icons need accessible text labels and must remain identifiable at small sizes.

Mode-specific header:
- **Checkpoint:** use authoritative Blue/Red capture scores.
- **Base Destruction:** show each team's base standing percentage and round status; do not invent a capture score.
- **Training Range:** show a useful roster/individual stats view without implying that a competitive team score exists.

### Real and simulated statistics boundary

Build the scoreboard against a small presentation-facing data contract/provider so the UI does not depend directly on one mode's raw schema.

Prefer real values wherever they exist:
- Team membership, player IDs, class IDs, bot status, kills and deaths from current replicated state.
- Checkpoint team scores and round outcome from the authoritative round state.
- Base Destruction standing percentages and winner/status from its current round state.

For fields that are not tracked yet (for example, a comprehensive personal points score or objective/support contribution), use a clearly isolated mock-stat provider. Mock values must be labelled as simulated during this prototype stage, stable for the duration of a round, and deterministic from a round/actor seed so the board does not reshuffle or fluctuate on every render. Never overwrite or mutate replicated gameplay state with mock values. Do not present simulated values as server-verified competitive statistics.

When real server tracking is introduced later, replace the mock provider with authoritative fields while preserving the scoreboard presentation contract.

## Responsive design requirements

Every menu, modal, settings category, controls reference, result dialog and scoreboard must work across phone, tablet, laptop and desktop sizes.

- Use fluid layouts and a small set of documented breakpoints based on content fit, not device detection.
- At narrow widths, replace horizontal tab strips with a compact selector, stacked navigation or other touch-friendly pattern.
- Stack mode cards and settings panels vertically when columns no longer fit.
- Keep primary actions visible and reachable; use sticky action areas only when they do not cover scrollable content.
- Give dialogs a viewport-constrained height with internal scrolling, safe-area padding and a visible close/back action.
- Avoid horizontal page scrolling. Tables may transform into compact player cards on narrow screens while retaining all key information.
- Preserve readable text and sufficient touch targets; no hover-only actions or tiny icon buttons.
- Support portrait and landscape, including mobile browser safe areas and on-screen browser chrome.
- Respect reduced-motion preferences and avoid relying on animation to communicate state.

**Scope clarification:** this milestone makes the interface responsive and touch-operable. It does not by itself promise complete mobile FPS gameplay, virtual movement/aim controls, or mobile performance certification.

## Visual direction

Use a restrained modern military interface:

- Dark, translucent or solid high-contrast panels over the game scene.
- Clear typography and a strong hierarchy for primary actions, mode names and match information.
- Blue/Red team accents used consistently, with accessible contrast.
- Consistent class iconography across Deploy, HUD and scoreboard.
- Subtle transitions only where they improve orientation; reduced-motion mode must remain clear.
- Avoid excessive borders, tiny text, dense decoration and unnecessary animation.

The result should feel like one designed product, not a collection of unrelated prototype panels.

## Delivery phases

### Phase 1 — UI audit and shared foundation

- Inventory menu, modal, HUD, results, input and class-selection entry points.
- Identify existing styles and reusable components before creating abstractions.
- Define design tokens, responsive layout rules, button/input/card/dialog patterns and focus behavior.
- Add a small viewport test matrix and document supported minimum dimensions.
- Remove Developer Mode state/toggle/gates. Make Settings > Tools and its existing subtabs always visible. Preserve server-side restrictions for development scenarios and privileged actions.
- Update the canonical menu documentation.

**Exit gate:** no Developer Mode UI or visibility condition remains; existing menu actions still work; common components and responsive foundations are in place.

### Phase 2 — Launch / Deploy redesign

- Rework the initial and in-session Deploy surface around quick deploy, mode selection and class/loadout.
- Remember valid last-used mode/class selections.
- Preserve connection, reconnect, host and round lifecycle behavior.
- Ensure all actions work at narrow and wide viewports.

**Exit gate:** a returning player can use the quick action without navigating mode/class screens; changing choices remains straightforward; no session is silently replaced.

### Phase 3 — Mode-specific map selection

- Add a map-selection step after mode selection and before class/loadout selection.
- Scope available maps to the selected mode and source map IDs/display metadata from canonical project data without duplicating gameplay rules.
- Present the one currently authored map for each mode as a selected preview; do not create placeholder maps or fake a choice.
- Remember and validate the last-used mode/map/class combination. Keep the quick Deploy/Resume path direct when the combination is still valid.
- Preserve explicit session transitions when changing modes/maps.
- Make the selector fully responsive and touch-operable.

**Exit gate:** each mode exposes only its real compatible maps; the current single-map modes have a useful preview and direct continue action; returning players can resume their last valid combination without unnecessary navigation; changing map never silently replaces a live/recoverable session.

### Phase 4 — Settings and controls legend

**Implementation:** merged in PR #57; the follow-up TypeScript correction was merged in PR #58. Automated and browser verification evidence remains pending.

- Introduce the categorized Settings navigation, including always-visible Tools.
- Build the controls legend from canonical bindings and expose it in Settings and pause/deploy.
- Keep unsupported/future settings out of the active UI.
- Add responsive settings navigation and accessible input controls.

**Exit gate:** all displayed settings work; control descriptions match actual bindings; the legend is readable on mobile and desktop.

### Phase 5 — In-game overlay and modal consistency

**Implementation:** merged in PR #59. Automated and browser verification evidence remains pending.

- Apply the shared design system to pause/deploy, loadout, connection, confirmation and results dialogs.
- Standardize Escape/back, focus entry/restore, keyboard navigation and modal dismissal.
- Preserve pointer-lock and server-session behavior.

**Exit gate:** overlay transitions are predictable and no background gameplay shortcut or click leaks through an open modal.

### Phase 6 — Live scoreboard and class icon system

**Implementation:** merged in PR #60; automated and owner browser verification evidence remains pending.

- Resolve Tab's current Training Range conflict and establish hold-to-view behavior in every mode.
- Add a visible mobile press-and-hold scoreboard control plus menu access.
- Define canonical class icon mapping and reuse it in the scoreboard (and class selection where practical).
- Build a mode-aware scoreboard presentation model.
- Use authoritative data for existing fields and a deterministic, clearly marked mock provider for untracked statistics.
- Keep the scoreboard non-blocking and robust to blur, key release, touch cancellation, respawn, round end and menu transitions.
- Prevent the browser's default Tab focus traversal only while the live gameplay scoreboard key is held; preserve ordinary Tab navigation in menus and dialogs.
- Move the Training Range controls panel from Tab to T and update the canonical controls legend and README.
- Use canonical SVG class emblems, authoritative player/team/kills/deaths data and mode-specific round values; isolate deterministic simulated points in the presentation model.
- Add a visible mobile press-and-hold control and a Deploy-menu route to the scoreboard.

**Exit gate:** correct live roster/class/team data appears; mode-specific team information is correct; simulated fields are clearly distinguished; desktop and touch interactions dismiss reliably.

### Phase 7 — Responsive, accessibility and regression review

- Review all screens at narrow portrait, narrow landscape, tablet and desktop viewports.
- Test keyboard-only navigation, focus visibility, Escape/back behavior, touch targets, reduced motion and text scaling.
- Check long player names, full rosters, empty/loading/connection-error states and small-height screens.
- Run focused tests, full tests, client/server type checks and production build.
- Provide a browser playtest checklist for the owner. Do not claim manual gameplay/browser verification unless performed with approval.

**Exit gate:** no clipped or unreachable critical actions in the supported viewport matrix; automated checks pass; remaining manual owner checks are listed.

## Testing and acceptance checklist

- [ ] Developer Mode toggle/state/gates are removed; Tools are always visible.
- [ ] Options, Asset Browser and Character Rig remain reachable and functional.
- [ ] Deploy/Resume, mode selection, class/loadout and session recovery preserve existing server flow.
- [ ] Last-used mode/class are remembered only when still valid.
- [ ] Settings contain no nonfunctional placeholder controls.
- [ ] Controls legend matches canonical input bindings and class-specific behavior.
- [ ] Tab consistently opens the live scoreboard in all modes; the Training Range panel has a documented replacement shortcut.
- [ ] Tab release, blur, focus loss, modal opening and round transitions cannot leave the scoreboard stuck.
- [ ] Mobile scoreboard supports touch-and-hold and an alternative menu route.
- [ ] Every scoreboard player row shows the correct class icon, player identity, score, kills and deaths.
- [ ] Checkpoint uses real team capture scores; Base Destruction uses real base standing values; Training Range does not imply a competitive team score.
- [ ] Simulated values are isolated, deterministic per round/player and labelled as simulated.
- [ ] All menus, settings, dialogs, controls and scoreboard layouts work in portrait and landscape without horizontal overflow.
- [ ] Keyboard navigation, focus restoration, contrast, touch targets and reduced-motion behavior are verified.
- [ ] Focused tests, `npm test`, `npm run check` and `npm run build` results are recorded accurately.
- [ ] Owner browser/gameplay/two-client playtests are listed separately from automated verification.

## Non-goals

- Full mobile FPS touch movement and aiming controls.
- Production matchmaking, authentication, monetization or account progression.
- New server-side scoring categories not required to support the initial mock presentation.
- New gameplay rules, class balance, weapon behavior or round lifecycle changes.
- Replacing the existing asset browser or Character Rig functionality with unrelated systems.

## Source areas expected to be reviewed

The implementation review should confirm exact ownership before editing. Initial likely areas:

- `src/presentation/menu.ts`, menu tests and menu markup/styles.
- Mode/map metadata and map-selection routing: inspect the mode-owned shared definitions and `src/presentation/playSession.ts`; do not duplicate authoritative map rules.
- `src/presentation/playSession.ts` and current results/round-state presentation.
- `src/presentation/classSelection.ts` and canonical class configuration.
- `src/adapters/input/browserInput.ts` and actual input-binding ownership.
- `src/main.ts` composition and input routing.
- `shared/gameState.ts`, `shared/checkpoint.ts`, `shared/baseDestruction.ts` for read-only scoreboard data.
- `documentation/systems/menu-ui-development-mode.md` and `IMPLEMENTATION.md` for evidence-based updates.

Do not assume these are the only affected files. Inspect source and tests at each phase, preserve unrelated changes, and keep server authority intact.
