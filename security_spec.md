# TYPE STRIKE Multiplayer — Firestore Security Spec

## Data Invariants
1. **PII Isolation**: User email addresses exist exclusively under `/private_profiles/{uid}` readable and writable only by the owner (`request.auth.uid == uid`). Public `/profiles/{uid}` documents contain zero email, phone, or address fields.
2. **Identity Integrity**: Every user-owned document (`profiles`, `private_profiles`, `leaderboards`, `matches`, `blocks`, `reports`, `recent_players`) validates that the owner/author UID equals `request.auth.uid` on create and remains immutable on update.
3. **Leaderboard Anti-Tamper**: Leaderboard entries are create-only with bounded realistic stat caps (`score <= 250000`, `wpm <= 260`, `accuracy <= 100`, `enemiesDestroyed <= 1000`), strict regex date/week keys, and cannot be edited or spoofed by other players.
4. **Friendships**: Requests involve exactly two distinct participant UIDs inside a bounded 2-element list. Only the recipient can accept or reject a pending request; either participant can delete the friendship.
5. **Blocks, Reports, and Recent Players**: Strictly owner-scoped on read and write. Reports are create-only and cannot be read/enumerated by arbitrary users.

## Dirty Dozen Malicious Payloads (All Must Be Denied)
1. **Spoofed Profile Owner**: `POST /profiles/alice` with `uid: "bob"` as `alice`.
2. **Shadow Field Injection on Profile**: `POST /profiles/alice` adding `isAdmin: true`.
3. **PII Leak Read**: `GET /private_profiles/alice` as `bob`.
4. **Fake Leaderboard Score Overflow**: `POST /leaderboards/x` with `score: 999999999`.
5. **Fake Leaderboard WPM Bot**: `POST /leaderboards/x` with `wpm: 999`.
6. **Impersonated Leaderboard Entry**: `POST /leaderboards/x` with `ownerUid: "bob"` as `alice`.
7. **Leaderboard Tamper Update**: `PATCH /leaderboards/x` changing `score`.
8. **Self-Friend Request**: `POST /friendships/a_a` with `requesterUid == recipientUid`.
9. **Requester Self-Accepting Request**: `PATCH /friendships/a_b` changing `status` to `accepted` as `requesterUid`.
10. **Unauthorized Match History Read**: `GET /matches/m1` where `ownerUid != request.auth.uid`.
11. **ID Poisoning**: `POST /profiles/<1500 char string>` violating `isValidId()`.
12. **Unverified Email Mutation**: Any write with `request.auth.token.email_verified == false`.
