# Soldier Classes and Weapon Framework

> **Status:** Design specification; class/loadout gameplay is not verified as implemented. Canonical implementation status is in `/IMPLEMENTATION.md`.

An initial framework for soldier roles and weapon categories. It covers
classes and weapons only; factions, progression, gadgets, and detailed
balancing are reserved for later design.

## Design Principles

- Give each class a clear battlefield role and recognizable weapon identity.
- Keep every class useful without making its weapon category exclusive to it.
- Start with a small, readable roster and expand only when playtesting shows a need.
- Prioritize responsive handling, readable silhouettes, and performance-conscious implementation.
- Avoid hard-locking every weapon to one class unless later balance decisions require it.

## Initial Soldier Classes

### Assault

- **Role:** Frontline combat and general-purpose engagement.
- **Primary weapons:** Assault rifles and balanced carbines.
- **Optional alternatives:** Short-barrel rifles.
- **Intent:** Provide dependable short-to-medium-range performance as a versatile combat class.

### Medic

- **Role:** Sustain the squad and recover teammates.
- **Primary weapons:** SMGs and lightweight carbines.
- **Optional alternatives:** Compact assault rifles.
- **Intent:** Favor mobility and close-range handling while supporting team survival.

### Support

- **Role:** Suppression and sustained fire.
- **Primary weapons:** Light machine guns.
- **Optional alternatives:** Heavier automatic rifles.
- **Intent:** Control lanes with sustained fire, balanced by weight, handling, or reload constraints.

### Engineer

- **Role:** Vehicle interaction, repairs, and anti-vehicle duties.
- **Primary weapons:** SMGs and compact rifles.
- **Optional alternatives:** Short carbines.
- **Intent:** Remain effective in close combat while specialist responsibilities define the class's team value.

### Recon

- **Role:** Observation, target information, and precision engagement.
- **Primary weapons:** Bolt-action rifles and designated-marksman rifles.
- **Optional alternatives:** Precision carbines.
- **Intent:** Reward careful positioning and information gathering without making the class purely passive.

## Initial Weapon Categories

| Category                   | Intended role                         | Typical class fit                     |
| -------------------------- | ------------------------------------- | ------------------------------------- |
| Assault rifles             | Flexible short-to-medium-range combat | Assault                               |
| Carbines                   | Compact, versatile combat             | Assault, Engineer, Medic              |
| SMGs                       | Close-range mobility                  | Medic, Engineer                       |
| Light machine guns         | Sustained fire and suppression        | Support                               |
| Designated-marksman rifles | Precision at medium-to-long range     | Recon                                 |
| Bolt-action rifles         | Deliberate long-range precision       | Recon                                 |
| Sidearms                   | Backup weapon for all classes         | All                                   |
| Explosives / launchers     | Specialist utility; define later      | Primarily Engineer, subject to design |

## Gadgets

| Category         | Intended role      | Typical class fit                     |
| ---------------- | ------------------ | ------------------------------------- |
| Binoculars       | Recon              | all                                   |
|                  |                    |                                       |
| Sticky bomb | Remote-detonation explosive: left click throws/sticks; right click detonates all deployed bombs; 5 per loadout, refilled by reload or respawn | Primarily Engineer |

## Open Decisions

- [ ] Decide whether every class receives a sidearm by default.
- [ ] Decide whether weapon access is class-locked, class-preferred, or broadly shared.
- [ ] Define final weapon names, fictional manufacturers, statistics, and faction variants.
- [ ] Design gadget and equipment loadouts separately; they are out of scope here.

## Implementation Checklist

- [ ] Each class has a distinct, understandable battlefield role.
- [ ] Weapon handling and class identity differ without excessive restrictions.
- [ ] No class is mandatory or clearly dominant across every engagement range.
- [ ] Weapon categories are represented consistently in data and UI.
- [ ] Validate balance through playtesting rather than assuming it from class descriptions.
