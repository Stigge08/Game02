# Asset and System Sources

External sources reviewed while building the prototype:

| Source | License | Evaluation / use |
| --- | --- | --- |
| [Kenney Blaster Kit](https://kenney.nl/assets/blaster-kit) | CC0 1.0, as stated on the asset page and included `License.txt` | The Blaster Kit GLB files are bundled under `public/assets/kenney/blaster-kit/`. They are staged for future use and are not currently loaded or rendered by `src/main.ts`; the two weapon shapes and target dummies remain temporary procedural placeholders. |
| [Kenney Prototype Kit](https://kenney.nl/assets/prototype-kit) | CC0 1.0, as stated on the asset page | Reviewed as a source of simple building/prop models. Not downloaded; the small map uses temporary procedural blockout geometry. |
| [Kenney Prototype Textures](https://kenney.nl/assets/prototype-textures) | CC0 1.0, as stated on the asset page | Reviewed as a lightweight texture option. Not downloaded; flat cel-shaded materials better fit the small prototype and avoid texture-loading overhead. |
| [Rapier JavaScript physics documentation](https://rapier.rs/docs/user_guides/javascript/), [joint/ragdoll building blocks](https://rapier.rs/docs/user_guides/javascript/joints/), and [repository license](https://github.com/dimforge/rapier.js/blob/master/LICENSE) | Apache License 2.0 | Rapier is part of the current physics implementation for fixed-step rigid bodies and colliders; the old `?physics=0` toggle is no longer a supported mode. The joints docs describe constraints commonly used to build ragdolls, not a drop-in ragdoll asset. |
| [cannon-es](https://github.com/pmndrs/cannon-es) and [repository license](https://github.com/pmndrs/cannon-es/blob/master/LICENSE) | MIT | Reviewed as a lightweight physics alternative. Not included for the same scope/performance reason. |

The repository includes Kenney Blaster Kit GLB models and a colormap texture, but no external model or texture is currently loaded by the game. Procedural placeholder geometry is generated in `src/main.ts`. The imported GLB files and license should remain unmodified and should be tested for size, loading behavior and visual consistency before replacing any procedural placeholder.

## Bomb model provenance

The breach-charge and proximity-bomb assets in [bombModel.ts](../../src/presentation/bombModel.ts) are original procedural geometry, shared by first-person equipment and deployed world visuals. Both use an olive armored case, dark reinforcing rails, brass fasteners and hazard markings; breach charges have red wiring and proximity bombs have cyan sensor optics with replicated armed-status feedback. Geometry and materials are reused between instances. No external model, image-generation service, texture or dependency was added.

## Artillery model provenance

The compact artillery in [artilleryModel.ts](../../src/presentation/artilleryModel.ts) is original procedural geometry matching the existing sentries' armored palette, metallic trim and articulated mounts. No external model, image-generation service, texture or dependency was added. Shell presentation reuses the existing grenade-style primitive without fuse presentation.

## Character animation provenance

The movement keys and poses in [characterAnimationClips.ts](../../src/game/characterAnimationClips.ts) are original repository-authored numeric animation data for the existing 15-part blockout rig. Directional blending, foot planting and IK are implemented in code. No external animation pack, motion-capture data, replacement character model or purchased asset was added for this locomotion implementation.
