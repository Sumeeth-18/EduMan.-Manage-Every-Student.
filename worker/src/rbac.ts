import type { VerifiedFirebaseUser } from './auth';
import type { WorkerFirestoreClient } from './firestore';

export type WorkerPermission =
  | 'institute.manage'
  | 'branches.manage'
  | 'members.manage'
  | 'students.read'
  | 'students.write'
  | 'attendance.take'
  | 'attendance.correct_finalized'
  | 'fees.read'
  | 'fees.collect'
  | 'fees.correct_void'
  | 'comms.announce'
  | 'comms.approve_send'
  | 'ai.draft';

export interface ActiveMemberContext {
  uid: string;
  email: string;
  role: string;
  permissions: string[];
  status: string;
  isSuperAdmin: boolean;
}

export async function resolveInstituteMemberContext(
  firestore: WorkerFirestoreClient,
  user: VerifiedFirebaseUser,
  instituteId: string,
  superAdminEmailsCsv: string,
): Promise<ActiveMemberContext> {
  const allowedSuperAdmins = new Set(
    superAdminEmailsCsv
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  const superAdminDoc = await firestore.getDocument(`superAdmins/${user.uid}`);
  const isSuperAdmin = Boolean(superAdminDoc) || allowedSuperAdmins.has(user.email.toLowerCase());

  const memberDoc = await firestore.getDocument<{
    role?: string;
    permissions?: string[];
    status?: string;
  }>(`institutes/${instituteId}/members/${user.uid}`);

  if (!memberDoc && !isSuperAdmin) {
    throw new Error('FORBIDDEN: Not an active member of this institute.');
  }

  if (memberDoc && memberDoc.status !== 'active' && !isSuperAdmin) {
    throw new Error('FORBIDDEN: Membership is suspended.');
  }

  return {
    uid: user.uid,
    email: user.email,
    role: memberDoc?.role ?? (isSuperAdmin ? 'super_admin' : 'unknown'),
    permissions: Array.isArray(memberDoc?.permissions) ? memberDoc.permissions : [],
    status: memberDoc?.status ?? 'active',
    isSuperAdmin,
  };
}

export function assertWorkerPermission(ctx: ActiveMemberContext, perm: WorkerPermission): void {
  if (ctx.isSuperAdmin || ctx.role === 'owner' || ctx.role === 'admin') {
    return;
  }
  if (!ctx.permissions.includes(perm)) {
    throw new Error(`FORBIDDEN: Missing required permission ${perm}.`);
  }
}
