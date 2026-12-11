'use client';

import React, { useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  CheckSquare,
  FileSearch,
  GraduationCap,
  History,
  IndianRupee,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  PlusCircle,
  RefreshCw,
  Search,
  Shield,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { auth } from '@/src/lib/firebase';
import type { GuestPerspective } from '@/src/lib/eduman-service';
import { formatRoleLabel, hasPermission, isStaffRole } from '@/src/lib/rbac';
import type {
  AppSectionId,
  Institute,
  InstituteMember,
  ThemePreference,
  UserMembership,
} from '@/src/lib/types';
import { EduManFooter } from './EduManFooter';
import { EduManLogo } from './EduManLogo';
import { PWAInstallButton } from './PWAControls';

interface NavItem {
  id: AppSectionId;
  label: string;
  icon: React.FC<{ className?: string }>;
}

interface AppShellProps {
  institute: Institute;
  currentMember: InstituteMember | null;
  membership: UserMembership | null;
  allMemberships: UserMembership[];
  isSuperAdmin: boolean;
  userEmail: string;
  userDisplayName: string;
  activeSection: AppSectionId;
  onSelectSection: (id: AppSectionId) => void;
  onSwitchWorkspace: (instituteId: string) => void;
  onManageWorkspaces: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  theme: ThemePreference;
  onToggleTheme: () => void;
  isGuestPreview?: boolean;
  guestPerspective?: GuestPerspective;
  onSwitchGuestPerspective?: (next: GuestPerspective) => void;
  onExitGuestPreview?: (target?: 'home' | 'signin' | 'signup') => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  institute,
  currentMember,
  membership,
  allMemberships,
  isSuperAdmin,
  userEmail,
  userDisplayName,
  activeSection,
  onSelectSection,
  onSwitchWorkspace,
  onManageWorkspaces,
  onRefresh,
  refreshing,
  theme,
  onToggleTheme,
  isGuestPreview = false,
  guestPerspective = 'staff',
  onSwitchGuestPerspective,
  onExitGuestPreview,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const roleSource = currentMember ?? membership;
  const isStaff = isSuperAdmin || isStaffRole(roleSource?.role);
  const canViewAudit = isSuperAdmin || hasPermission(roleSource, 'audit.view', isSuperAdmin);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'students', label: isStaff ? 'Students' : 'Linked Children', icon: GraduationCap },
    { id: 'parents', label: 'Parent Links', icon: UserCheck },
    { id: 'academics', label: 'Courses & Batches', icon: BookOpen },
    { id: 'attendance', label: 'Attendance', icon: CheckSquare },
    { id: 'fees', label: 'Fees & Receipts', icon: IndianRupee },
    { id: 'exams', label: 'Exams & Results', icon: Award },
    { id: 'timetable', label: 'Timetable', icon: CalendarDays },
    { id: 'homework', label: 'Homework', icon: FileSearch },
    { id: 'communication', label: 'Notices & Queries', icon: Megaphone },
    ...(isStaff
      ? [
          { id: 'staff' as const, label: 'Staff & Leaves', icon: Users },
          { id: 'reports' as const, label: 'Reports', icon: BarChart3 },
          { id: 'search' as const, label: 'Search', icon: Search },
          { id: 'institute' as const, label: 'Institute & Roles', icon: Building2 },
        ]
      : []),
    ...(canViewAudit ? [{ id: 'audit' as const, label: 'Audit Log', icon: History }] : []),
    { id: 'privacy', label: 'Privacy & Account', icon: Lock },
    ...(isSuperAdmin ? [{ id: 'superadmin' as const, label: 'Super Admin', icon: Shield }] : []),
  ];

  const activeRoleLabel = isSuperAdmin && !currentMember
    ? 'Super Admin'
    : roleSource
      ? formatRoleLabel(roleSource.role, roleSource.customRoleName)
      : 'Member';

  const handleNavClick = (id: AppSectionId) => {
    onSelectSection(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-dvh bg-[#F8FAFC] text-neutral-900 dark:bg-[#111111] dark:text-neutral-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[16rem] flex-col border-r border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#151515] lg:flex">
        <div className="flex items-center gap-3 border-b border-neutral-200 px-4 py-4 dark:border-neutral-800">
          <EduManLogo size="sm" />
          <p className="font-serif text-lg leading-none text-[#0E324D] dark:text-white">EduMan.</p>
        </div>

        <div className="border-b border-neutral-200 p-3 dark:border-neutral-800">
          <label htmlFor="desktop-ws-select" className="block text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Active Institute
          </label>
          <select
            id="desktop-ws-select"
            value={institute.id}
            disabled={isGuestPreview}
            onChange={(e) => {
              if (e.target.value === '__manage__') {
                onManageWorkspaces();
              } else {
                onSwitchWorkspace(e.target.value);
              }
            }}
            className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-xs font-medium text-neutral-900 focus:border-[#204E72] focus:outline-none disabled:opacity-80 dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100"
          >
            {allMemberships.map((m) => (
              <option key={m.instituteId} value={m.instituteId}>
                {m.instituteName} ({m.orgCode})
              </option>
            ))}
            {allMemberships.every((m) => m.instituteId !== institute.id) && (
              <option value={institute.id}>
                {institute.name} ({institute.orgCode})
              </option>
            )}
            {!isGuestPreview && <option value="__manage__">+ Create or Join Workspace</option>}
          </select>
          <div className="mt-2 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span className="font-mono">{institute.orgCode}</span>
            <span>{activeRoleLabel}</span>
          </div>
        </div>

        <nav aria-label="Workspace modules" className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-left text-xs font-medium transition ${
                  active
                    ? 'bg-[#204E72] text-white'
                    : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800/80'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-neutral-200 p-3 dark:border-neutral-800">
          <div className="mb-2.5 px-1">
            <p className="truncate text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              {userDisplayName}
            </p>
            <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">{userEmail}</p>
          </div>
          <div className="flex items-center gap-2">
            {isGuestPreview ? (
              <button
                type="button"
                onClick={() => onExitGuestPreview?.('signup')}
                className="inline-flex flex-1 min-h-[2.375rem] items-center justify-center gap-[0.4em] rounded-lg bg-[#204E72] px-[0.65em] py-[0.4em] text-xs font-semibold text-white hover:bg-[#0E324D]"
              >
                <PlusCircle className="h-[1em] w-[1em] shrink-0" aria-hidden="true" />
                Create Real
              </button>
            ) : (
              <button
                type="button"
                onClick={onManageWorkspaces}
                className="inline-flex flex-1 min-h-[2.375rem] items-center justify-center gap-[0.4em] rounded-lg border border-neutral-200 px-[0.65em] py-[0.4em] text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <PlusCircle className="h-[1em] w-[1em] shrink-0" aria-hidden="true" />
                Workspaces
              </button>
            )}
            <button
              type="button"
              onClick={() => (isGuestPreview ? onExitGuestPreview?.('home') : void signOut(auth))}
              aria-label={isGuestPreview ? 'Exit Guest Tour' : 'Sign out'}
              className="inline-flex h-[2.375rem] w-[2.375rem] shrink-0 items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <LogOut className="h-[1rem] w-[1rem]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-dvh flex-col lg:pl-[16rem]">
        {isGuestPreview && (
          <div className="border-b border-[#3F6038]/30 bg-[#B0C9AB]/25 px-[var(--space-page-x)] py-2 text-xs text-[#0E324D] dark:border-[#B0C9AB]/20 dark:bg-[#3F6038]/25 dark:text-neutral-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold">Guest Tour</span>
                {onSwitchGuestPerspective && (
                  <div className="inline-flex rounded-lg border border-neutral-300 bg-white p-0.5 dark:border-neutral-700 dark:bg-[#151515]">
                    <button
                      type="button"
                      onClick={() => onSwitchGuestPerspective('staff')}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        guestPerspective === 'staff'
                          ? 'bg-[#204E72] text-white'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
                      }`}
                    >
                      Staff
                    </button>
                    <button
                      type="button"
                      onClick={() => onSwitchGuestPerspective('parent')}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        guestPerspective === 'parent'
                          ? 'bg-[#204E72] text-white'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
                      }`}
                    >
                      Parent
                    </button>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onExitGuestPreview?.('home')}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#151515] dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  Exit
                </button>
                <button
                  type="button"
                  onClick={() => onExitGuestPreview?.('signup')}
                  className="rounded-lg bg-[#204E72] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0E324D]"
                >
                  Create Workspace
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-white/95 px-[var(--space-page-x)] py-3 backdrop-blur dark:border-neutral-800 dark:bg-[#151515]/95">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-[2.5rem] w-[2.5rem] shrink-0 items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-200 lg:hidden"
            >
              <Menu className="h-[1.25rem] w-[1.25rem]" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#0E324D] dark:text-white">
                {institute.name}
              </p>
              <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                <span className="font-mono">{institute.orgCode}</span> · {institute.branchName} ·{' '}
                {institute.sessionLabel}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh workspace data"
              className="inline-flex min-h-[2.5rem] items-center gap-[0.4em] rounded-lg border border-neutral-200 bg-white px-[0.75em] py-[0.5em] text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:bg-[#191919] dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <RefreshCw className={`h-[1em] w-[1em] ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-[2.5rem] w-[2.5rem] items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#191919] dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              {theme === 'dark' ? <Sun className="h-[1rem] w-[1rem]" aria-hidden="true" /> : <Moon className="h-[1rem] w-[1rem]" aria-hidden="true" />}
            </button>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="eduman-container mx-auto w-full max-w-[72rem] flex-1 px-[var(--space-page-x)] py-[var(--space-page-y)] pb-24 lg:pb-10">
          {children}
        </main>

        <div className="hidden lg:block">
          <EduManFooter
            screenLinks={[
              {
                label: 'Overview',
                onClick: () => onSelectSection('overview'),
                active: activeSection === 'overview',
              },
              {
                label: isStaff ? 'Students' : 'Linked Children',
                onClick: () => onSelectSection('students'),
                active: activeSection === 'students',
              },
              {
                label: 'Attendance',
                onClick: () => onSelectSection('attendance'),
                active: activeSection === 'attendance',
              },
              {
                label: 'Fees',
                onClick: () => onSelectSection('fees'),
                active: activeSection === 'fees',
              },
              {
                label: isGuestPreview ? 'Exit Tour' : 'Workspaces',
                onClick: isGuestPreview ? () => onExitGuestPreview?.('home') : onManageWorkspaces,
              },
            ]}
            ctaLabel={isGuestPreview ? 'Create Real Workspace' : 'Create Workspace'}
            onCtaClick={isGuestPreview ? () => onExitGuestPreview?.('signup') : onManageWorkspaces}
          />
        </div>

        {/* Mobile Bottom Quick Bar (<=15% viewport height) */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-neutral-200 bg-white px-2 py-1.5 dark:border-neutral-800 dark:bg-[#151515] lg:hidden"
        >
          {(
            [
              { id: 'overview', label: 'Home', icon: LayoutDashboard },
              { id: 'students', label: 'Students', icon: GraduationCap },
              { id: 'attendance', label: 'Attend', icon: CheckSquare },
              { id: 'fees', label: 'Fees', icon: IndianRupee },
              { id: 'communication', label: 'Notices', icon: Megaphone },
            ] as NavItem[]
          ).map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex min-h-[2.75rem] min-w-[3.25rem] flex-col items-center justify-center rounded-lg px-1.5 text-[0.75rem] font-medium ${
                  active
                    ? 'text-[#204E72] dark:text-[#B3CCE0]'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                <Icon className="h-[1rem] w-[1rem]" aria-hidden="true" />
                <span className="mt-0.5 truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-50 flex w-[18rem] max-w-[85dvw] flex-col bg-white p-4 dark:bg-[#151515]">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3 dark:border-neutral-800">
              <div className="flex items-center gap-2.5">
                <EduManLogo size="sm" />
                <span className="font-serif text-lg text-[#0E324D] dark:text-white">EduMan.</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-[2.25rem] w-[2.25rem] items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="h-[1.25rem] w-[1.25rem]" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 flex-1 space-y-0.5 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex min-h-[2.75rem] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium ${
                      active
                        ? 'bg-[#204E72] text-white'
                        : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                    }`}
                  >
                    <Icon className="h-[1rem] w-[1rem] shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 border-t border-neutral-200 pt-3 dark:border-neutral-800">
              {!isGuestPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onManageWorkspaces();
                  }}
                  className="mb-2 flex min-h-[2.5rem] w-full items-center justify-center gap-2 rounded-lg border border-neutral-200 px-3 text-xs font-medium dark:border-neutral-700"
                >
                  Switch or Create Workspace
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (isGuestPreview) {
                    onExitGuestPreview?.('home');
                  } else {
                    void signOut(auth);
                  }
                }}
                className="flex min-h-[2.5rem] w-full items-center justify-center gap-2 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 dark:border-red-900/50 dark:text-red-300"
              >
                {isGuestPreview ? 'Exit Guest Tour' : 'Sign Out'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
