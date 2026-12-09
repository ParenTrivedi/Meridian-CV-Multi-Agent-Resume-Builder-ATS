# Meridian CV Security Specification (Firestore Rules)

## 1. Data Invariants
1. Every document under `/users/{userId}/...` belongs strictly to `userId == request.auth.uid` with `request.auth.token.email_verified == true`.
2. `ownerId` is immutable after creation (`incoming().ownerId == existing().ownerId`) and must equal `request.auth.uid`.
3. `createdAt` is immutable after creation and validated against `request.time`. `updatedAt` is validated against `request.time` on create and update.
4. Subcollection `/users/{userId}/resumes/{resumeId}/versions/{versionId}` verifies parent `/users/{userId}/resumes/{resumeId}` exists and belongs to `userId`.
5. All document IDs match `^[a-zA-Z0-9_\\-]+$` (`<= 128` chars), and every string/list field has explicit `.size()` bounds.
6. Updates use strict `affectedKeys().hasOnly(...)` action allowlists and call the entity `isValid*` validator first.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read/write to `/users/u1/resumes/r1` -> `PERMISSION_DENIED`.
2. Authenticated user `u2` reading or listing `/users/u1/resumes` -> `PERMISSION_DENIED`.
3. Unverified email (`email_verified: false`) writing `/users/u1/resumes/r1` -> `PERMISSION_DENIED`.
4. Shadow field injection (`isAdmin: true`, `ghostField: 1`) on `/users/u1/resumes/r1` create -> `PERMISSION_DENIED`.
5. Identity spoofing (`ownerId: 'u2'` when `auth.uid == 'u1'`) on create -> `PERMISSION_DENIED`.
6. Modifying immutable `ownerId` or `createdAt` on resume update -> `PERMISSION_DENIED`.
7. Client-forged timestamp (`updatedAt: '2020-01-01'`) instead of `request.time` -> `PERMISSION_DENIED`.
8. Oversized ID (`'a'.repeat(200)`) or invalid characters (`'../hack'`) in `{resumeId}` -> `PERMISSION_DENIED`.
9. Orphaned version snapshot created under non-existent parent resume -> `PERMISSION_DENIED`.
10. Updating an immutable version snapshot (`/versions/{versionId}`) -> `PERMISSION_DENIED`.
11. Invalid application status (`status: 'HiredByMagic'`) or oversized `notes` (`> 4000` chars) -> `PERMISSION_DENIED`.
12. Unscoped `list` query without matching `ownerId == request.auth.uid` -> `PERMISSION_DENIED`.
