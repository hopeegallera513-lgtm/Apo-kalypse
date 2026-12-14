# Test Infrastructure (`TEST_INFRA.md`)

## Architecture
The E2E/integration test suite is an **opaque-box, requirement-driven** suite built on Node.js's built-in test runner (`node:test`) and `node:assert/strict`, executed via `tsx` (`npx tsx --test`).

- **Zero external test framework overhead**: Uses `node:test` + `tsx` (already in `devDependencies`).
- **Self-contained & isolated**: Every test sets up its own state and does not depend on execution order or browser/WebGL globals.
- **Tiers 1–4**:
  - **Tier 1 (Unit / Contract)**: Pure-TS module behavior and boundary conditions.
  - **Tier 2 (Integration / Interface)**: Cross-module contracts defined in `PROJECT.md § Interface Contracts`.
  - **Tier 3 (E2E Scenarios)**: Multi-step gameplay flows (combat reactions, spire countdowns, co-op scaling, world zone & puzzle progression).
  - **Tier 4 (Adversarial & Boundary)**: Invalid inputs, negative/zero bounds, case/string edge cases, and error-path verification.

## Test Runner Command
```bash
npx tsx --test tests/e2e/*.test.ts
```

## Feature Inventory Coverage
| # | Feature | Test File |
|---|---------|-----------|
| 1 | DynamicResolutionScaler | `tests/e2e/tier1_rendering_input.test.ts` |
| 2 | Quality Tier Wiring | `tests/e2e/tier2_contracts.test.ts` |
| 3 | Camera Math (`dampVector3`) | `tests/e2e/tier1_rendering_input.test.ts` |
| 4 | Touch Input Buffering (`InputBuffer`) | `tests/e2e/tier1_rendering_input.test.ts` |
| 5 | Elemental Reactions (`resolveElementalReaction`) | `tests/e2e/tier3_gameplay_scenarios.test.ts` |
| 6 | Spire Rewards (`calculateSpireTier`, `SpireCountdownTimer`) | `tests/e2e/tier3_gameplay_scenarios.test.ts` |
| 7 | Co-op Scaling (`getCoopBossScale`) | `tests/e2e/tier3_gameplay_scenarios.test.ts` |
| 8 | World Zones & Puzzles (`zoneRegistry`, `puzzleState`) | `tests/e2e/tier3_gameplay_scenarios.test.ts` |
| 9 | Interactive Skill Trees (`RpgState`, `computeStats`) | `tests/e2e/tier2_contracts.test.ts` |
| 10 | Adversarial & Boundary Hardening | `tests/e2e/tier4_adversarial.test.ts` |
