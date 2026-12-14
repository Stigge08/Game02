# Soldier Classes and Weapon Framework

> **Status:** Design specification; class/loadout gameplay is not verified as implemented. Canonical implementation status is in `/IMPLEMENTATION.md`.

An initial framework for soldier roles and weapon categories. It covers classes and weapons only; factions, progression and detailed weapon balancing are reserved for later design. Class-specific tool options and their implementation sequence are specified below.

## Design Principles

- Give each class a clear battlefield role and recognizable weapon identity.
- Keep every class useful without making its weapon category exclusive to it.
- Start with a small, readable roster and expand only when playtesting shows a need.
- Prioritize responsive handling, readable silhouettes, and performance-conscious implementation.
- Avoid hard-locking every weapon to one class unless later balance decisions require it.
- Every class will offer at least two class-specific special-tool options. Each class can define how many options may be equipped simultaneously; options are not shared across classes unless explicitly designed that way.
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

- **Role:** Deploy, operate and maintain battlefield equipment.
- **Primary weapons:** SMGs and compact rifles.
- **Optional alternatives:** Short carbines.
- **Intent:** Remain effective in close combat while choosing between automated area defence and hands-on battlefield maintenance.

### Recon

- **Role:** Observation, target information, and precision engagement.
- **Primary weapons:** Bolt-action rifles and designated-marksman rifles.
- **Optional alternatives:** Precision carbines.
- **Intent:** Reward careful positioning and information gathering without making the class purely passive.

## Class-assigned helmets and armor

**Design status: planned.** Every class has a fixed, class-authored helmet and one of three armor profiles. Players cannot buy, swap, select or loot a different armor profile or helmet tier. Class selection determines the complete protection profile and its visual equipment. Cosmetic variants may be considered later, but must not alter protection.

### Protection principles

- A headshot to an unhelmeted player is lethal.
- A helmeted player receives one deterministic helmet-protection event. If the hit is stopped, the helmet is destroyed, detaches and flies off as a physical debris object, and the player survives that hit. The next unprotected headshot is lethal.
- Do not use random durability rolls or random protection chances. Outcomes must be predictable and server-authoritative.
- Resolve bullet-versus-helmet protection using weapon penetration and armor protection values, plus impact angle where supported. A shallow, glancing impact may deflect according to deterministic geometry; do not roll a random ricochet chance.
- A penetrating hit does not magically consume the bullet's damage. Apply the defined residual head damage; if it is lethal, the player dies and the helmet may remain attached or be visibly damaged according to the hit result. A stopped hit consumes the helmet's single protection event.
- Armor is not a second hidden headshot life. Body armor applies only to its configured body hit zones; helmets protect the head. No double-counting between the two.
- The server owns hit zone, penetration, helmet state, armor mitigation, damage and helmet-detachment outcome online. Clients send shot intent and render confirmed outcomes.
- The helmet detachment uses the existing bounded physical-debris path: collision-enabled, non-pickupable, non-interactable, and unable to be equipped or resupplied. It persists for approximately 30 seconds, then is cleaned up. Use shared debris lifecycle/tuning rather than a bespoke physics loop.
- Offline play should use the same domain rules and equivalent local physics presentation.
- Keep tuning in one canonical domain-specific shared configuration, not scattered class constants. Shared rules remain engine-neutral; Rapier/Three.js and Colyseus types stay in adapters.
- A headshot against a helmet must not be treated as an ordinary body-armor hit. Define explicit hit-zone and penetration resolution tests for stopped, glancing, penetrating and lethal outcomes.

### Three fixed armor profiles

These are initial gameplay profiles, not real-world ballistic certification claims; values require playtesting.

| Profile | Protection intent | Mobility trade-off | Assigned classes |
|---|---|---|---|
| **Light** | Lowest penetration resistance; may stop low-penetration rounds, while stronger rounds penetrate with residual damage | Least movement/handling penalty | Medic, Recon |
| **Medium** | Balanced resistance against common rifle threats; specialist/high-penetration rounds can penetrate | Moderate handling penalty | Assault, Engineer |
| **Heavy** | Highest resistance and strongest protection against ordinary rounds; dedicated high-penetration rounds can defeat it | Most noticeable movement/handling penalty | Support |

