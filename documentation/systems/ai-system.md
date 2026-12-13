# Soldier and Bot AI System

> **Status:** The basic sparring slice uses one server-owned carbine behavior, authored patrol/point routes, field of view, occlusion, delayed aiming, brief last-seen memory and the existing soldier lifecycle. Sparring Range allows teammate/enemy spawning; Solo Checkpoint supplies three bots. Both are one-human local-server rooms. The target dummies remain separate. The following broader tactical system is planned; see [`IMPLEMENTATION.md`](../../IMPLEMENTATION.md) for verified scope.

## Purpose and scope

This document defines the planned combat AI for soldier bots in offline and online play. Bots should use the same movement, weapon, damage, cover, and world-interaction rules as human soldiers. Difficulty changes how well a bot senses, decides, and executes; it should not grant hidden health, damage, accuracy, or information bonuses.

The system covers navigation, combat, tactical behavior, squad coordination, perception, difficulty, networking, and development visualization. It is an implementation plan, not a commitment to a specific engine or a final balance specification. Keep tuning values data-driven so they can be adjusted per game mode, bot profile, and map.

## Design principles

- Make bot behavior legible, fair, and consistent with the rules available to players.
- Separate sensing, decision-making, action execution, and presentation so each can be tuned and debugged independently.
- Use shared gameplay systems for offline bots, online bots, and human soldiers wherever practical.
- Make every bot's decisions traceable to information it actually received.
- Prefer robust, readable team behavior over perfect aim or omniscient reactions.
- Keep debug rendering development-only and ensure it cannot change gameplay decisions.

## Difficulty levels

Provide **Easy**, **Medium**, and **Hard** as selectable bot difficulties. The conversation repeated “medium”; this plan interprets that as three levels, with Medium appearing once.

Difficulty is a profile of perception, decision, and execution parameters. It can affect reaction delay, aim acquisition and steadiness, shot selection, willingness to reposition, tactical evaluation depth, memory duration, and coordination sophistication. Tune each dimension separately rather than multiplying a single difficulty scalar across the AI.

| Level | Intended behavior |
| --- | --- |
| Easy | Longer reaction and aim times; less precise but plausible fire; favors simple routes and nearby cover; uses basic target memory and straightforward squad orders. It should still move, fight, and recover from common navigation problems. |
| Medium | Balanced reaction and aim; uses cover, reload timing, target prioritization, and basic teamwork; pursues a last known position when appropriate and repositions when a lane is unsafe. This is the default benchmark difficulty. |
| Hard | Shorter, still human-readable reaction and aim times; stronger target prioritization, cover selection, coordinated movement, flanking, suppression, and use of available information. It must still obey the same sight, sound, weapon, and movement rules as other bots. |

All levels must have bounded reaction times, imperfect aim, and appropriate uncertainty. Do not have a bot instantly acquire a target, track a hidden enemy, fire through obstruction, or know an enemy's exact position from information it has not sensed. Difficulty should come from better choices and execution, not cheating.

## Core capabilities

### Movement, navigation, and pathfinding

- Navigate to objectives, squad destinations, firing positions, cover, and investigation points using the game's navigation representation.
- Select paths using reachability, travel time, exposure, traversal cost, combat utility, and current squad intent. Re-evaluate when the world changes or a route becomes unsafe or blocked.
- Support steering and local avoidance around soldiers, vehicles, and dynamic obstacles; avoid oscillation when goals or blockers change.
- Respect movement modes and physical constraints: walk, run, crouch, prone if supported, jump, climb, mantle, and vault. Actions must be supported by the character movement system and reachable geometry.
- Detect stuck or failed traversal, attempt a bounded recovery (repath, alternate traversal, or new local goal), then report failure to the decision layer rather than looping forever.
- Sparring bots follow the last movement intent every room tick, independently of the slower perception/decision update. Walking turns are rate-limited; interpolation uses the same remote pose path as player characters.
- Allow configurable navigation links and traversal annotations for jumps, ladders, climbs, vaults, drops, and doors. Check animation, collision, stamina, equipment, and other gameplay requirements before using them.
- Treat destruction and other map changes as navigation updates. Invalidate affected paths and cover data promptly.

### Combat and shooting

