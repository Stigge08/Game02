# Game Mode: Base Destruction

**Status: Planned specification.** This document describes intended gameplay; it does not claim the mode is implemented.

## Overview

A team-based multiplayer mode in which Red and Blue fight to completely destroy each other's bases. Combat combines tactical positioning, infantry weapons, environmental destruction, explosives and resource management.

Destroying a team's base disables that team's respawns, but does not immediately end the match. Survivors remain in play and fight until eliminated.

## Objective and victory

- Two opposing teams: Red and Blue.
- Each team owns a destructible base.
- The objective is to completely destroy the opposing team's base.
- Once a base is destroyed, that team permanently loses respawn eligibility for the remainder of the match.
- The match continues while members of the defeated-base team remain alive.
- The opposing team wins when all surviving members of the defeated-base team have been eliminated.

## Base layout

Each base contains six destructible buildings:

- One main three-story building.
- Two two-story buildings.
- Three single-story buildings.

Buildings should provide windows, doors, accessible interiors where appropriate, rooftop details and objects that provide cover, and useful tactical positions for attackers and defenders.

Structural components should use the existing structural destruction and physics systems. Damage and support loss should propagate naturally so sections can collapse when their supporting structure is compromised.

One small builing contains a fixed regenerated ammo supply and the other a fixed regenerated health supply just available for the team. Those buildings has also a few explosive barrels added inside.

### Team identification

- A clearly visible team flag identifies each base.
- Red- and blue-coloured walls distinguish the bases.
- Flags and team identity should remain recognizable throughout combat and destruction.

## Environmental explosives

Place explosive barrels around the map as tactical environmental objects.

- Players can use them against structures, enemies and defensive positions.
- Explosions apply physical impulse and damage to nearby objects and structures.
- Barrel explosions use the shared explosion/destruction/physics behavior and support chain reactions.
- The environment should reward deliberate offensive and defensive use of destruction.

## Base-destruction state and respawn lockout

When the server determines that a team's base is completely destroyed:

1. Broadcast a global announcement identifying the affected team.
2. Permanently disable respawning for that team for the rest of the match.
3. Keep all living players in the match.
4. Continue the round until every remaining player on that team is eliminated.
5. Declare the opposing team the winner.

Base destruction must be server-authoritative and synchronized to all clients. It must not trigger an immediate match end.

## Multiplayer and integration constraints

- Server authority owns base completion, team lockout, respawn eligibility and match outcome.
- Replicate the base state and announcement reliably, including for late-joining clients where applicable.
- Reuse existing physics, structural damage, explosive and chain-reaction systems rather than creating parallel implementations.
- Keep destruction and replication costs bounded.

## Acceptance criteria

- [ ] Red and Blue can play the mode.
- [ ] Each team has the specified six-building base.
- [ ] Buildings include tactical features such as doors, windows and rooftop cover.
- [ ] Structural damage can cause component destruction and collapse.
- [ ] Flags and team colours clearly identify bases.
- [ ] Explosive barrels affect players, objects and structures and can chain-react.
- [ ] Complete base destruction produces a global team-specific announcement.
- [ ] The affected team cannot respawn for the remainder of the match.
- [ ] Surviving players remain active until the defeated-base team is eliminated.
- [ ] The server authoritatively synchronizes base state, lockout and victory.

## Suggested implementation sequence

1. Establish team identity and match-state dependencies.
2. Implement the base layout and structural identity.
3. Integrate shared explosion/barrel behavior with structure damage.
4. Add authoritative base-completion detection and replicated announcement.
5. Enforce respawn lockout and survivor-elimination victory.
6. Add focused tests and run online/two-client smoke tests.

Follow the repository's PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT workflow. Preserve existing modes and avoid unrelated refactors.
