# Soldier Classes, Loadouts and Weapons

This page records the class loadouts, weapons and protection rules. Delivery and verification status is summarized in [IMPLEMENTATION.md](../../IMPLEMENTATION.md).

## Class roles

Class roles and preferred weapon categories are defined in `shared/soldierClasses.ts`. Weapon preferences do not lock access to weapons.

| Class    | Role                                                 | Preferred categories   |
| -------- | ---------------------------------------------------- | ---------------------- |
| Assault  | Frontline/general-purpose combat                     | Assault rifle, carbine |
| Medic    | Squad sustain and recovery                           | SMG, carbine           |
| Support  | Suppression and sustained fire                       | LMG                    |
| Engineer | Vehicle interaction, repairs and anti-vehicle duties | SMG, carbine           |
| Recon    | Observation and precision engagement                 | Bolt-action, DMR       |

Deploy recommends the Assault Rifle for Assault, SMG for Medic, LMG for Support, Short-Barrel Rifle for Engineer, and Bolt-Action Rifle for Recon. Every class can select any primary, including the Arc Carbine and DMR. The Sidekick remains the fixed sidearm. The first three slots are always primary, Sidekick and launcher; changing a weapon does not change its slot or the class's tool controls.

These are starting values, not balance targets. Deploy displays the selected weapon's stats from [weapons.ts](../../shared/weapons.ts).

| Primary | Damage | Rounds/s | Magazine + reserve | Reload (s) | Range (m) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Assault Rifle | 55 | 7.5 | 30 + 90 | 1.65 | 85 |
| Short-Barrel Rifle | 48 | 9 | 28 + 84 | 1.50 | 60 |
| SMG | 34 | 12 | 32 + 96 | 1.35 | 45 |
| LMG | 46 | 10 | 60 + 120 | 2.80 | 80 |
| DMR | 80 | 3.5 | 12 + 48 | 1.75 | 105 |
| Bolt-Action Rifle | 95 | 1.1 | 5 + 25 | 2.15 | 130 |

Rifles and sidearms fire server-simulated bullets with travel time and drop. The visible round starts at the equipped weapon's muzzle in first and third person; collision follows the server-validated aim origin rather than the animated model. The DMR and Bolt-Action Rifle fire once per trigger press; bolt cycling is visual. The rocket launches at 38 m/s with 30% of normal projectile gravity. The grenade launcher launches at 25 m/s with 80% of normal projectile gravity. Ammunition, damage and explosive blast rules are unchanged.

Player weapons share a bounded cosmetic muzzle effect with layered fire and smoke using the explosion effect's soft textures, with small, rifle, energy and launcher presets. A short cone of fire opens forward from the held weapon's muzzle in first and third person, leaving a fading smoke trail; remote shots use existing server firing events. Local effects remain responsive to the firing input and do not determine whether the server accepts the shot.

## Current loadout configuration

`shared/soldierLoadouts.ts` is the canonical source for tool options, defaults, built-in equipment and per-class selection limits. The server validates selected options.

| Class    | Built-in equipment                   | Current deployable / Q option                                |
| -------- | ------------------------------------ | ------------------------------------------------------------ |
| Assault  | —                                    | Breach Kit                                                   |
| Medic    | Standard or upgraded Medical Kit     | No separate Q deployable is currently defined                |
| Support  | Standard or upgraded Ammo Supply Kit | Compact Artillery by default; Heavy Sentry is an alternative |
| Engineer | Repair interaction while holding E   | Standard or Light Sentry Gun Kit                             |
| Recon    | Binoculars                           | Proximity Bomb Kit                                           |

Built-in equipment is separate from the Q deployable selection. Standard/upgraded medical and ammo packs are variants, not separate deployables. Repair is an Engineer interaction, not a selectable Q option. Recon binoculars are built in; they are not a Q deployable.

Current class behavior includes:

- **Assault:** three carried adhesive breach charges, charge/detonator mode and owner-only remote detonation.
- **Medic:** throwable shared-stock healing pack; hold E within 2.5 m of a downed teammate for three uninterrupted seconds to revive them with 80 HP. Revive is Medic-only, server-validated, and works for human and bot teammates in every mode. Releasing E, taking damage or leaving range interrupts progress; standing nearby alone does not revive.
- **Support:** throwable shared-stock ammunition crate and deployable Compact Artillery; Heavy Sentry is selectable instead of artillery.
- **Engineer:** Standard/Light sentry placement and repair of eligible damaged cover/friendly sentries.
- **Recon:** three carried adhesive proximity bombs and binocular spotting. Each successful spot marks the enemy's last-known location for 30 seconds; several targets can be marked at once, visible only to the spotter and their team.

### Personal ammunition and melee

A grenade launcher or rocket launcher and grenades are shared by all classes.

Firearms and launchers spend rounds. The launcher holds one loaded plus one reserve; reload transfers the reserve. Players also carry two hand grenades, thrown immediately on `G` without a first-person throw animation. The selected adhesive kit shares the three-charge cap.

