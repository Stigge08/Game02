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
| --- | --- |
| Binoculars | Recon's built-in hold-E equipment for long-range observation, independent of Q proximity bombs. |
| Breach charge | Assault-only Breach Kit on Q, excluded from regular weapon cycling and number keys. Q toggles back to the previous weapon; right-click switches charge/detonator and left-click throws/detonates. Any player can physically pick up, move, drop (`E`) or rethrow a deployed charge without taking detonation ownership. Five per Assault kit; reload refills, respawn clears that player's deployed charges. |

## Default loadout and class-specific tool choices

Every class receives the Sidekick sidearm. Each class has a default primary selected from the available weapons that best matches its preferred categories. Weapon access remains shared: class preferences guide the default loadout but do not lock weapons to a class.

Each class has a recognizable role and a class-specific pool of special-tool options. The player equips the number of options allowed by that class's loadout configuration. The initial default can be one option, but the data model must also support classes that equip multiple options simultaneously. Options cannot be borrowed by another class.

| Class | Built-in equipment | Current deployable option | Intended capabilities |
| --- | --- | --- | --- |
| Assault | None in this slice | Breach Kit | Q equips/toggles breach charges; only Assault with an equipped Breach Kit can deploy, reload or remotely detonate them. |
| Medic | Standard/upgraded Medical Kit | To be designed | Revive nearby downed teammates and throw healing packs with E + left-click. |
| Support | Standard/upgraded Ammo Supply Kit | Compact Artillery or Heavy Sentry Gun Kit | Throw ammunition packs with E + left-click while keeping the selected deployable on Q. |
| Engineer | Repair Tool | Light or Standard Sentry Gun Kit | Hold E to repair eligible structures/friendly sentries; Q previews sentry placement. |
| Recon | Binoculars | Proximity Bomb Kit | Hold E for observation and spotting; Q equips adhesive proximity bombs. |

Built-in equipment does not consume a deployable slot and cannot be traded for a deployable. Standard and upgraded packs are mutually exclusive variants selected independently of the Q tool. Missing variant selections resolve to the standard pack; Recon always has binoculars. Additional deployable choices remain deliberate design work, not implied by built-in equipment. The end-state requirement remains **at least two implemented, selectable deployable options for every class**. Implementation and verification status is maintained in the implementation ledger.

## Shared rules for class-tool options

