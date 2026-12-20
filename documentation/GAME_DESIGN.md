# Game Design

This document owns high-level gameplay and visual intent. Current delivery status belongs in [IMPLEMENTATION.md](../IMPLEMENTATION.md), and playable mode rules belong in [modes/](modes/README.md).

## Core experience

A desktop-browser FPS sandbox where gunplay, physical objects, explosives and structural destruction interact in a readable, bounded simulation. The current build supports solo sandbox play, bot sparring and a small solo checkpoint round.

## Design pillars

- **Readable combat:** clear silhouettes, weapon feedback and useful HUD information.
- **Physical consequences:** objects, explosives, ragdolls and structures respond through coherent simulation rules.
- **Meaningful destruction:** damage and support loss change cover and movement routes, not just appearance. Structures are destructible by design; stronger structures resist more damage instead of being invulnerable.
- **Multiplayer consistency:** online gameplay outcomes are decided by the server; clients present and interpolate the result.
- **Performance by design:** bound bodies, debris, lifetimes, simulation work and network updates.
- **Incremental development:** build on existing systems and validate each slice before expanding scope.

## Maps and modes

The Training Range is the systems sandbox, including manually configured teammate/enemy bot scenarios. Solo Checkpoint is the first round-based graybox: two teams contest a central point in a compact arena, with bots filling the remaining roster. The current mode rules and source ownership are listed in [modes/README.md](modes/README.md).

## Visual direction

### Art-style identity

The target look is **gritty, detailed cel-shaded military action**: bold stylized lighting and controlled outlines combined with worn, believable materials and dense environmental storytelling. It should feel like a harsh, lived-in conflict zone rendered through a deliberate graphic-art treatment—not a clean cartoon, toy-like low-poly scene, or photorealistic military simulator.

The defining contrast is:

- **Stylized rendering:** clear light/shadow bands, deliberate value grouping, confident silhouettes and selective dark outlines.
- **Tactile surfaces:** dirt, dust, chipped paint, scratches, rust, soot, oil, water stains, exposed concrete, splintered wood and worn fabric.
- **Mechanical richness:** visible construction, layered components, fasteners, hinges, rails, cables, handles, vents, access panels and other functional details.
- **Battlefield wear:** environments and equipment should look used, repaired, damaged and repurposed rather than freshly manufactured.

Detail should reward close inspection without making the overall image noisy. Large shapes and combat readability always take priority over tiny surface decoration.

### Landscape mood and motion

Use *The Legend of Zelda: Breath of the Wild* and *Tears of the Kingdom* as references for readable landscapes and the way wind travels across a field. Give Game02 a more mature, grounded military character through realistic proportions, restrained local colours and visible wear. A gust should ripple through uneven grass, break around a muddy vehicle rut and catch the taller seed heads beyond it. Keep soldiers and cover easy to distinguish throughout the motion.

### Cel shading, outlines and shape language

- Use clear, intentionally designed cel-shaded value steps. Lighting should create readable planes rather than a smooth photorealistic gradient everywhere.
- Keep shadows substantial and graphic, with enough ambient separation to preserve object readability in dark areas.
- Use outlines selectively to separate important silhouettes, overlapping forms and focal details. Avoid uniform heavy black borders around every polygon.
- Vary line weight by importance: strong outer contours, lighter internal construction lines, and restrained fine marks.
- Use bevels, chamfers, panel breaks and layered geometry to catch the light and make forms legible.
- Avoid excessive micro-geometry, visual aliasing and dense outlines that shimmer or merge at gameplay distance.
- Maintain readable silhouettes at a glance, especially for soldiers, weapons, pickups, deployables and destructible cover.

### Palette and atmosphere

The world should use a restrained, grounded palette with strong material identity:

- **Base environment:** dusty concrete, faded asphalt, dirty beige, muted olive, weathered timber, cold grey steel and earth tones.
- **Military equipment:** subdued greens, charcoal, worn black, canvas tan and faded fabric colours.
- **Damage and age:** rust-browns, soot-black, pale concrete dust, exposed metal and darker oil marks.
- **Accent colours:** use sparingly for team identity, interactable equipment, warning markings, lights and important gameplay information.

