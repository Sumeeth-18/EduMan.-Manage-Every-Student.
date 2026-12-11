import { getDefaultPermissionsForRole } from './rbac';
import type {
  Announcement,
  AttendanceEntry,
  AttendanceSession,
  AuditLog,
  Batch,
  Branch,
  CalendarEvent,
  CommunicationLog,
  Course,
  CustomRole,
  Enquiry,
  Exam,
  ExamMark,
  FeeLedger,
  FeePayment,
  HomeworkMaterial,
  Institute,
  InstituteMember,
  LeaveRequest,
  MemberInvite,
  ParentQuery,
  ParentStudentLink,
  PlanPreviewRequest,
  ProfileCorrectionRequest,
  Student,
  TimetableSlot,
  UserMembership,
  UserProfile,
} from './types';

export const DEMO_INSTITUTE_ID = 'demo_preview_inst';
export const DEMO_STAFF_UID = 'demo_owner_uid';
export const DEMO_PARENT_UID = 'demo_parent_uid';

export type GuestPerspective = 'staff' | 'parent';

export interface DemoStoreState {
  institute: Institute;
  branches: Branch[];
  customRoles: CustomRole[];
  members: InstituteMember[];
  invites: MemberInvite[];
  courses: Course[];
  batches: Batch[];
  students: Student[];
  parentLinks: ParentStudentLink[];
  profileCorrections: ProfileCorrectionRequest[];
  attendanceSessions: AttendanceSession[];
  attendanceEntries: AttendanceEntry[];
  feeLedgers: FeeLedger[];
  feePayments: FeePayment[];
  exams: Exam[];
  examMarks: ExamMark[];
  timetableSlots: TimetableSlot[];
  calendarEvents: CalendarEvent[];
  homework: HomeworkMaterial[];
  announcements: Announcement[];
  communicationLogs: CommunicationLog[];
  parentQueries: ParentQuery[];
  enquiries: Enquiry[];
  leaveRequests: LeaveRequest[];
  auditLogs: AuditLog[];
  planRequests: PlanPreviewRequest[];
}

export function isDemoInstitute(instituteId: string | null | undefined): boolean {
  return instituteId === DEMO_INSTITUTE_ID;
}

function isoDaysOffset(daysDelta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysDelta);
  return d.toISOString().slice(0, 10);
}

function isoTsDaysOffset(daysDelta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysDelta);
  return d.toISOString();
}

