# Asset and system sources

External sources reviewed while building the prototype:

| Source | License | Evaluation / use |
| --- | --- | --- |
| [Kenney Blaster Kit](https://kenney.nl/assets/blaster-kit) | CC0 1.0, as stated on the asset page | Suitable low-poly weapon and target models. The official download request was blocked in this environment (the download endpoint returned 404), so no pack files are included; the two weapon shapes and target dummies are temporary procedural placeholders. |
| [Kenney Prototype Kit](https://kenney.nl/assets/prototype-kit) | CC0 1.0, as stated on the asset page | Reviewed as a source of simple building/prop models. Not downloaded; the small map uses temporary procedural blockout geometry. |
| [Kenney Prototype Textures](https://kenney.nl/assets/prototype-textures) | CC0 1.0, as stated on the asset page | Reviewed as a lightweight texture option. Not downloaded; flat cel-shaded materials better fit the small prototype and avoid texture-loading overhead. |
| [Rapier JavaScript physics documentation](https://rapier.rs/docs/user_guides/javascript/), [joint/ragdoll building blocks](https://rapier.rs/docs/user_guides/javascript/joints/), and [repository license](https://github.com/dimforge/rapier.js/blob/master/LICENSE) | Apache License 2.0 | Reviewed as a character-controller/physics option; the joints docs describe constraints commonly used to build ragdolls, not a drop-in ragdoll asset. Not included: the fixed blockout only needs simple collision against boxes, and targets reset without death animations. |
| [cannon-es](https://github.com/pmndrs/cannon-es) and [repository license](https://github.com/pmndrs/cannon-es/blob/master/LICENSE) | MIT | Reviewed as a lightweight physics alternative. Not included for the same scope/performance reason. |

No external models, textures, weapons, physics libraries, or ragdoll systems are bundled. Placeholder geometry is generated in `src/main.js`.
