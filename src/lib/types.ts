export type ThemePreference = 'light' | 'dark';

export type MemberRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'teacher'
  | 'parent'
  | 'accountant'
  | 'receptionist'
  | 'custom';

export type BaseCustomRole = 'admin' | 'manager' | 'teacher' | 'accountant' | 'receptionist';

export type PlanTier = 'starter_free' | 'growth_inr' | 'multi_branch_pro';

export type PermissionKey =
  | 'institute.manage'
  | 'branches.manage'
  | 'members.manage'
  | 'custom_roles.manage'
  | 'academics.manage'
  | 'students.read'
  | 'students.write'
  | 'parent_links.manage'
  | 'attendance.take'
  | 'attendance.correct_finalized'
  | 'fees.read'
  | 'fees.collect'
  | 'fees.correct_void'
  | 'exams.manage'
  | 'exams.publish'
  | 'timetable.manage'
  | 'homework.manage'
  | 'comms.announce'
  | 'comms.approve_send'
  | 'comms.queries'
  | 'leaves.review'
  | 'reports.view'
  | 'audit.view'
  | 'ai.draft';

export interface PlanDefinition {
  id: PlanTier;
  label: string;
  audience: string;
  monthlyInrLabel: string;
  studentLimitLabel: string;
  branchLimitLabel: string;
  aiDailyLimit: number;
  emailMonthlyLimit: number;
  previewOnly: boolean;
  highlights: string[];
}

export const PLAN_CATALOG: Record<PlanTier, PlanDefinition> = {
  starter_free: {
    id: 'starter_free',
    label: 'Starter Free',
    audience: 'For individual tutors and single-batch centres',
    monthlyInrLabel: '₹0 / month',
    studentLimitLabel: 'Up to 150 active students (Spark quota safe)',
    branchLimitLabel: '1 primary branch',
    aiDailyLimit: 25,
    emailMonthlyLimit: 500,
    previewOnly: false,
    highlights: [
      '100% free core ERP — no card required',
      'Students, attendance, external fee receipts, exams & parent portal',
      'In-app notices & optional AI draft quota (25 drafts/day)',
    ],
  },
  growth_inr: {
    id: 'growth_inr',
    label: 'Growth INR (Preview Only)',
    audience: 'For growing coaching centres and multi-batch institutes',
    monthlyInrLabel: '₹999 / month (Preview)',
    studentLimitLabel: 'Up to 1,000 active students',
    branchLimitLabel: 'Up to 3 branches',
    aiDailyLimit: 100,
    emailMonthlyLimit: 1500,
    previewOnly: true,
    highlights: [
      'Preview-only plan tier for Super Admin planning review',
      'Higher AI draft advisory cap (100 drafts/day)',
      'No live billing or payment gateway connected',
    ],
  },
  multi_branch_pro: {
    id: 'multi_branch_pro',
    label: 'Multi-Branch Pro (Preview Only)',
    audience: 'For multi-branch organisations and larger academies',
    monthlyInrLabel: '₹2,499 / month (Preview)',
    studentLimitLabel: 'Up to 5,000 active students',
    branchLimitLabel: 'Up to 15 branches',
    aiDailyLimit: 250,
    emailMonthlyLimit: 3000,
    previewOnly: true,
    highlights: [
      'Preview-only plan tier for multi-branch capacity planning',
      'Expanded custom role & branch oversight visibility',
      'No live billing or card charges attached',
    ],
  },
};