- Choose targets using current valid perception, threat to self or squad, objective relevance, distance, weapon suitability, and squad assignments.
- Use the normal weapon interface for aiming, firing, reloading, switching weapons, recoil, spread, ammunition, and damage. Do not bypass projectile or hit validation.
- Model time to aim, aim error, burst length, fire cadence, and target tracking as tunable, difficulty-sensitive values. Aim should have believable acquisition and correction rather than snapping perfectly to targets.
- Respect weapon range, line of fire, friendly-fire rules, ammunition, reload state, and weapon-specific handling. Suppressive fire should consume real ammunition and should have a tactical reason.
- Use semi-automatic or burst fire when appropriate; stop or adjust firing when the target is no longer visible, the line is obstructed, or a teammate crosses the firing lane.
- Sparring bots aim for at least one second before their first shot at the same visible target and request single shots at least 0.9 seconds apart. Individual reaction delays are staggered; losing sight or changing targets restarts acquisition. Carbine damage and human fire cadence remain unchanged.
- Support defensive actions such as ducking, crouching, breaking line of sight, retreating to cover, and repositioning under threat. Dodge only when the movement and combat situation make it plausible.
- Consider reloading during safe windows and avoid beginning a reload when an immediate threat requires another response, subject to weapon rules.

### Cover and positioning

- Identify usable cover from world geometry and gameplay cover queries. A location should block relevant threats while remaining reachable and usable by the bot's stance and equipment.
- Score cover by protection, exposure during approach, distance, firing opportunities, nearby squadmates, escape routes, and whether an enemy can flank it.
- Move between cover points using routes that minimize unsafe exposure when possible. Use short movement bursts between positions if supported by the movement model.
- Peek or leave cover only when the bot has a viable action, and return or reposition when the threat warrants it. Do not assume cover remains valid after destruction or movement of world objects.
- Avoid crowding: reserve or softly claim positions for squad members, then release claims when no longer needed.

### Tactical behavior

The tactical layer may select behaviors such as hold, advance, defend, retreat, flank, suppress, investigate, search, regroup, escort, or pursue an objective. Selection should use a bounded utility or priority model informed by the bot's current perceived facts, orders, health, ammunition, weapon, position, and squad context.

- **Flanking:** choose a reachable alternate angle based on known or suspected enemy positions; account for route exposure and teammate support.
- **Suppression:** fire at a sensed or squad-designated threat area when useful, while treating the area as uncertain and respecting ammunition and friendly safety.
- **Search:** after losing sight, move toward a last known position or investigate a sound cue, then search plausible nearby positions. Do not follow hidden enemies with exact tracking.
- **Retreat and regroup:** disengage when local threat, health, ammunition, or squad orders make continued engagement unreasonable.
- **Objective awareness:** prioritize objectives and match orders over unrelated combat when appropriate; preserve a clear interrupt policy for immediate danger.
- **Class roles:** where soldier classes exist, role preferences may shape choices (for example, Support favoring suppression, Recon favoring observation, Medic supporting injured allies, and Engineer handling applicable tasks), while keeping every bot capable of basic combat. Class and weapon context should align with the project's [Soldier Classes and Weapon Framework](soldier-classes-weapons.md).

### Squad coordination

- Represent squad intent with a lightweight shared order or tactical plan: defend, advance, assault, regroup, investigate, or fall back.
- Share only valid, timestamped observations or reports, including source and confidence. A bot receiving a report should know it as reported information, not as direct visual confirmation.
- Assign complementary roles or destinations so squad members spread across cover and lanes instead of duplicating the same route or target without reason.
- Coordinate target priorities, suppression, movement timing, flanks, and fallback positions. Use reservations/leases for scarce cover or traversal points and expire them safely.
- Keep coordination resilient: a bot should continue with a local fallback when communication, squad leader, or a teammate is unavailable.
- Vary coordination depth by difficulty without removing basic responsiveness from Easy bots.

## Perception and target detection

Perception is a first-class system that produces the bot's knowledge. Decisions must consume this knowledge and not query hidden enemy state directly.

### Vision

Each bot has configurable perception parameters such as eye/view origin, field-of-view angle, maximum detection range, close-range visibility behavior if desired, update cadence, and target-specific detection thresholds. Vision evaluation should include:

1. Is the target within the bot's range and field of view, using the bot's current view direction?
2. Is there a clear line of sight under the game's visibility rules, accounting for world geometry, doors, smoke, foliage, lighting, and destruction as applicable?
3. Has the target been visible long enough and clearly enough to meet detection confidence requirements?

Use a trace or equivalent visibility query to determine occlusion. Detection should be stable enough to avoid rapid flicker at FOV edges, but a grace period must not imply continued direct sight. FOV angle, range, acquisition time, and confidence thresholds should be configurable by bot profile and difficulty.

### Hearing and other cues

Sound events may carry location, category, intensity, timestamp, and uncertainty. Hearing radius or threshold can vary by event and environment. Hearing creates an investigation cue or approximate last known location; it does not identify a target or provide exact tracking unless the game explicitly makes that sound identifiable. Add other sensors only when supported by gameplay rules, and label their provenance in memory.

### Perception memory

Maintain a bounded record of relevant observations, for example:

- Entity identity when known, last observed position and timestamp.
- Whether the enemy is currently visible or merely remembered/reported.
- Confidence or uncertainty, observation source (vision, sound, squad report), and last confirmed line of sight.
- Last known position and estimated movement only when justified by successive observations.
- Threat or target status and the reason it is being prioritized.

