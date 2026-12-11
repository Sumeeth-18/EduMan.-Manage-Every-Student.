import type { User } from 'firebase/auth';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getDefaultPermissionsForRole, sanitizeCustomRolePermissions } from './rbac';
import type {
  Announcement,
  AttendanceEntry,
  AttendanceMarkStatus,
  AttendanceSession,
  AuditLog,
  BaseCustomRole,
  Batch,
  Branch,
  CalendarEvent,
  CommunicationLog,
  Course,
  CustomRole,
  Enquiry,
  Exam,
  ExamMark,
  ExternalPaymentMethod,
  FeeEntryType,
  FeeLedger,
  FeePayment,
  HomeworkMaterial,
  Institute,
  InstituteMember,
  LeaveRequest,
  MemberInvite,
  MemberRole,
  ParentAccessScope,
  ParentQuery,
  ParentStudentLink,
  PermissionKey,
  PlanPreviewRequest,
  PlanTier,
  ProfileCorrectionRequest,
  Student,
  ThemePreference,
  TimetableSlot,
  UserMembership,
  UserProfile,
  WeekdayShort,
} from './types';
import {
  createFreshDemoState,
  DEMO_INSTITUTE_ID,
  DEMO_PARENT_UID,
  DEMO_STAFF_UID,
  getDemoActor,
  getDemoMembership,
  getDemoUserProfile,
  isDemoInstitute,
  projectDemoDatasetForPerspective,
  type DemoStoreState,
  type GuestPerspective,
} from './demo-data';
import {
  branchCreateSchema,
  calculateLedgerTotals,
  computeExamGrade,
  feePaymentCreateSchema,
  homeworkCreateSchema,
  instituteCreateSchema,
  inviteCreateSchema,
  normalizeOrgCode,
  rupeesToPaise,
  studentCreateSchema,
} from './validation';

const SUPER_ADMIN_EMAIL = 'sumeeth.develops@gmail.com';

let demoStore: DemoStoreState | null = null;

function getDemoStore(): DemoStoreState {
  if (!demoStore) {
    demoStore = createFreshDemoState();
  }
  return demoStore;
}

export function resetDemoWorkspace(): void {
  demoStore = createFreshDemoState();
}

export function getDemoWorkspaceDataset(perspective: GuestPerspective): WorkspaceDataset {
  return projectDemoDatasetForPerspective(getDemoStore(), perspective);
}

export function getDemoSessionContext(perspective: GuestPerspective) {
  const store = getDemoStore();
  return {
    actor: getDemoActor(perspective),
    userProfile: getDemoUserProfile(perspective),
    membership: getDemoMembership(store, perspective),
    dataset: projectDemoDatasetForPerspective(store, perspective),
  };
}

export { DEMO_INSTITUTE_ID, isDemoInstitute, type GuestPerspective };