Armor mitigation should be deterministic: weapon penetration compared with profile resistance selects stopped/penetrating behavior and a defined residual-damage multiplier. Do not add independent random damage reduction. Keep values in shared armor/weapon tuning and test boundary cases. Movement penalties, if enabled, must feed the existing canonical movement tuning and not create separate class-specific speed constants.

### Fixed class equipment mapping

| Class | Armor profile | Helmet identity / silhouette | Intended balance |
|---|---|---|---|
| Assault | Medium | Standard combat helmet with integrated side rails | Reliable frontline protection without heavy-class penalties |
| Medic | Light | Lightweight helmet with clear medical marking | Mobility and support role; marking is visual, not a hitbox |
| Support | Heavy | Bulky reinforced helmet with broad protective coverage | Strongest protection, balanced by heavy handling |
| Engineer | Medium | Compact utility helmet with mounted work-light/communications details | Balanced protection and equipment-focused identity |
| Recon | Light | Low-profile helmet with subdued observation/communications fittings | Mobility and low-profile silhouette; no extra stealth mechanic implied |

Helmet visual variants must not change hitbox, protection, mass, or physics unless separately specified and tested. Keep head collision/hit-zone geometry consistent across classes to avoid visual-only advantage.

### Helmet debris lifecycle

- On a confirmed stopped helmet hit, detach the class helmet from the character and spawn a physical helmet debris object at the resolved impact/attachment transform.
- Apply a bounded impulse derived from incoming shot direction and impact, with deterministic server outcome and replicated launch state. Avoid unbounded impulses.
- The detached helmet is purely a world prop: cannot be picked up, moved by player interaction, resupplied, or reattached.
- It collides physically with the world and other debris while active, subject to the existing debris budget/cleanup policy.
- Remove it after 30 seconds (configurable canonical lifetime), on room disposal, and under any global debris-budget cleanup rules.
- Prevent duplicate helmet spawning from repeated client events, retries, or replicated state transitions.

## Initial Weapon Categories

| Category | Intended role | Typical class fit |
|---|---|---|
| Assault rifles | Flexible short-to-medium-range combat | Assault |
| Carbines | Compact, versatile combat | Assault, Engineer, Medic |
| SMGs | Close-range mobility | Medic, Engineer |
| Light machine guns | Sustained fire and suppression | Support |
| Designated-marksman rifles | Precision at medium-to-long range | Recon |
| Bolt-action rifles | Deliberate long-range precision | Recon |
| Sidearms | Backup weapon for all classes | All |
| Explosives / launchers | Specialist utility; define later | Subject to later design |

## Gadgets

| Gadget | Intended role / behaviour |
|---|---|
| Binoculars | Recon's selectable class-tool alternative for long-range observation; see the class-tool plan below. |
| Sticky bomb | Existing shared explosive interaction: right-click switches Bomb / Detonator; left-click throws or detonates unless carrying an object, in which case the held object is thrown. Any player can pick up, move, drop (`E`) or throw it; `G` is reserved for hand grenades. Only its original thrower can remotely detonate it. Five per loadout; reload refills, respawn clears that player's deployed bombs. |

## Default loadout and class-specific tool choices

Every class receives the Sidekick sidearm. Each class has a default primary selected from the available weapons that best matches its preferred categories. Weapon access remains shared: class preferences guide the default loadout but do not lock weapons to a class.

Each class has a recognizable role and a class-specific pool of special-tool options. The player equips the number of options allowed by that class's loadout configuration. The initial default can be one option, but the data model must also support classes that equip multiple options simultaneously. Options cannot be borrowed by another class.

