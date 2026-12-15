# Authoritative Match Scoreboard and Team Contribution Plan

**Status:** Planned; implementation not started.  
**Scope:** Training Range, Checkpoint and Base Destruction.  
**Workflow:** PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT.

## Goal

Make every value shown by the live scoreboard and match results originate from real gameplay state. The server owns stat attribution, score calculation, team totals and match outcomes. The client presents replicated data and never invents or estimates competitive statistics.

The scoreboard must reward the full team role: combat, objectives, healing, reviving, ammunition supply and repairs—not kills alone.

## Current implementation context

- The hold-Tab scoreboard is intended to work in every mode.
- Checkpoint already has authoritative team capture score and per-actor kills/deaths.
- Base Destruction has authoritative structural integrity and round outcomes, but not the same capture score.
- Replicated player state already includes team, class, bot, kills and deaths.
- Medic healing/revive, Support ammunition supply, Engineer repairs and objective/destruction systems already have server-side gameplay paths. The implementation review must identify the exact accepted events and measurable deltas before adding stat tracking.
- Existing mode rules and gameplay source remain canonical. This plan must not introduce duplicate mode rules or a second source of truth.

## Product requirements

1. One consistent scoreboard across all modes, with common player columns and relevant mode-specific details.
2. All displayed values must be factual, attributable and server-authoritative.
3. Support actions are first-class contributions and count toward player score.
4. Human players and bots are identified accurately; player names come from a real identity/display-name source. Never fabricate names.
5. The local player is easy to identify. Team grouping and team totals reflect current authoritative state.
6. Sort by authoritative score with a deterministic tie-breaker.
7. Hold-Tab behavior remains unchanged; the scoreboard must remain responsive on desktop and mobile.
8. If a stat is unavailable in a mode, omit it or show an explicit unavailable state. Never show a placeholder or simulated value.

## 1. Audit and stat contract

Before implementation, inspect the scoreboard, results UI, Colyseus schema/protocol, room lifecycle, and existing server-side combat, healing, revive, resupply, repair, objective and destruction paths.

Create one documented stat contract covering:
- Event source and validation point.
- Actor credited and eligible recipient/target.
- Exact quantity measured (count, health restored, ammunition units received, structural health restored, etc.).
- Duplicate/replay protection.
- Reset and retention lifecycle.
- Whether the stat is common or mode-specific.

Do not infer stats from client animation, UI requests, visual effects or client-submitted totals.

## 2. Authoritative per-player statistics

The shared scoreboard model should support these common fields where meaningful:

| Stat | Definition |
|---|---|
| Score | Sum of validated contribution awards from the canonical scoring rules |
| Kills | Confirmed enemy eliminations |
| Deaths | Confirmed player deaths |
| Assists | Confirmed contribution to an enemy elimination, using a documented attribution window/rule |
| Damage | Actual server-applied damage to eligible hostile actors |
| Healing | Actual health restored to eligible teammates; overheal and failed attempts do not count |
| Revives | Successful completed teammate revives; award exactly once per downed-life cycle |
| Ammunition supplied | Actual eligible ammunition units received by teammates, not crate deployment or pickup attempts |
| Repairs | Actual structural/device health restored to eligible friendly assets |
| Ping | Only if a real, measured latency source already exists; otherwise omit |

Use integer-safe, bounded counters and avoid unnecessary per-frame schema updates. Prefer server-side accumulation and publish changes at appropriate event boundaries.

### Support attribution and anti-farming

- **Healing:** credit only the effective health delta actually restored to another eligible teammate. Exclude self-healing unless explicitly designed as a separate stat. Do not credit overheal, full-health targets or rejected requests.
- **Revives:** credit the Medic (or actual reviver) only after the server completes the revive. A cancelled or interrupted revive earns nothing.
- **Ammunition:** credit the supplying player for eligible ammunition actually transferred to another player. Track actual units received across supported ammo types; define a consistent unit/value conversion before it affects score. Exclude self-resupply, failed pickups, full inventory and repeated UI requests that transfer no ammunition.
- **Repairs:** credit only actual server-confirmed restoration to eligible friendly structures/devices. No credit for repair attempts, full-health assets, enemy assets or repeated events with zero restored health.
- **Objective and destruction contribution:** credit validated actions and actual progress/damage deltas, not proximity, button presses or visual effects alone.
- **Assists:** define deterministic eligibility and prevent multiple awards for the same elimination beyond the documented policy.

A player may earn contribution credit for a teammate only when the server can prove the transfer or effect occurred. Add rate/quantity bounds and per-event deduplication where requests can be retried.

## 3. Scoring rules

Implement one centralized, server-owned scoring policy with named, configurable award values. Do not scatter magic numbers through room handlers.

The score must include:
- Enemy eliminations and assists.
- Actual hostile damage where the chosen policy awards it.
- Objective contribution and objective progress.
- Healing and completed revives.
- Ammunition actually supplied.
- Actual repairs.
- Validated structural damage/destruction contribution where applicable.

