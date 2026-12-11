# Security Specification — NOTHING AI Firestore Rules

## 1. Data Invariants
1. A user profile at `/users/{userId}` can only be read, created, updated, or deleted by the authenticated owner (`request.auth.uid == userId`) with a verified email (`request.auth.token.email_verified == true` for writes).
2. No user can list `/users` or read another user's profile, email, conversations, messages, or gallery images.
3. Every conversation at `/users/{userId}/conversations/{conversationId}` must have `ownerId == request.auth.uid` and `id == conversationId`, with immutable `ownerId`, `id`, and `createdAt`.
4. Every message at `/users/{userId}/conversations/{conversationId}/messages/{messageId}` must verify that the parent conversation exists and is owned by `request.auth.uid` (Master Gate), and must enforce `ownerId == request.auth.uid` and bounded array sizes (`sources.size() <= 20`, `attachments.size() <= 10`).
5. Every gallery item at `/users/{userId}/gallery/{imageId}` must enforce `ownerId == request.auth.uid`, `imageDataUrl.size() <= 750000`, and immutable `createdAt == request.time` on creation.
6. All document IDs (`userId`, `conversationId`, `messageId`, `imageId`) must match `^[a-zA-Z0-9_-]+$` and stay within `1..128` characters.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-User Profile Read**: Authenticated User A attempts `get` on `/users/userB`.
2. **User Collection Enumeration**: Authenticated User A attempts `list` on `/users`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts `create` on `/users/userA`.
4. **Shadow Field Injection (User)**: User A attempts `create` on `/users/userA` with an extra `isAdmin: true` field.
5. **Identity Spoofing (Conversation)**: User A attempts `create` on `/users/userA/conversations/conv1` with `ownerId: "userB"`.
6. **Path ID Poisoning**: User A attempts `create` on `/users/userA/conversations/bad/..id` or a 300-char ID.
7. **Timestamp Forgery**: User A attempts `create` on `/users/userA/conversations/conv1` with `createdAt` set to a past client timestamp instead of `request.time`.
8. **Immutable Owner Tampering**: User A attempts `update` on `/users/userA/conversations/conv1` changing `ownerId` or `createdAt`.
9. **Orphaned Message Write**: User A attempts `create` on `/users/userA/conversations/nonexistent/messages/msg1`.
10. **Array Exhaustion Attack**: User A attempts `create` on a message with 50 items in `sources` or a non-map element at `sources[0]`.
11. **Oversized Content / Payload Bomb**: User A attempts `create` on `/users/userA/gallery/img1` with `imageDataUrl` exceeding 750,000 characters or `title` exceeding 200 characters.
12. **Cross-User List Scraping**: User A attempts `list` on `/users/userB/conversations` or `/users/userB/gallery`.