| Class | Option 1 | Option 2 | Intended capabilities |
|---|---|---|---|
| Assault | Breach Kit | To be designed | Breach Kit deploys a charge to damage destructible structures and create entry routes, reusing existing explosion and structural-damage rules. |
| Medic | Medical Kit | To be designed | Revive downed teammates and throw medical packs to restore health. |
| Support | Ammo Supply Kit | Compact Artillery | Deploy an ammunition resupply point for explicit teammate interaction, or deploy a compact artillery system for indirect area fire. |
| Engineer | Sentry Gun Kit | Repair Tool | Sentry deploys a stationary automated defensive turret that detects and engages valid enemy targets within configured range and line of sight. Repair Tool restores eligible friendly structures, equipment and deployables without exceeding their original integrity/health. |
| Recon | Proximity Mine Kit | Binoculars | Place proximity mines that detect and damage enemies, or use binoculars for long-range observation and target information. |

The first option shown for each class is the proposed default. Assault and Medic option 2 remain deliberate design work; do not invent them during implementation. Standard and upgraded Medical Kits and Ammo Supply Kits are variants of their respective tools, not additional distinct tools. Support, Engineer and Recon now have two named options each. The end-state requirement is **at least two implemented, selectable options for every class**. Implementation and verification status is maintained in the implementation ledger.

## Shared rules for class-tool options

- Represent each class's tool choices as a data-driven array of option definitions. Each entry has a stable ID, display name and the data needed by loadout UI/gameplay; do not hard-code option lists separately in UI code.
- Keep the option catalogue separate from selection, default loadout and availability policy. A class definition has a `toolOptions` array, a `defaultToolOptionIds` array and a `maxEquippedToolOptions` limit. The player's loadout stores the selected option IDs as an array.
- `defaultToolOptionIds` is itself an array so a class can start with one or several equipped tools. `maxEquippedToolOptions` controls the maximum simultaneous choices for that class; it may differ by class.
- For the initial prototype, make all listed options available by default. This is a configurable policy, not a permanent design commitment: a later change can add unlock requirements or mark options unavailable without changing the selection system.
- Validate on the server that every selected option ID exists in the player's class option array, is currently available, contains no duplicates and does not exceed `maxEquippedToolOptions`. Never trust a client-supplied option definition or availability state.
- Options remain class-specific; players cannot equip another class's option.
- Each class must have at least two implemented, selectable options at the Stage 5 end gate.
- Tools have explicit charges, cooldowns, interaction rules and/or active-deployment limits. Values are tuning decisions, not assumed final balance.
- The server must validate the player's class, tool ownership, action, range, cooldown, charges, deployment cap, target eligibility and relevant world state.
- Clients send intent/request data only. They never supply trusted damage, healing, repair, ammunition, target selection or final outcomes.
- Deployables have stable IDs, an original owner, a current holder and a lifecycle, bounded lifetime/active count and cleanup on destruction, expiry, disconnect and applicable respawn transitions. Any player may pick up and reposition a placed portable deployable; this never transfers its original owner/credit. Active devices must be deactivated (and armed mines disarmed) before pickup. Consumed or destroyed objects cannot be picked up again.
- Reuse the sticky-bomb implementation as the first physics reference for portable objects, but separate portable handling (pickup, carry, drop/throw, placement and cleanup) from sticky-specific surface attachment and explosion behavior. Medical packs, ammunition crates and proximity mines use physical placement; breach charges use surface attachment; sentries and compact artillery use anchored placement. Binoculars and the Repair Tool are handheld and do not use the portable-deployable lifecycle.
- The engine-neutral transition contract is in `shared/portableDeployables.ts`. It describes lifecycle state only; Rapier bodies, placement checks, collision handling, effects and server replication remain simulation responsibilities.
- Reuse existing combat, explosion, structural damage, health, ammunition and physics systems rather than creating parallel versions.
- Keep shared rules engine-neutral. Do not put Three.js, DOM, Rapier handles or Colyseus schema objects in shared domain definitions.
- Avoid building a general-purpose gadget/ECS framework. Add only the common contracts and lifecycle support demonstrated to be necessary by the first tools.

## Stage 5 – Class tools and authoritative gameplay effects