The precise point weights and conversion rates are a balancing decision to settle during REVIEW, after auditing existing event granularity. Keep raw counters (e.g. health restored and ammo units supplied) separate from awarded points so balance can change without losing factual statistics.

Prevent duplicate score from retried messages, repeated callbacks, respawn transitions or replayed events. Friendly damage and invalid targets never award combat score. Score must not be farmable through self-service or repeated zero-effect actions.

## 4. Mode-specific data

### Training Range

- Show real session totals for kills, deaths, assists, damage and support contributions.
- Identify bots distinctly from humans.
- Do not present a fabricated winner, team result or competitive round score.
- Clearly label the values as session statistics.

### Checkpoint

- Show common combat and support stats.
- Show authoritative team capture score and verified objective contribution.
- Preserve the frozen round result and winner.
- Distinguish player contribution score from the mode's team capture score; do not conflate them.

### Base Destruction

- Show common combat and support stats.
- Show real structural damage/destruction contribution where the server can attribute it.
- Show authoritative base integrity, collapse/respawn-lock state and final outcome.
- Do not invent a capture score for this mode.

## 5. Replication and lifecycle

- Server computes and owns every competitive stat and score.
- Replicate the smallest necessary scoreboard snapshot/deltas through the existing state/protocol boundary; do not create a duplicate client-authoritative representation.
- All clients in a room must see the same player stats, team totals and final results.
- Stats survive respawn and supported same-session reconnect/recovery.
- Stats reset only at the documented new-session/new-round boundary for the relevant mode.
- Round-end results freeze the final values; later menu navigation or room transitions must not mutate the completed result.
- Bots use the same validated attribution rules, with bot identity explicit.
- Bound memory and network cost for the maximum room roster. Avoid high-frequency full-table broadcasts.

## 6. UI and presentation

- Retain the existing hold-Tab interaction.
- Use a shared scoreboard presentation across all modes.
- Common columns: Player, Score, K, D, A, Damage, Healing, Revives, Ammo, Repairs.
- Show only relevant mode-specific columns/details; on narrow screens prioritize Player, Score, K, D and allow secondary stats to remain accessible without horizontal page overflow.
- Group by team in objective modes; Training Range uses a session roster without implying a competitive team result.
- Highlight the local player and distinguish bots.
- Use real display names where available; if no identity source exists, show an honest stable session label rather than a made-up player name.
- Use deterministic score sorting and stable tie-breaking.
- Keep results-board values consistent with the final live scoreboard snapshot.

## 7. Automated verification

Add focused tests for:
- Each stat's source, eligibility and exact delta.
- Healing excludes overheal, self-heal (unless explicitly enabled), full-health targets and failed actions.
- Revive awards once only after successful completion; interruption/cancellation awards nothing.
- Ammo awards only actual teammate transfers and handles mixed ammo types consistently.
- Repair awards only actual friendly asset health restored.
- Objective/destruction attribution and invalid/friendly targets.
- Assist attribution and duplicate elimination prevention.
- Score aggregation, tie-breaking and sorting.
- Retry/deduplication, respawn, reconnect, round end and reset boundaries.
- Replicated state consistency across clients.
- Mode-specific visibility and responsive UI.
- Regression coverage for existing Checkpoint team score and Base Destruction results.

Run focused tests first, then `npm test`, `npm run check` and `npm run build`. Record exact commands and results; do not infer passing status from test presence.

## 8. Owner acceptance

The owner performs browser and two-client acceptance after automated verification:

1. Two clients see identical live scoreboard values.
2. Kill, death, assist and damage update from real gameplay.
3. Medic healing and completed revives increment the correct teammate-support statistics and score.
4. Support ammunition received by another player increments actual supplied units and score; deploying a crate alone does not.
5. Engineer repairs increment only by actual restored health.
6. Objective and structural contributions reflect real progress/damage.
7. Respawn does not erase match/session stats.
8. Reconnect restores the same session stats within the supported recovery window.
9. New round/session resets at the defined boundary.
10. Checkpoint team score and Base Destruction integrity/results remain correct.
11. Training Range is clearly presented as session statistics.
12. Desktop and mobile layouts expose the important values without overflow.

## Acceptance criteria

- No displayed statistic is simulated, hardcoded as a live value, randomly generated or client-authoritative.
- Every statistic has a documented server-side source and attribution rule.
- Healing, revives, ammunition supply and repairs are core score-bearing contributions.
- Raw support quantities and awarded score are both accurate and independently auditable.
- All three modes use the same trustworthy common scoreboard contract while preserving their different match rules.
- Automated verification and owner browser/two-client acceptance are recorded separately.

## Non-goals

- No matchmaking, accounts, persistent player profiles, global leaderboards or cross-server statistics.
- No production authentication or durable database-backed match history.
- No broad gameplay rebalance beyond defining configurable scoring weights.
- No unrelated HUD, menu or mode redesign.
