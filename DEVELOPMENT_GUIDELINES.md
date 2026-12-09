# Development Guidelines

## Document navigation

- [Project overview](PROJECT_OVERVIEW.md)
- [Game design](GAME_DESIGN.md)
- [Technical architecture](TECHNICAL_ARCHITECTURE.md)
- [Project roadmap](PROJECT_ROADMAP.md)

# 4. Mandatory Development Guidelines

These guidelines apply to every major implementation.

GitHub Copilot must read and follow this document before planning or implementing a major feature.

If a requested implementation conflicts with these guidelines, Copilot must identify the conflict and propose a solution before proceeding.

## 4.1 Before every major implementation

Copilot must:

1. Read this project overview.
2. Inspect the existing project structure and relevant source files.
3. Understand how the proposed feature fits into the current architecture.
4. Identify systems, dependencies and existing features that may be affected.
5. Define the implementation goal and expected result.
6. Identify potential performance implications.
7. Identify multiplayer and synchronization implications.
8. Define how the feature will be tested.
9. Check whether an existing system can be reused or extended.
10. Present a short implementation plan before making significant changes.

Do not start rewriting or replacing existing systems without first understanding why they exist and what depends on them.

## 4.2 During implementation

Copilot must:

- Keep systems modular and maintainable.
- Prefer small, focused changes.
- Avoid unnecessary dependencies.
- Avoid duplicated logic.
- Avoid premature complexity.
- Use clear naming and consistent coding conventions.
- Add comments where they explain important decisions or non-obvious behaviour.
- Avoid putting unrelated functionality into the same class or module.
- Avoid expensive operations inside the rendering loop.
- Avoid unnecessary memory allocation during frequent updates.
- Avoid unnecessary physics calculations.
- Avoid unnecessary network traffic.
- Keep gameplay logic independent from rendering where practical.
- Design new gameplay systems to support multiplayer.
- Preserve existing functionality unless a change is explicitly intended.

Do not implement large features as one uncontrolled code change. Divide them into smaller steps that can be tested independently.

## 4.3 After implementation

Copilot must:

1. Verify that the feature works as intended.
2. Run relevant tests.
3. Check for regressions in existing features.
4. Check browser console errors and warnings.
5. Measure performance where relevant.
6. Compare performance against the existing baseline.
7. Check memory usage and object cleanup where relevant.
8. Check networking behaviour where relevant.
9. Update documentation if architecture or behaviour has changed.
10. Report what was implemented, what was tested and any known limitations.

Do not consider a feature complete merely because the code compiles.

## 4.4 Performance is mandatory

Performance must be considered during planning, implementation and testing.

Every major feature must be evaluated for its impact on:

- Frame rate.
- Frame time.
- CPU usage.
- GPU usage.
- Memory usage.
- Physics simulation time.
- Network traffic.
- Server performance.

If a feature causes a significant performance regression, investigate and address the cause before continuing to add complexity.

Do not sacrifice performance for visual or technical complexity without understanding the trade-off.

---

# 8. Copilot Implementation Workflow

Every major feature must follow this workflow:

## PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT

### 1. PLAN

Copilot reads this document and inspects the existing code.

It identifies:

- What needs to be built.
- Which existing systems are affected.
- Consider using prebuilt feature from other libraries
- How the feature should be implemented.
- Performance considerations.
- Multiplayer considerations.
- How the result will be tested.

### 2. REVIEW

Present the proposed implementation plan before making significant changes.

Identify architectural risks, missing requirements and potential alternatives.

### 3. IMPLEMENT

Implement the agreed feature in small, controlled steps.

Do not introduce unrelated changes.

### 4. TEST

Verify the feature, test existing functionality and evaluate performance.

Fix issues before moving forward.

### 5. DOCUMENT

Update relevant documentation and this roadmap if necessary.

Report:

- What changed.
- Which files were affected.
- What tests were performed.
- Performance impact.
- Known limitations.
- Suggested next step.

Only proceed to the next major feature once the current implementation has been reviewed and accepted.

---

# 9. Rules for Scope and Feature Prioritization

The long-term ambition is a Battlefield-inspired multiplayer game, but the project must not attempt to build everything at once.

Prioritize features according to their importance to the underlying architecture.

### High priority

- Reliable player movement.
- Stable rendering.
- Physics foundation.
- Multiplayer architecture.
- Structural destruction foundation.
- Performance monitoring.

### Medium priority

- Weapons and combat.
- More advanced destruction.
- Larger environments.
- Visual effects.
- Game modes.

### Later priority

- Vehicles.
- Large-scale maps.
- Advanced AI.
- Complex environmental simulation.
- Advanced visual effects.
- Large player counts.

Do not introduce large-scale features simply to make the game look more complete. The technical foundation must be ready first.

---

# 10. Definition of Done

A major feature is only considered complete when:

- [ ] It meets the agreed requirements.
- [ ] It integrates with the existing architecture.
- [ ] It does not break existing functionality.
- [ ] Relevant tests pass.
- [ ] Performance has been evaluated.
- [ ] Multiplayer implications have been addressed.
- [ ] Known limitations are documented.
- [ ] The implementation has been reviewed.

A feature that works in isolation but breaks the wider game is not complete.

---

# 12. Final Instruction to GitHub Copilot

This document defines the project's overall direction and development rules.

Before every major implementation:

- Read this document.
- Inspect the existing code.
- Follow the architecture and performance principles.
- Consider multiplayer compatibility.
- Plan before implementing.
- Test after implementing.
- Document significant changes.

Do not blindly follow a feature request if it introduces architectural problems, unnecessary complexity or unacceptable performance costs.

If a requested feature conflicts with the project direction, explain the issue and suggest a better approach.

**The objective is not simply to make a game that works today. It is to build a solid technical foundation that can gradually evolve into a performant, multiplayer FPS with physics-driven structural destruction and a distinctive semi-realistic cel-shaded visual style.**
