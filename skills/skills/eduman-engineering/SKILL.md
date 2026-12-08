---
name: eduman-engineering
description: Implement EduMan features with strict tenant isolation, server-side authorization, explicit domain rules, maintainable TypeScript, migration safety, and evidence-based verification.
---

# EduMan Engineering

## Before implementation

- Read product scope, architecture decisions, engineering standards, and security baseline.
- Inspect the current codebase and existing conventions.
- Identify tenant-owned entities, user roles, relationships, and data sensitivity.
- Define acceptance criteria and tests before changing code.

## Implementation rules

- All authorization decisions happen on the server.
- Scope every tenant-owned query by an authorized institute context.
- Validate ownership of related entities, not just the primary record.
- Validate input at trust boundaries.
- Use transactions for atomic multi-record changes.
- Keep money arithmetic decimal-safe.
- Use migrations for schema changes.
- Add audit events for sensitive changes.
- Keep UI states explicit and accessible.
- Prefer the smallest complete implementation over a large scaffold.

## Verification

Run relevant type checks, lint, unit/integration tests, and build checks after the final edit. For Worker deployment targets, verify the actual Worker build/runtime—not just the Next.js build.

## Report honestly

List exact files changed, checks executed, results, and anything not verified. Never invent test output or claim production readiness without evidence.