Avoid making the whole scene uniformly brown or grey. Separate materials through hue, value, roughness and edge wear. Team colours and critical gameplay objects must remain identifiable against the environment.

Lighting should support the fast day/night cycle and changing match atmosphere. Preserve readable player and objective silhouettes at all times. Sun direction, long shadows, overcast light, muzzle flashes, fires and practical lamps can add drama, but gameplay visibility takes precedence over cinematic darkness.

### Building identity

The [Field Outpost](../art/environment/field-outpost/field-outpost.blend) is Game02's visual benchmark for new and revised buildings and structures. Its identity comes from traditional construction fitted with practical military hardware, not from making every site look like the same outpost.

- **Use grounded materials.** The outpost's warm lime plaster, exposed clay-brick plinth, dark timber and terracotta pantiles are the reference palette for traditional buildings. Adapt the silhouette, roof form and materials to each structure's role and terrain.
- **Show how it is built and used.** Make supports, lintels, openings and roof junctions legible. Use practical details such as bolted frames, conduit, vents, lamps and visible repairs. Keep wear and small details subordinate to the main shapes.
- **Mark teams without repainting buildings.** Keep the main materials neutral. Use small unit plates or restrained trim for team colour, and keep safety markings distinct.
- **Design art and destruction together.** Start in Blender using the [destructible building workflow](production/assets-and-licenses.md#blender-first-destructible-buildings). Match visible openings and supports to gameplay geometry, and mount detail in sections that can break away with their supporting bricks.

### Environment and structural detail

Buildings and structures should feel constructed, maintained, modified and damaged. Give major surfaces layered depth and a believable assembly:

- Concrete with seams, formwork traces, cracks, chipped corners, patched repairs, exposed aggregate and impact scars.
- Brick and masonry with varied courses, broken edges, missing sections, mortar and rubble.
- Metal with plate overlaps, welded seams, bolts, brackets, hinges, handles, vents, pipes, conduits, cable runs and access hatches.
- Wood with grain direction, split edges, nails, warped boards, worn paint and splintering.
- Windows, doors, shutters, gates and barricades with frames, handles, locks, hinges and visible thickness.
- Rooftops and interiors with beams, rafters, supports, stairs, railings, roof hardware, furniture, storage and utility equipment.
- Ground surfaces with tire tracks, footprints, scattered gravel, weeds, puddles, debris, stains and transitions between materials.

Use layered storytelling: sandbags with seams and sag, patched walls, improvised cover, abandoned tools, crates, cables, damaged signage and field repairs. Props should suggest how the space was used, not simply fill empty areas.

Structural detail must reinforce the destruction system. Show plausible load-bearing elements, joints, supports and attachment points. When a structure is damaged, its appearance should communicate what has failed, what remains stable and where a new opening or route has formed.

### Natural landscapes, terrain and elevation

Game02 is **not a city-only game**. Maps should span varied natural and built environments, with the freedom to create broad landscapes rather than relying on streets and buildings as the default setting. Urban areas can be important locations, but they should sit within a wider world that includes countryside, wilderness, mountains, hills, forests, fields and coastlines.

Terrain must have meaningful, natural height variation. Avoid flat arenas or landscapes that feel like a single level plane with props placed on top. Build convincing terrain forms with:

- Rolling hills, ridgelines, valleys, slopes, gullies, ravines, cliffs, rock faces and natural plateaus.
- Mountains and distant peaks that establish scale, direction and a strong horizon.
- Elevated and low-lying routes, natural cover, overlooks, passes and sheltered areas.
- Broad open fields and meadows balanced with dense vegetation, wooded areas and smaller clearings.
- Rivers, streams, lakes, ponds, wetlands, shorelines and coastlines, with believable transitions between land and water.
- Forests with varied tree species, sizes, canopy shapes, trunks, roots, fallen trees and undergrowth.
- Bushes, shrubs, grass, reeds, flowers, weeds, rocks, boulders and scattered natural debris.

Use vegetation in convincing layers and clusters. Trees should vary in height, shape, spacing and density; bushes and undergrowth should create natural visual variation and partial concealment without becoming repetitive walls. Mix open sightlines with enclosed spaces so that different terrain supports different combat distances and tactics.

Water should feel integrated into the landscape, with readable shorelines, depth changes, reflections or stylized highlights, ripples and appropriate vegetation or rocks along its edges. Keep water surfaces and effects visually consistent with the cel-shaded art direction.

Natural surfaces need the same material attention as buildings and weapons: exposed soil, mud, gravel, sand, rock strata, moss, roots, leaf litter, worn footpaths, tire tracks, erosion, puddles and weathered ground. Terrain should communicate how weather, water, vehicles and people have affected it.

Man-made locations should emerge naturally from the landscape. Roads, bridges, checkpoints, farms, villages, industrial sites, bunkers, watchtowers and military positions should follow the terrain rather than flattening it into a city grid. Structures can occupy hilltops, valleys, forest edges, river crossings and coastal positions.

Elevation must matter to gameplay and navigation. High ground should provide useful sightlines but not always be the safest or strongest position. Valleys, slopes, vegetation, rocks and terrain folds should create alternate approaches, concealment and flanking routes. Ensure that slopes are traversable where intended, transitions are readable, and players can understand the terrain from the normal gameplay camera.

Compose maps with a strong sense of scale and distance: foreground detail, a playable midground with readable routes and landmarks, and distant terrain that gives the world depth. Use atmospheric perspective and simplified distant geometry where appropriate, while keeping the stylized silhouette language consistent.

Natural environments must also support the same destruction, interaction and performance principles as built spaces. Trees, rocks, vegetation, water effects and loose natural props should use bounded simulation and appropriate levels of detail. Do not make every leaf, branch or plant a costly physics object. Prioritize a convincing overall landscape, readable gameplay spaces and a few meaningful interactive elements.

### Moving parts and mechanical life

The world should not feel like a collection of static props. Buildings, weapons and interactive objects should contain moving parts wherever the design naturally supports them.

Examples include:

- Buildings: swinging doors, shutters, gates, garage doors, elevators or lifts where appropriate, rotating fans, ventilation units, loose signs, hanging cables, lamps and mechanical barriers.
- Weapons: trigger and safety controls, charging handles, bolts, slides, magazines, magazine releases, folding stocks, sights, scope adjustments, bipods and other relevant mechanisms.
- Equipment and props: crate lids, latches, handles, switches, levers, dials, antennae, mounted tools, deployable legs, rotating components and hinged access panels.
- Environmental motion: fabric and flags responding to wind, hanging objects swaying, loose metal rattling, vegetation moving and small debris reacting to nearby impacts.

Motion must be purposeful and physically plausible. Moving components should have clear pivots, travel limits, attachment points and appropriate timing. Do not animate every detail continuously: idle motion should be subtle, while interaction, firing, damage and environmental events provide stronger movement.

Where a moving part communicates gameplay state, its position must be unambiguous—for example, an open/closed mechanism, deployed/stowed equipment, damaged machinery or a weapon reload state.

### Weapons and equipment

Weapons are hero assets and should receive a high level of authored detail. They should feel engineered, assembled and handled, not like simple geometric placeholders.

Include appropriate combinations of:

- Distinct receiver, barrel, muzzle, handguard, stock, grip and magazine forms.
- Rails, sights, optics, adjustment turrets, lens glass, caps and mounts.
- Screws, pins, seams, selector markings, safety controls, magazine catches and charging mechanisms.
- Material changes between polymer, painted metal, bare metal, rubber, glass and fabric.
- Wear concentrated around contact points: rubbed edges, scratches, grime near controls, carbon near the muzzle and worn grip surfaces.
- Functional animation for firing, recoil, reloads, magazine handling, cycling mechanisms, aiming, inspection and weapon switching.

Weapon variants should be recognizable through silhouette and meaningful component differences, not only colour swaps. Keep important controls and moving parts visible in first-person inspection without compromising the weapon's silhouette or performance.

Class equipment and deployables should follow the same quality bar. Medical kits, ammunition crates, repair tools, explosives, binoculars, sentries and other equipment should have readable purpose, believable construction and distinct interaction feedback.

### Soldiers and wearable gear

Soldiers should read clearly by silhouette, role and team while fitting the same gritty stylized world.

Use layered clothing and equipment: fabric folds, reinforced seams, straps, buckles, pouches, webbing, gloves, boots, knee protection, plates, helmets, radios and carried tools. Vary wear by material and contact area. Avoid excessive random attachments that obscure the body shape or class identity.

Class differences should be visible through practical equipment and silhouette—for example, medical supplies, heavier ammunition carriage, engineering tools or reconnaissance optics—without relying exclusively on large floating labels.

### Damage, destruction and aftermath

Damage should tell a visual story and correspond to the physical event:

- Bullet impacts: localized chips, small dust puffs, material-specific marks and occasional sparks on metal.
- Explosions: soot, scorch marks, displaced objects, broken surfaces, dust clouds and debris appropriate to the affected material.
- Structural failure: exposed internal structure, fractured edges, broken supports, displaced sections and believable rubble.
- Wear over time: accumulated grime, faded paint, scratches, stains and repairs.

Avoid generic damage decals that look identical on concrete, wood and metal. The visual response should communicate material and impact type. Destruction should leave readable new silhouettes and routes, not a cloud of effects that hides the result.

The current prototype's structural damage and debris behavior remains governed by the physics/destruction system. Art direction must not imply that decorative fragments are physically simulated or network-authoritative when they are not.

### Animation and secondary motion

Animation should add weight and life without making the game feel floaty or overly exaggerated.

- Use clear anticipation, contact and follow-through for mechanical interactions.
- Give doors, gates, weapon mechanisms and heavy props a sense of mass.
- Add restrained secondary motion to straps, cables, fabric, hanging signs and loose equipment where feasible.
- Make damage reactions and moving parts consistent with the direction and force of the event.
- Keep animation states synchronized with gameplay state when they communicate a meaningful action.
- Prefer a few convincing, well-timed motions over constant idle movement everywhere.

### Visual effects and readability

Effects should share the same graphic language as the world: stylized shapes, controlled contrast and material-aware colour. Dust, smoke, sparks, muzzle flashes, tracers, explosions and impact effects should be visually strong but short-lived and readable.

Use layered effects with clear silhouettes rather than large opaque screens of particles. Preserve visibility of enemies, teammates, objectives and interactable objects. Important gameplay feedback should never depend on subtle colour differences alone.

### Asset consistency and quality bar

Every asset should look like it belongs to the same world, even when created by different tools or at different times.

- Match outline treatment, cel-shading response, roughness, palette and wear intensity.
- Keep scale, bevel size, detail density and material response consistent across asset families.
- Use real geometry for silhouette-defining features and moving components; use material detail for fine wear that does not affect silhouette.
- Ensure important details survive the actual gameplay camera distance and lighting conditions.
- Avoid clean, glossy, pristine assets unless the object is intentionally new or maintained.
- Avoid noisy surface detail, excessive saturation, random greebles and unnecessary motion.

### Performance and implementation constraints

The visual target must remain achievable in a browser-based multiplayer FPS. Detail is not a reason to ignore frame time, draw calls, memory, network cost or simulation limits.

- Prioritize silhouette, material separation and close-range hero details; reduce or simplify detail at distance.
- Use texture/material variation and instancing where they provide a better cost than unique geometry.
- Keep decorative motion client-side where it does not affect gameplay. Gameplay-relevant state and outcomes remain server-authoritative.
- Bound particle counts, debris, animation work and dynamic lights.
- Prefer baked or simplified lighting for static detail; reserve dynamic shadows and lights for effects that materially improve the scene.
- Use level-of-detail and visibility strategies for dense structures and repeated props.
- Validate visual changes at actual gameplay camera distances and on representative hardware before broad asset production.

## Scope discipline

Do not treat archived concepts, roadmap ideas or future-facing system sections as implemented features. New mode or system ideas should reuse the existing gameplay, physics and networking foundations rather than fork them.
