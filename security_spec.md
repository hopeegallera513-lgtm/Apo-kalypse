# Apo-Kalypse Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Owner-Only Profile Isolation**: A `UserProfile` document at `/users/{userId}` can only be read or written by the authenticated, email-verified user whose `request.auth.uid == userId` and `data.ownerId == userId`. No blanket list queries on `/users` are permitted.
2. **PII Exclusion**: `UserProfile` and `BuildPreset` never store email addresses, phone numbers, or street addresses (`displayName` is stripped of `@...` and bounded to 1–80 chars).
3. **Master Gate on Subcollections**: `/users/{userId}/presets/{presetId}` documents can only be created when the parent `/users/{userId}` document exists and is owned by `request.auth.uid`.
4. **Volumetric & Type Bounds**:
   - All path IDs (`userId`, `presetId`, `ownerId`, `slotId`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` chars.
   - Arrays are strictly capped: `unlockedRunes <= 42`, `weapons <= 32`, `artifacts <= 60`, `dailyQuests <= 5`.
   - Strings (`displayName <= 80`, `equippedWeapon <= 64`, `dailyQuestDate <= 20`, preset `name <= 40`) have explicit `.size()` constraints.
   - Numeric counters cannot be negative (`bankedExp >= 0`, `apoShards >= 0`, `radiantShards >= 0`, `shakeStrength` in `0..1`, `masteryRank` in `1..50`).
5. **Temporal & Immutability Integrity**:
   - `createdAt` must equal `request.time` on `create` and must remain unchanged (`incoming().createdAt == existing().createdAt`) on `update`.
   - `ownerId` (and `slotId` on presets) are immutable after creation.
   - `updatedAt` must equal `request.time` on both `create` and `update`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Cross-Owner Profile Read (`GET /users/victimUid` as `attackerUid`)**: Fails `isVerifiedOwner(userId)`.
2. **Identity Spoofing on Create (`POST /users/attackerUid` with `ownerId: "victimUid"`)**: Fails `data.ownerId == request.auth.uid`.
3. **Ghost / Shadow Field Injection (`{ ..., isAdmin: true }` on create or update)**: Fails `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
4. **Email-Unverified Write (`request.auth.token.email_verified == false`)**: Fails `isVerifiedUser()`.
5. **Top-Level Users Collection Scraping (`LIST /users`)**: Explicitly denied (`allow list: if false`).
6. **ID Poisoning (`PUT /users/attackerUid/presets/slot_0$$$invalid...1500chars`)**: Fails `isValidId(presetId)`.
7. **Array Exhaustion ("Denial of Wallet") (`weapons` array with 33+ items or `artifacts` with 61+ items)**: Fails `data.weapons.size() <= 32` / `data.artifacts.size() <= 60`.
8. **Type Poisoning (`bankedExp: "999999"` string instead of number, or `unlockedRunes: [123]`)**: Fails `is number` / `unlockedRunes[0] is string`.
9. **Out-of-Range Stat Tampering (`masteryRank: 999` or `apoShards: -50` or `shakeStrength: 5`)**: Fails numeric bounds (`1..50`, `>= 0`, `0..1`).
10. **Immutable Field Overwrite (`UPDATE` attempting to change `ownerId` or `createdAt`)**: Fails `incoming().ownerId == existing().ownerId` and `affectedKeys().hasOnly(...)`.
11. **Client-Forged Timestamp (`createdAt: Timestamp(2020-01-01)` or `updatedAt: Timestamp(2099-01-01)`)**: Fails `== request.time`.
12. **Orphaned Subcollection Preset (`CREATE /users/uid/presets/slot_0` when `/users/uid` does not exist)**: Fails Master Gate `exists(/databases/$(database)/documents/users/$(userId))`.