- Online selections apply immediately before the first deployment. Once deployed, the server queues validated class/tool changes until the next respawn; selecting the current loadout cancels a queued change. The Deploy menu identifies the next-respawn selection and active class. Current-life weapons, Q deployables and built-in equipment always use the accepted active loadout, not the menu preview.
- Respawn applies the queued loadout and returns directly to gameplay without opening the Deploy menu. Downing/death retains mouse capture unless the player explicitly releases it; an uncaptured mouse needs a canvas click to resume control. Respawn does not create an extra class-selection/deployment step.
- `shared/soldierLoadouts.ts` owns each class's option catalogue, availability and defaults. Sentry Q routing and server placement authorization follow the selected configured sentry option, not an Engineer-only class check. Moving a variant between classes requires moving its definition and available ID, and updating defaults if necessary. Engineer's built-in repair remains Engineer-only.
- Represent each class's tool choices as a data-driven array of option definitions. Each entry has a stable ID, display name and the data needed by loadout UI/gameplay; do not hard-code option lists separately in UI code.
- Keep the option catalogue separate from selection, default loadout and availability policy. A class definition has a `toolOptions` array, a `defaultToolOptionIds` array and a `maxEquippedToolOptions` limit. The player's loadout stores the selected option IDs as an array.
- `defaultToolOptionIds` is itself an array so a class can start with one or several equipped tools. `builtInToolOptionIds` identifies the mutually exclusive built-in variants, which are excluded from `maxEquippedToolOptions`; that limit applies to simultaneous deployable choices.
- For the initial prototype, make all listed options available by default. This is a configurable policy, not a permanent design commitment: a later change can add unlock requirements or mark options unavailable without changing the selection system.
- Validate on the server that every selected option ID exists in the player's class option array, is currently available, contains no duplicates, selects at most one built-in variant and does not exceed the deployable limit. Authorize the selected built-in variant (or its standard default) independently of equipped deployables. Never trust a client-supplied option definition or availability state.
- Options remain class-specific; players cannot equip another class's option.
- Each class must have at least two implemented, selectable options at the Stage 5 end gate.
- Tools have explicit charges, cooldowns, interaction rules and/or active-deployment limits. Values are tuning decisions, not assumed final balance.
- The server must validate the player's class, tool ownership, action, range, cooldown, charges, deployment cap, target eligibility and relevant world state.
- Clients send intent/request data only. They never supply trusted damage, healing, repair, ammunition, target selection or final outcomes.
- The server owns online effects and replicated state. Clients present confirmed state and cosmetic feedback.
- Deployables have stable IDs, an original owner, a current holder and a lifecycle, bounded lifetime/active count and cleanup on destruction, expiry, disconnect and applicable respawn transitions. Any player may pick up and reposition a placed portable deployable; this never transfers its original owner/credit. Active devices must be deactivated before pickup; picking up a proximity bomb automatically disarms it. Consumed or destroyed objects cannot be picked up again.
- Reuse the sticky-bomb implementation as the first physics reference for portable objects, but separate portable handling (pickup, carry, drop/throw, placement and cleanup) from sticky-specific surface attachment and explosion behavior. Medical packs and ammunition crates use physical placement; breach and proximity bombs use surface attachment; sentries and compact artillery use anchored placement. Binoculars and the Repair Tool are handheld and do not use the portable-deployable lifecycle.
- The engine-neutral transition contract is in `shared/portableDeployables.ts`. It describes lifecycle state only; Rapier bodies, placement checks, collision handling, effects and server replication remain simulation responsibilities.
- Reuse existing combat, explosion, structural damage, health, ammunition and physics systems rather than creating parallel versions.
- Keep shared rules engine-neutral. Do not put Three.js, DOM, Rapier handles or Colyseus schema objects in shared domain definitions.
- Nearby E interactions take priority over built-in equipment. Otherwise holding E equips a first-person pack/binocular model and a control prompt without deploying anything. Left-click throws the selected class pack or requests binocular spotting; right-button hold zooms binoculars. Release E, lose focus/mouse capture, become downed/dead or change class to put the equipment away and restore the selected weapon. Q and grenade/weapon-switch actions cannot interrupt the temporary held equipment. Engineer hold-E repair is unchanged.
- A pack already deployed by the player makes its inventory pack unavailable, including while another player carries it or a depleted Medical Kit finishes healing. Holding E must not equip or show a second pack; keep the previous item visible and explain the active-pack limit. Successful local deployment or online confirmation puts the inventory pack away. Removal of the existing pack makes a fresh pack available on the next E hold. Physical pickup/repositioning of the deployed pack remains unchanged. Otherwise holding E equips a first-person pack/binocular model and a control prompt without deploying anything. Left-click throws the selected class pack or requests binocular spotting; right-button hold zooms binoculars. Release E, lose focus/mouse capture, become downed/dead or change class to put the equipment away and restore the selected weapon. Q and grenade/weapon-switch actions cannot interrupt the temporary held equipment. Engineer hold-E repair is unchanged.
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
- Revive starts automatically and takes 3 uninterrupted seconds within 2.5 metres. Damage to either participant, leaving range, either player becoming unavailable, or the target no longer being downed interrupts the attempt. Staying nearby after damage can start a fresh attempt.
- Successful revive restores 80 HP and clears the downed timer. A final death is counted only when bleed-out expires or the downed player requests early respawn. The original downing attacker receives kill credit only when final death occurs.
- In team modes, only allies are eligible; the unteamed range retains open revive eligibility. Each downed player can have only one reviver at a time.
- The server owns downed state, bleed-out, revive assignment and progress, range checks, interruptions, final death and health.
- Current implementation scope: online server lifecycle, replicated downed fields/events, proximity revive and an accessible downed screen. The screen keeps the 15-second bleed-out countdown visible and presents a Respawn button disabled for the first 3 seconds, then enabled for mouse click or keyboard focus/Enter/Space; T remains an optional shortcut. Pointer lock is released while downed so mouse interaction works. The server validates early-respawn eligibility and owns the final death/respawn transition. The server sends authoritative progress and interruption reasons to the reviver; the client shows a proximity prompt, progress bar, completion and interruption feedback. Offline downed/revive parity and downed remote-player animation/presentation remain outstanding.