Visible nearby Support crates or static stations replenish reserves and eligible carried explosives after 0.5 seconds; they do not fill magazines or remove deployed bombs. Crates spend finite stock; stations can be used repeatedly. Medical packs and stations wait 0.5 seconds before healing at the normal rate. Respawn resets personal stock through the existing loadout lifecycle.

Static stations are solid olive supply lockers with ammo markings and a floor ring. The cabinet blocks movement, shots and line of sight; resupply checks visibility just above the lid so the cabinet cannot block its own interaction. On a confirmed refill or Medical Kit heal, small translucent copies of the corresponding pack spin and float from the source toward the recipient. Only the recipient sees the effect.

**V** requests a quick unarmed punch. The server uses the actor's current accepted facing at impact, with a 1.75 m reach, 0.15-second wind-up, and 0.65-second attack interval. It applies 45 damage on an unblocked eligible hit. Teammates visibly react, but take no damage. A punch can nudge a movable world prop, but does not damage barrels, cover or devices. Strike timing and impulse strengths are in [melee.ts](../../shared/melee.ts). The weapon is temporarily hidden during the wind-up, strike and recovery; it is not unequipped in the authoritative inventory.

Loadout changes after the first online deployment are queued for the next respawn. The current life keeps its accepted equipment. Respawn applies the queued loadout and returns directly to gameplay.

Deploy remembers the last selected class and each class's primary, launcher, built-in kit and Q deployable in this browser on the same game URL origin. New sessions start with those preferences, subject to server validation. This does not save ammunition, health or deployed equipment.

The Assault Rifle, Short-Barrel Rifle and DMR default to the Arc Carbine's optic. The Bolt-Action Rifle defaults to its own factory scope. In Deploy, use **Scope** to switch between the **Arc Optic** and the rifle's factory sight or scope. The browser remembers the choice per rifle; other players see the default optic. The Arc Carbine retains its original optic; the Sidekick, SMG, LMG and Grenade Launcher keep their existing sights.

In first person, aiming with a magnifying Bolt-Action Rifle scope raises it into a circular reticle view. Scroll up or down for 2×, 4×, or 6× on the **Factory** scope, or select **Long Range** in Deploy for 6×, 10×, or 14×. Long Range reuses the factory housing and reticle. Ordinary ADS with the alternative Arc Optic, other weapons, and third-person aiming keep their existing behavior. Scope choice does not change hit validation, weapon stats, or reload timing.

The Rocket Launcher uses a fixed Arc Optic offset to the left of the tube. In first person, aiming raises the tube to the right shoulder and centers the view through the optic. The Grenade Launcher stays at hip height when aiming and the barrel model tilts slightly upward, with the left palm against the fore-end. Both launchers open during first-person reloads so the left hand can insert a round. Both launchers and the Heavy Sentry use that same round model. Newly fired rounds start visually at the weapon's muzzle and converge on the server trajectory; the muzzle does not change aim, cover checks or impacts.

The respawn event includes the accepted class, tools, primary and launcher so presentation applies the correct equipment with the spawn. Active local equipment follows applied confirmations and session/spawn snapshots; ordinary pose patches cannot temporarily roll it back. Reconnect restores both the active loadout and any queued selection.

## Class-assigned helmets and armor

Each class has a fixed helmet silhouette and armor profile. Light armor (Medic and Recon) reduces firearm torso damage by 10%; medium (Assault and Engineer) by 20%; heavy (Support) by 30%. Armor does not reduce limb hits, melee or explosions, and it does not change movement.

A fresh helmet reduces the first firearm head hit by a server-rolled 65–85%, then comes off as cosmetic debris. It tumbles onto the floor or an enabled fixed surface. A confirmed firearm shot through the helmet can knock it loose again, even while it fades, without blocking the shot or changing its damage. An unhelmeted firearm headshot immediately downs a standing soldier, who remains eligible for Medic revive. Respawn and round reset issue a fresh helmet; a revive or reconnect does not. The Training Range mirror copies the player's visible equipment without taking damage or firing back.

## Equipment presentation

The [authored assets](../production/assets-and-licenses.md#equipment-art-previews) replace the prototype meshes in gameplay. First-person weapons use their authored sockets and clips for aim, recoil and reload alongside shared idle and locomotion sway. Third-person characters, bots and the Training Range mirror use the same weapon geometry on the shared character rig. Sentries, artillery, tools, packs, lockers and barrels retain their existing server interactions and collision.

The [original protection proposal](../archive/class-protection-proposal.md) is archived for reference.

## Source ownership

- Class roles: `shared/soldierClasses.ts`.
- Tool options/defaults/validation: `shared/soldierLoadouts.ts`.
- Weapon definitions: `shared/weapons.ts`.
- Armor and helmet tuning: `shared/soldierProtection.ts`; server hit-zone and protection handling: `server/rooms/soldierProtection.ts`.
- Server authorization and active/queued loadouts: `server/rooms/GameRoom.ts`.
- Client Deploy presentation: `src/presentation/classSelection.ts` and `src/presentation/classEquipmentView.ts`.

Do not duplicate these catalogues in UI, server or documentation. Update this page when the model changes; update [IMPLEMENTATION.md](../../IMPLEMENTATION.md) only when source behavior or verification evidence changes.
