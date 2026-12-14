# Superseded client-local developer tools

The unified gameplay migration retired live browser gameplay mutations. This record preserves their unique authoring ideas for review; it is not an active requirement.

## Previous capabilities

- Search a registration-based catalogue by name/category: physics objects, characters, structures, environment props and testing fixtures.
- Select multiple assets, preview a placement group on a top-down range map, inspect coordinates, confirm placement, drag markers to move existing placements and reset only developer-created objects.
- Spawn standard/light/heavy/stress boxes, wooden/explosive barrels and a distinct explosive cuboid with stress-box body tuning and explosive health/burn/fuse behavior.
- Spawn inspection ragdolls, non-firing dummies, cover props and destructible sandbox houses, with bounded placement/house/stress counts.
- Toggle local invulnerability and target firing.
- Edit firearm damage, fire rate and reload timing; save/load named browser presets; promote/export defaults.

## Current replacements and deferred work

Repeatable authorized server scenarios preserve physics, stress, target/dummy and destructible-cover testing without maintaining local damage, spawning or physics authority. Character animation inspection remains an isolated non-gameplay preview world. Browser sensitivity/difficulty settings remain personal preferences; old tuning records are retained and can be exported verbatim.

Arbitrary live map authoring, group placement/dragging, editable server tuning and custom scenario import are deferred. If restored, they need an explicitly authorized server-side authoring workflow, shared entity metadata and replication; they must not recreate client-local gameplay outcomes. The retained asset catalogue can inform future authoring metadata.
