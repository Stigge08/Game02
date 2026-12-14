# Global Gameplay Settings

**Status: Planned specification.** These rules are intended to apply across game modes unless a future mode explicitly documents an override. They describe desired behavior, not verified implementation.

## Ammunition and resupply

- Remove infinite ammunition and infinite explosive replenishment.
- Weapons use finite ammunition and retain appropriate reload mechanics.
- Players may replenish ammunition for all weapons and grenade types through the existing appropriate pickup/resupply mechanics.
- Resupply must respect each weapon or item’s configured maximum capacity; ammunition must never exceed that cap.
- Do not use cooldowns as a substitute for consuming ammunition.
- Validate ammunition and resupply limits authoritatively on the server in multiplayer.
- Reuse canonical weapon/item configuration rather than duplicating capacity values across client and server.
- Add a static resupply station on each map.

### Grenade launcher

- Maximum total capacity: **2 grenades per player**.
- Configuration is **1 loaded + 1 reserve**.
- Reload transfers the reserve round into the launcher using the existing reload flow.
- Resupply may restore ammunition, but never above the configured two-round total capacity.

### Sticky bombs

- Maximum carried capacity: **3 per player**.
- Existing pickup/resupply mechanics may replenish them up to this limit.
- Deployed bombs remain governed by their existing lifecycle and ownership rules; replenishment must not silently remove deployed bombs.

### Throwable grenades

- Maximum carried capacity: **2 per player**.
- Existing pickup/resupply mechanics may replenish them up to this limit.

## Unarmed melee

Add a basic unarmed punch:

- Provide an appropriate punch animation and target hit reaction.
- Apply damage through the existing hit-detection/combat path.
- Define and tune a clear melee range.
- Use attack timing/cooldown and hit validation to prevent uncontrolled repeated hits.
- Keep damage, timing and range centrally configurable.
- Design the capability so additional melee weapons/animations can be added later without duplicating the core attack path.

## Death, downed state and camera transitions

### Downed or killed

- Automatically transition the player camera to third-person when downed or killed.
- Allow the player to observe their character and surroundings in that state.
- Menu is accesible and can be open/closed

### Revive

- On successful revive, restore player control and transition directly to active gameplay.
- Do not route the revived player through the Deploy menu.

### Respawn

- Spawn directly into gameplay at the valid mode-specific spawn location and restore control.
- Do not require the Deploy menu between death and respawn.
- Apply current mode's respawn eligibility and restrictions. For example, Base Destruction locks respawns for a team whose base has been destroyed.

Player UI

Clear marker on what class you are using while playing

Target spotting

multible markers lasts for 30 seconds

## Acceptance criteria

- [ ] Infinite weapon ammunition and infinite explosive replenishment are removed.
- [ ] All ammunition types remain resuppliable through supported pickups/resupply, respecting capacity.
- [ ] Grenade launcher total capacity is 2 (1 loaded, 1 reserve).
- [ ] Sticky-bomb capacity is 3.
- [ ] Throwable-grenade capacity is 2.
- [ ] Reload behavior remains appropriate and functional.
- [ ] Server-side validation prevents exceeding ammunition limits.
- [ ] Players can punch with animation, hit detection, damage, range and controlled attack cadence.
- [ ] Downed/killed camera transitions automatically to third person.
- [ ] Revive returns directly to gameplay.
- [ ] Respawn returns directly to gameplay and respects mode-specific restrictions.

## Implementation order

1. Centralize/confirm ammunition capacities and finite-reserve behavior.
2. Enforce pickup/resupply caps consistently offline and online.
3. Implement melee using existing combat and hit-reaction seams.
4. Update downed/death/revive/respawn transitions and camera handling.
5. Add focused tests, then run browser and multiplayer smoke tests.

Use the required PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT workflow. Do not mark any item implemented or tested until source and executed verification support that status.
