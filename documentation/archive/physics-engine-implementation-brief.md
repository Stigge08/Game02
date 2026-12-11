# STEP 4 — Browser Physics Engine and Structural Destruction

## Implementation brief

Rework **STEP 4 — Structural Destruction** to build on and integrate with the physics system already present in the project. Before changing code, inspect the current physics implementation and identify the browser, rendering, movement, collision, and damage interfaces it already uses. Extend and reuse those interfaces where practical; do not create a disconnected second physics path.

Build a modular, standalone physics engine in project code that runs directly in the browser. **Do not add third-party libraries, physics packages, CDNs, or other library dependencies.** Keep simulation logic independent of rendering so the engine can be tested, debugged, and later connected to multiplayer authority.

The engine should provide a practical foundation for:

- Rigid physical objects that collide, move, rotate, settle, and respond to forces and impulses.
- Structural destruction, including damageable components, breakable walls, weakened supports, and partial building collapse.
- Debris that collides with the environment and can affect nearby objects, routes, and cover.
- Ragdolls built from connected rigid body parts with joints and configurable constraints.
- Browser performance controls suitable for real-time gameplay.

## Architecture requirements

- Reuse or extend the physics section already in the project. Define one clear owner for simulation state and avoid duplicating collision or integration logic.
- Separate the engine into focused modules or classes for world/simulation stepping, bodies, shapes, collision detection, constraint solving, materials, destruction, ragdolls, and debug visualization as appropriate to the existing codebase.
- Use a fixed simulation timestep with an accumulator, bounded catch-up steps, and frame-rate-independent results. Rendering must interpolate presentation state without changing the simulation.
- Start with a clearly stated, manageable collision shape set appropriate to current gameplay. Add collision filtering, stable contact handling, restitution, friction, gravity, and force/impulse application.
- Provide a small, documented API for creating/removing bodies, applying forces and impulses, querying collisions, and subscribing to meaningful simulation events.
- Support object lifecycle cleanup and pooling/reuse where profiling shows frequent creation, especially for debris.
- Expose tuning values as data/configuration rather than burying them in rendering or gameplay code.
- Keep debug rendering optional and read-only; it must not affect simulation outcomes.

## Structural destruction

- Represent a structure as connected components with health, material, mass, collision shape, and support/dependency relationships.
- Apply weapon, explosion, and impact damage through a common damage interface. Damage should be attributable to source and impact location where available.
- Allow components to weaken through damage and lose support when connected supports fail. Trigger a collapse only when the configured structural conditions are met.
- Convert destroyed sections into physical debris with bounded count, lifetime, and simulation cost. Preserve or create openings in the world collision representation so destruction changes movement routes, line of sight, and usable cover.
- Ensure one destruction event cannot repeatedly spawn debris or apply damage due to duplicate processing.
- Make thresholds and material responses configurable; avoid promising realistic structural engineering simulation. The goal is readable, deterministic-enough gameplay behavior.

## Ragdolls

- Build ragdolls from rigid body parts connected by constraints or joints, with configurable mass, joint limits, damping, and collision filtering.
- Support transitioning a character between animated/kinematic control and physics-driven ragdoll, including transferring velocity so the transition does not visibly snap.
- Prevent self-collision combinations that cause instability, and provide cleanup or sleep behavior when a ragdoll settles.
- Keep character gameplay state and presentation integration explicit; the physics engine should not own unrelated health, animation, or AI rules.

## Performance and browser constraints

- Use only browser-native APIs and code already in the project. Do not fetch or import external physics libraries.
- Avoid unbounded all-pairs collision work as object counts grow; use a broadphase suitable for the scale of the current maps, and document its limits.
- Bound simulation catch-up, active debris, contact generation, and constraint iterations through configuration.
- Do not allocate large temporary collections every simulation tick where reusable buffers or stable collections are practical.
- Keep simulation cadence separate from render cadence. Consider a worker only if it fits the existing architecture and does not add a dependency or complicate ownership unnecessarily.
- Add development metrics for step time, active bodies, contacts, constraints, and debris count so performance can be evaluated against the current baseline.

## Multiplayer and determinism

- Keep simulation inputs and outputs explicit so the project can later run authoritative physics on a host/server and replicate results to clients.
- Centralize destruction decisions and event identifiers so multiplayer integration can avoid duplicate collapse or debris events.
- Do not introduce client-authoritative damage or imply deterministic lockstep unless the existing networking architecture supports it.
- Document which state is authoritative, which events need replication, and where prediction/interpolation may be added later.

## Implementation workflow

Follow the project workflow: **PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT**.

1. Inspect the existing physics section and relevant browser/game code. Record current interfaces and any collision, rendering, movement, damage, or networking dependencies.
2. Present a short implementation plan identifying what will be reused, what will change, key risks, browser performance limits, and multiplayer implications.
3. Implement in vertical slices: (a) fixed-step world and basic bodies/collisions, (b) damageable structural components and support loss, (c) bounded debris and world-query updates, (d) constrained ragdolls, and (e) debug metrics and integration polish.
4. Verify each slice in the browser using focused scenarios. Check existing gameplay for regressions, inspect console errors, and measure simulation cost and cleanup behavior.
5. Document the API, tuning settings, limitations, test scenarios, performance observations, and multiplayer ownership assumptions. Update the project's roadmap/technical documentation when appropriate.

Do not replace existing systems wholesale or implement the entire feature as one uncontrolled change. If inspection shows the current physics section cannot support a requirement without an architectural change, explain the issue and propose the smallest compatible change before proceeding.

## Acceptance criteria

- [ ] The feature runs in the browser and adds no third-party library dependency.
- [ ] Existing physics functionality is reused or cleanly extended/replaced, with no competing simulation path.
- [ ] Simulation uses a fixed timestep and remains stable across different render frame rates and brief slow frames.
- [ ] Physical objects respond to gravity, forces/impulses, collision, friction, and restitution within the documented shape scope.
- [ ] Damaging structural components can weaken supports, trigger partial collapse, and update collision/world queries to change routes and cover.
- [ ] Debris has bounded creation, cost, and cleanup, and does not duplicate on repeated event processing.
- [ ] Ragdolls use constrained connected bodies, transition without a visible velocity discontinuity, and settle/clean up safely.
- [ ] Debug visualization and metrics are optional and do not alter gameplay simulation.
- [ ] Browser performance, cleanup, existing-feature regressions, and multiplayer authority implications are documented and evaluated.
- [ ] The implementation API and known limits are documented for future systems that need physics, destruction, or ragdolls.
- [ ] Replace targets and players with ragdolls

## Out of scope for the first implementation

- Full finite-element or engineering-grade structural simulation.
- A general-purpose physics product supporting every shape and use case.
- Large-scale vehicle physics or advanced fluid/soft-body simulation unless the existing project already requires it.
- Adding online synchronization protocols before inspecting and integrating with the project's networking architecture.