Memory decays over time and may be updated by valid squad reports. Once a target leaves sight, the bot can reason about the last known position but must not receive live position updates unless it detects the target again or receives a valid new report.

## Development and debug visualization

Provide a development-only **AI Perception Debugger** to inspect what each bot currently senses, remembers, and intends to do. It should be enableable per bot, with convenient global and group filters for all bots, difficulty, squad, or role. Debug visualization must be read-only: it must neither feed the decision system nor alter sensing, timing, navigation, targeting, or gameplay outcomes. It must not be exposed as player knowledge in shipping play.

### World-space visualization on and around each bot

- Draw the bot's current view direction and a clearly bounded FOV cone or sector, with the configured viewing angle and detection range visible. Use a distinct boundary/ring or labels so angle and distance can be read in cluttered scenes.
- Display current range and FOV values in inspect mode, and make the direction correspond to the actual sensor orientation rather than merely the character model facing.
- Show line-of-sight traces or rays to selected/currently detected targets and optionally to test/nearby candidates. Mark each result as clear or blocked, and identify the blocking object when available.
- Mark currently detected enemies distinctly from remembered, heard, or squad-reported contacts. Show last known position and an uncertainty area or confidence cue for stale/approximate information.
- Optionally draw hearing or sound-detection radius separately from vision and show recent sound cues with their age and uncertainty.
- Show cover/path goals, squad assignments, intended movement direction, and relevant traversal links when those layers are enabled.
- Use accessible colors plus shapes, line styles, and labels so information is not conveyed by color alone. Offer distance and text scaling and avoid excessive screen overlap.

### Information above each bot

Provide a compact, configurable overhead label or billboard that can show:

- Bot name or ID.
- Difficulty.
- Current high-level state and action (for example, “Advance — moving to cover”).
- Health, optionally ammunition.
- Current target and whether it is visible, remembered, heard, or reported.
- Squad and role.

Each field and visualization layer must have its own toggle, with sensible compact defaults. Include controls for range, selected bot, pause/step if supported, and visibility through geometry for development inspection. Labels should hide or simplify when bots overlap, are distant, or are not selected, according to configurable policies.

### Inspecting what a bot knows

An inspect panel or equivalent developer view should list recent perception records, sources, timestamps/age, confidence, current target, and last known enemy position. Clearly distinguish direct current sight from memory, sound, and squad reports. Make stale data obvious. The debugger must read the same perception records and sensor outputs used by the bot; do not generate a more informed visualization using omniscient world queries. World queries used to draw occlusion diagnostics must be marked as diagnostics and must not be written back to bot memory.

### Performance and access

- Gate all debug work behind a development/debug setting and avoid per-frame drawing for unselected bots unless requested.
- Support selecting one bot for detailed traces while using lighter overlays for others.
- Keep diagnostic collection bounded and sample it at a configurable rate. Debugging must not materially change AI tick timing or online authority.
- Hide or compile out development controls and privileged information in release builds as appropriate for the engine and anti-cheat requirements.

## Architecture

Keep the system modular, with stable inputs and outputs between layers:

1. **Bot configuration:** difficulty profile, class/role preferences, perception settings, movement capabilities, and tuning data.
2. **Perception:** vision, hearing, sensor scheduling, and conversion of events into bounded perception memory.
3. **Decision layer:** a behavior tree, utility selector, or a combination for high-level goals and tactical choices. Keep transitions and interrupts explicit and inspectable.
4. **Action/state layer:** compact states for actions such as move, aim, fire, reload, take cover, vault, climb, investigate, and regroup. It should execute goals and report success, failure, or interruption.
5. **Navigation and world queries:** pathfinding, local movement, traversal links, cover selection, and invalidation on world changes.
6. **Squad coordinator:** orders, contact sharing, role assignment, and reservation management.
7. **Gameplay adapters:** use normal character movement, weapon, health, interaction, and damage interfaces.
8. **Diagnostics:** read-only snapshots and rendering sourced from the same internal state, with no dependency from gameplay logic back to visualization.

Use deterministic or reproducible random streams per bot where feasible, seeded independently, to make behavior easier to reproduce. Avoid coupling decisions to render frame rate. Define clear ownership of bot state and use events or snapshots for cross-layer communication instead of hidden global queries.

## Offline and online behavior

Use the same gameplay AI logic and bot configuration in offline and online modes. The authority model changes how decisions are run and replicated, not the bot's perception rules or action semantics.

### Offline

Run the AI locally through the same authoritative simulation interfaces used by online play. Keep simulation ticking independent of render rate, with configurable update rates for perception, decision, and movement/action execution.

### Online

