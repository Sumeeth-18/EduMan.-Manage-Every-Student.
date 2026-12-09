import { z } from 'zod';

export const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
export const CODE_REGEX = /^[A-Z0-9-]{2,40}$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidHttpUrl(url: string): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeOrgCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function sanitizeId(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 128);
}

/**
 * Decimal-safe currency conversion from INR string/number (e.g. "1250.50") to integer paise (125050).
 * Rejects floating-point drift using exact string parsing where possible.
 */
export function rupeesToPaise(input: string | number): number {
  const str = typeof input === 'number' ? input.toFixed(2) : input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    throw new Error('Enter a valid non-negative INR amount with up to 2 decimal places.');
  }
  const [wholePart, fracPart = ''] = str.split('.');
  const whole = Number.parseInt(wholePart, 10);
  const paise = Number.parseInt((fracPart + '00').slice(0, 2), 10);
  const total = whole * 100 + paise;
  if (!Number.isSafeInteger(total) || total < 0 || total > 100_000_000) {
    throw new Error('INR amount exceeds allowed safety bounds.');
  }
  return total;
}

export function paiseToInr(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  const formattedWhole = rupees.toLocaleString('en-IN');
  return rem === 0
    ? `${sign}₹${formattedWhole}`
    : `${sign}₹${formattedWhole}.${String(rem).padStart(2, '0')}`;
}

export interface LedgerCalcInput {
  baseAmountPaise: number;
  discountPaise: number;
  scholarshipPaise: number;
  finePaise: number;
  paidAmountPaise: number;
  dueDate: string;
  todayIso?: string;
}

export interface LedgerCalcResult {
  netAmountPaise: number;
  paidAmountPaise: number;
  balancePaise: number;
  status: 'unpaid' | 'partial' | 'settled' | 'overdue';
  remindersPaused: boolean;
}

export function calculateLedgerTotals(input: LedgerCalcInput): LedgerCalcResult {
  const base = Math.max(0, Math.round(input.baseAmountPaise));
  const discount = Math.max(0, Math.round(input.discountPaise));
  const scholarship = Math.max(0, Math.round(input.scholarshipPaise));
  const fine = Math.max(0, Math.round(input.finePaise));
  const paid = Math.max(0, Math.round(input.paidAmountPaise));

  const netAmountPaise = Math.max(0, base - discount - scholarship + fine);
  const balancePaise = Math.max(0, netAmountPaise - paid);
  const today = input.todayIso ?? new Date().toISOString().slice(0, 10);

  let status: LedgerCalcResult['status'];
  if (balancePaise === 0) {
    status = 'settled';
  } else if (paid > 0) {
    status = input.dueDate < today ? 'overdue' : 'partial';
  } else {
    status = input.dueDate < today ? 'overdue' : 'unpaid';
  }

  return {
    netAmountPaise,
    paidAmountPaise: paid,
    balancePaise,
    status,
    remindersPaused: balancePaise === 0,
  };
}

export function computeExamGrade(marksObtained: number, maxMarks: number, passMarks: number): string {
  if (maxMarks <= 0) return 'N/A';
  if (marksObtained < passMarks) return 'Fail';
  const pct = (marksObtained / maxMarks) * 100;
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  return 'D';
}

export const instituteCreateSchema = z.object({
  name: z.string().trim().min(2).max(140),
  orgCode: z.string().trim().min(3).max(32).regex(/^[A-Z0-9-]+$/),
  branchName: z.string().trim().min(1).max(120),
  sessionLabel: z.string().trim().min(1).max(64),
  phone: z.string().trim().max(32).optional().default(''),
  email: z.string().trim().max(200).optional().default(''),
  address: z.string().trim().max(280).optional().default(''),
});

export const branchCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(2).max(32).regex(/^[A-Z0-9-]+$/),
  address: z.string().trim().max(240).optional().default(''),
  phone: z.string().trim().max(32).optional().default(''),
  headName: z.string().trim().max(120).optional().default(''),
});

export const inviteCreateSchema = z.object({
  email: z.string().trim().email().max(200),
  displayName: z.string().trim().min(1).max(120),
  role: z.enum(['admin', 'manager', 'teacher', 'parent', 'accountant', 'receptionist', 'custom']),
  customRoleId: z.string().trim().max(128).optional(),
});

export const studentCreateSchema = z.object({
  studentCode: z.string().trim().min(2).max(40).regex(/^[A-Z0-9-]+$/),
  fullName: z.string().trim().min(1).max(120),
  batchIds: z.array(z.string().max(128)).max(20),
  guardianName: z.string().trim().max(120).optional().default(''),
  guardianContact: z.string().trim().max(200).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

export const homeworkCreateSchema = z.object({
  type: z.enum(['homework', 'study_material']),
  title: z.string().trim().min(1).max(140),
  batchId: z.string().trim().min(1).max(128),
  subject: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(1000),
  dueDate: z.string().trim().regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional().default(''),
  resourceUrl: z
    .string()
    .trim()
    .max(400)
    .refine((val) => val === '' || isValidHttpUrl(val), {
      message: 'Resource URL must begin with https://',
    })
    .optional()
    .default(''),
});

export const feePaymentCreateSchema = z.object({
  ledgerId: z.string().trim().min(1).max(128),
  amountRupees: z.string().trim().min(1),
  method: z.enum(['cash', 'upi', 'bank_transfer', 'cheque', 'other']),
  externalRef: z.string().trim().max(120).optional().default(''),
  entryType: z.enum(['payment', 'correction', 'void', 'refund']),
  reason: z.string().trim().max(240).optional().default(''),
  paidDate: z.string().trim().regex(ISO_DATE_REGEX),
});
