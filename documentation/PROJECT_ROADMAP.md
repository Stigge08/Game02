# Project Roadmap

This document owns priorities, dependencies and acceptance gates. Current delivery status is maintained in [IMPLEMENTATION.md](../IMPLEMENTATION.md); mode and system behavior is documented by its canonical owner.

## Current focus

**Validate the consolidated gameplay path.** Training Range, Sparring Range and Solo Checkpoint now use the same server-backed authority, with bounded session recovery and repeatable development fixtures. Use the [migration acceptance record](plans/unified-local-online-gameplay.md) for owner browser/two-client checks before expanding gameplay scope.

## Priorities

### 1. Prototype correctness and regression confidence
- Validate local/remote consistency, recovery safety and authored development scenarios through owner playtests; do not reintroduce client gameplay authority.
- Extend future testing content through shared fixture descriptors and existing room simulations; keep isolated presentation tools nonauthoritative.
- Maintain focused coverage for weapons, equipment, explosives, structural damage, ragdolls, room lifecycle and checkpoint scoring.
- Run the full test suite, client/server type checks and production build on a checkout.
- Record repeatable browser and two-client scenarios for the user to playtest.

**Gate:** automated tests, type-check and build pass; remaining manual checks and known limitations are explicit.

### 2. Client maintainability
- Map the responsibilities and dependencies in `src/main.ts`.
- Extract one cohesive, low-risk subsystem at a time.
- Preserve existing `src/game/`, `src/presentation/`, `src/net/` and adapter boundaries.
- Measure performance before and after changes that touch frame-critical code.

**Gate:** no gameplay regression, tests/check/build pass and no unexplained performance regression.

### 3. Complete and validate the core gameplay loop
- Refine the Solo Checkpoint round, bot behavior, teams and match feedback through playtesting.
- Improve class equipment and loadout completeness without duplicating existing systems.
- Continue physics/destruction and character presentation work within measured budgets.
- Build and validate the full Base Destruction 2v2 map and team supply buildings first, then evaluate bot behavior on that layout before adding advanced tactics. Roll human replacement of bots into other modes separately.

**Gate:** a repeatable, user-validated round flow with server-owned outcomes and clear limitations.

### 4. Expand content after core validation
Potential later work includes broader tactical AI, more maps, vehicles, production-quality assets, animation/audio and optional modes. These are not current implementation commitments. Promote an archived concept only after the user chooses to pursue it and dependencies are reviewed.

### 5. Production readiness
Authentication, abuse prevention, durable server-restart/cross-device recovery, monitoring, deployment and operational safeguards remain separate work from bounded live-room recovery.

## Change policy

Reorder priorities when implementation evidence or user direction changes. Keep this roadmap short; do not copy feature status, detailed controls or full acceptance checklists here.