- Run bot perception, memory, decisions, and authoritative action requests on the server/host authority.
- Validate movement, firing, damage, and interactions through the same authoritative gameplay systems used for players.
- Replicate bot identity and the state needed for clients to present the bot: transform/movement, animation-relevant state, health, and any gameplay-visible action state required by the game.
- Interpolate replicated transforms and animate smoothly on clients. Clients must not independently run authoritative bot decisions or reveal private bot perception memory to players.
- Keep debug perception data server-side by default. Allow it only through a trusted development inspection path, and never include it in ordinary player replication.
- Handle ownership, disconnects, and host migration according to the game's networking model; ensure exactly one authority advances each bot at a time.

## Suggested implementation order

Implement in vertical slices, keeping each step playable and observable:

1. **Contracts and data:** define bot configuration, difficulty profiles, action results, perception records, and debug snapshot formats.
2. **Basic movement:** spawn, navigate to a goal, avoid simple obstacles, report stuck/failure, and use the standard movement system.
3. **Basic perception:** implement FOV, range, line-of-sight checks, detection thresholds, and bounded target memory. Build the first per-bot debugger overlay now to validate fairness.
4. **Basic combat:** select a visible target, aim with tunable delay/error, fire through standard weapon rules, reload, and stop firing when sight or safety is lost.
5. **Cover and defense:** query cover, move between positions, duck/break sight, and recover from destroyed or invalid cover.
6. **Difficulty profiles:** tune Easy, Medium, and Hard as independent perception/decision/execution settings, then validate behavior in the same scenarios.
7. **Traversal:** add jump, climb, mantle, and vault links with failure recovery and world/navigation updates.
8. **Tactical behavior:** add investigation, search, retreat, repositioning, suppression, and flanking.
9. **Squad coordination and roles:** share timestamped contacts, assign complementary positions, and add objective and class-aware preferences.
10. **Online authority and presentation:** run bots on the server/host, replicate necessary presentation state, and interpolate on clients. Reuse offline gameplay logic.
11. **Dynamic world support and tuning:** handle destruction and changing routes/cover, profile performance, and test maps and modes with representative bot counts.

## Validation checklist

- [ ] Easy, Medium, and Hard are selectable per bot and can be changed without rewriting the AI.
- [ ] Difficulty changes perception, decision, and execution quality without hidden health, damage, or perfect information advantages.
- [ ] Bots use the normal movement, weapon, collision, damage, and interaction rules.
- [ ] FOV angle, detection range, and line-of-sight blockers match the actual sensor data.
- [ ] Losing sight leaves only justified memory; bots do not track enemies through walls.
- [ ] Sound and squad reports retain their source and uncertainty.
- [ ] Cover, ducking, movement, jumping, climbing, and vaulting have bounded failure recovery.
- [ ] Squad members coordinate without all choosing the same route or cover point.
- [ ] Per-bot debugger and overhead label toggles work independently and can be filtered globally or by group.
- [ ] Debug labels and perception views distinguish currently seen contacts from remembered, heard, and reported contacts.
- [ ] Enabling diagnostics does not change bot decisions or replicate private perception to normal clients.
- [ ] Offline and online use the same AI gameplay logic; online bot simulation has one authority and clients interpolate presentation.
- [ ] Debug and AI update costs remain bounded at the intended maximum bot count.

## Initial tuning and open decisions

The following should be set during implementation and playtesting rather than guessed in this planning document:

- Base FOV angle, detection range, acquisition time, memory decay, and sound thresholds per sensor/profile.
- Per-difficulty reaction, aim, confidence, tactical depth, and coordination ranges.
- AI and perception update rates, maximum bot count, and diagnostic sampling budget.
- Which movement modes and traversal types the first game build supports.
- Whether bots may use specialized class actions (healing, repairs, gadgets) in the initial release.
- How squad reports and orders are represented in each game mode, and what information is allowed to be shared.
- Which debug layers are available in editor, local development builds, and server builds.


## Future world-object interaction: sticky bombs

When tactical AI is implemented, enemy soldiers must be able to interact with deployed sticky bombs using the same world-interaction rules available to human players. This includes detecting a reachable sticky bomb, deciding whether to approach it, and picking it up and moving it when appropriate. This is a future AI capability only; do not implement perception, decision-making, navigation, or bomb-seeking behavior as part of the current sticky-bomb work.

- A bot may pick up and move a sticky bomb regardless of which player originally threw it.
- Moving a bomb must never transfer or change its detonation ownership. Only the original thrower can remotely detonate that bomb.
- Bot interaction must use the normal validated interaction/physics path and respect reach, obstruction, exclusivity, and server authority online.
- The AI should treat a bomb as a potentially dangerous world object, not as a guaranteed safe pickup; risk evaluation and tactical responses can be designed with the future AI behavior.
