# Project: Apo-kalypse Feature Wiring & Integration

## Architecture
- **Frontend / UI**: React + TypeScript + Vite (`src/App.tsx`, `src/components/`)
- **Game Engine**: Three.js custom engine (`src/game/GameEngine.ts`, `src/game/CameraController.ts`, `src/game/fxPool.ts`, `src/game/layerBloomPass.ts`, `src/game/dynamicResolution.ts`)
- **Combat & Progression**: `src/game/combat.ts`, `src/game/combat/inputBuffer.ts`, `src/game/waves.ts`, `src/game/spireRewards.ts`, `src/game/rpg.ts`
- **World & Multiplayer**: `src/world/zoneRegistry.ts`, `src/game/puzzleState.ts`, `src/game/coopScaling.ts`, `src/multiplayer/MultiplayerClient.ts`
- **Mobile**: Capacitor Android (`capacitor.config.ts`, `android/`)

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | DynamicResolutionScaler | Wire `DynamicResolutionScaler` (`IDynamicResolution`) into `KidapawanGameEngine` frame loop & `resize()` | M1 | survey_1 |
| 2 | Quality Tier Wiring | Wire `fxPool.setLodLevel(tier)` & `layerBloomPass.setQualityTier(tier)` to Settings selector & DRS tier changes | M1 | survey_1 |
| 3 | Camera Math | Integrate `cameraMath.ts` (`dampVector3`) into `CameraController.ts` or remove if superseded | M1 | survey_1 |
| 4 | Touch Input Buffering | Wire `InputBuffer.consume()` from `TouchControls.tsx` / `InputBuffer` into `GameEngine.ts` combat/animation window | M2 | survey_1 |
| 5 | Elemental Reactions | Wire `resolveElementalReaction(primer, trigger)` into `GameEngine.ts` elemental detonation/hit resolution | M3 | survey_2 |
| 6 | Spire Rewards | Track per-wave time & wire `getWaveSpireTier(timeRemaining, duration)` into wave-clear reward & HUD flow | M3 | survey_2 |
| 7 | Co-op Scaling | Wire `getCoopRaidScale(playerCount)` into `GameEngine.ts` `spawnEnemySpec` for active multiplayer scaling | M3 | survey_2 |
| 8 | World Zones & Puzzles | Replace unused imports in `App.tsx` (`createPuzzleObject`, `getCoopBossScale`, `BiomeKey`, `getZoneMetadata`) with real state/UI wiring | M4 | survey_3 |
| 9 | Interactive Skill Trees | Upgrade `CharacterMenu.tsx` `skills` tab to interactive, persisted skill tree in `RpgState` with `computeStats` bonuses | M4 | survey_3 |
| 10 | Lint, Build & Android Sync | Run `npm install`, `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), `npx cap sync android` | M4 | survey_3 |
| 11 | E2E Verification & Hardening | Opaque-box E2E test suite (Tiers 1–4) + Final Milestone pass + Tier 5 adversarial hardening | Final | dual_track |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Phase 1: Rendering, Timestep & Camera Math | `DynamicResolutionScaler`, `setQualityTier`, `cameraMath.ts` / `CameraController.ts` | none | DONE |
| M2 | Phase 2: Touch Input Buffering | `TouchControls.tsx`, `inputBuffer.ts`, `GameEngine.ts` consume/flush path | M1 | DONE |
| M3 | Phase 3: Combat Reactions, Spire Rewards & Co-op Scaling | `resolveElementalReaction`, `getWaveSpireTier`, `getCoopRaidScale` in `GameEngine.ts` | M2 | DONE |
| M4 | Phase 4 & 5: Dead Imports, Zones/Puzzles, Skill Trees, Build & Android Sync | `App.tsx`, `puzzleState.ts`, `zoneRegistry.ts`, `CharacterMenu.tsx`, `rpg.ts`, `npm run lint/build`, `cap sync android` | M3 | IN_PROGRESS |
| E2E | E2E Testing Track | Requirement-driven opaque-box E2E test suite (Tiers 1–4) + `TEST_READY.md` | none | IN_PROGRESS |
| Final | Final Milestone | Pass 100% E2E tests (Tiers 1–4) + Tier 5 adversarial hardening | M4, E2E | PLANNED |

## Interface Contracts
- `KidapawanGameEngine.setQualityTier(tier: QualityTier): void` — updates `fxPool.setLodLevel(tier)`, `charBloomPass.setQualityTier(tier)`, `fxBloomPass.setQualityTier(tier)`.
- `KidapawanGameEngine.bufferInput(action: BufferedActionType): void` (or `InputBuffer` inside `GameEngine`) — consumed in `stepPhysics(dt)` when `phase === 'playing'`.
- `KidapawanGameEngine.setCoopPlayerCount(count: number): void` — clamps `1..4` and applies `getCoopRaidScale(count)` in `spawnEnemySpec`.
- `RpgState.unlockedSkills?: string[]` — persisted in `RpgState`, unlocked via pure helper enforcing tier prerequisites, applied in `computeStats(rpg, loadout)`.

## Code Layout
- `src/App.tsx`: Top-level React app, HUD, modals, Settings, `CharacterMenu` host
- `src/components/`: UI components (`TouchControls.tsx`, `CharacterMenu.tsx`, etc.)
- `src/game/`: Core engine (`GameEngine.ts`), rendering, combat, waves, RPG, puzzles
- `src/world/`: World zone registry (`zoneRegistry.ts`)
- `src/multiplayer/`: Multiplayer client (`MultiplayerClient.ts`)
- `android/`: Capacitor Android project
