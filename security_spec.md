# EduMan. Security Specification (Phase 0 Security TDD)

## 1. Non-Negotiable Data Invariants
1. **Strict Tenant Isolation (`organisationId`)**: Every institute-owned record resides under `/institutes/{instituteId}/...`, carries matching `organisationId == instituteId`, and is denied unless the caller holds an active membership in `/institutes/{instituteId}/members/{uid}` or verified Super Admin status.
2. **Server-Enforced RBAC & Custom Role Ceiling**: Roles (`owner`, `admin`, `manager`, `teacher`, `parent`, `accountant`, `receptionist`, `custom`) and `permissions` are validated on every read/write. Custom roles can only draw from the predefined permission allowlist and cannot self-escalate.
3. **First-Class Verified Parent–Student Links**: Parents may never self-link to a student or read unlinked children. Every link requires an authorised staff-created `ParentStudentLink` record with `verificationStatus == 'verified'`, explicit DPDP consent capture, and atomic sync of `linkedParentUids` (instant revocation removes UID access immediately).
4. **Attendance Review Gate**: Unreviewed attendance remains `draft`; parents can never read `draft` attendance entries. Post-finalisation corrections require explicit permission, a captured reason, and an immutable audit log entry.
5. **Exam Publication Gate**: Parents can only read `examMarks` where `published == true` and their UID is in `linkedParentUids`.
6. **External Fee & Audit Integrity**: EduMan never processes money. Fee ledgers track amounts in integer paise; payment voids/corrections/refunds require finance permission, a reason, and an audit log; `auditLogs` are strictly append-only (`update` and `delete` denied for everyone).
7. **PII Isolation & Verified Email**: `userProfiles` and `userMemberships` are readable only by the owning `uid` or Super Admin. All standard writes require `request.auth.token.email_verified == true` and `createdAt == request.time` / `updatedAt == request.time`.

## 2. The "Dirty Dozen" Negative Security Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read or write to `/institutes/{instA}/students/{s1}`.
2. User A attempting to create or read `/userProfiles/{userB}`.
3. Cross-tenant ID forging: Active member of `instA` attempting to create `/institutes/{instA}/students/{s1}` with `organisationId: "instB"` or read `/institutes/{instB}/students/{s2}`.
4. Path ID poisoning: Injecting an invalid/oversized 200-char ID into `{studentId}`.
5. Shadow-field mass assignment: Parent creating a `parentQueries` document with an extra `{ isAdmin: true }` or `{ status: "resolved" }` field.
6. Self-escalation: Member updating their own `/institutes/{instA}/members/{uid}` document to change `role` to `"owner"` or add `"fees.collect"` to `permissions`.
7. Unlinked parent read: Verified parent in `instA` attempting `list` or `get` on `/institutes/{instA}/students` without `request.auth.uid in resource.data.linkedParentUids`.
8. Draft attendance leak: Verified linked parent reading `/institutes/{instA}/attendanceEntries/{entry}` while `sessionStatus == "draft"`.
9. Unpublished marks leak: Verified linked parent reading `/institutes/{instA}/examMarks/{mark}` while `published == false`.
10. Role boundary breach: Teacher attempting to write `/institutes/{instA}/feeLedgers/{l1}` or `/institutes/{instA}/feePayments/{p1}`.
11. Audit tampering: Owner or Admin attempting to `update` or `delete` `/institutes/{instA}/auditLogs/{log1}`.
12. Timestamp/Owner immutability bypass: Admin attempting to backdate `createdAt` or change `ownerUid` on `/institutes/{instA}`.