export function createFreshDemoState(): DemoStoreState {
  const today = isoDaysOffset(0);
  const yesterday = isoDaysOffset(-1);
  const nextWeek = isoDaysOffset(7);
  const dueSoon = isoDaysOffset(10);
  const overdueDate = isoDaysOffset(-5);

  const institute: Institute = {
    id: DEMO_INSTITUTE_ID,
    name: 'Apex Learning Academy',
    orgCode: 'APEX26',
    ownerUid: DEMO_STAFF_UID,
    branchName: 'Koramangala Main',
    sessionLabel: '2026-27',
    phone: '+91 98450 11223',
    email: 'office@apexacademy.example',
    address: '4th Block, Koramangala, Bengaluru 560034',
    planTier: 'starter_free',
    aiDailyUsed: 3,
    aiDailyLimit: 25,
    emailMonthlyUsed: 42,
    emailMonthlyLimit: 500,
    createdAt: isoTsDaysOffset(-60),
    updatedAt: isoTsDaysOffset(-1),
  };

  const branches: Branch[] = [
    {
      id: 'demo_br_1',
      organisationId: DEMO_INSTITUTE_ID,
      name: 'Koramangala Main',
      code: 'KRM01',
      address: '4th Block, Koramangala, Bengaluru',
      phone: '+91 98450 11223',
      headName: 'Arjun Mehta',
      status: 'active',
      createdAt: isoTsDaysOffset(-60),
    },
    {
      id: 'demo_br_2',
      organisationId: DEMO_INSTITUTE_ID,
      name: 'Indiranagar Study Centre',
      code: 'IND02',
      address: '100 Feet Road, Indiranagar, Bengaluru',
      phone: '+91 98450 44556',
      headName: 'Kavita Rao',
      status: 'active',
      createdAt: isoTsDaysOffset(-30),
    },
  ];

  const customRoles: CustomRole[] = [
    {
      id: 'demo_cr_1',
      organisationId: DEMO_INSTITUTE_ID,
      name: 'Batch Coordinator',
      baseRole: 'teacher',
      permissions: [
        ...getDefaultPermissionsForRole('teacher'),
        'students.write',
        'comms.approve_send',
      ],
      createdByUid: DEMO_STAFF_UID,
      createdAt: isoTsDaysOffset(-25),
    },
  ];

  const members: InstituteMember[] = [
    {
      id: DEMO_STAFF_UID,
      organisationId: DEMO_INSTITUTE_ID,
      uid: DEMO_STAFF_UID,
      email: 'arjun.mehta@apexacademy.example',
      displayName: 'Arjun Mehta',
      role: 'owner',
      permissions: getDefaultPermissionsForRole('owner'),
      department: 'Administration & Physics',
      qualification: 'M.Sc. Physics',
      subjects: 'Physics',
      phone: '+91 98450 11223',
      status: 'active',
      createdAt: isoTsDaysOffset(-60),
    },
    {
      id: 'demo_teacher_uid',
      organisationId: DEMO_INSTITUTE_ID,
      uid: 'demo_teacher_uid',
      email: 'kavita.rao@apexacademy.example',
      displayName: 'Kavita Rao',
      role: 'teacher',
      permissions: getDefaultPermissionsForRole('teacher'),
      department: 'Mathematics',
      qualification: 'M.Sc. Mathematics',
      subjects: 'Mathematics',
      phone: '+91 98450 22334',
      status: 'active',
      createdAt: isoTsDaysOffset(-45),
    },
    {
      id: 'demo_acc_uid',
      organisationId: DEMO_INSTITUTE_ID,
      uid: 'demo_acc_uid',
      email: 'rohan.iyer@apexacademy.example',
      displayName: 'Rohan Iyer',
      role: 'accountant',
      permissions: getDefaultPermissionsForRole('accountant'),
      department: 'Accounts & Desk',
      phone: '+91 98450 33445',
      status: 'active',
      createdAt: isoTsDaysOffset(-40),
    },
    {
      id: DEMO_PARENT_UID,
      organisationId: DEMO_INSTITUTE_ID,
      uid: DEMO_PARENT_UID,
      email: 'priya.sharma@example.com',
      displayName: 'Priya Sharma',
      role: 'parent',
      permissions: getDefaultPermissionsForRole('parent'),
      phone: '+91 98801 77889',
      status: 'active',
      createdAt: isoTsDaysOffset(-35),
    },
  ];

  const invites: MemberInvite[] = [
    {
      id: 'demo_inv_1',
      organisationId: DEMO_INSTITUTE_ID,
      instituteName: institute.name,
      orgCode: institute.orgCode,
      email: 'neha.kulkarni@apexacademy.example',
      displayName: 'Neha Kulkarni',
      role: 'teacher',
      permissions: getDefaultPermissionsForRole('teacher'),
      invitedByUid: DEMO_STAFF_UID,
      status: 'pending',
      createdAt: isoTsDaysOffset(-3),
    },
  ];

  const courses: Course[] = [
    {
      id: 'demo_crs_1',
      organisationId: DEMO_INSTITUTE_ID,
      name: 'Class 10 CBSE Foundation',
      code: 'CBSE10',
      subjects: ['Mathematics', 'Physics', 'Chemistry'],
      academicSession: '2026-27',
      status: 'active',
      createdAt: isoTsDaysOffset(-55),
    },
    {
      id: 'demo_crs_2',
      organisationId: DEMO_INSTITUTE_ID,
      name: 'Class 12 JEE / CET Core',
      code: 'JEE12',
      subjects: ['Physics', 'Calculus', 'Organic Chemistry'],
      academicSession: '2026-27',
      status: 'active',
      createdAt: isoTsDaysOffset(-50),
    },
  ];

  const batches: Batch[] = [
    {
      id: 'demo_bat_1',
      organisationId: DEMO_INSTITUTE_ID,
      name: 'Grade 10 Morning Alpha',
      courseId: 'demo_crs_1',
      courseName: 'Class 10 CBSE Foundation',
      subject: 'Mathematics',
      branchId: 'demo_br_1',
      branchName: 'Koramangala Main',
      teacherUid: 'demo_teacher_uid',
      teacherName: 'Kavita Rao',
      room: 'Room 201',
      scheduleSummary: 'Mon / Wed / Fri · 16:00–17:30',
      academicSession: '2026-27',
      defaultFeePaise: 1200000,
      status: 'active',
      createdAt: isoTsDaysOffset(-50),
    },
    {
      id: 'demo_bat_2',
      organisationId: DEMO_INSTITUTE_ID,
      name: 'Grade 12 Evening Physics',
      courseId: 'demo_crs_2',
      courseName: 'Class 12 JEE / CET Core',
      subject: 'Physics',
      branchId: 'demo_br_1',
      branchName: 'Koramangala Main',
      teacherUid: DEMO_STAFF_UID,
      teacherName: 'Arjun Mehta',
      room: 'Lab B',
      scheduleSummary: 'Tue / Thu / Sat · 17:30–19:00',
      academicSession: '2026-27',
      defaultFeePaise: 1800000,
      status: 'active',
      createdAt: isoTsDaysOffset(-48),
    },
  ];

  const students: Student[] = [
    {
      id: 'demo_stu_1',
      organisationId: DEMO_INSTITUTE_ID,
      studentCode: 'APX101',
      fullName: 'Aarav Sharma',
      batchIds: ['demo_bat_1'],
      batchNames: ['Grade 10 Morning Alpha'],
      branchId: 'demo_br_1',
      guardianName: 'Priya Sharma',
      guardianContact: '+91 98801 77889',
      linkedParentUids: [DEMO_PARENT_UID],
      notes: 'Strong algebra progress; prefers extra geometry worksheets.',
      status: 'active',
      createdAt: isoTsDaysOffset(-35),
    },
    {
      id: 'demo_stu_2',
      organisationId: DEMO_INSTITUTE_ID,
      studentCode: 'APX102',
      fullName: 'Ananya Sharma',
      batchIds: ['demo_bat_2'],
      batchNames: ['Grade 12 Evening Physics'],
      branchId: 'demo_br_1',
      guardianName: 'Priya Sharma',
      guardianContact: '+91 98801 77889',
      linkedParentUids: [DEMO_PARENT_UID],
      notes: 'Preparing for JEE Mains session.',
      status: 'active',
      createdAt: isoTsDaysOffset(-34),
    },
    {
      id: 'demo_stu_3',
      organisationId: DEMO_INSTITUTE_ID,
      studentCode: 'APX103',
      fullName: 'Vivaan Nair',
      batchIds: ['demo_bat_1'],
      batchNames: ['Grade 10 Morning Alpha'],
      branchId: 'demo_br_1',
      guardianName: 'Deepa Nair',
      guardianContact: '+91 98451 66770',
      linkedParentUids: [],
      status: 'active',
      createdAt: isoTsDaysOffset(-30),
    },
    {
      id: 'demo_stu_4',
      organisationId: DEMO_INSTITUTE_ID,
      studentCode: 'APX104',
      fullName: 'Diya Deshmukh',
      batchIds: ['demo_bat_1'],
      batchNames: ['Grade 10 Morning Alpha'],
      branchId: 'demo_br_1',
      guardianName: 'Suresh Deshmukh',
      guardianContact: '+91 97400 55443',
      linkedParentUids: [],
      status: 'active',
      createdAt: isoTsDaysOffset(-28),
    },
    {
      id: 'demo_stu_5',
      organisationId: DEMO_INSTITUTE_ID,
      studentCode: 'APX105',
      fullName: 'Kabir Verma',
      batchIds: ['demo_bat_2'],
      batchNames: ['Grade 12 Evening Physics'],
      branchId: 'demo_br_2',
      guardianName: 'Manish Verma',
      guardianContact: '+91 99002 33221',
      linkedParentUids: [],
      status: 'active',
      createdAt: isoTsDaysOffset(-22),
    },
  ];

  const parentLinks: ParentStudentLink[] = [
    {
      id: 'demo_lnk_1',
      organisationId: DEMO_INSTITUTE_ID,
      studentId: 'demo_stu_1',
      studentName: 'Aarav Sharma',
      studentCode: 'APX101',
      parentUid: DEMO_PARENT_UID,
      parentEmail: 'priya.sharma@example.com',
      parentName: 'Priya Sharma',
      relationship: 'mother',
      verificationStatus: 'verified',
      verifiedByUid: DEMO_STAFF_UID,
      dpdpConsentCaptured: true,
      dpdpConsentMethod: 'Signed admission consent form',
      scope: ['attendance', 'fees', 'exams', 'homework', 'communication'],
      createdAt: isoTsDaysOffset(-34),
    },
    {
      id: 'demo_lnk_2',
      organisationId: DEMO_INSTITUTE_ID,
      studentId: 'demo_stu_2',
      studentName: 'Ananya Sharma',
      studentCode: 'APX102',
      parentUid: DEMO_PARENT_UID,
      parentEmail: 'priya.sharma@example.com',
      parentName: 'Priya Sharma',
      relationship: 'mother',
      verificationStatus: 'verified',
      verifiedByUid: DEMO_STAFF_UID,
      dpdpConsentCaptured: true,
      dpdpConsentMethod: 'Signed admission consent form',
      scope: ['attendance', 'fees', 'exams', 'homework', 'communication'],
      createdAt: isoTsDaysOffset(-33),
    },
  ];

  const profileCorrections: ProfileCorrectionRequest[] = [
    {
      id: 'demo_pcr_1',
      organisationId: DEMO_INSTITUTE_ID,
      studentId: 'demo_stu_1',
      studentName: 'Aarav Sharma',
      requestedByUid: DEMO_PARENT_UID,
      fieldLabel: 'Emergency Contact',
      proposedValue: '+91 98801 99001',
      reason: 'Updated secondary parent mobile number.',
      status: 'pending',
      createdAt: isoTsDaysOffset(-2),
    },
  ];

  const attendanceSessions: AttendanceSession[] = [
    {
      id: `demo_bat_1_${yesterday}`,
      organisationId: DEMO_INSTITUTE_ID,
      batchId: 'demo_bat_1',
      batchName: 'Grade 10 Morning Alpha',
      date: yesterday,
      status: 'finalized',
      totalStudents: 3,
      presentCount: 2,
      absentCount: 0,
      lateCount: 1,
      reviewedByUid: 'demo_teacher_uid',
      reviewedByName: 'Kavita Rao',
      createdAt: isoTsDaysOffset(-1),
    },
    {
      id: `demo_bat_2_${today}`,
      organisationId: DEMO_INSTITUTE_ID,
      batchId: 'demo_bat_2',
      batchName: 'Grade 12 Evening Physics',
      date: today,
      status: 'draft',
      totalStudents: 2,
      presentCount: 2,
      absentCount: 0,
      lateCount: 0,
      reviewedByUid: DEMO_STAFF_UID,
      reviewedByName: 'Arjun Mehta',
      createdAt: isoTsDaysOffset(0),
    },
  ];

  const attendanceEntries: AttendanceEntry[] = [
    {
      id: `demo_bat_1_${yesterday}_demo_stu_1`,
      organisationId: DEMO_INSTITUTE_ID,
      sessionId: `demo_bat_1_${yesterday}`,
      batchId: 'demo_bat_1',
      batchName: 'Grade 10 Morning Alpha',
      date: yesterday,
      studentId: 'demo_stu_1',
      studentName: 'Aarav Sharma',
      studentCode: 'APX101',
      linkedParentUids: [DEMO_PARENT_UID],
      status: 'present',
      sessionStatus: 'finalized',
      markedByUid: 'demo_teacher_uid',
      createdAt: isoTsDaysOffset(-1),
    },
    {
      id: `demo_bat_1_${yesterday}_demo_stu_3`,
      organisationId: DEMO_INSTITUTE_ID,
      sessionId: `demo_bat_1_${yesterday}`,
      batchId: 'demo_bat_1',
      batchName: 'Grade 10 Morning Alpha',
      date: yesterday,
      studentId: 'demo_stu_3',
      studentName: 'Vivaan Nair',
      studentCode: 'APX103',
      linkedParentUids: [],
      status: 'late',
      sessionStatus: 'finalized',
      remarks: 'Arrived 10 mins late',
      markedByUid: 'demo_teacher_uid',
      createdAt: isoTsDaysOffset(-1),
    },
    {
      id: `demo_bat_1_${yesterday}_demo_stu_4`,
      organisationId: DEMO_INSTITUTE_ID,
      sessionId: `demo_bat_1_${yesterday}`,
      batchId: 'demo_bat_1',
      batchName: 'Grade 10 Morning Alpha',
      date: yesterday,
      studentId: 'demo_stu_4',
      studentName: 'Diya Deshmukh',
      studentCode: 'APX104',
      linkedParentUids: [],
      status: 'present',
      sessionStatus: 'finalized',
      markedByUid: 'demo_teacher_uid',
      createdAt: isoTsDaysOffset(-1),
    },
    {
      id: `demo_bat_2_${today}_demo_stu_2`,
      organisationId: DEMO_INSTITUTE_ID,
      sessionId: `demo_bat_2_${today}`,
      batchId: 'demo_bat_2',
      batchName: 'Grade 12 Evening Physics',
      date: today,
      studentId: 'demo_stu_2',
      studentName: 'Ananya Sharma',
      studentCode: 'APX102',
      linkedParentUids: [DEMO_PARENT_UID],
      status: 'present',
      sessionStatus: 'draft',
      markedByUid: DEMO_STAFF_UID,
      createdAt: isoTsDaysOffset(0),
    },
    {
      id: `demo_bat_2_${today}_demo_stu_5`,
      organisationId: DEMO_INSTITUTE_ID,
      sessionId: `demo_bat_2_${today}`,
      batchId: 'demo_bat_2',
      batchName: 'Grade 12 Evening Physics',
      date: today,
      studentId: 'demo_stu_5',
      studentName: 'Kabir Verma',
      studentCode: 'APX105',
      linkedParentUids: [],
      status: 'present',
      sessionStatus: 'draft',
      markedByUid: DEMO_STAFF_UID,
      createdAt: isoTsDaysOffset(0),
    },
  ];

  const feeLedgers: FeeLedger[] = [
    {
      id: 'demo_fee_1',
      organisationId: DEMO_INSTITUTE_ID,
      studentId: 'demo_stu_1',
      studentName: 'Aarav Sharma',
      studentCode: 'APX101',
      linkedParentUids: [DEMO_PARENT_UID],
      batchId: 'demo_bat_1',
      batchName: 'Grade 10 Morning Alpha',
      feeTitle: 'Term 1 Tuition Fee',
      baseAmountPaise: 1200000,
      discountPaise: 100000,
      scholarshipPaise: 0,
      finePaise: 0,
      netAmountPaise: 1100000,
      paidAmountPaise: 1100000,
      balancePaise: 0,
      dueDate: yesterday,
      status: 'settled',
      remindersPaused: true,
      createdAt: isoTsDaysOffset(-30),
    },
    {
      id: 'demo_fee_2',
      organisationId: DEMO_INSTITUTE_ID,
      studentId: 'demo_stu_2',
      studentName: 'Ananya Sharma',
      studentCode: 'APX102',
      linkedParentUids: [DEMO_PARENT_UID],
      batchId: 'demo_bat_2',
      batchName: 'Grade 12 Evening Physics',
      feeTitle: 'Term 1 JEE Physics Fee',
      baseAmountPaise: 1800000,
      discountPaise: 0,
      scholarshipPaise: 200000,
      finePaise: 0,
      netAmountPaise: 1600000,
      paidAmountPaise: 1000000,
      balancePaise: 600000,
      dueDate: dueSoon,
      status: 'partial',
      remindersPaused: false,
      createdAt: isoTsDaysOffset(-20),
    },
    {
      id: 'demo_fee_3',
      organisationId: DEMO_INSTITUTE_ID,
      studentId: 'demo_stu_3',
      studentName: 'Vivaan Nair',
      studentCode: 'APX103',
      linkedParentUids: [],
      batchId: 'demo_bat_1',
      batchName: 'Grade 10 Morning Alpha',
      feeTitle: 'Term 1 Tuition Fee',
      baseAmountPaise: 1200000,
      discountPaise: 0,
      scholarshipPaise: 0,
      finePaise: 0,
      netAmountPaise: 1200000,
      paidAmountPaise: 0,
      balancePaise: 1200000,
      dueDate: overdueDate,
      status: 'overdue',
      remindersPaused: false,
      createdAt: isoTsDaysOffset(-25),
    },
    {
      id: 'demo_fee_4',
      organisationId: DEMO_INSTITUTE_ID,
      studentId: 'demo_stu_5',
      studentName: 'Kabir Verma',
      studentCode: 'APX105',
      linkedParentUids: [],
      batchId: 'demo_bat_2',
      batchName: 'Grade 12 Evening Physics',
      feeTitle: 'Lab & Test Series Fee',
      baseAmountPaise: 450000,
      discountPaise: 0,
      scholarshipPaise: 0,
      finePaise: 0,
      netAmountPaise: 450000,
      paidAmountPaise: 0,
      balancePaise: 450000,
      dueDate: dueSoon,
      status: 'unpaid',
      remindersPaused: false,
      createdAt: isoTsDaysOffset(-10),
    },
  ];

  const feePayments: FeePayment[] = [
    {
      id: 'demo_pay_1',
      organisationId: DEMO_INSTITUTE_ID,
      ledgerId: 'demo_fee_1',
      studentId: 'demo_stu_1',
      studentName: 'Aarav Sharma',
      studentCode: 'APX101',
      linkedParentUids: [DEMO_PARENT_UID],
      receiptNumber: 'RCP-260910-A101',
      amountPaise: 1100000,
      method: 'upi',
      externalRef: 'UPI-429108312',
      entryType: 'payment',
      recordedByUid: 'demo_acc_uid',
      recordedByName: 'Rohan Iyer',
      paidDate: isoDaysOffset(-12),
      createdAt: isoTsDaysOffset(-12),
    },
    {
      id: 'demo_pay_2',
      organisationId: DEMO_INSTITUTE_ID,
      ledgerId: 'demo_fee_2',
      studentId: 'demo_stu_2',
      studentName: 'Ananya Sharma',
      studentCode: 'APX102',
      linkedParentUids: [DEMO_PARENT_UID],
      receiptNumber: 'RCP-260918-B204',
      amountPaise: 1000000,
      method: 'bank_transfer',
      externalRef: 'NEFT-8834102',
      entryType: 'payment',
      recordedByUid: 'demo_acc_uid',
      recordedByName: 'Rohan Iyer',
      paidDate: isoDaysOffset(-6),
      createdAt: isoTsDaysOffset(-6),
    },
  ];

  const exams: Exam[] = [
    {
      id: 'demo_exm_1',
      organisationId: DEMO_INSTITUTE_ID,
      title: 'Unit Test 1 — Quadratic Equations',
      batchId: 'demo_bat_1',
      batchName: 'Grade 10 Morning Alpha',
      subject: 'Mathematics',
      examDate: isoDaysOffset(-8),
      maxMarks: 50,
      passMarks: 18,
      published: true,
      publishedByUid: 'demo_teacher_uid',
      createdAt: isoTsDaysOffset(-10),
    },
    {
      id: 'demo_exm_2',
      organisationId: DEMO_INSTITUTE_ID,
      title: 'Electrostatics Diagnostic Quiz',
      batchId: 'demo_bat_2',
      batchName: 'Grade 12 Evening Physics',
      subject: 'Physics',
      examDate: yesterday,
      maxMarks: 40,
      passMarks: 15,
      published: false,
      createdAt: isoTsDaysOffset(-2),
    },
  ];

  const examMarks: ExamMark[] = [
    {
      id: 'demo_exm_1_demo_stu_1',
      organisationId: DEMO_INSTITUTE_ID,
      examId: 'demo_exm_1',
      examTitle: 'Unit Test 1 — Quadratic Equations',
      batchId: 'demo_bat_1',
      studentId: 'demo_stu_1',
      studentName: 'Aarav Sharma',
      studentCode: 'APX101',
      linkedParentUids: [DEMO_PARENT_UID],
      marksObtained: 46,
      maxMarks: 50,
      grade: 'A+',
      published: true,
      enteredByUid: 'demo_teacher_uid',
      createdAt: isoTsDaysOffset(-7),
    },
    {
      id: 'demo_exm_1_demo_stu_3',
      organisationId: DEMO_INSTITUTE_ID,
      examId: 'demo_exm_1',
      examTitle: 'Unit Test 1 — Quadratic Equations',
      batchId: 'demo_bat_1',
      studentId: 'demo_stu_3',
      studentName: 'Vivaan Nair',
      studentCode: 'APX103',
      linkedParentUids: [],
      marksObtained: 38,
      maxMarks: 50,
      grade: 'A',
      published: true,
      enteredByUid: 'demo_teacher_uid',
      createdAt: isoTsDaysOffset(-7),
    },
    {
      id: 'demo_exm_1_demo_stu_4',
      organisationId: DEMO_INSTITUTE_ID,
      examId: 'demo_exm_1',
      examTitle: 'Unit Test 1 — Quadratic Equations',
      batchId: 'demo_bat_1',
      studentId: 'demo_stu_4',
      studentName: 'Diya Deshmukh',
      studentCode: 'APX104',
      linkedParentUids: [],
      marksObtained: 42,
      maxMarks: 50,
      grade: 'A+',
      published: true,
      enteredByUid: 'demo_teacher_uid',
      createdAt: isoTsDaysOffset(-7),
    },
    {
      id: 'demo_exm_2_demo_stu_2',
      organisationId: DEMO_INSTITUTE_ID,
      examId: 'demo_exm_2',
      examTitle: 'Electrostatics Diagnostic Quiz',
      batchId: 'demo_bat_2',
      studentId: 'demo_stu_2',
      studentName: 'Ananya Sharma',
      studentCode: 'APX102',
      linkedParentUids: [DEMO_PARENT_UID],
      marksObtained: 35,
      maxMarks: 40,
      grade: 'A+',
      published: false,
      enteredByUid: DEMO_STAFF_UID,
      createdAt: isoTsDaysOffset(-1),
    },
  ];

  const timetableSlots: TimetableSlot[] = [
    {
      id: 'demo_tt_1',
      organisationId: DEMO_INSTITUTE_ID,
      batchId: 'demo_bat_1',
      batchName: 'Grade 10 Morning Alpha',
      dayOfWeek: 'Mon',
      startTime: '16:00',
      endTime: '17:30',
      subject: 'Mathematics',
      teacherName: 'Kavita Rao',
      room: 'Room 201',
      createdAt: isoTsDaysOffset(-40),
    },
    {
      id: 'demo_tt_2',
      organisationId: DEMO_INSTITUTE_ID,
      batchId: 'demo_bat_2',
      batchName: 'Grade 12 Evening Physics',
      dayOfWeek: 'Tue',
      startTime: '17:30',
      endTime: '19:00',
      subject: 'Physics',
      teacherName: 'Arjun Mehta',
      room: 'Lab B',
      createdAt: isoTsDaysOffset(-40),
    },
  ];

  const calendarEvents: CalendarEvent[] = [
    {
      id: 'demo_evt_1',
      organisationId: DEMO_INSTITUTE_ID,
      title: 'Parent–Teacher Progress Review',
      category: 'event',
      eventDate: nextWeek,
      description: '1-on-1 feedback slots for Grade 10 and Grade 12 families.',
      createdByUid: DEMO_STAFF_UID,
      createdAt: isoTsDaysOffset(-15),
    },
  ];

  const homework: HomeworkMaterial[] = [
    {
      id: 'demo_hw_1',
      organisationId: DEMO_INSTITUTE_ID,
      type: 'homework',
      title: 'Quadratic Word Problems — Set B',
      batchId: 'demo_bat_1',
      batchName: 'Grade 10 Morning Alpha',
      subject: 'Mathematics',
      description: 'Solve questions 1–12 in your practice notebook and show discriminant steps.',
      dueDate: isoDaysOffset(3),
      createdByUid: 'demo_teacher_uid',
      createdByName: 'Kavita Rao',
      createdAt: isoTsDaysOffset(-2),
    },
    {
      id: 'demo_hw_2',
      organisationId: DEMO_INSTITUTE_ID,
      type: 'study_material',
      title: 'Gauss Law Summary Sheet',
      batchId: 'demo_bat_2',
      batchName: 'Grade 12 Evening Physics',
      subject: 'Physics',
      description: 'Formula sheet covering spherical, cylindrical, and planar symmetry cases.',
      createdByUid: DEMO_STAFF_UID,
      createdByName: 'Arjun Mehta',
      createdAt: isoTsDaysOffset(-4),
    },
  ];

  const announcements: Announcement[] = [
    {
      id: 'demo_ann_1',
      organisationId: DEMO_INSTITUTE_ID,
      title: 'Saturday Parent–Teacher Progress Review',
      body: 'Individual 15-minute review slots open at 10:00 AM at Koramangala Main. Attendance registers and Term 1 progress reports will be shared during the meeting.',
      audience: 'all',
      aiAssisted: false,
      approvedByUid: DEMO_STAFF_UID,
      approvedByName: 'Arjun Mehta',
      status: 'published',
      createdAt: isoTsDaysOffset(-3),
    },
    {
      id: 'demo_ann_2',
      organisationId: DEMO_INSTITUTE_ID,
      title: 'Mock Test Seating Plan (Draft)',
      body: 'Draft notice for next month mock physics & mathematics test rooms.',
      audience: 'parents',
      aiAssisted: true,
      approvedByUid: DEMO_STAFF_UID,
      approvedByName: 'Arjun Mehta',
      status: 'draft',
      createdAt: isoTsDaysOffset(-1),
    },
  ];

  const communicationLogs: CommunicationLog[] = [
    {
      id: 'demo_com_1',
      organisationId: DEMO_INSTITUTE_ID,
      channel: 'in_app',
      recipientLabel: 'Audience: all',
      subject: 'Saturday Parent–Teacher Progress Review',
      body: 'Individual 15-minute review slots open at 10:00 AM.',
      aiDrafted: false,
      status: 'sent',
      approvedByUid: DEMO_STAFF_UID,
      createdByUid: DEMO_STAFF_UID,
      createdAt: isoTsDaysOffset(-3),
    },
  ];

  const parentQueries: ParentQuery[] = [
    {
      id: 'demo_qry_1',
      organisationId: DEMO_INSTITUTE_ID,
      category: 'query',
      studentId: 'demo_stu_1',
      studentName: 'Aarav Sharma',
      linkedParentUids: [DEMO_PARENT_UID],
      parentUid: DEMO_PARENT_UID,
      parentName: 'Priya Sharma',
      subject: 'Extra trigonometry practice sheet',
      message: 'Could Aarav get an extra revision worksheet before next week’s quiz?',
      status: 'resolved',
      replyText: 'Shared in the Grade 10 Homework folder and printed copy handed after class.',
      repliedByUid: 'demo_teacher_uid',
      repliedByName: 'Kavita Rao',
      createdAt: isoTsDaysOffset(-5),
    },
  ];

  const enquiries: Enquiry[] = [
    {
      id: 'demo_enq_1',
      organisationId: DEMO_INSTITUTE_ID,
      studentName: 'Ishaan Kulkarni',
      parentName: 'Meera Kulkarni',
      phone: '+91 98452 11009',
      email: 'meera.k@example.com',
      interestedCourse: 'Class 10 CBSE Foundation',
      notes: 'Requested evening batch timings.',
      status: 'contacted',
      createdByUid: DEMO_STAFF_UID,
      createdAt: isoTsDaysOffset(-4),
    },
  ];

  const leaveRequests: LeaveRequest[] = [
    {
      id: 'demo_lv_1',
      organisationId: DEMO_INSTITUTE_ID,
      staffUid: 'demo_teacher_uid',
      staffName: 'Kavita Rao',
      fromDate: isoDaysOffset(5),
      toDate: isoDaysOffset(5),
      reason: 'Attending university exam board workshop.',
      status: 'pending',
      createdAt: isoTsDaysOffset(-1),
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'demo_aud_1',
      organisationId: DEMO_INSTITUTE_ID,
      actorUid: 'demo_teacher_uid',
      actorName: 'Kavita Rao',
      actorRole: 'teacher',
      action: 'EXAM_RESULTS_PUBLISHED',
      targetType: 'exam',
      targetId: 'demo_exm_1',
      outcome: 'success',
      summary: 'Published results for "Unit Test 1 — Quadratic Equations" to linked parents',
      createdAt: isoTsDaysOffset(-7),
    },
    {
      id: 'demo_aud_2',
      organisationId: DEMO_INSTITUTE_ID,
      actorUid: 'demo_acc_uid',
      actorName: 'Rohan Iyer',
      actorRole: 'accountant',
      action: 'FEE_PAYMENT',
      targetType: 'feePayment',
      targetId: 'demo_pay_2',
      outcome: 'success',
      summary: 'Recorded payment (RCP-260918-B204) via bank_transfer for Ananya Sharma',
      createdAt: isoTsDaysOffset(-6),
    },
  ];

  return {
    institute,
    branches,
    customRoles,
    members,
    invites,
    courses,
    batches,
    students,
    parentLinks,
    profileCorrections,
    attendanceSessions,
    attendanceEntries,
    feeLedgers,
    feePayments,
    exams,
    examMarks,
    timetableSlots,
    calendarEvents,
    homework,
    announcements,
    communicationLogs,
    parentQueries,
    enquiries,
    leaveRequests,
    auditLogs,
    planRequests: [],
  };
}