export interface SuperAdminRecord {
  uid: string;
  email: string;
  displayName: string;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  themePreference: ThemePreference;
  activeInstituteId?: string;
  dpdpNoticeAcceptedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserMembership {
  instituteId: string;
  instituteName: string;
  orgCode: string;
  role: MemberRole;
  customRoleId?: string;
  customRoleName?: string;
  permissions: PermissionKey[];
  status: 'active' | 'suspended';
  inviteId?: string;
  updatedAt?: unknown;
}

export interface Institute {
  id: string;
  name: string;
  orgCode: string;
  ownerUid: string;
  branchName: string;
  sessionLabel: string;
  phone?: string;
  email?: string;
  address?: string;
  planTier: PlanTier;
  aiDailyUsed?: number;
  aiDailyLimit?: number;
  emailMonthlyUsed?: number;
  emailMonthlyLimit?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Branch {
  id: string;
  organisationId: string;
  name: string;
  code: string;
  address?: string;
  phone?: string;
  headName?: string;
  status: 'active' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomRole {
  id: string;
  organisationId: string;
  name: string;
  baseRole: BaseCustomRole;
  permissions: PermissionKey[];
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InstituteMember {
  id: string;
  organisationId: string;
  uid: string;
  email: string;
  displayName: string;
  role: MemberRole;
  customRoleId?: string;
  customRoleName?: string;
  permissions: PermissionKey[];
  department?: string;
  qualification?: string;
  subjects?: string;
  assignedBatchIds?: string[];
  phone?: string;
  status: 'active' | 'suspended';
  inviteId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberInvite {
  id: string;
  organisationId: string;
  instituteName: string;
  orgCode: string;
  email: string;
  displayName: string;
  role: Exclude<MemberRole, 'owner'>;
  customRoleId?: string;
  customRoleName?: string;
  permissions: PermissionKey[];
  invitedByUid: string;
  status: 'pending' | 'claimed' | 'revoked';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Course {
  id: string;
  organisationId: string;
  name: string;
  code: string;
  subjects: string[];
  academicSession: string;
  status: 'active' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Batch {
  id: string;
  organisationId: string;
  name: string;
  courseId?: string;
  courseName: string;
  subject: string;
  branchId?: string;
  branchName?: string;
  teacherUid?: string;
  teacherName: string;
  room?: string;
  scheduleSummary?: string;
  academicSession: string;
  defaultFeePaise: number;
  status: 'active' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Student {
  id: string;
  organisationId: string;
  studentCode: string;
  fullName: string;
  batchIds: string[];
  batchNames: string[];
  branchId?: string;
  guardianName?: string;
  guardianContact?: string;
  linkedParentUids: string[];
  notes?: string;
  status: 'active' | 'inactive';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ParentAccessScope = 'attendance' | 'fees' | 'exams' | 'homework' | 'communication';

export interface ParentStudentLink {
  id: string;
  organisationId: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  parentUid: string;
  parentEmail: string;
  parentName: string;
  relationship: 'mother' | 'father' | 'guardian';
  verificationStatus: 'pending' | 'verified' | 'revoked';
  verifiedByUid: string;
  dpdpConsentCaptured: boolean;
  dpdpConsentMethod?: string;
  scope: ParentAccessScope[];
  revocationReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProfileCorrectionRequest {
  id: string;
  organisationId: string;
  studentId: string;
  studentName: string;
  requestedByUid: string;
  fieldLabel: string;
  proposedValue: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AttendanceMarkStatus = 'present' | 'absent' | 'late';

export interface AttendanceSession {
  id: string;
  organisationId: string;
  batchId: string;
  batchName: string;
  date: string;
  status: 'draft' | 'finalized';
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  reviewedByUid: string;
  reviewedByName: string;
  correctionReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceEntry {
  id: string;
  organisationId: string;
  sessionId: string;
  batchId: string;
  batchName: string;
  date: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  linkedParentUids: string[];
  status: AttendanceMarkStatus;
  sessionStatus: 'draft' | 'finalized';
  remarks?: string;
  markedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FeeLedger {
  id: string;
  organisationId: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  linkedParentUids: string[];
  batchId?: string;
  batchName?: string;
  feeTitle: string;
  baseAmountPaise: number;
  discountPaise: number;
  scholarshipPaise: number;
  finePaise: number;
  netAmountPaise: number;
  paidAmountPaise: number;
  balancePaise: number;
  dueDate: string;
  status: 'unpaid' | 'partial' | 'settled' | 'overdue';
  remindersPaused: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ExternalPaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'cheque' | 'other';
export type FeeEntryType = 'payment' | 'correction' | 'void' | 'refund';

export interface FeePayment {
  id: string;
  organisationId: string;
  ledgerId: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  linkedParentUids: string[];
  receiptNumber: string;
  amountPaise: number;
  method: ExternalPaymentMethod;
  externalRef?: string;
  entryType: FeeEntryType;
  reason?: string;
  recordedByUid: string;
  recordedByName: string;
  paidDate: string;
  createdAt?: unknown;
}

export interface Exam {
  id: string;
  organisationId: string;
  title: string;
  batchId: string;
  batchName: string;
  subject: string;
  examDate: string;
  maxMarks: number;
  passMarks: number;
  published: boolean;
  publishedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExamMark {
  id: string;
  organisationId: string;
  examId: string;
  examTitle: string;
  batchId: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  linkedParentUids: string[];
  marksObtained: number;
  maxMarks: number;
  grade: string;
  published: boolean;
  enteredByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WeekdayShort = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface TimetableSlot {
  id: string;
  organisationId: string;
  batchId: string;
  batchName: string;
  dayOfWeek: WeekdayShort;
  startTime: string;
  endTime: string;
  subject: string;
  teacherName: string;
  room?: string;
  createdAt?: unknown;
}

export interface CalendarEvent {
  id: string;
  organisationId: string;
  title: string;
  category: 'holiday' | 'event' | 'exam' | 'schedule_change';
  eventDate: string;
  batchId?: string;
  description?: string;
  createdByUid: string;
  createdAt?: unknown;
}

export interface HomeworkMaterial {
  id: string;
  organisationId: string;
  type: 'homework' | 'study_material';
  title: string;
  batchId: string;
  batchName: string;
  subject: string;
  description: string;
  dueDate?: string;
  resourceUrl?: string;
  createdByUid: string;
  createdByName: string;
  createdAt?: unknown;
}

export interface Announcement {
  id: string;
  organisationId: string;
  title: string;
  body: string;
  audience: 'all' | 'parents' | 'staff' | 'batch';
  batchId?: string;
  aiAssisted: boolean;
  approvedByUid: string;
  approvedByName: string;
  status: 'draft' | 'published';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunicationLog {
  id: string;
  organisationId: string;
  channel: 'in_app' | 'email_resend' | 'sms_disabled';
  recipientLabel: string;
  subject: string;
  body: string;
  aiDrafted: boolean;
  status: 'draft_pending_review' | 'approved' | 'sent' | 'blocked_quota' | 'failed';
  approvedByUid?: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParentQuery {
  id: string;
  organisationId: string;
  category: 'query' | 'feedback' | 'complaint';
  studentId: string;
  studentName: string;
  linkedParentUids: string[];
  parentUid: string;
  parentName: string;
  subject: string;
  message: string;
  status: 'open' | 'replied' | 'resolved';
  replyText?: string;
  repliedByUid?: string;
  repliedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Enquiry {
  id: string;
  organisationId: string;
  studentName: string;
  parentName: string;
  phone: string;
  email?: string;
  interestedCourse: string;
  notes?: string;
  status: 'new' | 'contacted' | 'enrolled' | 'closed';
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaveRequest {
  id: string;
  organisationId: string;
  staffUid: string;
  staffName: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  organisationId: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  outcome: 'success' | 'denied';
  reason?: string;
  summary: string;
  createdAt?: unknown;
}

export interface PlanPreviewRequest {
  id: string;
  instituteId: string;
  instituteName: string;
  currentPlan: PlanTier;
  requestedPlan: PlanTier;
  requestedByUid: string;
  status: 'preview_pending' | 'preview_approved' | 'preview_declined';
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppSectionId =
  | 'overview'
  | 'students'
  | 'parents'
  | 'academics'
  | 'attendance'
  | 'fees'
  | 'exams'
  | 'timetable'
  | 'homework'
  | 'communication'
  | 'staff'
  | 'reports'
  | 'search'
  | 'institute'
  | 'audit'
  | 'privacy'
  | 'superadmin';
