# Asset and system sources

External sources reviewed while building the prototype:

| Source | License | Evaluation / use |
| --- | --- | --- |
| [Kenney Blaster Kit](https://kenney.nl/assets/blaster-kit) | CC0 1.0; the pack's `License.txt` is included with the files | Bundled `blaster-a.glb`, `blaster-b.glb`, `crate-medium.glb`, `target-large.glb`, and `Textures/colormap.png` under `public/assets/kenney/blaster-kit/`. The models load locally, use toon materials and outlines, and replace the weapon stand-ins; target plates and crate props supplement the blockout. |
| [Kenney Prototype Kit](https://kenney.nl/assets/prototype-kit) | CC0 1.0, as stated on the asset page | Reviewed as a source of simple building/prop models. Not downloaded; the small map uses temporary procedural blockout geometry. |
| [Kenney Prototype Textures](https://kenney.nl/assets/prototype-textures) | CC0 1.0, as stated on the asset page | Reviewed as a lightweight texture option. Not downloaded; flat cel-shaded materials better fit the small prototype and avoid texture-loading overhead. |
| [Rapier JavaScript physics documentation](https://rapier.rs/docs/user_guides/javascript/), [joint/ragdoll building blocks](https://rapier.rs/docs/user_guides/javascript/joints/), and [repository license](https://github.com/dimforge/rapier.js/blob/master/LICENSE) | Apache License 2.0 | Reviewed as a character-controller/physics option; the joints docs describe constraints commonly used to build ragdolls, not a drop-in ragdoll asset. Not included: the fixed blockout only needs simple collision against boxes, and targets reset without death animations. |
| [cannon-es](https://github.com/pmndrs/cannon-es) and [repository license](https://github.com/pmndrs/cannon-es/blob/master/LICENSE) | MIT | Reviewed as a lightweight physics alternative. Not included for the same scope/performance reason. |

The selected Kenney models and texture atlas are bundled locally, so the game does not fetch assets at runtime. Arena architecture and the target bodies remain procedural placeholders. No physics library or ragdoll system is bundled.
