import type { BaseCustomRole, InstituteMember, MemberRole, PermissionKey, UserMembership } from './types';

export const ALL_PERMISSIONS: { key: PermissionKey; module: string; label: string }[] = [
  { key: 'institute.manage', module: 'Institute', label: 'Manage institute settings' },
  { key: 'branches.manage', module: 'Institute', label: 'Create and manage branches' },
  { key: 'members.manage', module: 'Access & Staff', label: 'Invite staff/parents and assign roles' },
  { key: 'custom_roles.manage', module: 'Access & Staff', label: 'Create and manage custom role templates' },
  { key: 'academics.manage', module: 'Academics', label: 'Create courses, subjects and batches' },
  { key: 'students.read', module: 'Students', label: 'View student profiles' },
  { key: 'students.write', module: 'Students', label: 'Create and edit student profiles & enquiries' },
  { key: 'parent_links.manage', module: 'Parents', label: 'Verify, consent and revoke parent-student links' },
  { key: 'attendance.take', module: 'Attendance', label: 'Mark and finalize batch attendance registers' },
  { key: 'attendance.correct_finalized', module: 'Attendance', label: 'Correct finalized attendance with reason' },
  { key: 'fees.read', module: 'Fees', label: 'View fee ledgers and payment receipts' },
  { key: 'fees.collect', module: 'Fees', label: 'Create fee ledgers and record external payments' },
  { key: 'fees.correct_void', module: 'Fees', label: 'Record payment corrections, voids or refunds' },
  { key: 'exams.manage', module: 'Exams', label: 'Create exams and enter marks' },
  { key: 'exams.publish', module: 'Exams', label: 'Publish verified exam results to parents' },
  { key: 'timetable.manage', module: 'Timetable', label: 'Manage class timetable and calendar events' },
  { key: 'homework.manage', module: 'Learning', label: 'Post homework and study material links' },
  { key: 'comms.announce', module: 'Communication', label: 'Draft announcements and communication logs' },
  { key: 'comms.approve_send', module: 'Communication', label: 'Approve and publish notices/messages' },
  { key: 'comms.queries', module: 'Communication', label: 'Reply to and resolve parent queries' },
  { key: 'leaves.review', module: 'Staff', label: 'Review and approve staff leave requests' },
  { key: 'reports.view', module: 'Reports', label: 'View and export academic and financial reports' },
  { key: 'audit.view', module: 'Governance', label: 'Inspect immutable institute audit logs' },
  { key: 'ai.draft', module: 'AI Assistance', label: 'Use AI assistant to draft notices & summaries' },
];

const ALL_PERMISSION_KEYS: PermissionKey[] = ALL_PERMISSIONS.map((p) => p.key);

export const ROLE_DEFAULT_PERMISSIONS: Record<MemberRole, PermissionKey[]> = {
  owner: ALL_PERMISSION_KEYS,
  admin: ALL_PERMISSION_KEYS,
  manager: [
    'branches.manage',
    'members.manage',
    'academics.manage',
    'students.read',
    'students.write',
    'parent_links.manage',
    'attendance.take',
    'attendance.correct_finalized',
    'fees.read',
    'fees.collect',
    'exams.manage',
    'exams.publish',
    'timetable.manage',
    'homework.manage',
    'comms.announce',
    'comms.approve_send',
    'comms.queries',
    'leaves.review',
    'reports.view',
    'audit.view',
    'ai.draft',
  ],
  teacher: [
    'students.read',
    'attendance.take',
    'exams.manage',
    'timetable.manage',
    'homework.manage',
    'comms.announce',
    'comms.queries',
    'reports.view',
    'ai.draft',
  ],
  accountant: [
    'students.read',
    'fees.read',
    'fees.collect',
    'fees.correct_void',
    'reports.view',
    'audit.view',
    'ai.draft',
  ],
  receptionist: [
    'students.read',
    'students.write',
    'parent_links.manage',
    'fees.read',
    'timetable.manage',
    'comms.queries',
  ],
  parent: [],
  custom: [],
};

export function getDefaultPermissionsForRole(role: Exclude<MemberRole, 'custom'>): PermissionKey[] {
  return [...ROLE_DEFAULT_PERMISSIONS[role]];
}

/**
 * Ensures custom role permissions are valid PermissionKey values and never exceed
 * the delegator's own granted permissions (unless superAdmin / owner / admin).
 */
export function sanitizeCustomRolePermissions(
  requested: string[],
  delegator: { role: MemberRole; permissions: PermissionKey[]; isSuperAdmin?: boolean },
): PermissionKey[] {
  const validSet = new Set<PermissionKey>(ALL_PERMISSION_KEYS);
  const canGrantAll =
    Boolean(delegator.isSuperAdmin) || delegator.role === 'owner' || delegator.role === 'admin';
  const delegatorSet = new Set<PermissionKey>(delegator.permissions);

  const unique = new Set<PermissionKey>();
  for (const item of requested) {
    if (validSet.has(item as PermissionKey)) {
      const perm = item as PermissionKey;
      if (canGrantAll || delegatorSet.has(perm)) {
        unique.add(perm);
      }
    }
  }
  return Array.from(unique);
}

export function getBaseRolePermissions(baseRole: BaseCustomRole): PermissionKey[] {
  return [...ROLE_DEFAULT_PERMISSIONS[baseRole]];
}

export function hasPermission(
  membership: Pick<UserMembership | InstituteMember, 'role' | 'permissions' | 'status'> | null | undefined,
  permission: PermissionKey,
  isSuperAdmin = false,
): boolean {
  if (isSuperAdmin) return true;
  if (!membership || membership.status !== 'active') return false;
  if (membership.role === 'owner' || membership.role === 'admin') return true;
  return membership.permissions.includes(permission);
}

export function isStaffRole(role: MemberRole | null | undefined): boolean {
  return Boolean(role && role !== 'parent');
}

export function formatRoleLabel(
  role: MemberRole,
  customRoleName?: string,
): string {
  if (role === 'custom' && customRoleName) return customRoleName;
  const labels: Record<MemberRole, string> = {
    owner: 'Owner',
    admin: 'Admin',
    manager: 'Manager',
    teacher: 'Teacher',
    parent: 'Parent',
    accountant: 'Accountant',
    receptionist: 'Receptionist',
    custom: 'Custom Role',
  };
  return labels[role] ?? role;
}