**Exit gate:** automated tests cover lethal damage, bleed-out, early respawn and successful revive; two-client browser verification confirms range and interruption behaviour. Offline play uses the same lifecycle rules before this stage is considered complete.

### Stage 5.2B – Medic: Medical Kit

- Medical Kit is a passive area-healing deployable. It can be thrown or placed and uses the shared portable-object pickup/reposition lifecycle.
- Healing radius: 2 metres. Players within range recover 10 HP per second, capped at 100 HP.
- Standard kit has a shared 100 HP healing pool; upgraded kit has 300 HP. Spend only HP actually restored, bounded by the player's missing health, healing rate and remaining stock. A 95-to-100 HP top-up spends 5 HP, not the whole pack. Repeat healing and multiple recipients are allowed.
- Medical supply is always available to Medics. Select the variant independently of deployable slots, hold E to equip and left-click to throw. Any player may move a stocked kit without changing ownership. One kit per Medic can be active.
- The server owns placement, radius checks, actual HP consumption and removal. Clients send intent only. Empty kits are removed; stocked kits expire after 120 seconds, owner disconnect or respawn. Full-health, dead/downed and out-of-range players consume nothing.
- Lights and the white-to-gray inner body indicate actual remaining supply; the steel frame stays unchanged. Compact feedback below Vitals reports remaining HP, healing rate, full health, range, expiry and rejections. Online feedback is authoritative, and displayed player health is rounded down until healing completes.
- Fresh packs have independent resource pools; no recipient reservation or one-use-per-player restriction remains. One-active-kit limits still report specific rejections.
- Depletion emits a small cosmetic-only burst, with no damage or physics impulse.
- Reuse the portable deployable foundation and existing player health rules; do not create a second generic object framework. The Medical Kit's passive healing does not require an active/deactivation interaction.
- Medical Kit and Ammo Supply Kit deployment, pickup queries and carried-object anchors use the player eye in both camera modes. The optional third-person shoulder camera does not extend reach or supply an authoritative gameplay position; online healing, resupply and portable handling remain server-owned.
- Both supply packs give immediate pending feedback below Vitals when E + left-click requests deployment or E requests pickup online. Rejected requests explain why; an unconfirmed request times out without claiming success. Pickup controls become available only when the authoritative holder update arrives. Clients smooth carried and airborne motion between server snapshots without delaying holder state; offline handling is unchanged.

**Exit gate:** both variants spend only actual restored HP, bound healing by remaining stock and maximum health, support repeat healing and repositioning, and disappear consistently when depleted.

### Stage 5.3 – Support: ammunition crate and compact artillery

**Ammo Supply Kit**