**Goal:** implement class-specific tool choices as real gameplay capabilities in offline and multiplayer play, ending with at least two selectable options for every class. Work in small, reviewable slices. The sequence deliberately starts with the shared authority foundation and Medic, because revive introduces the most important new player-state transition and provides a useful integration test for subsequent tools.

### Stage 5.1 – Minimal tool-action foundation

1. Inspect and reuse the existing protocol, player state, room validation, simulation and client networking seams.
2. Define the engine-neutral portable-deployable lifecycle separately from tool-specific placement and effects. Preserve original owner identity when another player picks up an object; active devices require deactivation/disarming before pickup.

2. Add the smallest shared contracts needed for class-tool requests, confirmed results and replicated tool/deployable state.
3. Validate class/tool ownership on the server; do not trust a client-supplied class or effect values.
4. Add per-player charges/cooldowns and bounded active-deployment tracking only where needed by the first implemented tools.
5. Define consistent lifecycle cleanup for death, respawn, disconnect, expiry and destruction.
6. Add focused tests for malformed requests, wrong-class requests, cooldowns, charge exhaustion, ownership and cleanup.
7. Keep offline execution on the same gameplay rules where feasible, with a local authority adapter rather than a second rule implementation.

**Exit gate:** a tool action can be requested and confirmed through a narrow, tested path; invalid or spoofed requests cannot produce gameplay effects. Do not build a speculative universal gadget framework.

### Stage 5.2A – Medic: downed state and revive

- Lethal player damage enters a distinct downed state rather than immediately counting a death.
- Downed players cannot move, fire, use class tools or manipulate physics objects. They remain present in the world and can be revived.
- Bleed-out lasts 15 seconds. After 3 seconds downed, the player may request an early respawn; normal respawn delay then applies.
- Revive takes 3 uninterrupted seconds within 2.5 metres. Damage to either participant, leaving range, either player becoming unavailable, or the target no longer being downed interrupts the attempt.
- Successful revive restores 80 HP and clears the downed timer. A final death is counted only when bleed-out expires or the downed player requests early respawn. The original downing attacker receives kill credit only when final death occurs.
- Until team identity exists, all players are treated as teammates for revive eligibility. Any active player may revive any downed player.
- The server owns downed state, bleed-out, revive progress, range checks, interruptions, final death and health. Clients send intent only.
- Current implementation scope: online server lifecycle, replicated downed fields/events, held-F revive interaction and an accessible downed screen. The screen keeps the 15-second bleed-out countdown visible and presents a Respawn button disabled for the first 3 seconds, then enabled for mouse click or keyboard focus/Enter/Space; T remains an optional shortcut. Pointer lock is released while downed so mouse interaction works. The server validates early-respawn eligibility and owns the final death/respawn transition. The server sends authoritative progress and interruption reasons to the reviver; the client shows a proximity prompt, progress bar, completion and interruption feedback. Offline downed/revive parity and downed remote-player animation/presentation remain outstanding.

**Exit gate:** automated tests cover lethal damage, bleed-out, early respawn and successful revive; two-client browser verification confirms range and interruption behaviour. Offline play uses the same lifecycle rules before this stage is considered complete.

### Stage 5.2B – Medic: Medical Kit

