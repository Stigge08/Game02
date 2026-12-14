# Soldier Classes, Loadouts and Weapons

This page records the class/loadout model that exists in source and the current planned helmet/armor feature. Delivery and verification status is summarized in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).

## Class roles

Class roles and preferred weapon categories are defined in `shared/soldierClasses.ts`. Weapon preferences do not lock access to weapons.

| Class | Role | Preferred categories |
|---|---|---|
| Assault | Frontline/general-purpose combat | Assault rifle, carbine |
| Medic | Squad sustain and recovery | SMG, carbine |
| Support | Suppression and sustained fire | LMG |
| Engineer | Vehicle interaction, repairs and anti-vehicle duties | SMG, carbine |
| Recon | Observation and precision engagement | Bolt-action, DMR |

The current weapon catalogue is still a prototype catalogue. The Arc Carbine is the fallback primary where no preferred category is available, and every class receives the Sidekick sidearm. Do not treat the role table as proof that the full weapon categories already exist.

## Current loadout configuration

`shared/soldierLoadouts.ts` is the canonical source for tool options, defaults, built-in equipment and per-class selection limits. The server validates selected options.

| Class | Built-in equipment | Current deployable / Q option |
|---|---|---|
| Assault | — | Breach Kit |
| Medic | Standard or upgraded Medical Kit | No separate Q deployable is currently defined |
| Support | Standard or upgraded Ammo Supply Kit | Compact Artillery by default; Heavy Sentry is an alternative |
| Engineer | Repair interaction while holding E | Standard or Light Sentry Gun Kit |
| Recon | Binoculars | Proximity Bomb Kit |

Built-in equipment is separate from the Q deployable selection. Standard/upgraded medical and ammo packs are variants, not separate deployables. Repair is an Engineer interaction, not a selectable Q option. Recon binoculars are built in; they are not a Q deployable.

Current class behavior includes:
- **Assault:** three carried adhesive breach charges, charge/detonator mode and owner-only remote detonation.
- **Medic:** throwable shared-stock healing pack; hold E within 2.5 m of a downed teammate for three uninterrupted seconds to revive them with 80 HP. Revive is Medic-only, server-validated, and works for human and bot teammates in every mode. Releasing E, taking damage or leaving range interrupts progress; standing nearby alone does not revive.
- **Support:** throwable shared-stock ammunition crate and deployable Compact Artillery; Heavy Sentry is selectable instead of artillery.
- **Engineer:** Standard/Light sentry placement and repair of eligible damaged cover/friendly sentries.
- **Recon:** three carried adhesive proximity bombs and binocular spotting. Each successful spot marks the enemy's last-known location for 30 seconds; several targets can be marked at once, visible only to the spotter and their team.

### Personal ammunition and melee

Firearms and launchers spend rounds. The launcher holds one loaded plus one reserve; reload transfers the reserve. Players also carry two hand grenades. The selected adhesive kit shares the three-charge cap.

Visible nearby Support crates or static stations replenish reserves and eligible carried explosives after two seconds; they do not fill magazines or remove deployed bombs. Crates spend finite stock; stations can be used repeatedly. Respawn resets personal stock through the existing loadout lifecycle.

Static stations are solid olive supply lockers with amber ammo symbols, a pack on the lid, and a floor ring. The cabinet blocks movement, shots and line of sight; resupply checks visibility just above the lid so the cabinet cannot block its own interaction. On a confirmed refill or Medical Kit heal, small translucent copies of the corresponding pack spin and float from the source toward the recipient. Only the recipient sees the effect.

**V** requests a quick unarmed punch. The server uses the actor's current accepted facing at impact, with a 1.75 m reach, 0.15-second wind-up, and 0.65-second attack interval. It applies 45 damage on an unblocked eligible hit. Teammates visibly react, but take no damage. A punch can nudge a movable world prop, but does not damage barrels, cover or devices. Strike timing and impulse strengths are in [melee.ts](../../shared/melee.ts). The weapon is temporarily hidden during the wind-up, strike and recovery; it is not unequipped in the authoritative inventory.

Loadout changes after the first online deployment are queued for the next respawn. The current life keeps its accepted equipment. Respawn applies the queued loadout and returns directly to gameplay.

The respawn event includes its accepted class/tools so presentation applies the correct equipment with the spawn, rather than waiting for a later state patch. Active local equipment follows applied confirmations and session/spawn snapshots; ordinary pose patches cannot temporarily roll it back.

## Planned feature: class-assigned helmets and armor

**Status: planned; not implemented.** This section records the requested next feature, not current gameplay.

- An unhelmeted headshot is an instant kill.
- Each class has its own fixed helmet identity and visual silhouette. Players cannot change class-assigned helmets or protection profiles through the loadout menu.
- A helmet hit removes the helmet and sends it flying as a physical, non-pickupable debris object. It cannot be equipped, moved through player interaction or resupplied.
- Helmet protection should include a bounded randomized hit/protection factor so the outcome is not identical for every helmet. The exact range and whether the factor is sampled per helmet or per impact must be settled in tuning before implementation. The server owns the online result; clients only present it.
- Add three fixed armor profiles, assigned by class. Players cannot swap armor types:
  - **Light:** Medic and Recon.
  - **Medium:** Assault and Engineer.
  - **Heavy:** Support.
- Armor protects configured body zones; helmet protection is separate. Do not let armor silently cancel an unhelmeted headshot.
- Keep hit-zone, protection and mobility rules in one canonical shared configuration. Reuse bounded physics/debris lifecycle and cleanup; do not create a separate simulation loop.
- Tests must cover helmeted/unhelmeted headshots, helmet removal, randomized-factor bounds, body-zone armor behavior, server authority, replication and cleanup.

Exact protection values, mobility penalties, random-factor distribution and debris lifetime remain to be designed and playtested.

## Source ownership

- Class roles: `shared/soldierClasses.ts`.
- Tool options/defaults/validation: `shared/soldierLoadouts.ts`.
- Weapon definitions: `shared/weapons.ts`.
- Server authorization and active/queued loadouts: `server/rooms/GameRoom.ts`.
- Client Deploy presentation: `src/presentation/classSelection.ts` and `src/presentation/classEquipmentView.ts`.

Do not duplicate these catalogues in UI, server or documentation. Update this page when the model changes; update [IMPLEMENTATION.md](../../IMPLEMENTATION.md) only when source behavior or verification evidence changes.