- Support always has an Ammo Supply Kit, with standard (one full-loadout equivalent) or upgraded (three equivalents) variants selected independently of its Q deployable. Hold E to equip and left-click to throw; release E to restore the previous item. Nearby E pickup/drop takes priority; moving never transfers ownership.
- Stay within 2 metres of an unheld, stocked crate with clear line of sight for 2 uninterrupted seconds to resupply. Charging starts automatically if ammunition is needed. Losing eligibility resets the charge; reserves refill once at completion, not incrementally.
- Each refill spends the fraction of total refillable rounds actually restored: finite firearm reserves plus finite bomb capacity define one full-loadout equivalent. The last refill grants only affordable whole rounds, in inventory order. Firearm magazines, unlimited launcher/grenades, cooldowns and deployed bombs remain unchanged.
- Repeated refills by the same player are allowed while stock remains. Full ammunition consumes nothing. Existing living/non-downed eligibility remains server-owned.
- One crate per Support may be active; lifetime is 120 seconds. Remove empty crates immediately with a small cosmetic-only burst, and clean up on owner disconnect/respawn. Release held crates when the carrier is downed. Packs currently have no damageable health/destruction interaction; that remains separate design work.
- The server owns firearm reserves through existing WeaponSystem rules, bomb stock, range/visibility, proportional atomic consumption and removal. Clients send intent only; repeated requests cannot duplicate ammunition. Transforms, holder, owner and fractional stock replicate to late joiners.
- Olive-drab ammunition crates retain dark hardware, brass markings and amber lights; medical packs retain their white body, steel frame, red cross and green lights. Tint and lights track actual stock. Compact feedback reports remaining ammo-supply percentage, success, full ammunition, reach/visibility and expiry.

**Compact Artillery**

- Compact Artillery is a Support Q deployable alternative to Heavy Sentry, independent of the built-in ammunition pack. Q previews supported ground using sentry placement validation; left-click places a forward-facing armored launcher and automatically enters a fixed third-person view centered on the gun, with the player crouched behind it. The camera uses the chassis heading and gun pivot, independent of mouse aim and periodically refreshed impact prediction; only the upper mount/barrel turn and elevate.
- The ring predicts the first swept ballistic collision. Left-click locks that player-selected target and immediately restores the previous camera/weapon and normal controls. After a 1.25-second warning, automatically launch three rounds at four-second intervals, including while unoccupied. Mouse movement never redirects a confirmed salvo.
- E on a deployed gun directly deactivates it, clears its target/pending salvo and picks it up for relocation; it does not reopen aiming in place. Only its original owner or a living, non-downed teammate can control it, one at a time; unassigned teams permit only the owner. Remain vulnerable with movement disabled and crouching enforced during aiming; carrying allows ordinary movement. Personal weapons/explosives are disabled in both modes. E exits aiming without confirming; Q while aiming picks it up.
- Carry the gun with its placement preview; left-click confirms supported placement and returns to aiming. E/Q toggles the preview and right-click hides it without dropping the gun. Menu/focus changes retain carrying but exit aiming. The carried collider is disabled to avoid blocking movement or its own placement; carried snapshots interpolate and the local carried model is hidden only while showing its placement ghost. Repositioning retains original owner, health, remaining ammunition and age and requires a fresh target confirmation.
- Death/downing, disconnect, lost reach and device removal release control. Interrupted carrying restores the last grounded anchor with its salvo canceled; support loss is checked only for grounded guns. Owner cleanup still removes the owner's device.
- Gravity-affected, grenade-style shells have no fuse: their first collision invokes the existing authoritative launcher explosion, cover-aware damage, structural damage and impulse paths. Safety expiry removes missed shells without a midair explosion. Prediction/live flight share fixed swept segments and shell radius; moving obstacles or latency may change the actual impact. Heavy Sentry's straight impact-shell flight remains unchanged.
- Initial artillery resources: 100 HP, three rounds, 90-second lifetime and one active artillery per owner. Firearms/blasts can destroy it; support loss removes it. Removal frees the active-device allowance for a fresh deployment. No artillery ammo resupply or throw action.
- After the last successful launch, artillery and all sentry variants emit a small cosmetic-only destruction effect and are removed without damage or impulse. Release any operator but preserve every already-launched shot, including the final shell.
- Canonical ballistics, camera and prediction tuning lives in [artillery.ts](../../shared/artillery.ts); rounds, warning/cadence and device lifecycle tuning remains in [fieldTools.ts](../../shared/fieldTools.ts). Bounded shell counts/flight, prediction refresh and sampling constrain work; no concurrent browser performance playtest is claimed.

