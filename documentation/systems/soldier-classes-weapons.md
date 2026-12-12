# Soldier Classes and Weapon Framework

> **Status:** Design specification; class/loadout gameplay is not verified as implemented. Canonical implementation status is in `/IMPLEMENTATION.md`.

An initial framework for soldier roles and weapon categories. It covers classes and weapons only; factions, progression and detailed weapon balancing are reserved for later design. Fixed class tools and their implementation sequence are specified below.

## Design Principles

- Give each class a clear battlefield role and recognizable weapon identity.
- Keep every class useful without making its weapon category exclusive to it.
- Start with a small, readable roster and expand only when playtesting shows a need.
- Prioritize responsive handling, readable silhouettes, and performance-conscious implementation.
- Avoid hard-locking every weapon to one class unless later balance decisions require it.
- Each class has one fixed, non-swappable special tool; its defining capability is not a weapon restriction.
- Offline and online play should share gameplay rules where practical. In multiplayer, the server validates requests and owns gameplay outcomes.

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

- **Role:** Deploy and maintain battlefield equipment, with a focus on automated area defence.
- **Primary weapons:** SMGs and compact rifles.
- **Optional alternatives:** Short carbines.
- **Intent:** Remain effective in close combat while using a deployable sentry to secure an approach or support a position.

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
| Explosives / launchers     | Specialist utility; define later      | Subject to later design               |

## Gadgets

| Gadget | Intended role / behaviour |
| --- | --- |
| Binoculars | Recon observation utility; potentially available as a common tool later. |
| Sticky bomb | Existing shared explosive interaction: right-click switches Bomb / Detonator; left-click throws or detonates unless carrying an object, in which case the held object is thrown. Any player can pick up, move, drop (`E`) or throw it; `G` is reserved for hand grenades. Only its original thrower can remotely detonate it. Five per loadout; reload refills, respawn clears that player's deployed bombs. |

## Default loadout and fixed class tools

Every class receives the Sidekick sidearm. Each class has a default primary selected from the available weapons that best matches its preferred categories. Weapon access remains shared: class preferences guide the default loadout but do not lock weapons to a class.

Each class also has one fixed role tool/speciality. This is the defining class feature and is not interchangeable between classes:

| Class | Fixed tool | Intended capabilities |
| --- | --- | --- |
| Assault | Breach Kit | Deploy a breaching charge to damage destructible structures and create entry routes, reusing existing explosion and structural-damage rules. |
| Medic | Medical Kit | Revive downed teammates and throw medical packs to restore health. |
| Support | Ammo Supply Kit | Deploy an ammunition resupply point that replenishes nearby teammates' ammunition through an explicit interaction. |
| Engineer | Sentry Gun Kit | Deploy a stationary automated defensive turret that detects and engages valid enemy targets within configured range and line of sight. |
| Recon | Proximity Mine Kit | Place proximity mines that detect and damage enemies, while supporting observation/target information. |

These are gameplay requirements, not claims that the abilities are already functional. The loadout data and selection UI exist; the actual tool effects remain planned until implemented, tested and integrated through offline and authoritative online gameplay paths.

### Shared rules for all class tools

- The class determines the fixed tool; players cannot equip another class's tool.
- Tools have explicit charges, cooldowns, interaction rules and/or active-deployment limits. Values are tuning decisions, not assumed final balance.
- The server must validate the player's class, tool ownership, action, range, cooldown, charges, deployment cap, target eligibility and relevant world state.
- Clients send intent/request data only. They never supply trusted damage, healing, repair, ammunition, target selection or final outcomes.
- The server owns online effects and replicated state. Clients present confirmed state and cosmetic feedback.
- Deployables have stable IDs, an owner, a lifecycle, bounded lifetime/active count and cleanup on destruction, expiry, disconnect and applicable respawn transitions.
- Reuse existing combat, explosion, structural damage, health, ammunition and physics systems rather than creating parallel versions.
- Keep shared rules engine-neutral. Do not put Three.js, DOM, Rapier handles or Colyseus schema objects in shared domain definitions.
- Avoid building a general-purpose gadget/ECS framework. Add only the common contracts and lifecycle support demonstrated to be necessary by the first tools.

## Stage 5 – Class tools and authoritative gameplay effects

**Goal:** implement the fixed class tools as real gameplay capabilities in offline and multiplayer play. Work in small, reviewable slices. The sequence deliberately starts with the shared authority foundation and Medic, because revive introduces the most important new player-state transition and provides a useful integration test for subsequent tools.

### Stage 5.1 – Minimal tool-action foundation

1. Inspect and reuse the existing protocol, player state, room validation, simulation and client networking seams.
2. Add the smallest shared contracts needed for class-tool requests, confirmed results and replicated tool/deployable state.
3. Validate class/tool ownership on the server; do not trust a client-supplied class or effect values.
4. Add per-player charges/cooldowns and bounded active-deployment tracking only where needed by the first implemented tools.
5. Define consistent lifecycle cleanup for death, respawn, disconnect, expiry and destruction.
6. Add focused tests for malformed requests, wrong-class requests, cooldowns, charge exhaustion, ownership and cleanup.
7. Keep offline execution on the same gameplay rules where feasible, with a local authority adapter rather than a second rule implementation.