function syncDemoStudentLinkedParents(studentId: string): string[] {
  const store = getDemoStore();
  const verifiedUids = Array.from(
    new Set(
      store.parentLinks
        .filter((l) => l.studentId === studentId && l.verificationStatus === 'verified' && l.dpdpConsentCaptured)
        .map((l) => l.parentUid),
    ),
  ).slice(0, 6);

  store.students = store.students.map((s) =>
    s.id === studentId ? { ...s, linkedParentUids: verifiedUids } : s,
  );
  store.feeLedgers = store.feeLedgers.map((l) =>
    l.studentId === studentId ? { ...l, linkedParentUids: verifiedUids } : l,
  );
  store.feePayments = store.feePayments.map((p) =>
    p.studentId === studentId ? { ...p, linkedParentUids: verifiedUids } : p,
  );
  store.examMarks = store.examMarks.map((m) =>
    m.studentId === studentId ? { ...m, linkedParentUids: verifiedUids } : m,
  );
  store.attendanceEntries = store.attendanceEntries.map((e) =>
    e.studentId === studentId ? { ...e, linkedParentUids: verifiedUids } : e,
  );
  store.parentQueries = store.parentQueries.map((q) =>
    q.studentId === studentId ? { ...q, linkedParentUids: verifiedUids } : q,
  );
  return verifiedUids;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): DocumentData {
  const out: DocumentData = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${rand}`;
}

export function formatTimestamp(value: unknown): string {
  if (!value) return '—';
  if (typeof value === 'string') return value.slice(0, 16).replace('T', ' ');
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    try {
      const d = (value as { toDate: () => Date }).toDate();
      return d.toISOString().slice(0, 16).replace('T', ' ');
    } catch {
      return '—';
    }
  }
  return '—';
}

export async function logAuditEvent(params: {
  instituteId: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  outcome: 'success' | 'denied';
  summary: string;
  reason?: string;
}): Promise<void> {
  const logId = makeId('aud');
  if (isDemoInstitute(params.instituteId)) {
    const store = getDemoStore();
    store.auditLogs.unshift({
      id: logId,
      organisationId: params.instituteId,
      actorUid: params.actorUid,
      actorName: params.actorName.slice(0, 120),
      actorRole: params.actorRole.slice(0, 40),
      action: params.action.slice(0, 80),
      targetType: params.targetType.slice(0, 60),
      targetId: params.targetId.slice(0, 128),
      outcome: params.outcome,
      reason: params.reason ? params.reason.slice(0, 240) : undefined,
      summary: params.summary.slice(0, 320),
      createdAt: new Date().toISOString(),
    });
    return;
  }
  const path = `institutes/${params.instituteId}/auditLogs/${logId}`;
  try {
    await setDoc(
      doc(db, 'institutes', params.instituteId, 'auditLogs', logId),
      stripUndefined({
        organisationId: params.instituteId,
        actorUid: params.actorUid,
        actorName: params.actorName.slice(0, 120),
        actorRole: params.actorRole.slice(0, 40),
        action: params.action.slice(0, 80),
        targetType: params.targetType.slice(0, 60),
        targetId: params.targetId.slice(0, 128),
        outcome: params.outcome,
        reason: params.reason ? params.reason.slice(0, 240) : undefined,
        summary: params.summary.slice(0, 320),
        createdAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    // Audit logging failures should surface cleanly via standard handler
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function ensureUserBootstrapped(user: User): Promise<{
  profile: UserProfile;
  isSuperAdmin: boolean;
}> {
  const uid = user.uid;
  const email = (user.email ?? '').trim().toLowerCase();
  const displayName = (user.displayName ?? email.split('@')[0] ?? 'EduMan User').slice(0, 120);

  const profileRef = doc(db, 'userProfiles', uid);
  let profile: UserProfile;

  try {
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      const newProfile: UserProfile = {
        uid,
        email,
        displayName,
        themePreference: 'light',
        activeInstituteId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(profileRef, newProfile);
      profile = { ...newProfile };
    } else {
      profile = snap.data() as UserProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `userProfiles/${uid}`);
  }

  let isSuperAdmin = email === SUPER_ADMIN_EMAIL;
  const saRef = doc(db, 'superAdmins', uid);
  try {
    const saSnap = await getDoc(saRef);
    if (saSnap.exists()) {
      isSuperAdmin = true;
    } else if (email === SUPER_ADMIN_EMAIL) {
      await setDoc(saRef, {
        uid,
        email,
        displayName,
        createdAt: serverTimestamp(),
      });
      isSuperAdmin = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `superAdmins/${uid}`);
  }

  return { profile: profile!, isSuperAdmin };
}

export async function updateUserProfileSettings(
  uid: string,
  updates: {
    displayName?: string;
    themePreference?: ThemePreference;
    activeInstituteId?: string;
    acceptDpdpNotice?: boolean;
  },
): Promise<void> {
  if (uid === DEMO_STAFF_UID || uid === DEMO_PARENT_UID) {
    return;
  }
  const path = `userProfiles/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) {
      payload.displayName = updates.displayName.trim().slice(0, 120) || 'User';
    }
    if (updates.themePreference !== undefined) {
      payload.themePreference = updates.themePreference;
    }
    if (updates.activeInstituteId !== undefined) {
      payload.activeInstituteId = updates.activeInstituteId;
    }
    if (updates.acceptDpdpNotice) {
      payload.dpdpNoticeAcceptedAt = serverTimestamp();
    }
    await updateDoc(doc(db, 'userProfiles', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteOwnUserAccountProfile(uid: string): Promise<void> {
  if (uid === DEMO_STAFF_UID || uid === DEMO_PARENT_UID) {
    throw new Error('Sample preview profiles reset automatically when you exit the Guest Tour.');
  }
  try {
    await deleteDoc(doc(db, 'userProfiles', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `userProfiles/${uid}`);
  }
}

export async function listUserMemberships(uid: string): Promise<UserMembership[]> {
  const path = `userMemberships/${uid}/institutes`;
  try {
    const q = query(collection(db, 'userMemberships', uid, 'institutes'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserMembership);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listPendingInvitesForEmail(email: string): Promise<MemberInvite[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];
  try {
    const q = query(
      collectionGroup(db, 'invites'),
      where('email', '==', cleanEmail),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MemberInvite, 'id'>) }))
      .filter((inv) => inv.status === 'pending');
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'invites');
  }
}

export async function createInstituteWorkspace(
  user: User,
  displayName: string,
  rawInput: {
    name: string;
    orgCode: string;
    branchName: string;
    sessionLabel: string;
    phone?: string;
    email?: string;
    address?: string;
  },
): Promise<Institute> {
  const parsed = instituteCreateSchema.parse({
    ...rawInput,
    orgCode: normalizeOrgCode(rawInput.orgCode),
  });
  const instituteId = makeId('inst');
  const ownerPerms = getDefaultPermissionsForRole('owner');
  const userEmail = (user.email ?? '').trim().toLowerCase();

  const institutePayload = stripUndefined({
    name: parsed.name,
    orgCode: parsed.orgCode,
    ownerUid: user.uid,
    branchName: parsed.branchName,
    sessionLabel: parsed.sessionLabel,
    phone: parsed.phone || undefined,
    email: parsed.email || undefined,
    address: parsed.address || undefined,
    planTier: 'starter_free' as PlanTier,
    aiDailyUsed: 0,
    aiDailyLimit: 25,
    emailMonthlyUsed: 0,
    emailMonthlyLimit: 500,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const memberPayload = stripUndefined({
    organisationId: instituteId,
    uid: user.uid,
    email: userEmail,
    displayName: displayName.slice(0, 120),
    role: 'owner' as MemberRole,
    permissions: ownerPerms,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const userMembershipPayload = stripUndefined({
    instituteId,
    instituteName: parsed.name,
    orgCode: parsed.orgCode,
    role: 'owner' as MemberRole,
    permissions: ownerPerms,
    status: 'active',
    updatedAt: serverTimestamp(),
  });

  const batch = writeBatch(db);
  batch.set(doc(db, 'institutes', instituteId), institutePayload);
  batch.set(doc(db, 'institutes', instituteId, 'members', user.uid), memberPayload);
  batch.set(doc(db, 'userMemberships', user.uid, 'institutes', instituteId), userMembershipPayload);
  batch.update(doc(db, 'userProfiles', user.uid), {
    activeInstituteId: instituteId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `institutes/${instituteId}`);
  }

  await logAuditEvent({
    instituteId,
    actorUid: user.uid,
    actorName: displayName,
    actorRole: 'owner',
    action: 'INSTITUTE_CREATED',
    targetType: 'institute',
    targetId: instituteId,
    outcome: 'success',
    summary: `Created institute workspace ${parsed.name} (${parsed.orgCode})`,
  });

  return {
    id: instituteId,
    ...(institutePayload as Omit<Institute, 'id'>),
  };
}

export async function claimMemberInvite(user: User, invite: MemberInvite): Promise<void> {
  const userEmail = (user.email ?? '').trim().toLowerCase();
  if (invite.email.toLowerCase() !== userEmail) {
    throw new Error('This invitation belongs to a different verified email address.');
  }
  const displayName = (user.displayName ?? invite.displayName ?? userEmail).slice(0, 120);
  const batch = writeBatch(db);

  batch.set(
    doc(db, 'institutes', invite.organisationId, 'members', user.uid),
    stripUndefined({
      organisationId: invite.organisationId,
      uid: user.uid,
      email: userEmail,
      displayName,
      role: invite.role,
      customRoleId: invite.customRoleId || undefined,
      customRoleName: invite.customRoleName || undefined,
      permissions: invite.permissions,
      status: 'active',
      inviteId: invite.id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  batch.set(
    doc(db, 'userMemberships', user.uid, 'institutes', invite.organisationId),
    stripUndefined({
      instituteId: invite.organisationId,
      instituteName: invite.instituteName,
      orgCode: invite.orgCode,
      role: invite.role,
      customRoleId: invite.customRoleId || undefined,
      customRoleName: invite.customRoleName || undefined,
      permissions: invite.permissions,
      status: 'active',
      inviteId: invite.id,
      updatedAt: serverTimestamp(),
    }),
  );

  batch.update(doc(db, 'institutes', invite.organisationId, 'invites', invite.id), {
    status: 'claimed',
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'userProfiles', user.uid), {
    activeInstituteId: invite.organisationId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `institutes/${invite.organisationId}/invites/${invite.id}`);
  }

  await logAuditEvent({
    instituteId: invite.organisationId,
    actorUid: user.uid,
    actorName: displayName,
    actorRole: invite.role,
    action: 'INVITE_CLAIMED',
    targetType: 'invite',
    targetId: invite.id,
    outcome: 'success',
    summary: `${userEmail} claimed ${invite.role} invitation`,
  });
}

export async function getInstitute(instituteId: string): Promise<Institute | null> {
  const path = `institutes/${instituteId}`;
  try {
    const snap = await getDoc(doc(db, 'institutes', instituteId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Institute, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function updateInstituteSettings(
  instituteId: string,
  actor: { uid: string; name: string; role: string },
  updates: {
    name: string;
    branchName: string;
    sessionLabel: string;
    phone?: string;
    email?: string;
    address?: string;
  },
): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.institute = {
      ...store.institute,
      name: updates.name.trim().slice(0, 140),
      branchName: updates.branchName.trim().slice(0, 120),
      sessionLabel: updates.sessionLabel.trim().slice(0, 64),
      phone: updates.phone?.trim().slice(0, 32) ?? '',
      email: updates.email?.trim().slice(0, 200) ?? '',
      address: updates.address?.trim().slice(0, 280) ?? '',
      updatedAt: new Date().toISOString(),
    };
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'INSTITUTE_UPDATED',
      targetType: 'institute',
      targetId: instituteId,
      outcome: 'success',
      summary: `Updated institute settings (${updates.name})`,
    });
    return;
  }
  const path = `institutes/${instituteId}`;
  try {
    await updateDoc(
      doc(db, 'institutes', instituteId),
      stripUndefined({
        name: updates.name.trim().slice(0, 140),
        branchName: updates.branchName.trim().slice(0, 120),
        sessionLabel: updates.sessionLabel.trim().slice(0, 64),
        phone: updates.phone?.trim().slice(0, 32) ?? '',
        email: updates.email?.trim().slice(0, 200) ?? '',
        address: updates.address?.trim().slice(0, 280) ?? '',
        updatedAt: serverTimestamp(),
      }),
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'INSTITUTE_UPDATED',
      targetType: 'institute',
      targetId: instituteId,
      outcome: 'success',
      summary: `Updated institute settings (${updates.name})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

async function listSubcollection<T>(
  instituteId: string,
  subcollection: string,
  constraints: QueryConstraint[] = [],
  maxItems = 100,
): Promise<T[]> {
  const path = `institutes/${instituteId}/${subcollection}`;
  try {
    const q = query(collection(db, 'institutes', instituteId, subcollection), ...constraints, limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export interface WorkspaceDataset {
  institute: Institute;
  currentMember: InstituteMember | null;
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
}

export async function loadInstituteWorkspaceData(params: {
  instituteId: string;
  uid: string;
  membership: UserMembership | null;
  isSuperAdmin: boolean;
}): Promise<WorkspaceDataset | null> {
  const { instituteId, uid, membership, isSuperAdmin } = params;
  const institute = await getInstitute(instituteId);
  if (!institute) return null;

  let currentMember: InstituteMember | null = null;
  try {
    const memberSnap = await getDoc(doc(db, 'institutes', instituteId, 'members', uid));
    if (memberSnap.exists()) {
      currentMember = { id: memberSnap.id, ...(memberSnap.data() as Omit<InstituteMember, 'id'>) };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `institutes/${instituteId}/members/${uid}`);
  }

  const effectiveRole = currentMember?.role ?? membership?.role ?? (isSuperAdmin ? 'owner' : 'parent');
  const isStaff = isSuperAdmin || effectiveRole !== 'parent';
  const perms = currentMember?.permissions ?? membership?.permissions ?? [];
  const isAdminOrOwner = isSuperAdmin || effectiveRole === 'owner' || effectiveRole === 'admin';
  const canManageMembers = isAdminOrOwner || perms.includes('members.manage');
  const canReviewLeaves = isAdminOrOwner || perms.includes('leaves.review');
  const canViewAudit = isAdminOrOwner || perms.includes('audit.view');

  if (isStaff) {
    const [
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
    ] = await Promise.all([
      listSubcollection<Branch>(instituteId, 'branches'),
      listSubcollection<CustomRole>(instituteId, 'customRoles'),
      listSubcollection<InstituteMember>(instituteId, 'members'),
      canManageMembers ? listSubcollection<MemberInvite>(instituteId, 'invites') : Promise.resolve([]),
      listSubcollection<Course>(instituteId, 'courses'),
      listSubcollection<Batch>(instituteId, 'batches'),
      listSubcollection<Student>(instituteId, 'students', [orderBy('createdAt', 'desc')], 150),
      listSubcollection<ParentStudentLink>(instituteId, 'parentLinks'),
      listSubcollection<ProfileCorrectionRequest>(instituteId, 'profileCorrectionRequests'),
      listSubcollection<AttendanceSession>(instituteId, 'attendanceSessions', [orderBy('date', 'desc')], 60),
      listSubcollection<AttendanceEntry>(instituteId, 'attendanceEntries', [orderBy('date', 'desc')], 200),
      listSubcollection<FeeLedger>(instituteId, 'feeLedgers', [orderBy('createdAt', 'desc')], 150),
      listSubcollection<FeePayment>(instituteId, 'feePayments', [orderBy('createdAt', 'desc')], 150),
      listSubcollection<Exam>(instituteId, 'exams', [orderBy('examDate', 'desc')], 60),
      listSubcollection<ExamMark>(instituteId, 'examMarks', [], 200),
      listSubcollection<TimetableSlot>(instituteId, 'timetableSlots'),
      listSubcollection<CalendarEvent>(instituteId, 'calendarEvents', [orderBy('eventDate', 'asc')], 80),
      listSubcollection<HomeworkMaterial>(instituteId, 'homework', [orderBy('createdAt', 'desc')], 80),
      listSubcollection<Announcement>(instituteId, 'announcements', [orderBy('createdAt', 'desc')], 60),
      listSubcollection<CommunicationLog>(instituteId, 'communicationLogs', [orderBy('createdAt', 'desc')], 60),
      listSubcollection<ParentQuery>(instituteId, 'parentQueries', [orderBy('createdAt', 'desc')], 60),
      listSubcollection<Enquiry>(instituteId, 'enquiries', [orderBy('createdAt', 'desc')], 80),
      canReviewLeaves
        ? listSubcollection<LeaveRequest>(instituteId, 'leaveRequests', [orderBy('createdAt', 'desc')], 80)
        : listSubcollection<LeaveRequest>(instituteId, 'leaveRequests', [where('staffUid', '==', uid)], 40),
      canViewAudit
        ? listSubcollection<AuditLog>(instituteId, 'auditLogs', [orderBy('createdAt', 'desc')], 100)
        : Promise.resolve([]),
    ]);

    return {
      institute,
      currentMember,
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
    };
  }

  // Strictly scoped parent portal queries matching Firestore rules predicates
  const [
    branches,
    courses,
    batches,
    students,
    parentLinks,
    profileCorrections,
    attendanceEntries,
    feeLedgers,
    feePayments,
    exams,
    examMarks,
    timetableSlots,
    calendarEvents,
    homework,
    announcements,
    parentQueries,
  ] = await Promise.all([
    listSubcollection<Branch>(instituteId, 'branches'),
    listSubcollection<Course>(instituteId, 'courses'),
    listSubcollection<Batch>(instituteId, 'batches'),
    listSubcollection<Student>(instituteId, 'students', [where('linkedParentUids', 'array-contains', uid)], 30),
    listSubcollection<ParentStudentLink>(instituteId, 'parentLinks', [where('parentUid', '==', uid)], 30),
    listSubcollection<ProfileCorrectionRequest>(
      instituteId,
      'profileCorrectionRequests',
      [where('requestedByUid', '==', uid)],
      30,
    ),
    listSubcollection<AttendanceEntry>(
      instituteId,
      'attendanceEntries',
      [where('sessionStatus', '==', 'finalized'), where('linkedParentUids', 'array-contains', uid)],
      120,
    ),
    listSubcollection<FeeLedger>(instituteId, 'feeLedgers', [where('linkedParentUids', 'array-contains', uid)], 50),
    listSubcollection<FeePayment>(instituteId, 'feePayments', [where('linkedParentUids', 'array-contains', uid)], 80),
    listSubcollection<Exam>(instituteId, 'exams', [where('published', '==', true)], 50),
    listSubcollection<ExamMark>(
      instituteId,
      'examMarks',
      [where('published', '==', true), where('linkedParentUids', 'array-contains', uid)],
      80,
    ),
    listSubcollection<TimetableSlot>(instituteId, 'timetableSlots'),
    listSubcollection<CalendarEvent>(instituteId, 'calendarEvents'),
    listSubcollection<HomeworkMaterial>(instituteId, 'homework'),
    listSubcollection<Announcement>(
      instituteId,
      'announcements',
      [where('status', '==', 'published'), where('audience', 'in', ['all', 'parents', 'batch'])],
      50,
    ),
    listSubcollection<ParentQuery>(
      instituteId,
      'parentQueries',
      [where('linkedParentUids', 'array-contains', uid)],
      50,
    ),
  ]);

  return {
    institute,
    currentMember,
    branches,
    customRoles: [],
    members: [],
    invites: [],
    courses,
    batches,
    students,
    parentLinks,
    profileCorrections,
    attendanceSessions: [],
    attendanceEntries,
    feeLedgers,
    feePayments,
    exams,
    examMarks,
    timetableSlots,
    calendarEvents,
    homework,
    announcements,
    communicationLogs: [],
    parentQueries,
    enquiries: [],
    leaveRequests: [],
    auditLogs: [],
  };
}

export async function createBranchRecord(
  instituteId: string,
  actor: { uid: string; name: string; role: string },
  raw: { name: string; code: string; address?: string; phone?: string; headName?: string },
): Promise<void> {
  const parsed = branchCreateSchema.parse({ ...raw, code: normalizeOrgCode(raw.code) });
  const id = makeId('br');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().branches.push({
      id,
      organisationId: instituteId,
      name: parsed.name,
      code: parsed.code,
      address: parsed.address || undefined,
      phone: parsed.phone || undefined,
      headName: parsed.headName || undefined,
      status: 'active',
      createdAt: new Date().toISOString(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'BRANCH_CREATED',
      targetType: 'branch',
      targetId: id,
      outcome: 'success',
      summary: `Added branch ${parsed.name} (${parsed.code})`,
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'branches', id),
      stripUndefined({
        organisationId: instituteId,
        name: parsed.name,
        code: parsed.code,
        address: parsed.address || undefined,
        phone: parsed.phone || undefined,
        headName: parsed.headName || undefined,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'BRANCH_CREATED',
      targetType: 'branch',
      targetId: id,
      outcome: 'success',
      summary: `Added branch ${parsed.name} (${parsed.code})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/branches/${id}`);
  }
}

export async function createCustomRoleRecord(
  instituteId: string,
  actor: { uid: string; name: string; role: MemberRole; permissions: PermissionKey[]; isSuperAdmin?: boolean },
  raw: { name: string; baseRole: BaseCustomRole; permissions: string[] },
): Promise<void> {
  const sanitized = sanitizeCustomRolePermissions(raw.permissions, {
    role: actor.role,
    permissions: actor.permissions,
    isSuperAdmin: actor.isSuperAdmin,
  });
  const id = makeId('role');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().customRoles.push({
      id,
      organisationId: instituteId,
      name: raw.name.trim().slice(0, 80),
      baseRole: raw.baseRole,
      permissions: sanitized,
      createdByUid: actor.uid,
      createdAt: new Date().toISOString(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'CUSTOM_ROLE_CREATED',
      targetType: 'customRole',
      targetId: id,
      outcome: 'success',
      summary: `Created custom role "${raw.name.trim()}" (${sanitized.length} permissions)`,
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'customRoles', id),
      stripUndefined({
        organisationId: instituteId,
        name: raw.name.trim().slice(0, 80),
        baseRole: raw.baseRole,
        permissions: sanitized,
        createdByUid: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'CUSTOM_ROLE_CREATED',
      targetType: 'customRole',
      targetId: id,
      outcome: 'success',
      summary: `Created custom role "${raw.name.trim()}" (${sanitized.length} permissions)`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/customRoles/${id}`);
  }
}

export async function createMemberInviteRecord(
  institute: Institute,
  actor: { uid: string; name: string; role: MemberRole; permissions: PermissionKey[]; isSuperAdmin?: boolean },
  raw: {
    email: string;
    displayName: string;
    role: Exclude<MemberRole, 'owner'>;
    customRole?: CustomRole | null;
  },
): Promise<void> {
  const parsed = inviteCreateSchema.parse({
    email: raw.email.trim().toLowerCase(),
    displayName: raw.displayName,
    role: raw.role,
    customRoleId: raw.customRole?.id,
  });

  const permissions =
    parsed.role === 'custom' && raw.customRole
      ? sanitizeCustomRolePermissions(raw.customRole.permissions, {
          role: actor.role,
          permissions: actor.permissions,
          isSuperAdmin: actor.isSuperAdmin,
        })
      : getDefaultPermissionsForRole(parsed.role === 'custom' ? 'teacher' : parsed.role);

  const id = makeId('inv');
  if (isDemoInstitute(institute.id)) {
    getDemoStore().invites.unshift({
      id,
      organisationId: institute.id,
      instituteName: institute.name,
      orgCode: institute.orgCode,
      email: parsed.email.toLowerCase(),
      displayName: parsed.displayName,
      role: parsed.role,
      customRoleId: raw.customRole?.id || undefined,
      customRoleName: raw.customRole?.name || undefined,
      permissions,
      invitedByUid: actor.uid,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    await logAuditEvent({
      instituteId: institute.id,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'MEMBER_INVITED',
      targetType: 'invite',
      targetId: id,
      outcome: 'success',
      summary: `Invited ${parsed.email.toLowerCase()} as ${parsed.role}`,
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', institute.id, 'invites', id),
      stripUndefined({
        organisationId: institute.id,
        instituteName: institute.name,
        orgCode: institute.orgCode,
        email: parsed.email.toLowerCase(),
        displayName: parsed.displayName,
        role: parsed.role,
        customRoleId: raw.customRole?.id || undefined,
        customRoleName: raw.customRole?.name || undefined,
        permissions,
        invitedByUid: actor.uid,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await logAuditEvent({
      instituteId: institute.id,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'MEMBER_INVITED',
      targetType: 'invite',
      targetId: id,
      outcome: 'success',
      summary: `Invited ${parsed.email.toLowerCase()} as ${parsed.role}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${institute.id}/invites/${id}`);
  }
}

export async function revokeInviteRecord(
  instituteId: string,
  inviteId: string,
  actor: { uid: string; name: string; role: string },
): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.invites = store.invites.map((inv) =>
      inv.id === inviteId ? { ...inv, status: 'revoked', updatedAt: new Date().toISOString() } : inv,
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'INVITE_REVOKED',
      targetType: 'invite',
      targetId: inviteId,
      outcome: 'success',
      summary: `Revoked pending invitation ${inviteId}`,
    });
    return;
  }
  try {
    await updateDoc(doc(db, 'institutes', instituteId, 'invites', inviteId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'INVITE_REVOKED',
      targetType: 'invite',
      targetId: inviteId,
      outcome: 'success',
      summary: `Revoked pending invitation ${inviteId}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutes/${instituteId}/invites/${inviteId}`);
  }
}

export async function updateMemberProfileAndStatus(
  instituteId: string,
  member: InstituteMember,
  actor: { uid: string; name: string; role: string },
  updates: {
    department?: string;
    qualification?: string;
    subjects?: string;
    phone?: string;
    status?: 'active' | 'suspended';
  },
): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.members = store.members.map((m) =>
      m.uid === member.uid
        ? {
            ...m,
            department: updates.department !== undefined ? updates.department.slice(0, 100) : m.department,
            qualification: updates.qualification !== undefined ? updates.qualification.slice(0, 140) : m.qualification,
            subjects: updates.subjects !== undefined ? updates.subjects.slice(0, 200) : m.subjects,
            phone: updates.phone !== undefined ? updates.phone.slice(0, 32) : m.phone,
            status: updates.status ?? m.status,
            updatedAt: new Date().toISOString(),
          }
        : m,
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'MEMBER_UPDATED',
      targetType: 'member',
      targetId: member.uid,
      outcome: 'success',
      summary: `Updated member ${member.displayName} (${updates.status ?? member.status})`,
    });
    return;
  }
  try {
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'institutes', instituteId, 'members', member.uid),
      stripUndefined({
        department: updates.department !== undefined ? updates.department.slice(0, 100) : member.department,
        qualification: updates.qualification !== undefined ? updates.qualification.slice(0, 140) : member.qualification,
        subjects: updates.subjects !== undefined ? updates.subjects.slice(0, 200) : member.subjects,
        phone: updates.phone !== undefined ? updates.phone.slice(0, 32) : member.phone,
        status: updates.status ?? member.status,
        updatedAt: serverTimestamp(),
      }),
    );
    if (updates.status !== undefined) {
      batch.update(doc(db, 'userMemberships', member.uid, 'institutes', instituteId), {
        status: updates.status,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'MEMBER_UPDATED',
      targetType: 'member',
      targetId: member.uid,
      outcome: 'success',
      summary: `Updated member ${member.displayName} (${updates.status ?? member.status})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutes/${instituteId}/members/${member.uid}`);
  }
}

export async function createCourseRecord(
  instituteId: string,
  actor: { uid: string; name: string; role: string },
  raw: { name: string; code: string; subjectsCsv: string; academicSession: string },
): Promise<void> {
  const id = makeId('crs');
  const subjects = raw.subjectsCsv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 25);
  if (isDemoInstitute(instituteId)) {
    getDemoStore().courses.push({
      id,
      organisationId: instituteId,
      name: raw.name.trim().slice(0, 120),
      code: normalizeOrgCode(raw.code),
      subjects: subjects.length > 0 ? subjects : ['General'],
      academicSession: raw.academicSession.trim().slice(0, 64),
      status: 'active',
      createdAt: new Date().toISOString(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'COURSE_CREATED',
      targetType: 'course',
      targetId: id,
      outcome: 'success',
      summary: `Created course ${raw.name.trim()}`,
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'courses', id),
      stripUndefined({
        organisationId: instituteId,
        name: raw.name.trim().slice(0, 120),
        code: normalizeOrgCode(raw.code),
        subjects: subjects.length > 0 ? subjects : ['General'],
        academicSession: raw.academicSession.trim().slice(0, 64),
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'COURSE_CREATED',
      targetType: 'course',
      targetId: id,
      outcome: 'success',
      summary: `Created course ${raw.name.trim()}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/courses/${id}`);
  }
}

export async function createBatchRecord(
  instituteId: string,
  actor: { uid: string; name: string; role: string },
  raw: {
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
    defaultFeeRupees: string;
  },
): Promise<void> {
  const id = makeId('bat');
  const defaultFeePaise = rupeesToPaise(raw.defaultFeeRupees || '0');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().batches.push({
      id,
      organisationId: instituteId,
      name: raw.name.trim().slice(0, 120),
      courseId: raw.courseId || undefined,
      courseName: raw.courseName.trim().slice(0, 120),
      subject: raw.subject.trim().slice(0, 120),
      branchId: raw.branchId || undefined,
      branchName: raw.branchName || undefined,
      teacherUid: raw.teacherUid || undefined,
      teacherName: raw.teacherName.trim().slice(0, 120),
      room: raw.room?.trim().slice(0, 64) || undefined,
      scheduleSummary: raw.scheduleSummary?.trim().slice(0, 160) || undefined,
      academicSession: raw.academicSession.trim().slice(0, 64),
      defaultFeePaise,
      status: 'active',
      createdAt: new Date().toISOString(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'BATCH_CREATED',
      targetType: 'batch',
      targetId: id,
      outcome: 'success',
      summary: `Created batch ${raw.name.trim()} (${raw.subject})`,
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'batches', id),
      stripUndefined({
        organisationId: instituteId,
        name: raw.name.trim().slice(0, 120),
        courseId: raw.courseId || undefined,
        courseName: raw.courseName.trim().slice(0, 120),
        subject: raw.subject.trim().slice(0, 120),
        branchId: raw.branchId || undefined,
        branchName: raw.branchName || undefined,
        teacherUid: raw.teacherUid || undefined,
        teacherName: raw.teacherName.trim().slice(0, 120),
        room: raw.room?.trim().slice(0, 64) || undefined,
        scheduleSummary: raw.scheduleSummary?.trim().slice(0, 160) || undefined,
        academicSession: raw.academicSession.trim().slice(0, 64),
        defaultFeePaise,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'BATCH_CREATED',
      targetType: 'batch',
      targetId: id,
      outcome: 'success',
      summary: `Created batch ${raw.name.trim()} (${raw.subject})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/batches/${id}`);
  }
}

export async function createStudentRecord(
  instituteId: string,
  actor: { uid: string; name: string; role: string },
  raw: {
    studentCode: string;
    fullName: string;
    batchIds: string[];
    batchNames: string[];
    branchId?: string;
    guardianName?: string;
    guardianContact?: string;
    notes?: string;
  },
): Promise<void> {
  const parsed = studentCreateSchema.parse({
    ...raw,
    studentCode: normalizeOrgCode(raw.studentCode),
  });
  const id = makeId('stu');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().students.unshift({
      id,
      organisationId: instituteId,
      studentCode: parsed.studentCode,
      fullName: parsed.fullName,
      batchIds: parsed.batchIds,
      batchNames: raw.batchNames.slice(0, 20),
      branchId: raw.branchId || undefined,
      guardianName: parsed.guardianName || undefined,
      guardianContact: parsed.guardianContact || undefined,
      linkedParentUids: [],
      notes: parsed.notes || undefined,
      status: 'active',
      createdAt: new Date().toISOString(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'STUDENT_CREATED',
      targetType: 'student',
      targetId: id,
      outcome: 'success',
      summary: `Enrolled student ${parsed.fullName} (${parsed.studentCode})`,
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'students', id),
      stripUndefined({
        organisationId: instituteId,
        studentCode: parsed.studentCode,
        fullName: parsed.fullName,
        batchIds: parsed.batchIds,
        batchNames: raw.batchNames.slice(0, 20),
        branchId: raw.branchId || undefined,
        guardianName: parsed.guardianName || undefined,
        guardianContact: parsed.guardianContact || undefined,
        linkedParentUids: [],
        notes: parsed.notes || undefined,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'STUDENT_CREATED',
      targetType: 'student',
      targetId: id,
      outcome: 'success',
      summary: `Enrolled student ${parsed.fullName} (${parsed.studentCode})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/students/${id}`);
  }
}

async function syncStudentLinkedParents(instituteId: string, studentId: string): Promise<string[]> {
  const linksSnap = await getDocs(
    query(
      collection(db, 'institutes', instituteId, 'parentLinks'),
      where('studentId', '==', studentId),
      limit(20),
    ),
  );

  const verifiedUids = Array.from(
    new Set(
      linksSnap.docs
        .map((d) => d.data() as ParentStudentLink)
        .filter((l) => l.verificationStatus === 'verified' && l.dpdpConsentCaptured)
        .map((l) => l.parentUid),
    ),
  ).slice(0, 6);

  const batch = writeBatch(db);
  batch.update(doc(db, 'institutes', instituteId, 'students', studentId), {
    linkedParentUids: verifiedUids,
    updatedAt: serverTimestamp(),
  });

  const [ledgers, payments, marks, entries, queries] = await Promise.all([
    getDocs(query(collection(db, 'institutes', instituteId, 'feeLedgers'), where('studentId', '==', studentId), limit(40))),
    getDocs(query(collection(db, 'institutes', instituteId, 'feePayments'), where('studentId', '==', studentId), limit(60))),
    getDocs(query(collection(db, 'institutes', instituteId, 'examMarks'), where('studentId', '==', studentId), limit(40))),
    getDocs(query(collection(db, 'institutes', instituteId, 'attendanceEntries'), where('studentId', '==', studentId), limit(100))),
    getDocs(query(collection(db, 'institutes', instituteId, 'parentQueries'), where('studentId', '==', studentId), limit(40))),
  ]);

  for (const d of ledgers.docs) batch.update(d.ref, { linkedParentUids: verifiedUids, updatedAt: serverTimestamp() });
  for (const d of payments.docs) batch.update(d.ref, { linkedParentUids: verifiedUids });
  for (const d of marks.docs) batch.update(d.ref, { linkedParentUids: verifiedUids, updatedAt: serverTimestamp() });
  for (const d of entries.docs) batch.update(d.ref, { linkedParentUids: verifiedUids, updatedAt: serverTimestamp() });
  for (const d of queries.docs) batch.update(d.ref, { linkedParentUids: verifiedUids, updatedAt: serverTimestamp() });

  await batch.commit();
  return verifiedUids;
}

export async function createVerifiedParentLink(
  instituteId: string,
  actor: { uid: string; name: string; role: string },
  params: {
    student: Student;
    parentMember: InstituteMember;
    relationship: 'mother' | 'father' | 'guardian';
    dpdpConsentCaptured: boolean;
    dpdpConsentMethod: string;
    scope: ParentAccessScope[];
  },
): Promise<void> {
  if (!params.dpdpConsentCaptured) {
    throw new Error('Verifiable guardian consent must be confirmed before linking.');
  }
  const linkId = makeId('lnk');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().parentLinks.unshift({
      id: linkId,
      organisationId: instituteId,
      studentId: params.student.id,
      studentName: params.student.fullName,
      studentCode: params.student.studentCode,
      parentUid: params.parentMember.uid,
      parentEmail: params.parentMember.email,
      parentName: params.parentMember.displayName,
      relationship: params.relationship,
      verificationStatus: 'verified',
      verifiedByUid: actor.uid,
      dpdpConsentCaptured: true,
      dpdpConsentMethod: params.dpdpConsentMethod.trim().slice(0, 120) || 'Verified guardian consent',
      scope: params.scope.slice(0, 10),
      createdAt: new Date().toISOString(),
    });
    syncDemoStudentLinkedParents(params.student.id);
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'PARENT_LINK_VERIFIED',
      targetType: 'parentLink',
      targetId: linkId,
      outcome: 'success',
      summary: `Verified ${params.relationship} link between ${params.parentMember.displayName} and ${params.student.fullName}`,
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'parentLinks', linkId),
      stripUndefined({
        organisationId: instituteId,
        studentId: params.student.id,
        studentName: params.student.fullName,
        studentCode: params.student.studentCode,
        parentUid: params.parentMember.uid,
        parentEmail: params.parentMember.email,
        parentName: params.parentMember.displayName,
        relationship: params.relationship,
        verificationStatus: 'verified',
        verifiedByUid: actor.uid,
        dpdpConsentCaptured: true,
        dpdpConsentMethod: params.dpdpConsentMethod.trim().slice(0, 120) || 'Verified guardian consent',
        scope: params.scope.slice(0, 10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    await syncStudentLinkedParents(instituteId, params.student.id);

    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'PARENT_LINK_VERIFIED',
      targetType: 'parentLink',
      targetId: linkId,
      outcome: 'success',
      summary: `Verified ${params.relationship} link between ${params.parentMember.displayName} and ${params.student.fullName}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/parentLinks/${linkId}`);
  }
}

export async function revokeParentLinkRecord(
  instituteId: string,
  link: ParentStudentLink,
  actor: { uid: string; name: string; role: string },
  reason: string,
): Promise<void> {
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new Error('A revocation reason (at least 3 characters) is required.');
  }
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.parentLinks = store.parentLinks.map((l) =>
      l.id === link.id
        ? {
            ...l,
            verificationStatus: 'revoked',
            verifiedByUid: actor.uid,
            revocationReason: cleanReason.slice(0, 240),
            updatedAt: new Date().toISOString(),
          }
        : l,
    );
    syncDemoStudentLinkedParents(link.studentId);
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'PARENT_LINK_REVOKED',
      targetType: 'parentLink',
      targetId: link.id,
      outcome: 'success',
      reason: cleanReason.slice(0, 240),
      summary: `Revoked guardian access for ${link.parentName} on ${link.studentName}`,
    });
    return;
  }
  try {
    await updateDoc(doc(db, 'institutes', instituteId, 'parentLinks', link.id), {
      verificationStatus: 'revoked',
      verifiedByUid: actor.uid,
      revocationReason: cleanReason.slice(0, 240),
      updatedAt: serverTimestamp(),
    });
    await syncStudentLinkedParents(instituteId, link.studentId);
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'PARENT_LINK_REVOKED',
      targetType: 'parentLink',
      targetId: link.id,
      outcome: 'success',
      reason: cleanReason.slice(0, 240),
      summary: `Revoked guardian access for ${link.parentName} on ${link.studentName}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutes/${instituteId}/parentLinks/${link.id}`);
  }
}

export async function submitProfileCorrectionRequest(
  instituteId: string,
  actor: { uid: string; name: string },
  params: { student: Student; fieldLabel: string; proposedValue: string; reason: string },
): Promise<void> {
  const id = makeId('pcr');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().profileCorrections.unshift({
      id,
      organisationId: instituteId,
      studentId: params.student.id,
      studentName: params.student.fullName,
      requestedByUid: actor.uid,
      fieldLabel: params.fieldLabel.trim().slice(0, 80),
      proposedValue: params.proposedValue.trim().slice(0, 240),
      reason: params.reason.trim().slice(0, 300),
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: 'parent',
      action: 'PROFILE_CORRECTION_REQUESTED',
      targetType: 'profileCorrectionRequest',
      targetId: id,
      outcome: 'success',
      summary: `Requested correction for ${params.student.fullName} (${params.fieldLabel})`,
    });
    return;
  }
  try {
    await setDoc(doc(db, 'institutes', instituteId, 'profileCorrectionRequests', id), {
      organisationId: instituteId,
      studentId: params.student.id,
      studentName: params.student.fullName,
      requestedByUid: actor.uid,
      fieldLabel: params.fieldLabel.trim().slice(0, 80),
      proposedValue: params.proposedValue.trim().slice(0, 240),
      reason: params.reason.trim().slice(0, 300),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: 'parent',
      action: 'PROFILE_CORRECTION_REQUESTED',
      targetType: 'profileCorrectionRequest',
      targetId: id,
      outcome: 'success',
      summary: `Requested correction for ${params.student.fullName} (${params.fieldLabel})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/profileCorrectionRequests/${id}`);
  }
}

export async function reviewProfileCorrectionRequest(
  instituteId: string,
  req: ProfileCorrectionRequest,
  actor: { uid: string; name: string; role: string },
  decision: 'approved' | 'rejected',
): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.profileCorrections = store.profileCorrections.map((r) =>
      r.id === req.id
        ? { ...r, status: decision, reviewedByUid: actor.uid, updatedAt: new Date().toISOString() }
        : r,
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: `PROFILE_CORRECTION_${decision.toUpperCase()}`,
      targetType: 'profileCorrectionRequest',
      targetId: req.id,
      outcome: 'success',
      summary: `${decision} correction request for ${req.studentName} (${req.fieldLabel})`,
    });
    return;
  }
  try {
    await updateDoc(doc(db, 'institutes', instituteId, 'profileCorrectionRequests', req.id), {
      status: decision,
      reviewedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: `PROFILE_CORRECTION_${decision.toUpperCase()}`,
      targetType: 'profileCorrectionRequest',
      targetId: req.id,
      outcome: 'success',
      summary: `${decision} correction request for ${req.studentName} (${req.fieldLabel})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutes/${instituteId}/profileCorrectionRequests/${req.id}`);
  }
}

export async function saveAttendanceRegister(params: {
  instituteId: string;
  batch: Batch;
  date: string;
  entries: { student: Student; status: AttendanceMarkStatus; remarks?: string }[];
  finalize: boolean;
  explicitReviewConfirmed: boolean;
  existingSession?: AttendanceSession | null;
  existingEntries?: AttendanceEntry[];
  correctionReason?: string;
  actor: { uid: string; name: string; role: string };
}): Promise<void> {
  const {
    instituteId,
    batch,
    date,
    entries,
    finalize,
    explicitReviewConfirmed,
    existingSession,
    existingEntries = [],
    correctionReason,
    actor,
  } = params;

  if (finalize && !explicitReviewConfirmed) {
    throw new Error('Teacher must explicitly review and confirm every learner before finalisation.');
  }

  const isPostFinalCorrection = existingSession?.status === 'finalized';
  if (isPostFinalCorrection && (!correctionReason || correctionReason.trim().length < 3)) {
    throw new Error('A correction reason (minimum 3 characters) is required after attendance finalisation.');
  }

  const sessionId = existingSession?.id ?? `${batch.id}_${date}`;
  const targetSessionStatus: 'draft' | 'finalized' = isPostFinalCorrection
    ? 'finalized'
    : finalize
      ? 'finalized'
      : 'draft';

  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;
  for (const e of entries) {
    if (e.status === 'present') presentCount += 1;
    else if (e.status === 'absent') absentCount += 1;
    else lateCount += 1;
  }

  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    const nowIso = new Date().toISOString();
    const existingSessIdx = store.attendanceSessions.findIndex((s) => s.id === sessionId);
    const updatedSession: AttendanceSession = {
      id: sessionId,
      organisationId: instituteId,
      batchId: batch.id,
      batchName: batch.name,
      date,
      status: targetSessionStatus,
      totalStudents: entries.length,
      presentCount,
      absentCount,
      lateCount,
      reviewedByUid: actor.uid,
      reviewedByName: actor.name,
      correctionReason: isPostFinalCorrection ? correctionReason!.trim().slice(0, 240) : existingSession?.correctionReason,
      createdAt: existingSession?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
    if (existingSessIdx >= 0) {
      store.attendanceSessions[existingSessIdx] = updatedSession;
    } else {
      store.attendanceSessions.unshift(updatedSession);
    }

    for (const row of entries) {
      const entryId = `${sessionId}_${row.student.id}`;
      const idx = store.attendanceEntries.findIndex((e) => e.id === entryId);
      const nextEntry: AttendanceEntry = {
        id: entryId,
        organisationId: instituteId,
        sessionId,
        batchId: batch.id,
        batchName: batch.name,
        date,
        studentId: row.student.id,
        studentName: row.student.fullName,
        studentCode: row.student.studentCode,
        linkedParentUids: row.student.linkedParentUids,
        status: row.status,
        sessionStatus: targetSessionStatus,
        remarks: row.remarks?.trim().slice(0, 240) || undefined,
        markedByUid: actor.uid,
        createdAt: idx >= 0 ? store.attendanceEntries[idx].createdAt : nowIso,
        updatedAt: nowIso,
      };
      if (idx >= 0) {
        store.attendanceEntries[idx] = nextEntry;
      } else {
        store.attendanceEntries.unshift(nextEntry);
      }
    }

    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: isPostFinalCorrection
        ? 'ATTENDANCE_CORRECTED'
        : finalize
          ? 'ATTENDANCE_FINALIZED'
          : 'ATTENDANCE_DRAFT_SAVED',
      targetType: 'attendanceSession',
      targetId: sessionId,
      outcome: 'success',
      reason: correctionReason?.trim(),
      summary: `${isPostFinalCorrection ? 'Corrected finalized' : finalize ? 'Finalized' : 'Saved draft'} attendance for ${batch.name} (${date}): ${presentCount} present, ${absentCount} absent, ${lateCount} late`,
    });
    return;
  }

  const wb = writeBatch(db);
  const sessionRef = doc(db, 'institutes', instituteId, 'attendanceSessions', sessionId);

  if (!existingSession) {
    wb.set(
      sessionRef,
      stripUndefined({
        organisationId: instituteId,
        batchId: batch.id,
        batchName: batch.name,
        date,
        status: targetSessionStatus,
        totalStudents: entries.length,
        presentCount,
        absentCount,
        lateCount,
        reviewedByUid: actor.uid,
        reviewedByName: actor.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } else if (existingSession.status === 'draft') {
    wb.update(sessionRef, {
      status: targetSessionStatus,
      presentCount,
      absentCount,
      lateCount,
      reviewedByUid: actor.uid,
      reviewedByName: actor.name,
      updatedAt: serverTimestamp(),
    });
  } else {
    wb.update(sessionRef, {
      presentCount,
      absentCount,
      lateCount,
      reviewedByUid: actor.uid,
      reviewedByName: actor.name,
      correctionReason: correctionReason!.trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    });
  }

  const existingByStudent = new Map<string, AttendanceEntry>();
  for (const ex of existingEntries) {
    if (ex.sessionId === sessionId) existingByStudent.set(ex.studentId, ex);
  }

  for (const row of entries) {
    const entryId = `${sessionId}_${row.student.id}`;
    const entryRef = doc(db, 'institutes', instituteId, 'attendanceEntries', entryId);
    const existing = existingByStudent.get(row.student.id);
    if (!existing) {
      wb.set(
        entryRef,
        stripUndefined({
          organisationId: instituteId,
          sessionId,
          batchId: batch.id,
          batchName: batch.name,
          date,
          studentId: row.student.id,
          studentName: row.student.fullName,
          studentCode: row.student.studentCode,
          linkedParentUids: row.student.linkedParentUids,
          status: row.status,
          sessionStatus: targetSessionStatus,
          remarks: row.remarks?.trim().slice(0, 240) || undefined,
          markedByUid: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else if (existing.sessionStatus === 'draft') {
      wb.update(
        entryRef,
        stripUndefined({
          status: row.status,
          sessionStatus: targetSessionStatus,
          remarks: row.remarks?.trim().slice(0, 240) ?? existing.remarks ?? '',
          markedByUid: actor.uid,
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      wb.update(
        entryRef,
        stripUndefined({
          status: row.status,
          remarks: row.remarks?.trim().slice(0, 240) ?? existing.remarks ?? '',
          markedByUid: actor.uid,
          updatedAt: serverTimestamp(),
        }),
      );
    }
  }

  try {
    await wb.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `institutes/${instituteId}/attendanceSessions/${sessionId}`);
  }

  await logAuditEvent({
    instituteId,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    action: isPostFinalCorrection
      ? 'ATTENDANCE_CORRECTED'
      : finalize
        ? 'ATTENDANCE_FINALIZED'
        : 'ATTENDANCE_DRAFT_SAVED',
    targetType: 'attendanceSession',
    targetId: sessionId,
    outcome: 'success',
    reason: correctionReason?.trim(),
    summary: `${isPostFinalCorrection ? 'Corrected finalized' : finalize ? 'Finalized' : 'Saved draft'} attendance for ${batch.name} (${date}): ${presentCount} present, ${absentCount} absent, ${lateCount} late`,
  });
}

export async function createFeeLedgerRecord(
  instituteId: string,
  actor: { uid: string; name: string; role: string },
  params: {
    student: Student;
    batch?: Batch | null;
    feeTitle: string;
    baseRupees: string;
    discountRupees: string;
    scholarshipRupees: string;
    fineRupees: string;
    dueDate: string;
  },
): Promise<void> {
  const baseAmountPaise = rupeesToPaise(params.baseRupees);
  const discountPaise = rupeesToPaise(params.discountRupees || '0');
  const scholarshipPaise = rupeesToPaise(params.scholarshipRupees || '0');
  const finePaise = rupeesToPaise(params.fineRupees || '0');
  const calc = calculateLedgerTotals({
    baseAmountPaise,
    discountPaise,
    scholarshipPaise,
    finePaise,
    paidAmountPaise: 0,
    dueDate: params.dueDate,
  });

  const ledgerId = makeId('fee');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().feeLedgers.unshift({
      id: ledgerId,
      organisationId: instituteId,
      studentId: params.student.id,
      studentName: params.student.fullName,
      studentCode: params.student.studentCode,
      linkedParentUids: params.student.linkedParentUids,
      batchId: params.batch?.id || undefined,
      batchName: params.batch?.name || undefined,
      feeTitle: params.feeTitle.trim().slice(0, 140),
      baseAmountPaise,
      discountPaise,
      scholarshipPaise,
      finePaise,
      netAmountPaise: calc.netAmountPaise,
      paidAmountPaise: calc.paidAmountPaise,
      balancePaise: calc.balancePaise,
      dueDate: params.dueDate,
      status: calc.status,
      remindersPaused: calc.remindersPaused,
      createdAt: new Date().toISOString(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'FEE_LEDGER_CREATED',
      targetType: 'feeLedger',
      targetId: ledgerId,
      outcome: 'success',
      summary: `Created fee ledger "${params.feeTitle.trim()}" for ${params.student.fullName}`,
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'feeLedgers', ledgerId),
      stripUndefined({
        organisationId: instituteId,
        studentId: params.student.id,
        studentName: params.student.fullName,
        studentCode: params.student.studentCode,
        linkedParentUids: params.student.linkedParentUids,
        batchId: params.batch?.id || undefined,
        batchName: params.batch?.name || undefined,
        feeTitle: params.feeTitle.trim().slice(0, 140),
        baseAmountPaise,
        discountPaise,
        scholarshipPaise,
        finePaise,
        netAmountPaise: calc.netAmountPaise,
        paidAmountPaise: calc.paidAmountPaise,
        balancePaise: calc.balancePaise,
        dueDate: params.dueDate,
        status: calc.status,
        remindersPaused: calc.remindersPaused,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'FEE_LEDGER_CREATED',
      targetType: 'feeLedger',
      targetId: ledgerId,
      outcome: 'success',
      summary: `Created fee ledger "${params.feeTitle.trim()}" for ${params.student.fullName}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/feeLedgers/${ledgerId}`);
  }
}

export async function recordExternalFeePayment(
  instituteId: string,
  ledger: FeeLedger,
  actor: { uid: string; name: string; role: string },
  raw: {
    amountRupees: string;
    method: ExternalPaymentMethod;
    externalRef?: string;
    entryType: FeeEntryType;
    reason?: string;
    paidDate: string;
  },
): Promise<void> {
  const parsed = feePaymentCreateSchema.parse({
    ledgerId: ledger.id,
    amountRupees: raw.amountRupees,
    method: raw.method,
    externalRef: raw.externalRef ?? '',
    entryType: raw.entryType,
    reason: raw.reason ?? '',
    paidDate: raw.paidDate,
  });

  if (parsed.entryType !== 'payment' && parsed.reason.trim().length < 3) {
    throw new Error('A reason (at least 3 characters) is required for payment corrections, voids, or refunds.');
  }

  const rawPaise = rupeesToPaise(parsed.amountRupees);
  const signedPaise = parsed.entryType === 'payment' ? rawPaise : -rawPaise;
  const newPaidPaise = Math.max(0, ledger.paidAmountPaise + signedPaise);

  const calc = calculateLedgerTotals({
    baseAmountPaise: ledger.baseAmountPaise,
    discountPaise: ledger.discountPaise,
    scholarshipPaise: ledger.scholarshipPaise,
    finePaise: ledger.finePaise,
    paidAmountPaise: newPaidPaise,
    dueDate: ledger.dueDate,
  });

  const paymentId = makeId('pay');
  const receiptNumber = `RCP-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${paymentId
    .slice(-4)
    .toUpperCase()}`;

  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.feePayments.unshift({
      id: paymentId,
      organisationId: instituteId,
      ledgerId: ledger.id,
      studentId: ledger.studentId,
      studentName: ledger.studentName,
      studentCode: ledger.studentCode,
      linkedParentUids: ledger.linkedParentUids,
      receiptNumber,
      amountPaise: signedPaise,
      method: parsed.method,
      externalRef: parsed.externalRef || undefined,
      entryType: parsed.entryType,
      reason: parsed.reason ? parsed.reason.slice(0, 240) : undefined,
      recordedByUid: actor.uid,
      recordedByName: actor.name,
      paidDate: parsed.paidDate,
      createdAt: new Date().toISOString(),
    });
    store.feeLedgers = store.feeLedgers.map((l) =>
      l.id === ledger.id
        ? {
            ...l,
            paidAmountPaise: calc.paidAmountPaise,
            balancePaise: calc.balancePaise,
            status: calc.status,
            remindersPaused: calc.remindersPaused,
            updatedAt: new Date().toISOString(),
          }
        : l,
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: `FEE_${parsed.entryType.toUpperCase()}`,
      targetType: 'feePayment',
      targetId: paymentId,
      outcome: 'success',
      reason: parsed.reason || undefined,
      summary: `Recorded ${parsed.entryType} (${receiptNumber}) via ${parsed.method} for ${ledger.studentName}; balance now ${calc.balancePaise} paise${calc.remindersPaused ? ' (reminders auto-stopped)' : ''}`,
    });
    return;
  }

  const wb = writeBatch(db);
  wb.set(
    doc(db, 'institutes', instituteId, 'feePayments', paymentId),
    stripUndefined({
      organisationId: instituteId,
      ledgerId: ledger.id,
      studentId: ledger.studentId,
      studentName: ledger.studentName,
      studentCode: ledger.studentCode,
      linkedParentUids: ledger.linkedParentUids,
      receiptNumber,
      amountPaise: signedPaise,
      method: parsed.method,
      externalRef: parsed.externalRef || undefined,
      entryType: parsed.entryType,
      reason: parsed.reason ? parsed.reason.slice(0, 240) : undefined,
      recordedByUid: actor.uid,
      recordedByName: actor.name,
      paidDate: parsed.paidDate,
      createdAt: serverTimestamp(),
    }),
  );

  wb.update(doc(db, 'institutes', instituteId, 'feeLedgers', ledger.id), {
    paidAmountPaise: calc.paidAmountPaise,
    balancePaise: calc.balancePaise,
    status: calc.status,
    remindersPaused: calc.remindersPaused,
    updatedAt: serverTimestamp(),
  });

  try {
    await wb.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `institutes/${instituteId}/feePayments/${paymentId}`);
  }

  await logAuditEvent({
    instituteId,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    action: `FEE_${parsed.entryType.toUpperCase()}`,
    targetType: 'feePayment',
    targetId: paymentId,
    outcome: 'success',
    reason: parsed.reason || undefined,
    summary: `Recorded ${parsed.entryType} (${receiptNumber}) via ${parsed.method} for ${ledger.studentName}; balance now ${calc.balancePaise} paise${calc.remindersPaused ? ' (reminders auto-stopped)' : ''}`,
  });
}

export async function createExamRecord(
  instituteId: string,
  actor: { uid: string; name: string; role: string },
  raw: {
    title: string;
    batch: Batch;
    subject: string;
    examDate: string;
    maxMarks: number;
    passMarks: number;
  },
): Promise<void> {
  const id = makeId('exm');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().exams.unshift({
      id,
      organisationId: instituteId,
      title: raw.title.trim().slice(0, 140),
      batchId: raw.batch.id,
      batchName: raw.batch.name,
      subject: raw.subject.trim().slice(0, 120),
      examDate: raw.examDate,
      maxMarks: raw.maxMarks,
      passMarks: raw.passMarks,
      published: false,
      createdAt: new Date().toISOString(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'EXAM_CREATED',
      targetType: 'exam',
      targetId: id,
      outcome: 'success',
      summary: `Created exam "${raw.title.trim()}" for ${raw.batch.name}`,
    });
    return;
  }
  try {
    await setDoc(doc(db, 'institutes', instituteId, 'exams', id), {
      organisationId: instituteId,
      title: raw.title.trim().slice(0, 140),
      batchId: raw.batch.id,
      batchName: raw.batch.name,
      subject: raw.subject.trim().slice(0, 120),
      examDate: raw.examDate,
      maxMarks: raw.maxMarks,
      passMarks: raw.passMarks,
      published: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'EXAM_CREATED',
      targetType: 'exam',
      targetId: id,
      outcome: 'success',
      summary: `Created exam "${raw.title.trim()}" for ${raw.batch.name}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/exams/${id}`);
  }
}

export async function saveExamMarksBatch(
  instituteId: string,
  exam: Exam,
  rows: { student: Student; marksObtained: number }[],
  existingMarks: ExamMark[],
  actor: { uid: string; name: string; role: string },
): Promise<void> {
  const existingMap = new Map<string, ExamMark>();
  for (const m of existingMarks) {
    if (m.examId === exam.id) existingMap.set(m.studentId, m);
  }

  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    const nowIso = new Date().toISOString();
    for (const row of rows) {
      const clamped = Math.max(0, Math.min(exam.maxMarks, row.marksObtained));
      const grade = computeExamGrade(clamped, exam.maxMarks, exam.passMarks);
      const markId = `${exam.id}_${row.student.id}`;
      const idx = store.examMarks.findIndex((m) => m.id === markId);
      const nextMark: ExamMark = {
        id: markId,
        organisationId: instituteId,
        examId: exam.id,
        examTitle: exam.title,
        batchId: exam.batchId,
        studentId: row.student.id,
        studentName: row.student.fullName,
        studentCode: row.student.studentCode,
        linkedParentUids: row.student.linkedParentUids,
        marksObtained: clamped,
        maxMarks: exam.maxMarks,
        grade,
        published: exam.published,
        enteredByUid: actor.uid,
        createdAt: idx >= 0 ? store.examMarks[idx].createdAt : nowIso,
        updatedAt: nowIso,
      };
      if (idx >= 0) {
        store.examMarks[idx] = nextMark;
      } else {
        store.examMarks.push(nextMark);
      }
    }
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'EXAM_MARKS_SAVED',
      targetType: 'exam',
      targetId: exam.id,
      outcome: 'success',
      summary: `Saved marks for ${rows.length} students in ${exam.title}`,
    });
    return;
  }

  const wb = writeBatch(db);
  for (const row of rows) {
    const clamped = Math.max(0, Math.min(exam.maxMarks, row.marksObtained));
    const grade = computeExamGrade(clamped, exam.maxMarks, exam.passMarks);
    const markId = `${exam.id}_${row.student.id}`;
    const ref = doc(db, 'institutes', instituteId, 'examMarks', markId);
    const existing = existingMap.get(row.student.id);
    if (!existing) {
      wb.set(ref, {
        organisationId: instituteId,
        examId: exam.id,
        examTitle: exam.title,
        batchId: exam.batchId,
        studentId: row.student.id,
        studentName: row.student.fullName,
        studentCode: row.student.studentCode,
        linkedParentUids: row.student.linkedParentUids,
        marksObtained: clamped,
        maxMarks: exam.maxMarks,
        grade,
        published: exam.published,
        enteredByUid: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      wb.update(ref, {
        marksObtained: clamped,
        grade,
        enteredByUid: actor.uid,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await wb.commit();
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'EXAM_MARKS_SAVED',
      targetType: 'exam',
      targetId: exam.id,
      outcome: 'success',
      summary: `Saved marks for ${rows.length} students in ${exam.title}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `institutes/${instituteId}/examMarks`);
  }
}

export async function publishExamResults(
  instituteId: string,
  exam: Exam,
  examMarks: ExamMark[],
  actor: { uid: string; name: string; role: string },
): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.exams = store.exams.map((ex) =>
      ex.id === exam.id ? { ...ex, published: true, publishedByUid: actor.uid, updatedAt: new Date().toISOString() } : ex,
    );
    store.examMarks = store.examMarks.map((m) =>
      m.examId === exam.id ? { ...m, published: true, updatedAt: new Date().toISOString() } : m,
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'EXAM_RESULTS_PUBLISHED',
      targetType: 'exam',
      targetId: exam.id,
      outcome: 'success',
      summary: `Published results for "${exam.title}" to linked parents`,
    });
    return;
  }
  const wb = writeBatch(db);
  wb.update(doc(db, 'institutes', instituteId, 'exams', exam.id), {
    published: true,
    publishedByUid: actor.uid,
    updatedAt: serverTimestamp(),
  });
  for (const mark of examMarks) {
    if (mark.examId === exam.id) {
      wb.update(doc(db, 'institutes', instituteId, 'examMarks', mark.id), {
        published: true,
        updatedAt: serverTimestamp(),
      });
    }
  }
  try {
    await wb.commit();
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'EXAM_RESULTS_PUBLISHED',
      targetType: 'exam',
      targetId: exam.id,
      outcome: 'success',
      summary: `Published results for "${exam.title}" to linked parents`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutes/${instituteId}/exams/${exam.id}`);
  }
}

export async function createTimetableSlotRecord(
  instituteId: string,
  raw: {
    batch: Batch;
    dayOfWeek: WeekdayShort;
    startTime: string;
    endTime: string;
    subject: string;
    teacherName: string;
    room?: string;
  },
): Promise<void> {
  const id = makeId('tt');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().timetableSlots.push({
      id,
      organisationId: instituteId,
      batchId: raw.batch.id,
      batchName: raw.batch.name,
      dayOfWeek: raw.dayOfWeek,
      startTime: raw.startTime.trim().slice(0, 16),
      endTime: raw.endTime.trim().slice(0, 16),
      subject: raw.subject.trim().slice(0, 120),
      teacherName: raw.teacherName.trim().slice(0, 120),
      room: raw.room?.trim().slice(0, 64) || undefined,
      createdAt: new Date().toISOString(),
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'timetableSlots', id),
      stripUndefined({
        organisationId: instituteId,
        batchId: raw.batch.id,
        batchName: raw.batch.name,
        dayOfWeek: raw.dayOfWeek,
        startTime: raw.startTime.trim().slice(0, 16),
        endTime: raw.endTime.trim().slice(0, 16),
        subject: raw.subject.trim().slice(0, 120),
        teacherName: raw.teacherName.trim().slice(0, 120),
        room: raw.room?.trim().slice(0, 64) || undefined,
        createdAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/timetableSlots/${id}`);
  }
}

export async function deleteTimetableSlotRecord(instituteId: string, slotId: string): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.timetableSlots = store.timetableSlots.filter((s) => s.id !== slotId);
    return;
  }
  try {
    await deleteDoc(doc(db, 'institutes', instituteId, 'timetableSlots', slotId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `institutes/${instituteId}/timetableSlots/${slotId}`);
  }
}

export async function createCalendarEventRecord(
  instituteId: string,
  actorUid: string,
  raw: {
    title: string;
    category: CalendarEvent['category'];
    eventDate: string;
    batchId?: string;
    description?: string;
  },
): Promise<void> {
  const id = makeId('evt');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().calendarEvents.push({
      id,
      organisationId: instituteId,
      title: raw.title.trim().slice(0, 140),
      category: raw.category,
      eventDate: raw.eventDate,
      batchId: raw.batchId || undefined,
      description: raw.description?.trim().slice(0, 400) || undefined,
      createdByUid: actorUid,
      createdAt: new Date().toISOString(),
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'calendarEvents', id),
      stripUndefined({
        organisationId: instituteId,
        title: raw.title.trim().slice(0, 140),
        category: raw.category,
        eventDate: raw.eventDate,
        batchId: raw.batchId || undefined,
        description: raw.description?.trim().slice(0, 400) || undefined,
        createdByUid: actorUid,
        createdAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/calendarEvents/${id}`);
  }
}

export async function deleteCalendarEventRecord(instituteId: string, eventId: string): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.calendarEvents = store.calendarEvents.filter((e) => e.id !== eventId);
    return;
  }
  try {
    await deleteDoc(doc(db, 'institutes', instituteId, 'calendarEvents', eventId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `institutes/${instituteId}/calendarEvents/${eventId}`);
  }
}

export async function createHomeworkRecord(
  instituteId: string,
  actor: { uid: string; name: string },
  batch: Batch,
  raw: {
    type: 'homework' | 'study_material';
    title: string;
    subject: string;
    description: string;
    dueDate?: string;
    resourceUrl?: string;
  },
): Promise<void> {
  const parsed = homeworkCreateSchema.parse({
    type: raw.type,
    title: raw.title,
    batchId: batch.id,
    subject: raw.subject,
    description: raw.description,
    dueDate: raw.dueDate ?? '',
    resourceUrl: raw.resourceUrl ?? '',
  });
  const id = makeId('hw');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().homework.unshift({
      id,
      organisationId: instituteId,
      type: parsed.type,
      title: parsed.title,
      batchId: batch.id,
      batchName: batch.name,
      subject: parsed.subject,
      description: parsed.description,
      dueDate: parsed.dueDate || undefined,
      resourceUrl: parsed.resourceUrl || undefined,
      createdByUid: actor.uid,
      createdByName: actor.name.slice(0, 120),
      createdAt: new Date().toISOString(),
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'homework', id),
      stripUndefined({
        organisationId: instituteId,
        type: parsed.type,
        title: parsed.title,
        batchId: batch.id,
        batchName: batch.name,
        subject: parsed.subject,
        description: parsed.description,
        dueDate: parsed.dueDate || undefined,
        resourceUrl: parsed.resourceUrl || undefined,
        createdByUid: actor.uid,
        createdByName: actor.name.slice(0, 120),
        createdAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/homework/${id}`);
  }
}

export async function deleteHomeworkRecord(instituteId: string, homeworkId: string): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.homework = store.homework.filter((h) => h.id !== homeworkId);
    return;
  }
  try {
    await deleteDoc(doc(db, 'institutes', instituteId, 'homework', homeworkId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `institutes/${instituteId}/homework/${homeworkId}`);
  }
}

export async function createAnnouncementRecord(
  instituteId: string,
  actor: { uid: string; name: string; role: string },
  raw: {
    title: string;
    body: string;
    audience: Announcement['audience'];
    batchId?: string;
    aiAssisted: boolean;
    publishImmediately: boolean;
    humanApproved: boolean;
  },
): Promise<void> {
  if (raw.publishImmediately && !raw.humanApproved) {
    throw new Error('Explicit human review confirmation is required before publishing notices.');
  }
  const id = makeId('ann');
  const status = raw.publishImmediately ? 'published' : 'draft';
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    const nowIso = new Date().toISOString();
    store.announcements.unshift({
      id,
      organisationId: instituteId,
      title: raw.title.trim().slice(0, 160),
      body: raw.body.trim().slice(0, 2000),
      audience: raw.audience,
      batchId: raw.batchId || undefined,
      aiAssisted: raw.aiAssisted,
      approvedByUid: actor.uid,
      approvedByName: actor.name.slice(0, 120),
      status,
      createdAt: nowIso,
    });
    store.communicationLogs.unshift({
      id: makeId('com'),
      organisationId: instituteId,
      channel: 'in_app',
      recipientLabel: `Audience: ${raw.audience}`,
      subject: raw.title.trim().slice(0, 160),
      body: raw.body.trim().slice(0, 1000),
      aiDrafted: raw.aiAssisted,
      status: raw.publishImmediately ? 'sent' : 'draft_pending_review',
      approvedByUid: raw.publishImmediately ? actor.uid : undefined,
      createdByUid: actor.uid,
      createdAt: nowIso,
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: raw.publishImmediately ? 'ANNOUNCEMENT_PUBLISHED' : 'ANNOUNCEMENT_DRAFTED',
      targetType: 'announcement',
      targetId: id,
      outcome: 'success',
      summary: `${raw.publishImmediately ? 'Published' : 'Saved draft'} notice "${raw.title.trim()}" (AI assisted: ${raw.aiAssisted ? 'yes' : 'no'})`,
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'announcements', id),
      stripUndefined({
        organisationId: instituteId,
        title: raw.title.trim().slice(0, 160),
        body: raw.body.trim().slice(0, 2000),
        audience: raw.audience,
        batchId: raw.batchId || undefined,
        aiAssisted: raw.aiAssisted,
        approvedByUid: actor.uid,
        approvedByName: actor.name.slice(0, 120),
        status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    const logId = makeId('com');
    await setDoc(
      doc(db, 'institutes', instituteId, 'communicationLogs', logId),
      stripUndefined({
        organisationId: instituteId,
        channel: 'in_app',
        recipientLabel: `Audience: ${raw.audience}`,
        subject: raw.title.trim().slice(0, 160),
        body: raw.body.trim().slice(0, 1000),
        aiDrafted: raw.aiAssisted,
        status: raw.publishImmediately ? 'sent' : 'draft_pending_review',
        approvedByUid: raw.publishImmediately ? actor.uid : undefined,
        createdByUid: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: raw.publishImmediately ? 'ANNOUNCEMENT_PUBLISHED' : 'ANNOUNCEMENT_DRAFTED',
      targetType: 'announcement',
      targetId: id,
      outcome: 'success',
      summary: `${raw.publishImmediately ? 'Published' : 'Saved draft'} notice "${raw.title.trim()}" (AI assisted: ${raw.aiAssisted ? 'yes' : 'no'})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/announcements/${id}`);
  }
}

export async function publishDraftAnnouncement(
  instituteId: string,
  announcement: Announcement,
  actor: { uid: string; name: string; role: string },
): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.announcements = store.announcements.map((a) =>
      a.id === announcement.id
        ? {
            ...a,
            status: 'published',
            approvedByUid: actor.uid,
            approvedByName: actor.name.slice(0, 120),
            updatedAt: new Date().toISOString(),
          }
        : a,
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'ANNOUNCEMENT_PUBLISHED',
      targetType: 'announcement',
      targetId: announcement.id,
      outcome: 'success',
      summary: `Approved and published draft notice "${announcement.title}"`,
    });
    return;
  }
  try {
    await updateDoc(doc(db, 'institutes', instituteId, 'announcements', announcement.id), {
      status: 'published',
      approvedByUid: actor.uid,
      approvedByName: actor.name.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'ANNOUNCEMENT_PUBLISHED',
      targetType: 'announcement',
      targetId: announcement.id,
      outcome: 'success',
      summary: `Approved and published draft notice "${announcement.title}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutes/${instituteId}/announcements/${announcement.id}`);
  }
}

export async function createParentQueryRecord(
  instituteId: string,
  actor: { uid: string; name: string },
  student: Student,
  raw: { category: ParentQuery['category']; subject: string; message: string },
): Promise<void> {
  const id = makeId('qry');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().parentQueries.unshift({
      id,
      organisationId: instituteId,
      category: raw.category,
      studentId: student.id,
      studentName: student.fullName,
      linkedParentUids: student.linkedParentUids,
      parentUid: actor.uid,
      parentName: actor.name.slice(0, 120),
      subject: raw.subject.trim().slice(0, 160),
      message: raw.message.trim().slice(0, 1000),
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    return;
  }
  try {
    await setDoc(doc(db, 'institutes', instituteId, 'parentQueries', id), {
      organisationId: instituteId,
      category: raw.category,
      studentId: student.id,
      studentName: student.fullName,
      linkedParentUids: student.linkedParentUids,
      parentUid: actor.uid,
      parentName: actor.name.slice(0, 120),
      subject: raw.subject.trim().slice(0, 160),
      message: raw.message.trim().slice(0, 1000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/parentQueries/${id}`);
  }
}

export async function replyParentQueryRecord(
  instituteId: string,
  pq: ParentQuery,
  actor: { uid: string; name: string },
  replyText: string,
  status: 'replied' | 'resolved',
): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.parentQueries = store.parentQueries.map((item) =>
      item.id === pq.id
        ? {
            ...item,
            replyText: replyText.trim().slice(0, 1000),
            repliedByUid: actor.uid,
            repliedByName: actor.name.slice(0, 120),
            status,
            updatedAt: new Date().toISOString(),
          }
        : item,
    );
    return;
  }
  try {
    await updateDoc(doc(db, 'institutes', instituteId, 'parentQueries', pq.id), {
      replyText: replyText.trim().slice(0, 1000),
      repliedByUid: actor.uid,
      repliedByName: actor.name.slice(0, 120),
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutes/${instituteId}/parentQueries/${pq.id}`);
  }
}

export async function createEnquiryRecord(
  instituteId: string,
  actorUid: string,
  raw: {
    studentName: string;
    parentName: string;
    phone: string;
    email?: string;
    interestedCourse: string;
    notes?: string;
  },
): Promise<void> {
  const id = makeId('enq');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().enquiries.unshift({
      id,
      organisationId: instituteId,
      studentName: raw.studentName.trim().slice(0, 120),
      parentName: raw.parentName.trim().slice(0, 120),
      phone: raw.phone.trim().slice(0, 32),
      email: raw.email?.trim().slice(0, 200) || undefined,
      interestedCourse: raw.interestedCourse.trim().slice(0, 120),
      notes: raw.notes?.trim().slice(0, 500) || undefined,
      status: 'new',
      createdByUid: actorUid,
      createdAt: new Date().toISOString(),
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'institutes', instituteId, 'enquiries', id),
      stripUndefined({
        organisationId: instituteId,
        studentName: raw.studentName.trim().slice(0, 120),
        parentName: raw.parentName.trim().slice(0, 120),
        phone: raw.phone.trim().slice(0, 32),
        email: raw.email?.trim().slice(0, 200) || undefined,
        interestedCourse: raw.interestedCourse.trim().slice(0, 120),
        notes: raw.notes?.trim().slice(0, 500) || undefined,
        status: 'new',
        createdByUid: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/enquiries/${id}`);
  }
}

export async function updateEnquiryStatus(
  instituteId: string,
  enquiryId: string,
  status: Enquiry['status'],
): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.enquiries = store.enquiries.map((item) =>
      item.id === enquiryId ? { ...item, status, updatedAt: new Date().toISOString() } : item,
    );
    return;
  }
  try {
    await updateDoc(doc(db, 'institutes', instituteId, 'enquiries', enquiryId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutes/${instituteId}/enquiries/${enquiryId}`);
  }
}

export async function createLeaveRequestRecord(
  instituteId: string,
  actor: { uid: string; name: string },
  raw: { fromDate: string; toDate: string; reason: string },
): Promise<void> {
  const id = makeId('lv');
  if (isDemoInstitute(instituteId)) {
    getDemoStore().leaveRequests.unshift({
      id,
      organisationId: instituteId,
      staffUid: actor.uid,
      staffName: actor.name.slice(0, 120),
      fromDate: raw.fromDate,
      toDate: raw.toDate,
      reason: raw.reason.trim().slice(0, 400),
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    return;
  }
  try {
    await setDoc(doc(db, 'institutes', instituteId, 'leaveRequests', id), {
      organisationId: instituteId,
      staffUid: actor.uid,
      staffName: actor.name.slice(0, 120),
      fromDate: raw.fromDate,
      toDate: raw.toDate,
      reason: raw.reason.trim().slice(0, 400),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutes/${instituteId}/leaveRequests/${id}`);
  }
}

export async function reviewLeaveRequestRecord(
  instituteId: string,
  leave: LeaveRequest,
  actor: { uid: string; name: string; role: string },
  decision: 'approved' | 'rejected',
): Promise<void> {
  if (isDemoInstitute(instituteId)) {
    const store = getDemoStore();
    store.leaveRequests = store.leaveRequests.map((item) =>
      item.id === leave.id
        ? { ...item, status: decision, reviewedByUid: actor.uid, updatedAt: new Date().toISOString() }
        : item,
    );
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: `LEAVE_${decision.toUpperCase()}`,
      targetType: 'leaveRequest',
      targetId: leave.id,
      outcome: 'success',
      summary: `${decision} leave request for ${leave.staffName} (${leave.fromDate} to ${leave.toDate})`,
    });
    return;
  }
  try {
    await updateDoc(doc(db, 'institutes', instituteId, 'leaveRequests', leave.id), {
      status: decision,
      reviewedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent({
      instituteId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: `LEAVE_${decision.toUpperCase()}`,
      targetType: 'leaveRequest',
      targetId: leave.id,
      outcome: 'success',
      summary: `${decision} leave request for ${leave.staffName} (${leave.fromDate} to ${leave.toDate})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutes/${instituteId}/leaveRequests/${leave.id}`);
  }
}

export async function requestPreviewPlanChange(
  institute: Institute,
  requestedPlan: PlanTier,
  actorUid: string,
  notes?: string,
): Promise<void> {
  const id = makeId('pln');
  if (isDemoInstitute(institute.id)) {
    getDemoStore().planRequests.unshift({
      id,
      instituteId: institute.id,
      instituteName: institute.name,
      currentPlan: institute.planTier,
      requestedPlan,
      requestedByUid: actorUid,
      status: 'preview_pending',
      notes: notes?.trim().slice(0, 300) || undefined,
      createdAt: new Date().toISOString(),
    });
    return;
  }
  try {
    await setDoc(
      doc(db, 'planPreviewRequests', id),
      stripUndefined({
        instituteId: institute.id,
        instituteName: institute.name,
        currentPlan: institute.planTier,
        requestedPlan,
        requestedByUid: actorUid,
        status: 'preview_pending',
        notes: notes?.trim().slice(0, 300) || undefined,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `planPreviewRequests/${id}`);
  }
}

export async function listSuperAdminConsoleData(): Promise<{
  institutes: Institute[];
  planRequests: PlanPreviewRequest[];
}> {
  try {
    const [instSnap, planSnap] = await Promise.all([
      getDocs(query(collection(db, 'institutes'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'planPreviewRequests'), orderBy('createdAt', 'desc'), limit(100))),
    ]);
    return {
      institutes: instSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Institute, 'id'>) })),
      planRequests: planSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlanPreviewRequest, 'id'>) })),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'superAdminConsole');
  }
}

export async function listOwnPlanPreviewRequests(uid: string): Promise<PlanPreviewRequest[]> {
  if (uid === DEMO_STAFF_UID || uid === DEMO_PARENT_UID) {
    return [...getDemoStore().planRequests];
  }
  try {
    const q = query(collection(db, 'planPreviewRequests'), where('requestedByUid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlanPreviewRequest, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'planPreviewRequests');
  }
}

export async function resolveSuperAdminPlanPreview(
  req: PlanPreviewRequest,
  decision: 'preview_approved' | 'preview_declined',
  aiDailyLimit: number,
  emailMonthlyLimit: number,
): Promise<void> {
  const wb = writeBatch(db);
  wb.update(doc(db, 'planPreviewRequests', req.id), {
    status: decision,
    updatedAt: serverTimestamp(),
  });
  if (decision === 'preview_approved') {
    wb.update(doc(db, 'institutes', req.instituteId), {
      planTier: req.requestedPlan,
      aiDailyLimit,
      emailMonthlyLimit,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await wb.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `planPreviewRequests/${req.id}`);
  }
}
