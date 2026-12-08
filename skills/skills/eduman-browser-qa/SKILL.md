---
name: eduman-browser-qa
description: Verify EduMan user journeys in a real browser, focusing on functional behavior, responsive UI, accessibility, role permissions, tenant isolation, console errors, and failed network requests.
---

# EduMan Browser QA

Use this skill when a browser automation or browser-inspection tool is genuinely available.

## Preconditions

- Identify the actual running app URL and test environment.
- Confirm test accounts and test data are synthetic.
- Never use real student/parent data for automated tests.
- Do not send real SMS/email during tests.
- If no browser tool is available, say so and provide a manual test plan; do not pretend to browse.

## Workflow

1. Read the relevant feature acceptance criteria and role matrix.
2. Identify the user role, institute, and test records for each scenario.
3. Start at the app entry point and verify navigation.
4. Exercise the complete user journey, including invalid input and recovery.
5. Inspect browser console and network failures when DevTools access exists.
6. Check keyboard navigation, focus, labels, and narrow-screen layout.
7. Attempt only authorized negative tests using synthetic accounts (for example, verify that a parent cannot access another parent's student).
8. Capture concise evidence: route, role, action, expected result, actual result.
9. Report defects with severity, reproducible steps, and likely affected area.
10. After a fix, rerun the failing test and nearby regression cases.

## Required report

- Environment and URL.
- Tool actually used.
- Scenarios executed.
- Pass/fail per scenario.
- Console/network findings if inspected.
- Screenshots or traces only if actually captured.
- Tests not run and why.
- Bugs ranked by severity.

Never mark a test as passed based only on visual appearance. Assert the underlying result.