- Medical Kit is a passive area-healing deployable. It can be thrown or placed and uses the shared portable-object pickup/reposition lifecycle.
- Healing radius: 2 metres. Players within range recover 10 HP per second, capped at 100 HP.
- Standard kit has one player-heal charge; upgraded kit has three. A charge is consumed the first time a unique player actually receives health from that kit, not for each health point. A player already served by that kit cannot consume another charge by leaving and re-entering.
- Select the standard or upgraded variant in the Medic loadout and press Q to throw it. Any player may pick up and reposition a kit while it has unused charges; its original owner ID remains unchanged. One kit per Medic can be active at a time.
- The server owns position/placement, radius checks, healing, per-player charge accounting and removal. Clients send interaction intent only.
- When the last charge is assigned, the kit remains until all served players reach full health; players who leave may return without consuming another charge. A served player may be healed again while the kit remains. A depleted kit is removed after at most 60 seconds; any kit expires after 120 seconds. Owner disconnect or respawn also removes it. A kit does not consume a charge when a full-health player enters its radius.
- Unused player charges are shown by lights on the kit. Its inner body fades from white to dark gray as each reserved player's initial healing supply is delivered; the thin steel frame does not change color. The tint is a visual supply cue, not another health/charge limit. Previously served players can still receive repeat healing while the kit remains.
- Compact, non-interactive feedback below Vitals explains healing rate, unused player charges, full health, out-of-range distance, reserved charges, expiry and deployment rejection. It leaves the crosshair unobstructed. Online feedback comes from the authoritative simulation; it is not inferred from local proximity alone. Health is rounded down for display so incomplete healing does not appear as 100 HP.
- Every newly deployed kit has independent recipient history. Healing from a previous kit never makes a player ineligible for a fresh kit. One-active-kit limits still apply and must report a specific rejection.
- Depletion emits a small cosmetic-only burst, with no damage or physics impulse.
- Reuse the portable deployable foundation and existing player health rules; do not create a second generic object framework. The Medical Kit's passive healing does not require an active/deactivation interaction.
- Medical Kit and Ammo Supply Kit deployment, pickup queries and carried-object anchors use the player eye in both camera modes. The optional third-person shoulder camera does not extend reach or supply an authoritative gameplay position; online healing, resupply and portable handling remain server-owned.
- Both supply packs give immediate pending feedback below Vitals when Q requests deployment or E requests pickup online. Rejected requests explain why; an unconfirmed request times out without claiming success. Pickup controls become available only when the authoritative holder update arrives. Clients smooth carried-pack motion between server snapshots; offline handling is unchanged.

**Exit gate:** standard and upgraded kits heal the expected number of unique players, never exceed 100 HP or double-charge repeat exposure, can be repositioned by another player, and disappear consistently when depleted.

### Stage 5.3 – Support: ammunition crate and compact artillery

**Ammo Supply Kit**

- Support selects a standard (one player refill) or upgraded (three different player refills) Ammo Supply Kit. Q throws a physical crate using the same portable handling as Medical Kits; E picks up/drops it and left-click throws a held crate. Ownership never transfers.
- Press F while looking at a placed, unheld crate within 2 metres to resupply. A nearby downed player takes priority for held-F revive. There are no passive or frame-based grants.
- A successful interaction restores both firearms' reserve ammunition to their configured capacities and replenishes finite explosive ammunition (currently sticky bombs). Firearm magazines are unchanged, including during reload. Existing launcher rounds and hand grenades remain unlimited; explosive cooldowns and deployed bombs are unchanged.
- Each player can receive one refill from each crate. Full ammunition spends no charge. Fresh crates have independent player histories. The prototype permits every active, non-downed player to resupply until team identity exists; future team filtering must be server-owned.
- One crate per Support may be active; lifetime is 120 seconds. Remove empty crates immediately with a small cosmetic-only burst, and clean up on owner disconnect/respawn. Release held crates when the carrier is downed. Packs currently have no damageable health/destruction interaction; that remains separate design work.
- The server owns firearm reserve accounting through the existing WeaponSystem firing/reload rules, existing sticky stock, crate position, range/visibility/eligibility, atomic stock consumption and removal. Clients send intent only; malformed, full, blocked, held, expired and repeat requests cannot grant extra stock. Crate transforms, holder, original owner and supply fraction are replicated, including for late joiners.
- Ammunition crates have an olive-drab body, dark gunmetal frame/lid rim/reinforcing ribs, brass cartridge markings and latch, and amber supply lights. The body fades to dark olive as refills are spent; the hardware stays unchanged. Medical Kits retain their white-to-gray body, silver steel frame, red cross and green lights. Lights and tint represent unused player refills. Compact feedback below Vitals explains success, full ammunition, repeat use, reach/visibility, expiry and unavailable crates without covering the crosshair.

