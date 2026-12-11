# Optional Game Mode — Potion Brawler

> **Status:** Optional concept/specification, not part of the current playable core.

## Overview

A separate, optional third-person game mode built around exaggerated physical combat, ragdoll reactions, throwing power, and environmental destruction.

The mode takes inspiration from the playful fantasy of **Asterix and Obelix**—particularly the contrast between ordinary fighters and a character empowered by a powerful potion. It should capture the broad, comedic feel of oversized impacts and flying opponents without directly reproducing copyrighted characters, names, designs, settings, or assets.

The initial experience is **human players fighting bots only**: no human-versus-human combat. It should support one human player initially, while being architected so multiple human players can cooperatively enter the same session and fight the bots together in third person. It is intended to be developed independently from the main game and may eventually be integrated into the wider game if the underlying systems and design prove successful.

## Design Goals

- Deliver an entertaining third-person melee combat experience.
- Make physics-driven hits and throws central to the gameplay.
- Let powerful impacts send opponents flying into the environment.
- Make buildings and props react meaningfully to collisions and destruction.
- Reuse the project's physics, ragdoll, and structural-destruction foundations.
- Keep the mode modular so it can evolve independently and potentially merge with other modes later.
- Prioritize readable, responsive combat and performance over excessive simulation complexity.

## Gameplay Perspective

- Third-person camera.
- Player-controlled character with movement, melee attacks, blocks or evasive actions as appropriate.
- Camera should remain readable during close combat, knockbacks, throws, and ragdoll events.
- Camera tuning and controls should be configurable where practical.

## Combat Concept

Combat is physical and deliberately exaggerated rather than focused on firearms.

### Core actions

Initial combat actions may include:

- Light melee attack.
- Heavy melee attack.
- Charged or empowered attack.
- Grab, shove, or throw.
- Defensive action such as blocking, dodging, or interrupting an incoming attack.

Exact moves, input mapping, combos, stamina, and balance are to be designed during implementation planning.

### Potion empowerment

A magical potion temporarily grants enhanced physical abilities. The initial concept is a **5× multiplier** to hit/impact strength and throwing power.

The multiplier should be configurable rather than hard-coded and should apply only to clearly defined gameplay parameters, such as:

- Melee impact force.
- Knockback impulse.
- Throwing strength.
- Potentially lifting or carrying capability, if that mechanic is introduced.

Potion duration, cooldown, replenishment, and whether it is consumed or activated are intentionally left for a later balancing pass.

The system should support ordinary and empowered states and communicate the active state clearly to the player.

## Physics and Ragdoll

The mode depends on the shared physics foundation being in place before full implementation.

Expected behaviour:

- Hits produce force-driven reactions rather than only canned animations.
- Characters can transition into ragdoll or partial-ragdoll states when appropriate.
- Knockback direction and magnitude respond to hit location, attacker action, and target state.
- Thrown characters interact with the world and other physical objects.
- Characters recover into controllable gameplay states when safe and appropriate.
- Physics should remain stable and bounded; extreme impulses must not cause tunnelling, uncontrolled spinning, or persistent simulation instability.

Use the existing or planned shared physics and character systems wherever possible. Avoid creating a mode-specific duplicate physics framework.

## Environmental Destruction

Environmental destruction is a key part of the fun.

Example interaction:

1. The player lands a powerful potion-enhanced hit or throw.
2. The opponent is launched through the air.
3. The opponent collides with a destructible wall, building section, or prop.
4. The impact damages or breaks the relevant structure.
5. Debris and the resulting opening alter the local environment and combat space.

Destruction should be driven by collision energy, impact direction, material, structural integrity, and support relationships—not simply by triggering a generic explosion whenever a character touches a building.

The implementation should reuse the project's structural destruction system, including support-aware breakage and debris behaviour where available.

### Destruction scope

Initial scope should be selective and performance-conscious:

- Designated destructible walls or building sections.
- Breakable props.
- Impact damage and breach creation.
- Limited debris with appropriate cleanup and lifetime.
- Clear distinction between destructible and indestructible world elements.

Full building collapse and complex structural simulation can be introduced later if justified by performance and gameplay testing.

## Opponents, Co-op Multiplayer, and AI

### Initial scope: human players versus bots

