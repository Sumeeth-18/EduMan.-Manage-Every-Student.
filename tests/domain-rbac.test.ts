import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  formatRoleLabel,
  getDefaultPermissionsForRole,
  hasPermission,
  isStaffRole,
  sanitizeCustomRolePermissions,
} from '../src/lib/rbac.ts';
import {
  calculateLedgerTotals,
  computeExamGrade,
  feePaymentCreateSchema,
  homeworkCreateSchema,
  isValidHttpUrl,
  normalizeOrgCode,
  paiseToInr,
  rupeesToPaise,
} from '../src/lib/validation.ts';

test('RBAC: parent has zero staff permissions and suspended members are denied', () => {
  const parentPerms = getDefaultPermissionsForRole('parent');
  assert.equal(parentPerms.length, 0);
  assert.equal(isStaffRole('parent'), false);
  assert.equal(isStaffRole('teacher'), true);

  assert.equal(
    hasPermission({ role: 'parent', permissions: ['fees.collect'], status: 'active' }, 'fees.collect', false),
    true,
  );
  assert.equal(
    hasPermission({ role: 'parent', permissions: parentPerms, status: 'active' }, 'students.write', false),
    false,
  );
  assert.equal(
    hasPermission({ role: 'owner', permissions: ['institute.manage'], status: 'suspended' }, 'institute.manage', false),
    false,
  );
  assert.equal(hasPermission(null, 'institute.manage', true), true);
  assert.equal(formatRoleLabel('custom', 'Academic Coordinator'), 'Academic Coordinator');
});

test('RBAC: custom role sanitization prevents privilege escalation beyond delegator scope', () => {
  const teacherDelegator = {
    role: 'teacher' as const,
    permissions: getDefaultPermissionsForRole('teacher'),
    isSuperAdmin: false,
  };

  const sanitized = sanitizeCustomRolePermissions(
    ['attendance.take', 'fees.correct_void', 'members.manage', 'nonexistent.perm'],
    teacherDelegator,
  );

  assert.deepEqual(sanitized, ['attendance.take']);

  const ownerGranted = sanitizeCustomRolePermissions(
    ['attendance.take', 'fees.correct_void', 'unknown.perm'],
    { role: 'owner', permissions: [], isSuperAdmin: false },
  );
  assert.deepEqual(ownerGranted, ['attendance.take', 'fees.correct_void']);
});

test('Fees: decimal-safe rupeesToPaise avoids floating-point drift and ledger calculations stop reminders on settlement', () => {
  assert.equal(rupeesToPaise('19.99'), 1999);
  assert.equal(rupeesToPaise('1250.50'), 125050);
  assert.equal(rupeesToPaise('0'), 0);
  assert.equal(paiseToInr(125050), '₹1,250.50');
  assert.equal(paiseToInr(50000), '₹500');
  assert.throws(() => rupeesToPaise('-10'));
  assert.throws(() => rupeesToPaise('12.345'));

  const partial = calculateLedgerTotals({
    baseAmountPaise: 500000,
    discountPaise: 50000,
    scholarshipPaise: 50000,
    finePaise: 25000,
    paidAmountPaise: 200000,
    dueDate: '2099-12-31',
    todayIso: '2026-12-08',
  });
  assert.equal(partial.netAmountPaise, 425000);
  assert.equal(partial.balancePaise, 225000);
  assert.equal(partial.status, 'partial');
  assert.equal(partial.remindersPaused, false);

  const overdue = calculateLedgerTotals({
    baseAmountPaise: 100000,
    discountPaise: 0,
    scholarshipPaise: 0,
    finePaise: 0,
    paidAmountPaise: 20000,
    dueDate: '2026-12-01',
    todayIso: '2026-12-08',
  });
  assert.equal(overdue.status, 'overdue');
  assert.equal(overdue.remindersPaused, false);

  const settled = calculateLedgerTotals({
    baseAmountPaise: 100000,
    discountPaise: 10000,
    scholarshipPaise: 0,
    finePaise: 0,
    paidAmountPaise: 90000,
    dueDate: '2026-12-01',
    todayIso: '2026-12-08',
  });
  assert.equal(settled.balancePaise, 0);
  assert.equal(settled.status, 'settled');
  assert.equal(settled.remindersPaused, true);
});

test('Validation: URL safety, exam grading, and external fee payment method schema', () => {
  assert.equal(isValidHttpUrl('https://ncert.nic.in/textbook.pdf'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpUrl('http://insecure.example.com'), false);
  assert.equal(isValidHttpUrl('data:text/html,<script>alert(1)</script>'), false);

  const badHw = homeworkCreateSchema.safeParse({
    type: 'homework',
    title: 'Algebra Sheet',
    batchId: 'b1',
    subject: 'Maths',
    description: 'Solve chapter 3',
    resourceUrl: 'javascript:alert(1)',
  });
  assert.equal(badHw.success, false);

  const validPayment = feePaymentCreateSchema.safeParse({
    ledgerId: 'l1',
    amountRupees: '1500.00',
    method: 'upi',
    entryType: 'payment',
    paidDate: '2026-12-08',
  });
  assert.equal(validPayment.success, true);

  assert.equal(normalizeOrgCode('  apex tuition 2026! '), 'APEX-TUITION-2026');
  assert.equal(computeExamGrade(92, 100, 35), 'A+');
  assert.equal(computeExamGrade(30, 100, 35), 'Fail');
});

test('Security Rules & Blueprint Audit: enforces default deny, verified email, parent scope, and non-destructive financial trails', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /request\.auth\.uid in existing\(\)\.linkedParentUids/);
  assert.match(rules, /existing\(\)\.sessionStatus == 'finalized'/);
  assert.match(rules, /existing\(\)\.published == true/);
  assert.match(rules, /match \/feeLedgers\/\{ledgerId\}[\s\S]*allow delete: if false;/);
  assert.match(rules, /match \/feePayments\/\{paymentId\}[\s\S]*allow delete: if false;/);
  assert.match(rules, /match \/auditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
  assert.equal(rules.includes('allow read, write: if true'), false);
});