**Exit gate:** the ammo crate cannot duplicate or overfill ammunition; compact artillery fires and applies damage through authoritative gameplay rules, with bounded ammunition and lifecycle.

### Stage 5.4 – Engineer: sentry gun and built-in repair

The Engineer selects one **Sentry Gun Kit** variant. **Repair Tool** is a built-in Engineer ability and does not consume an equipment slot.

**Sentry Gun Kit**

Stage 5.4A is implemented and verified by automated, offline native-input and scoped two-client browser checks; see [the implementation ledger](../../IMPLEMENTATION.md#latest-verification).

- Stage 5.4A provides Light, Standard (default) and Heavy variants, still one equipped Engineer option. Light fires **10-damage bullets at 8/s, 160 rounds, 12 m**; Standard fires **15-damage bullets at 4/s, 80 rounds, 12 m**. Heavy fires **explosive impact shells at 1/s, 30 rounds, 16 m**. Sentry tuning lives in [shared/sentry.ts](../../shared/sentry.ts); Heavy reuses shared launcher blast and shell tuning.
- One sentry per original owner across variants and states; 100 HP, 120-second simulation lifetime from first placement and 1-second activation delay on placement/reactivation. Acquisition runs at 10 Hz; firing cannot accumulate stalled-frame bursts.
- Q toggles preview, left-click confirms, Q/right-click cancel, and Escape cancels before opening the existing menu. Validate finite input, arena bounds, 3 m reach, visibility, level static support under the whole footprint and clearance from world objects/characters/devices. Moving props cannot support a sentry; preview validity never authorizes online placement.
- Placement activates automatically after the arming delay. Tap E to pick up and deactivate an owned sentry. Other active players can only E-pick up an inactive sentry. Use the placement preview to set it down again; carrying never transfers ownership or resets variant, health, ammunition or age. Canceling a carried preview retains the held device; no sentry throw action.
- **Prototype hostility is training-target-only.** Select nearest living visible training targets with deterministic ties, revalidate visibility/range before firing, and never acquire players, hidden targets or other sentries. Teams/player hostility remain a future explicit decision.
- Placement sets the center of a 180-degree forward firing arc (90 degrees left/right), with 90 degrees total elevation travel (45 degrees up/down). A direction marker shows the front during placement. The shared simulation turns and lifts the head at bounded speeds and holds alignment briefly before firing. Targets outside either arc are ignored; the head returns toward center when it loses its target.
- Online bullets travel as bounded server-owned swept rays; offline bullets use the existing physical projectile path. Both use the same sentry speed/range/resources and first-impact rules. Players block direct shots without taking bullet damage. Existing brick damage, box impulses and barrel ignition/destruction apply; ordinary barrel blasts retain player/owner collateral and chain reactions.
- Heavy shells follow the barrel aim in a straight line at launcher speed. The shell detonates on the first impact, using the standard cover-aware launcher blast and no separate direct-hit damage. The blast can damage nearby players (including the owner), sentries, targets, and structures, and can launch or ignite barrels. Players can intercept a flying shell but are never deliberately targeted. A shell that reaches maximum range without hitting anything expires without a blast.
- The server owns placement, targeting, scheduling, health/ammunition, carry permissions and destruction. Replicate original owner/holder, variant, transform/aim, state, health, rounds and age; late joiners reconstruct without replaying old shots. Reject malformed, wrong-class/variant, duplicate, occupied-hand, unsupported and wrong-owner requests explicitly.
- Support loss immediately disables firing and releases a physical body, requiring valid repositioning before activation. Empty devices self-destruct after the last accepted shot, without damage/impulse or deleting flying projectiles. Player firearms/explosions, including the owner's, can destroy sentries. Engineers hold E to repair damaged friendly sentries; tapping E still moves the sentry if pickup is allowed. No sentry ammo resupply or AI retaliation.
- Clean up bodies/state/visuals on destruction, expiry, owner disconnect/respawn and room disposal; release a carrier's device on downing/disconnect. Original ownership controls cleanup even after someone else moves it.
- Light uses a slim tripod and compact blue feed pod; Standard has twin skids, an olive receiver and an amber-sided feed canister; Heavy uses a broad armored pedestal and a large single cannon with stronger recoil. The chassis stays fixed as the head traverses and the receiver elevates; firing flashes at the bore. Keep placement reasons and HP/ammo/ownership/action feedback in the Vitals corner; do not emit a central toast for each automatic hit.
- Placement and interaction LOS ignore only the interacting player's identified collider, not other players or footprint occupancy. Action confirmations/rejections remain readable instead of being immediately overwritten by live preview/state prompts.

**Repair Tool**

- As Engineer, aim at intact cover with nearby damage, your own damaged sentry, or a teammate's damaged sentry within 3 m and hold E. Release E or look away to stop. Q still previews a sentry.
- Structural repair affects face-connected, intact bricks within 1 m of the aimed brick's center and within 3 m of the Engineer's eye. The aimed brick must have clear line of sight; adjacent bricks do not require individual aim rays. Each damaged brick in the area receives 20 integrity per 0.75-second pulse, capped at its original integrity. A pristine aimed brick can anchor repairs to damaged neighbors; destroyed/detached bricks do not connect repair areas and are never rebuilt. Both runtimes use [repairTool.ts](../../shared/repairTool.ts); the server independently derives the online area.
- The repair bar shows aggregate area integrity and the number of damaged bricks, or the selected sentry's HP. Damaged bricks actively being repaired have pulsing mint outlines and translucent fills; highlighting remains depth-tested against intervening geometry. Sentry damage severity stays color-coded.
- Holding E automatically replaces the first-person weapon with a simple powered repair tool and gloved hand. The tool has a reciprocating head, hand movement and a pulsing tip while work remains; it rests when repairs complete and the selected weapon returns on release. Firing, reloading, weapon switching, grenades and Q placement are unavailable while holding repair. This is local first-person presentation; third-person/remote tool models and audio remain future work.
- Repairs do not restore ammunition or rebuild destroyed or detached bricks. Arena bricks are neutral; there are no structure team assignments in the current maps.
- The Engineer targets eligible friendly structures, equipment or deployables and repairs them at a server-limited rate without exceeding their original integrity/health.
- Validate target type, ownership/friendly eligibility, range, line of sight where relevant, repair rate and resource limits.
- Reuse existing structure integrity/health rules; do not introduce a parallel repair system. This option does not provide ammunition.

**Exit gate:** the built-in repair works with a sentry kit equipped; sentry damage and lifecycle are consistent across two clients, and repair is server-authoritative, bounded and cannot over-repair.

### Stage 5.5 – Recon: proximity bombs and binoculars

**Proximity Bomb Kit**

- Recon selects `proximity-bomb-kit`. Q equips or returns from the existing adhesive-bomb slot; left-click throws and R refills five bombs without clearing deployed ones. There is no remote detonator or ground-placement preview. Assault retains exclusive remote breach-charge deployment/detonation.
- Share breach-charge physics, world pickup and blast resolution. Stick to ground, walls and props; bounce off character/ragdoll bodies under the existing offline/online collision rules. Any class can E-pick up/drop and left-click rethrow without changing original ownership.
- Both bomb variants attach backing-first and follow their supporting surface. Destroying/disabling that support makes breach charges fall while retaining remote detonation. An armed proximity bomb explodes immediately; an unarmed one falls and restarts arming on its next landing. Pickup clears the former support.
- Arm only after sticking, with a 1.5-second delay. A living, non-downed enemy within 1.5 m, measured to the character center, triggers the ordinary blast only with a clear cover ray. Owners and teammates never trigger it; unassigned teams retain the existing non-owner hostility rule. Normal blast collateral still applies after triggering. Training targets are hostile both offline and online; dead targets and targets behind solid cover never trigger the sensor.
- Pickup disarms a bomb and re-placement restarts arming. Original lifetime continues while carrying: expire harmlessly 60 seconds after launch. Existing projectile caps bound active bombs; respawn/disconnect cleanup follows original ownership. Remote detonation never consumes proximity bombs.
- Replicate kind, position/rotation, arming, original owner, current holder and portable lifecycle. Shared tuning/hostility lives in [explosives.ts](../../shared/explosives.ts). Matching armored breach/proximity assets are shared by held and world models; red wiring distinguishes breach charges, cyan optics distinguish proximity bombs, and armed proximity status flashes red. Audio remains future work.
- Ground mines are not a Recon feature. A separate Engineer mine option may be designed later; it is not implemented or equipped by this change.

**Binoculars**

- Binoculars are always available to Recon, independent of the Q proximity-bomb selection. Hold E to equip them, hold right-click for zoom, and release E to restore the previous item. Online, left-click sends the last confirmed position of the directly sighted opponent to your team; this is a short-lived world marker, not live tracking. Offline, zoom is presentation-only and the HUD explicitly reports that spotting requires online play.
- Keep binoculars separate from selectable deployable slots.
- Define zoom levels, input, field-of-view behaviour and any target-marking/spotting effect before implementation.
- If spotting affects gameplay or is replicated to teammates, the server must validate target visibility/range and own the resulting marked state; purely visual magnification can remain client-side.
- Keep the visual tool and any spotting feedback readable without allowing observation through obstructing geometry.

**Exit gate:** proximity bombs use the shared adhesive handling and trigger only for valid exposed hostile targets after arming; binoculars provide bounded long-range observation, and gameplay outcomes remain server-authoritative.

### Stage 5.6 – Assault: breaching charge

- Breach Charges are an Assault-only Q deployable, not a shared weapon-slot choice. Number key 4 is unbound for every class; weapon cycling includes only the two firearms and grenade launcher. Q equips the charge or returns to the previous weapon, right-click switches charge/detonator mode, and left-click throws or remotely detonates the original owner's charges. Existing attachment, damage, physical carrying, five-charge stock, reload and respawn cleanup remain unchanged; no new arming delay or surface restriction is added in this controls slice.
- Both offline controls and the server require an equipped Assault Breach Kit for new charge throws, reloads and remote detonation. Any class may still move/rethrow an already deployed world charge with E/left-click without gaining its detonation ownership.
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
- Design additional selectable deployables for each class; built-in packs, repair and binoculars do not count as alternative Q options.
- Verify the loadout UI supports each class's configured number of equipped options, including one-option and multi-option loadouts, and lets players choose from at least two options per class.
- Record verified implementation status and unresolved balance values in the implementation ledger.

**Overall Stage 5 exit gate:** every class has at least two working, selectable class-specific tool options; each loadout equips up to the number configured for its class; offline and online behaviour is consistent; the server authoritatively validates all multiplayer effects; cleanup, limits, tests and presentation are complete enough for repeatable playtesting.

## Open Decisions

- [x] Every class receives a Sidekick sidearm by default.
- [x] Weapon access is shared; class preferences determine the default, not restrictions.
- [x] Class tools are class-specific loadout choices; each class configuration controls how many can be equipped simultaneously.
- [ ] Define an additional selectable Engineer tool; repair is now built in.
- [x] Support has built-in ammunition supply alongside Compact Artillery.
- [x] Recon has built-in binoculars alongside adhesive Proximity Bombs.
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
