# Test Suite Ready (`TEST_READY.md`)

## Exact Test Runner Command
```bash
npx tsx --test tests/e2e/*.test.ts
```

## Coverage Summary
- **Total Tests**: 24 (across 4 tiers / 9 suites)
- **Current Run**: 23 passed, 1 failed (`tier2_contracts.test.ts` — `GameEngine.ts` `setQualityTier` / `InputBuffer` / `setCoopPlayerCount` wiring pending M1–M4 implementation).
- **Test Files**:
  - `tests/e2e/tier1_rendering_input.test.ts` — `DynamicResolutionScaler`, `dampVector3`, `InputBuffer`
  - `tests/e2e/tier2_contracts.test.ts` — `RpgState` / `computeStats`, `GameEngine.ts` interface contracts, `App.tsx` wiring
  - `tests/e2e/tier3_gameplay_scenarios.test.ts` — Elemental reactions, Spire countdowns, Co-op scaling, World zones & puzzles
  - `tests/e2e/tier4_adversarial.test.ts` — Boundary & invalid input hardening

## Feature Checklist
- [x] DynamicResolutionScaler (`tier1_rendering_input.test.ts`, `tier4_adversarial.test.ts`)
- [x] Quality Tier Wiring (`tier2_contracts.test.ts` — awaiting M1 `GameEngine.setQualityTier`)
- [x] Camera Math (`tier1_rendering_input.test.ts`)
- [x] Touch Input Buffering (`tier1_rendering_input.test.ts`, `tier2_contracts.test.ts`, `tier4_adversarial.test.ts`)
- [x] Elemental Reactions (`tier3_gameplay_scenarios.test.ts`, `tier4_adversarial.test.ts`)
- [x] Spire Rewards (`tier3_gameplay_scenarios.test.ts`, `tier4_adversarial.test.ts`)
- [x] Co-op Scaling (`tier3_gameplay_scenarios.test.ts`, `tier4_adversarial.test.ts`)
- [x] World Zones & Puzzles (`tier2_contracts.test.ts`, `tier3_gameplay_scenarios.test.ts`, `tier4_adversarial.test.ts`)
- [x] Interactive Skill Trees (`tier2_contracts.test.ts`)
