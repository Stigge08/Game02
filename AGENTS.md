# Agent Instructions

This file is the required entry point for every AI-assisted change.

## Before changing anything

1. Read this file, [README.md](README.md), [Documentation Index](documentation/INDEX.md), and [Development Guidelines](documentation/DEVELOPMENT_GUIDELINES.md).
2. Inspect the current source and tests. Source code is the authority for implemented behavior; documentation must not override it.
3. Load only the task-specific documents listed in the [context-loading guide](documentation/DEVELOPMENT_GUIDELINES.md#task-specific-context). Do not read every specification for an unrelated task.
4. Confirm the current branch and preserve unrelated changes.

## Non-negotiable rules

- Always create a branch from the latest `main`. Never commit directly to `main`.
- Follow **PLAN → REVIEW → IMPLEMENT → TEST → DOCUMENT**.
- Keep changes small, reversible and within the requested scope.
- Preserve existing behavior unless the task explicitly changes it.
- Start every new or replacement 3D game asset in Blender, including the first prototype. Use an editable `.blend` blockout instead of a code-built stand-in. Follow the [Blender-first asset authoring workflow](documentation/production/assets-and-licenses.md#blender-first-asset-authoring).
- Keep online gameplay outcomes server-authoritative. Treat client requests as untrusted.
- Keep `shared/` cross-runtime and free of DOM, Three.js, Rapier and Colyseus-specific types.
- Reuse canonical gameplay tuning/configuration. Do not scatter duplicate constants.
- Verify Rapier behavior against the official documentation and installed TypeScript declarations before physics changes.
- Do not claim tests, builds, browser playtests or features passed unless actually verified.
- The user normally performs gameplay/browser/two-client playtests. Ask for explicit approval before an agent runs those high-cost playtests.
- Update the owning document and `IMPLEMENTATION.md` only with evidence. Update the roadmap only when sequencing or dependencies change.
- Do not silently discard unique ideas or old specifications. Move superseded or undecided material to `documentation/archive/` for the user to review.

## Required report

Summarize changed files, behavior, tests actually run, user playtests still needed, unresolved decisions and risks.