- Bots are the only combat opponents; **human-versus-human combat is not part of this mode**.
- The first playable prototype may run with a single human player against bots.
- Design the session and gameplay systems to support multiple human players cooperating against the bots in the same third-person arena.
- All participating human players use the third-person perspective and share the PvE (player-versus-environment) experience.
- Bots should be able to navigate, approach, attack, defend or evade, react to hits, recover, and interact with destructible surroundings at a basic level.
- AI complexity should grow incrementally; start with reliable combat behaviours rather than sophisticated tactics.
- Bot count, reaction speed, perception, and difficulty should be configurable for testing and balancing.

The first prototype does not need matchmaking or fully implemented networking, but its architecture must not assume a single local human. Multiplayer co-op should be a planned extension, not a rewrite.

## Game Mode Independence and Future Integration

This mode should be implemented as a modular gameplay package or mode layer, not as a fork of the main game.

It should:

- Reuse shared movement, character, physics, ragdoll, destruction, rendering, audio, and AI infrastructure where available.
- Keep mode-specific rules, potion effects, melee tuning, camera behaviour, and objectives separate from shared systems.
- Avoid assumptions that the mode will always remain standalone.
- Avoid assumptions that it will definitely merge with the main game.
- Be designed for future cooperative multiplayer, including authoritative handling or synchronization of combat outcomes, potion effects, bot state, ragdolls, and destruction. Full network implementation may be deferred, but avoid single-player-only assumptions.

A future merge could bring selected mechanics—such as melee, empowerment, or physics-driven knockback—into the main game without requiring the entire mode to be adopted.

## Initial Playable Scope

A first prototype should aim to include:

- One compact test arena or village-like environment.
- Third-person player control.
- Basic melee and throwing interactions.
- A temporary potion-powered state with configurable 5× strength.
- A small set of bot opponents.
- A single-human PvE session, with system boundaries suitable for later co-op PvE.
- Ragdoll and recovery.
- A few destructible structures and props.
- Collision-driven damage to those structures.
- Basic feedback for hits, empowerment, destruction, and bot defeat.

Do not begin with a large open world, extensive progression, many character classes, or complex objectives.

## Technical and Performance Considerations

Follow the project's development workflow: **PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT**.

Before implementation:

- Inspect the existing project architecture and relevant systems.
- Confirm the status and interfaces of physics, ragdoll, destruction, character movement, camera, and bot AI.
- Identify what can be reused and what is missing.
- Propose a staged implementation plan and review it before major changes.

Performance considerations:

- Limit active ragdolls and high-cost debris.
- Use sleeping, pooling, and cleanup where suitable.
- Avoid unnecessary collision checks and structural recalculation.
- Apply destruction only to relevant impact regions and connected structural components.
- Profile physics and destruction separately from rendering.
- Keep gameplay logic independent from rendering where practical.

## Testing and Acceptance Criteria

The prototype is ready for review when:

- [ ] Third-person movement and camera are usable in close combat.
- [ ] Basic melee and throwing actions work against bots.
- [ ] Potion empowerment applies the configured 5× strength values.
- [ ] Hits produce stable, convincing physics reactions.
- [ ] Ragdolls can recover without becoming stuck or unstable.
- [ ] Character impacts can damage and break designated structures.
- [ ] Destruction creates meaningful openings or changes the combat space.
- [ ] Bot behaviour is functional and testable.
- [ ] Physics, debris, and destruction remain within an acceptable performance budget.
- [ ] Existing game systems remain unaffected.
- [ ] The mode remains modular and does not introduce unnecessary dependencies.

## Deferred Decisions

The following should be decided during later design or implementation review:

- Exact potion duration, cooldown, and availability.
- Detailed combat moves, combos, and defensive mechanics.
- Whether the player character is a fixed archetype or selectable.
- Bot archetypes and difficulty progression.
- Arena objectives and round structure.
- Art direction beyond the broad comedic fantasy inspiration.
- Whether and how mechanics are later integrated into the main game.
- Co-op player count, networking model, host/server authority, synchronization details, and multiplayer balancing.

## Development Status

**Concept / optional future mode.** This document describes intended gameplay and boundaries; it does not imply that the required physics, ragdoll, destruction, or AI systems are already implemented.
