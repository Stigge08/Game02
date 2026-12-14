# Global gameplay rules

Use the same server-authoritative gameplay for local and remote rooms. This plan supersedes the implementation order in the [archived proposal](../archive/global-gameplay-settings-proposal.md); the original ideas remain there. This is planned scope, not verification evidence.

1. Make personal ammunition finite: launcher 1 loaded + 1 reserve, two hand grenades, and three carried charges for either adhesive kit. Reload transfers existing reserve; no free charge refill.
2. Share capped resupply across finite Support crates and repeatable map stations. Require two seconds of visible proximity. Resupply does not reload weapons or remove deployed bombs.
3. Add a V quick punch with server-validated range, timing, and cover; animate and restore equipped presentation.
4. Blend into third-person attacker orbit on downing, or victim orbit when no attacker is available. Mouse takes over, left-click returns to the victim, and Esc stays available. Preserve early-respawn eligibility, Medic revival, and the previous gameplay camera preference.
5. Show the authoritative active class and multiple independent 30-second last-known Recon spots. Preserve team visibility and remaining duration on recovery.
6. Show frozen Checkpoint scores and kills/deaths with host-authorized restart. Endless ranges remain endless.
7. Verify each slice in existing automated suites, then run the full suite and build. Owner-led playtests cover visual/input behavior and two-client acceptance.

Keep tuning in its owning shared catalogue, and record implemented behavior and executed checks in [IMPLEMENTATION.md](../../IMPLEMENTATION.md). No new modes or settings editor are in scope.