export function getDemoActor(perspective: GuestPerspective): {
  uid: string;
  name: string;
  email: string;
  role: 'owner' | 'parent';
} {
  if (perspective === 'parent') {
    return {
      uid: DEMO_PARENT_UID,
      name: 'Priya Sharma',
      email: 'priya.sharma@example.com',
      role: 'parent',
    };
  }
  return {
    uid: DEMO_STAFF_UID,
    name: 'Arjun Mehta',
    email: 'arjun.mehta@apexacademy.example',
    role: 'owner',
  };
}

export function getDemoUserProfile(perspective: GuestPerspective): UserProfile {
  const actor = getDemoActor(perspective);
  return {
    uid: actor.uid,
    email: actor.email,
    displayName: actor.name,
    themePreference: 'light',
    activeInstituteId: DEMO_INSTITUTE_ID,
    dpdpNoticeAcceptedAt: isoTsDaysOffset(-30),
  };
}

export function getDemoMembership(
  state: DemoStoreState,
  perspective: GuestPerspective,
): UserMembership {
  const actor = getDemoActor(perspective);
  return {
    instituteId: state.institute.id,
    instituteName: state.institute.name,
    orgCode: state.institute.orgCode,
    role: actor.role,
    permissions: getDefaultPermissionsForRole(actor.role),
    status: 'active',
  };
}

