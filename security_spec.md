# GOP GOP AI Security Specification

## 1. Data Invariants
1. **Owner-Isolated Profiles (`/users/{userId}`)**: A user profile document can only be read, created, or updated by the authenticated user whose `request.auth.uid == userId` and `data.uid == request.auth.uid`. Blanket listing of `/users` is denied.
2. **Owner-Scoped Conversations (`/conversations/{conversationId}`)**: A conversation can only be read, listed, created, updated, or deleted when `resource.data.userId == request.auth.uid` (or `incoming().userId == request.auth.uid` on create), with immutable `userId` and `createdAt`.
3. **Master-Gated Messages (`/conversations/{conversationId}/messages/{messageId}`)**: A message can only exist inside an existing parent `/conversations/{conversationId}` owned by `request.auth.uid`, and its `conversationId` field must match the path `{conversationId}`. Creating a message must atomically sync `updatedAt == request.time` on the parent conversation via `getAfter(...)`.
4. **Owner-Scoped Studio Creations (`/creations/{creationId}`)**: Saved studio outputs (translations, study notes, storyboards, prompts) can only be read, listed, created, or deleted by the owning `request.auth.uid`, with strict size limits preventing base64 blob storage in Firestore.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated profile read**: `GET /users/userA` with `auth == null`.
2. **Cross-user profile read (PII leak)**: `GET /users/userA` signed in as `userB`.
3. **Profile list scraping**: `LIST /users` signed in as `userA`.
4. **Ghost field injection on profile create**: `CREATE /users/userA` with `{ uid: "userA", ..., isAdmin: true }`.
5. **Identity spoofing on conversation create**: `CREATE /conversations/c1` signed in as `userB` with `{ userId: "userA", ... }`.
6. **Client-forged timestamp on conversation create**: `CREATE /conversations/c1` with `createdAt: "2020-01-01T00:00:00Z"` instead of server `request.time`.
7. **Unscoped conversation list query**: `LIST /conversations` without `where("userId", "==", auth.uid)`.
8. **Owner reassignment on conversation update**: `UPDATE /conversations/c1` changing `userId` from `userA` to `userB`.
9. **Path ID poisoning**: `CREATE /conversations/bad$id/messages/m1` with non-alphanumeric characters or >128 char ID.
10. **Orphaned message write**: `CREATE /conversations/nonexistent/messages/m1` where parent conversation does not exist.
11. **Cross-user message injection**: `CREATE /conversations/convOwnedByA/messages/m1` signed in as `userB`.
12. **Oversized payload / Denial of Wallet**: `CREATE /conversations/c1/messages/m1` with `content` > 24,000 characters or `lastMessagePreview` > 240 characters.

## 3. Relationship Mapping
- `/users/{userId}`: Standalone owner-private PII profile.
- `/conversations/{conversationId}`: Master source of truth for chat ownership (`userId`).
- `/conversations/{conversationId}/messages/{messageId}`: Child subcollection gated by parent `/conversations/{conversationId}` via `get()` and `getAfter()`.
- `/creations/{creationId}`: Owner-scoped studio creations.