**Exit gate:** a tool action can be requested and confirmed through a narrow, tested path; invalid or spoofed requests cannot produce gameplay effects. Do not build a speculative universal gadget framework.

### Stage 5.2 – Medic: downed state, revive and medical packs

- Add a distinct downed state between taking lethal damage and final death/respawn. Define bleed-out duration, movement/weapon restrictions and what happens when the timer expires.
- A valid teammate can revive a downed player through a timed, range-limited interaction. Damage, leaving range, target state changes or other defined interruptions cancel the revive.
- Revive restores a deliberately limited amount of health and returns the player to active state; it must not duplicate deaths, kills or respawn rewards.
- Add throwable medical packs with server-owned trajectory/impact or pickup resolution, limited charges and bounded lifetime. A pack heals eligible players only once and cannot exceed maximum health.
- Replicate downed/revive/health/medical-pack state to existing and late-joining clients.
- Add tests for simultaneous revive attempts, bleed-out races, disconnects, invalid targets, repeated pack hits and health caps.

**Exit gate:** two online clients can down, revive and heal each other consistently; offline play follows the same rules.

### Stage 5.3 – Support: ammunition supply crate

- Deploy a physical or interactable ammunition crate at a validated location.
- Players explicitly interact to replenish eligible weapon ammunition; no passive or repeated frame-based grants.
- Enforce per-player refill limits/cooldowns, crate stock or lifetime, owner deployment cap and team/eligibility rules once teams exist.
- Replicate crate state and make use atomic so simultaneous requests cannot duplicate ammunition.
- Clean up on destruction, expiry, owner disconnect and relevant respawn lifecycle.

**Exit gate:** multiple players can use a crate without duplicated ammunition or exceeding weapon capacity.

### Stage 5.4 – Engineer: deployable sentry gun

- Replace the earlier repair/resupply concept with a fixed **Sentry Gun Kit**.
- The Engineer places a stationary turret at a valid location; placement checks ground/support, collision, range from the owner and any deployment restrictions.
- The sentry has bounded health, lifetime, ammunition or heat, firing cadence and an owner deployment limit.
- Server-side targeting selects eligible enemy players within a configured detection radius and clear line of sight. It must not target its owner or friendly players; if teams are not implemented yet, define the prototype hostility rule explicitly rather than assuming teams exist.
- The server owns target selection, firing cadence, hit validation, damage, ammunition/heat and destruction. Clients receive replicated turret state and render aiming/firing effects.
- Give players readable warning/feedback and a fair opportunity to locate and destroy the sentry.
- Prevent sentry-on-sentry or other automated feedback loops; ensure the sentry cannot acquire targets through walls or exceed its simulation/network budget.
- Clean up on destruction, expiry, owner disconnect and relevant respawn lifecycle.

**Exit gate:** two clients observe the same sentry lifecycle and server-confirmed damage; line-of-sight, range, hostility and rate limits are covered by tests. Sentry simulation remains bounded under the maximum permitted deployments.

### Stage 5.5 – Recon: proximity mines

- Deploy a mine at a validated location with a bounded active count and lifetime.
- Server-side detection and trigger checks use authoritative positions and a defined radius.
- Define owner/friendly handling; mines must not trigger on their owner or friendly players.
- Add arming delay, damage, destruction/disarm behaviour and clear visual/audio warning.
- Replicate placement, arming, trigger and destruction so late joiners see the correct state.

**Exit gate:** mines trigger consistently only for valid hostile targets and cannot be triggered through invalid client claims.

### Stage 5.6 – Assault: breaching charge

- Place a charge on valid destructible surfaces with an arming delay and bounded charges.
- Reuse the existing explosion and structural-damage calculations; do not create a second damage path.
- Server owns placement, arming, detonation, damage and structural replication.
- Define whether the owner can remotely detonate, whether charges can be destroyed, and cleanup on death/disconnect.

**Exit gate:** charges alter the existing physical/structural world consistently offline and online.

### Stage 5.7 – Integration, presentation and balance

- Add tool HUD state: selected tool, remaining charges, cooldown/deployment availability and interaction prompts.
- Add clear placement previews, feedback, sound and visual effects without letting presentation decide outcomes.
- Test class switching/selection, death, respawn, disconnect, late join and simultaneous use.
- Run automated tests, type-check and production build; perform offline browser and two-client multiplayer smoke tests.
- Measure server simulation and network cost with maximum legal deployables and concurrent players.
- Record verified implementation status and unresolved balance values in the implementation ledger.

**Overall Stage 5 exit gate:** every class has one working fixed tool; offline and online behaviour is consistent; the server authoritatively validates all multiplayer effects; cleanup, limits, tests and presentation are complete enough for repeatable playtesting.

## Open Decisions

- [x] Every class receives a Sidekick sidearm by default.
- [x] Weapon access is shared; class preferences determine the default, not restrictions.
- [x] Each class has a fixed, non-swappable role tool/speciality.
- [x] Engineer's fixed tool is a deployable sentry gun, replacing repair/resupply.
- [ ] Define final weapon names, fictional manufacturers, statistics, and faction variants.
- [ ] Agree final numerical balance values for tool charges, cooldowns, ranges, damage and lifetimes through playtesting.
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
