# Vehicle Roster & Design Goals

> **Status:** Planned design; vehicle gameplay is not implemented in the current prototype. Canonical status is in `/IMPLEMENTATION.md`.

## Purpose

Define the initial vehicle roster for the game: readable, performance-conscious combined-arms gameplay with approachable handling and room to expand.

## Design Goals

- **Infantry-first combined arms:** Vehicles support movement, positioning, and pushes without replacing infantry.
- **Readable silhouettes and roles:** Each vehicle should be recognizable at a glance and have a clear battlefield purpose.
- **Balance over dominance:** Vehicles should be powerful in their niche, but have meaningful counters and vulnerabilities.
- **Performance-conscious implementation:** Start with a small roster, reusable vehicle systems, and simple predictable handling. Add complexity only when profiling and gameplay justify it.
- **Evolving setting:** Use grounded contemporary-inspired silhouettes with room for visual updates.
- **Faction-neutral foundation:** Establish shared vehicle roles first; faction-specific variants can be added later.

## Initial Ground Vehicles

### 1. Light Scout Vehicle

**Role:** Reconnaissance, rapid movement, flanking, and squad repositioning.

- High mobility and acceleration
- Low protection; vulnerable when exposed
- Minimal or no heavy weaponry
- Intended to move players quickly rather than dominate combat

### 2. Light Troop Carrier

**Role:** Transport infantry safely through contested areas and support coordinated pushes.

- Carries a small squad
- Moderate mobility and protection
- Limited offensive capability
- Vulnerable to dedicated anti-vehicle threats

### 3. Support Gun Truck

**Role:** Mobile fire support and area suppression.

- More offensive capability than the scout or carrier
- Limited protection and survivability
- Requires positioning and teamwork
- Should not outperform dedicated heavy armor, if introduced later

## Initial Helicopter Types

### 1. Light Scout Helicopter

**Role:** Fast reconnaissance, insertion, extraction, and rapid repositioning.

- Agile and quick to deploy
- Limited passenger capacity
- Light or no offensive armament in the initial version
- Relatively vulnerable; relies on speed and awareness

### 2. Medium Utility Transport Helicopter

**Role:** General-purpose squad transport and tactical insertion.

- Carries a small infantry team
- Predictable, accessible flight behaviour
- Limited defensive capability
- Designed around reliable transport rather than heavy combat

### 3. Medium Protected Transport Helicopter

**Role:** More survivable transport for contested insertions and extraction.

- Similar broad transport purpose, with a distinct trade-off
- Greater protection or defensive utility, balanced by reduced speed, agility, or capacity
- No assumption of advanced sensors or complex avionics
- Must remain vulnerable to appropriate anti-air counters

## Counterplay and Fairness

- Infantry should have access to clear anti-vehicle and anti-air options as the roster develops.
- Vehicle threats need readable audio/visual cues and understandable damage feedback.
- Helicopters must not be able to operate indefinitely without risk; expose them to meaningful counters and resource or downtime constraints where appropriate.
- Avoid hard counters that feel unavoidable: detection, warning, and reaction windows should be clear.

## Implementation Order

1. Build and test the Light Scout Vehicle.
2. Reuse core vehicle systems for the Troop Carrier and Support Gun Truck.
3. Implement basic helicopter flight and collision behaviour with the Light Scout Helicopter.
4. Add the two medium transport variants using shared flight, passenger, and damage systems.
5. Test performance, handling, readability, and balance before adding more vehicle classes.

## Scope Guardrails

- This is an **initial roster**, not a commitment to a large vehicle sandbox.
- Do not add tanks, heavy attack helicopters, advanced sensors, or complex avionics until core infantry, networking, physics, and performance are stable.
- Prefer reusable systems and role-based variants over bespoke implementations.
- Review these goals before major vehicle-related implementation decisions.

## Current Roster Summary

| Category   | Type                       | Primary purpose                     |
| ---------- | -------------------------- | ----------------------------------- |
| Ground     | Light Scout Vehicle        | Recon and rapid movement            |
| Ground     | Light Troop Carrier        | Squad transport                     |
| Ground     | Support Gun Truck          | Mobile fire support                 |
| Helicopter | Light Scout Helicopter     | Recon, insertion, extraction        |
| Helicopter | Medium Utility Transport   | General squad transport             |
| Helicopter | Medium Protected Transport | More survivable contested transport |