**Compact Artillery**

- Provide Support as a second selectable class-tool option: a compact, deployable indirect-fire weapon.
- Define its placement, aiming, firing input, projectile/explosion behaviour, ammunition, reload/cooldown, deployment limit and lifecycle before implementation.
- Reuse existing authoritative projectile, explosion and structural-damage paths wherever applicable; clients must not determine impact or damage outcomes.
- Keep its footprint, range, rate of fire and ammunition bounded for the compact prototype; validate performance with concurrent deployments.

**Exit gate:** the ammo crate cannot duplicate or overfill ammunition; compact artillery fires and applies damage through authoritative gameplay rules, with bounded ammunition and lifecycle.

### Stage 5.4 – Engineer: sentry gun or repair tool

The Engineer has two class-specific options: **Sentry Gun Kit** and **Repair Tool**. The active loadout may equip one or both, subject to the Engineer configuration's `maxEquippedToolOptions` value.

**Sentry Gun Kit**

Stage 5.4A is implemented and verified by automated, offline native-input and scoped two-client browser checks; see [the implementation ledger](../../IMPLEMENTATION.md#latest-verification). Repair Tool remains planned, so the broader Stage 5.4 exit gate is not complete.

- Stage 5.4A provides Light, Standard (default) and Heavy variants, still one equipped Engineer option. Light fires **10-damage bullets at 8/s, 160 rounds, 12 m**; Standard fires **15-damage bullets at 4/s, 80 rounds, 12 m**. Heavy fires **explosive impact shells at 1/s, 30 rounds, 16 m**. Sentry tuning lives in [shared/sentry.ts](../../shared/sentry.ts); Heavy reuses shared launcher blast and shell tuning.
- One sentry per original owner across variants and states; 100 HP, 120-second simulation lifetime from first placement and 1-second activation delay on placement/reactivation. Acquisition runs at 10 Hz; firing cannot accumulate stalled-frame bursts.
- Q toggles preview, left-click confirms, Q/right-click cancel, and Escape cancels before opening the existing menu. Validate finite input, arena bounds, 3 m reach, visibility, level static support under the whole footprint and clearance from world objects/characters/devices. Moving props cannot support a sentry; preview validity never authorizes online placement.
- Successful placement activates automatically. Original-owner F toggles activation. Any active player may E-pick up an inactive/empty sentry and re-place it with the ground preview, including a non-Engineer. Never transfer ownership or reset variant, health, ammunition or age. Canceling a carried preview retains the held device; no sentry throw action.
- **Prototype hostility is training-target-only.** Select nearest living visible training targets with deterministic ties, revalidate visibility/range before firing, and never acquire players, hidden targets or other sentries. Teams/player hostility remain a future explicit decision.
- Placement sets the center of a 180-degree forward firing arc (90 degrees left/right), with 90 degrees total elevation travel (45 degrees up/down). A direction marker shows the front during placement. The shared simulation turns and lifts the head at bounded speeds and holds alignment briefly before firing. Targets outside either arc are ignored; the head returns toward center when it loses its target.
- Online bullets travel as bounded server-owned swept rays; offline bullets use the existing physical projectile path. Both use the same sentry speed/range/resources and first-impact rules. Players block direct shots without taking bullet damage. Existing brick damage, box impulses and barrel ignition/destruction apply; ordinary barrel blasts retain player/owner collateral and chain reactions.
- Heavy shells follow the barrel aim in a straight line at launcher speed. The shell detonates on the first impact, using the standard cover-aware launcher blast and no separate direct-hit damage. The blast can damage nearby players (including the owner), sentries, targets, and structures, and can launch or ignite barrels. Players can intercept a flying shell but are never deliberately targeted. A shell that reaches maximum range without hitting anything expires without a blast.
- The server owns placement, targeting, scheduling, health/ammunition, carry permissions and destruction. Replicate original owner/holder, variant, transform/aim, state, health, rounds and age; late joiners reconstruct without replaying old shots. Reject malformed, wrong-class/variant, duplicate, occupied-hand, unsupported and wrong-owner requests explicitly.
- Support loss immediately disables firing and releases a physical body, requiring valid repositioning before activation. Empty devices deactivate but remain movable/destroyable until expiry. Player firearms/explosions, including the owner's, can destroy sentries. No sentry resupply, repair or AI retaliation in this slice.
- Clean up bodies/state/visuals on destruction, expiry, owner disconnect/respawn and room disposal; release a carrier's device on downing/disconnect. Original ownership controls cleanup even after someone else moves it.
- Light uses a slim tripod and compact blue feed pod; Standard has twin skids, an olive receiver and an amber-sided feed canister; Heavy uses a broad armored pedestal and a large single cannon with stronger recoil. The chassis stays fixed as the head traverses and the receiver elevates; firing flashes at the bore. Keep placement reasons and HP/ammo/ownership/action feedback in the Vitals corner; do not emit a central toast for each automatic hit. Revive remains the first F priority, ammunition-crate resupply remains object-context F, and R remains reload.
- Placement and interaction LOS ignore only the interacting player's identified collider, not other players or footprint occupancy. Action confirmations/rejections remain readable instead of being immediately overwritten by live preview/state prompts.

**Repair Tool**

- The Engineer targets eligible friendly structures, equipment or deployables and repairs them at a server-limited rate without exceeding their original integrity/health.
- Validate target type, ownership/friendly eligibility, range, line of sight where relevant, repair rate and resource limits.
- Reuse existing structure integrity/health rules; do not introduce a parallel repair system. This option does not provide ammunition.

**Exit gate:** the two options can be selected independently; sentry damage and lifecycle are consistent across two clients, and repair is server-authoritative, bounded and cannot over-repair.

### Stage 5.5 – Recon: proximity mines and binoculars

**Proximity Mine Kit**

- Deploy a mine at a validated location with a bounded active count and lifetime.
- Server-side detection and trigger checks use authoritative positions and a defined radius.
- Define owner/friendly handling; mines must not trigger on their owner or friendly players.
- Add arming delay, damage, destruction/disarm behaviour and clear visual/audio warning.
- Replicate placement, arming, trigger and destruction so late joiners see the correct state.

**Binoculars**

- Provide Recon as a second selectable class-tool option for long-range observation.
- Define zoom levels, input, field-of-view behaviour and any target-marking/spotting effect before implementation.
- If spotting affects gameplay or is replicated to teammates, the server must validate target visibility/range and own the resulting marked state; purely visual magnification can remain client-side.
- Keep the visual tool and any spotting feedback readable without allowing observation through obstructing geometry.

**Exit gate:** mines trigger consistently only for valid hostile targets; binoculars provide bounded long-range observation, and any gameplay-relevant spotting is validated and replicated authoritatively.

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
- Design and implement a second selectable class-specific option for Assault and Medic; Support compact artillery and Recon binoculars are now named options, not completed implementations.
- Verify the loadout UI supports each class's configured number of equipped options, including one-option and multi-option loadouts, and lets players choose from at least two options per class.
- Record verified implementation status and unresolved balance values in the implementation ledger.

**Overall Stage 5 exit gate:** every class has at least two working, selectable class-specific tool options; each loadout equips up to the number configured for its class; offline and online behaviour is consistent; the server authoritatively validates all multiplayer effects; cleanup, limits, tests and presentation are complete enough for repeatable playtesting.

## Open Decisions

- [x] Every class receives a Sidekick sidearm by default.
- [x] Weapon access is shared; class preferences determine the default, not restrictions.
- [x] Class tools are class-specific loadout choices; each class configuration controls how many can be equipped simultaneously.
- [x] Engineer has two defined choices: deployable sentry gun or repair tool.
- [x] Support has two defined choices: ammunition supply crate or compact artillery.
- [x] Recon has two defined choices: proximity mines or binoculars.
- [ ] Design and implement a second selectable tool option for Assault and Medic.
- [ ] Ensure every class has at least two selectable options by the Stage 5 exit gate.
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
