# Security Specification: Kingdom Clash Cloud Save

## 1. Data Invariants
1. Every document in `/villageSaves/{userId}` belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId` and `request.resource.data.ownerId == request.auth.uid`.
2. `ownerId` and `createdAt` are immutable after document creation.
3. `createdAt` (on create) and `updatedAt` (on create and update) MUST equal `request.time`.
4. All numeric game counters (`townHallLevel`, `gold`, `elixir`, `trophies`, `totalWins`, `totalStars`, `gridSize`, `version`, `lastSavedAt`, `nextRaidAt`) are type-checked and bounded to valid ranges.
5. `buildings` (1..500), `trainingQueue` (0..150), and `defenseLog` (0..12) lists are strictly size-capped, and `buildings[0]` is verified as a map.
6. Collection `list` queries on `/villageSaves` are completely disabled (`allow list: if false`) so no user can enumerate or scrape other players' saves.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read/write**: `auth == null` reading or writing `/villageSaves/userA`.
2. **Unverified email write**: `auth.token.email_verified == false` attempting to create/update `/villageSaves/userA`.
3. **Cross-user get**: `userB` reading `/villageSaves/userA`.
4. **Collection list scraping**: Any user calling `list` on `/villageSaves`.
5. **Identity spoofing on create**: `userA` writing `/villageSaves/userA` with `ownerId: "userB"`.
6. **Shadow/ghost field injection**: Payload includes undeclared `isAdmin: true` or `unlimitedGems: 999999`.
7. **ID poisoning**: Document path `/villageSaves/bad$id!...` failing `isValidId(userId)`.
8. **Client-forged timestamps**: `createdAt` or `updatedAt` set to a client `Date` instead of `request.time`.
9. **Immutable field tampering on update**: Changing `ownerId` or `createdAt` during an update.
10. **Denial-of-Wallet oversized array**: `buildings` array with > 500 items or `defenseLog` with > 12 items.
11. **Value poisoning / out-of-range Town Hall**: `townHallLevel: 999` or negative `gold: -500`.
12. **Type confusion**: Passing a string into `buildings` or an oversized `displayName` (> 80 chars).