export function projectDemoDatasetForPerspective(
  state: DemoStoreState,
  perspective: GuestPerspective,
) {
  const clone = <T,>(arr: T[]): T[] => [...arr];

  if (perspective === 'staff') {
    const owner = state.members.find((m) => m.uid === DEMO_STAFF_UID) ?? state.members[0] ?? null;
    return {
      institute: { ...state.institute },
      currentMember: owner,
      branches: clone(state.branches),
      customRoles: clone(state.customRoles),
      members: clone(state.members),
      invites: clone(state.invites),
      courses: clone(state.courses),
      batches: clone(state.batches),
      students: clone(state.students),
      parentLinks: clone(state.parentLinks),
      profileCorrections: clone(state.profileCorrections),
      attendanceSessions: clone(state.attendanceSessions),
      attendanceEntries: clone(state.attendanceEntries),
      feeLedgers: clone(state.feeLedgers),
      feePayments: clone(state.feePayments),
      exams: clone(state.exams),
      examMarks: clone(state.examMarks),
      timetableSlots: clone(state.timetableSlots),
      calendarEvents: clone(state.calendarEvents),
      homework: clone(state.homework),
      announcements: clone(state.announcements),
      communicationLogs: clone(state.communicationLogs),
      parentQueries: clone(state.parentQueries),
      enquiries: clone(state.enquiries),
      leaveRequests: clone(state.leaveRequests),
      auditLogs: clone(state.auditLogs),
    };
  }

  const parentMember =
    state.members.find((m) => m.uid === DEMO_PARENT_UID) ?? {
      id: DEMO_PARENT_UID,
      organisationId: DEMO_INSTITUTE_ID,
      uid: DEMO_PARENT_UID,
      email: 'priya.sharma@example.com',
      displayName: 'Priya Sharma',
      role: 'parent' as const,
      permissions: getDefaultPermissionsForRole('parent'),
      status: 'active' as const,
    };

  return {
    institute: { ...state.institute },
    currentMember: parentMember,
    branches: clone(state.branches),
    customRoles: [],
    members: [],
    invites: [],
    courses: clone(state.courses),
    batches: clone(state.batches),
    students: state.students.filter((s) => s.linkedParentUids.includes(DEMO_PARENT_UID)),
    parentLinks: state.parentLinks.filter((l) => l.parentUid === DEMO_PARENT_UID),
    profileCorrections: state.profileCorrections.filter((r) => r.requestedByUid === DEMO_PARENT_UID),
    attendanceSessions: [],
    attendanceEntries: state.attendanceEntries.filter(
      (e) => e.sessionStatus === 'finalized' && e.linkedParentUids.includes(DEMO_PARENT_UID),
    ),
    feeLedgers: state.feeLedgers.filter((l) => l.linkedParentUids.includes(DEMO_PARENT_UID)),
    feePayments: state.feePayments.filter((p) => p.linkedParentUids.includes(DEMO_PARENT_UID)),
    exams: state.exams.filter((ex) => ex.published),
    examMarks: state.examMarks.filter(
      (m) => m.published && m.linkedParentUids.includes(DEMO_PARENT_UID),
    ),
    timetableSlots: clone(state.timetableSlots),
    calendarEvents: clone(state.calendarEvents),
    homework: clone(state.homework),
    announcements: state.announcements.filter(
      (a) => a.status === 'published' && (a.audience === 'all' || a.audience === 'parents' || a.audience === 'batch'),
    ),
    communicationLogs: [],
    parentQueries: state.parentQueries.filter((q) => q.linkedParentUids.includes(DEMO_PARENT_UID)),
    enquiries: [],
    leaveRequests: [],
    auditLogs: [],
  };
}
