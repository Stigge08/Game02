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
| Sticky bomb | Right-click switches Bomb / Detonator; left-click throws or detonates unless carrying an object, in which case the held object is thrown. Any player can pick up, move, drop (`E`) or throw (left-click) it; `G` is reserved for hand grenades. Only its original thrower can detonate it. Five per loadout; reload refills, respawn clears that player's deployed bombs. | Engineer |

## Default loadout and fixed class tools

Every class receives the Sidekick sidearm. Each class has a default primary selected from the available weapons that best matches its preferred categories. Weapon access remains shared: class preferences guide the default loadout but do not lock weapons to a class.

Each class also has one fixed role tool/speciality. This is the defining class feature and is not interchangeable between classes:

| Class | Fixed tool | Intended capabilities |
| --- | --- | --- |
| Assault | Breach Kit | Frontline breach and entry utility. |
| Medic | Medical Kit | Revive downed teammates and throw medical packs to restore health. |
| Support | Ammo Supply Kit | Deploy an ammunition resupply point and sustain squad engagements. |
| Engineer | Repair & Resupply Tool | Repair friendly equipment/structures and provide ammunition. |
| Recon | Proximity Mine Kit | Place proximity mines and support observation/target information. |

These are gameplay requirements, not claims that the abilities are already functional. Implement the loadout data and selection first; implement and test each ability through the existing offline/authoritative online gameplay paths in subsequent slices.

The current firearm catalogue contains only the Arc Carbine and Sidekick. Until SMGs, LMGs and precision rifles exist, classes without a matching primary use the Arc Carbine as a temporary prototype fallback. Do not invent weapon entries or imply the fallback is the final class-fitting weapon.

## Open Decisions

- [x] Every class receives a Sidekick sidearm by default.
- [x] Weapon access is shared; class preferences determine the default, not restrictions.
- [x] Each class has a fixed, non-swappable role tool/speciality as listed above.
- [ ] Define final weapon names, fictional manufacturers, statistics, and faction variants.
- [ ] Implement the individual class tools and their authoritative gameplay effects.

## Implementation Checklist

- [ ] Each class has a distinct, understandable battlefield role.
- [ ] Weapon handling and class identity differ without excessive restrictions.
- [ ] No class is mandatory or clearly dominant across every engagement range.
- [ ] Weapon categories are represented consistently in data and UI.
- [ ] Validate balance through playtesting rather than assuming it from class descriptions.


### Sticky bomb world interaction

- Deployed sticky bombs remain physical world objects and can be picked up and moved by any player with `E`, dropped with `E`, or thrown with left-click, not only their original thrower. `G` remains exclusively for hand grenades.
- Picking up or moving a bomb does not transfer its detonation ownership. Only the original thrower can remotely detonate it.
- Right-click switches between Bomb and Detonator modes; left-click throws a bomb in Bomb mode or detonates the original thrower's deployed bombs in Detonator mode.
- Enemy AI should eventually be able to detect, approach, pick up, and move sticky bombs through the same validated interaction system. This is a future AI requirement only; tactical AI behavior is not part of the current implementation scope.
