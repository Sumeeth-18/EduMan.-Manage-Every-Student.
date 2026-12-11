'use client';

import React, { useState } from 'react';
import { ExternalLink, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { auth } from '@/src/lib/firebase';
import {
  createAnnouncementRecord,
  createCalendarEventRecord,
  createHomeworkRecord,
  createParentQueryRecord,
  createTimetableSlotRecord,
  deleteCalendarEventRecord,
  deleteHomeworkRecord,
  deleteTimetableSlotRecord,
  formatTimestamp,
  isDemoInstitute,
  publishDraftAnnouncement,
  replyParentQueryRecord,
  type WorkspaceDataset,
} from '@/src/lib/eduman-service';
import { hasPermission, isStaffRole } from '@/src/lib/rbac';
import type {
  Announcement,
  CalendarEvent,
  ParentQuery,
  UserMembership,
  WeekdayShort,
} from '@/src/lib/types';
import { isValidHttpUrl } from '@/src/lib/validation';

interface LearningCommsProps {
  mode: 'timetable' | 'homework' | 'communication';
  data: WorkspaceDataset;
  membership: UserMembership | null;
  isSuperAdmin: boolean;
  actorUid: string;
  actorName: string;
  onChanged: () => Promise<void>;
}

const WEEKDAYS: WeekdayShort[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const LearningAndCommsView: React.FC<LearningCommsProps> = ({
  mode,
  data,
  membership,
  isSuperAdmin,
  actorUid,
  actorName,
  onChanged,
}) => {
  const roleSource = data.currentMember ?? membership;
  const isStaff = isSuperAdmin || isStaffRole(roleSource?.role);
  const roleName = roleSource?.role ?? (isSuperAdmin ? 'owner' : 'parent');
  const canManageTimetable = hasPermission(roleSource, 'timetable.manage', isSuperAdmin);
  const canManageHomework = hasPermission(roleSource, 'homework.manage', isSuperAdmin);
  const canAnnounce = hasPermission(roleSource, 'comms.announce', isSuperAdmin);
  const canApproveSend = hasPermission(roleSource, 'comms.approve_send', isSuperAdmin);
  const canReplyQueries = hasPermission(roleSource, 'comms.queries', isSuperAdmin);
  const canUseAiDraft = hasPermission(roleSource, 'ai.draft', isSuperAdmin);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [ttTab, setTtTab] = useState<'schedule' | 'calendar'>('schedule');
  const [commsTab, setCommsTab] = useState<'announcements' | 'queries'>('announcements');
  const [showDrawer, setShowDrawer] = useState(false);

  // Timetable & Calendar state
  const [ttBatchId, setTtBatchId] = useState(data.batches[0]?.id ?? '');
  const [ttDay, setTtDay] = useState<WeekdayShort>('Mon');
  const [ttStart, setTtStart] = useState('16:00');
  const [ttEnd, setTtEnd] = useState('17:00');
  const [ttSubject, setTtSubject] = useState('');
  const [ttRoom, setTtRoom] = useState('');
  const [evTitle, setEvTitle] = useState('');
  const [evCategory, setEvCategory] = useState<CalendarEvent['category']>('event');
  const [evDate, setEvDate] = useState(new Date().toISOString().slice(0, 10));
  const [evDesc, setEvDesc] = useState('');

  // Homework state
  const [hwType, setHwType] = useState<'homework' | 'study_material'>('homework');
  const [hwBatchId, setHwBatchId] = useState(data.batches[0]?.id ?? '');
  const [hwTitle, setHwTitle] = useState('');
  const [hwSubject, setHwSubject] = useState('');
  const [hwDesc, setHwDesc] = useState('');
  const [hwDue, setHwDue] = useState('');
  const [hwUrl, setHwUrl] = useState('');

  // Communication & AI Draft state
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState<Announcement['audience']>('all');
  const [annAiAssisted, setAnnAiAssisted] = useState(false);
  const [annHumanApproved, setAnnHumanApproved] = useState(false);
  const [aiTopic, setAiTopic] = useState('');
  const [aiDrafting, setAiDrafting] = useState(false);

  // Parent Query state
  const [pqStudentId, setPqStudentId] = useState(data.students[0]?.id ?? '');
  const [pqCategory, setPqCategory] = useState<ParentQuery['category']>('query');
  const [pqSubject, setPqSubject] = useState('');
  const [pqMessage, setPqMessage] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const batch = data.batches.find((b) => b.id === ttBatchId);
      if (!batch) throw new Error('Select a batch first.');
      await createTimetableSlotRecord(data.institute.id, {
        batch,
        dayOfWeek: ttDay,
        startTime: ttStart,
        endTime: ttEnd,
        subject: ttSubject || batch.subject,
        teacherName: batch.teacherName,
        room: ttRoom,
      });
      setTtSubject('');
      setShowDrawer(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Timetable slot added.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to add slot.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await createCalendarEventRecord(data.institute.id, actorUid, {
        title: evTitle,
        category: evCategory,
        eventDate: evDate,
        description: evDesc,
      });
      setEvTitle('');
      setEvDesc('');
      setShowDrawer(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Calendar event added.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to add event.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const batch = data.batches.find((b) => b.id === hwBatchId);
      if (!batch) throw new Error('Select a batch first.');
      await createHomeworkRecord(
        data.institute.id,
        { uid: actorUid, name: actorName },
        batch,
        {
          type: hwType,
          title: hwTitle,
          subject: hwSubject || batch.subject,
          description: hwDesc,
          dueDate: hwDue,
          resourceUrl: hwUrl,
        },
      );
      setHwTitle('');
      setHwDesc('');
      setHwUrl('');
      setShowDrawer(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Posted homework / material.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to post item.' });
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAiDraft = async () => {
    if (!aiTopic.trim()) return;
    setAiDrafting(true);
    setFeedback(null);
    try {
      if (isDemoInstitute(data.institute.id)) {
        const cleanTopic = aiTopic.trim();
        const audienceLabel =
          annAudience === 'parents'
            ? 'Parents & Guardians'
            : annAudience === 'staff'
              ? 'Faculty & Staff'
              : 'All Students, Parents & Staff';
        setAnnTitle(`${cleanTopic.slice(0, 80)}`);
        setAnnBody(
          `Dear ${audienceLabel},\n\nThis circular from ${data.institute.name} shares important updates regarding: ${cleanTopic}.\n\nPlease review the schedule inside your EduMan portal and reach out via Parent Queries if you need any assistance.\n\nWarm regards,\n${data.institute.name}`,
        );
        setAnnAiAssisted(true);
        setAnnHumanApproved(false);
        setFeedback({
          type: 'ok',
          text: 'Sample AI draft prepared. Review and confirm before publishing.',
        });
        return;
      }
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Authentication required.');
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          task: 'draft_notice',
          instituteName: data.institute.name,
          audience: annAudience,
          topic: aiTopic,
        }),
      });
      const json = (await res.json()) as { title?: string; body?: string; error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'AI drafting service unavailable.');
      }
      if (json.title) setAnnTitle(json.title);
      if (json.body) setAnnBody(json.body);
      setAnnAiAssisted(true);
      setAnnHumanApproved(false);
      setFeedback({
        type: 'ok',
        text: 'AI draft prepared. Review and confirm before publishing.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to draft notice.' });
    } finally {
      setAiDrafting(false);
    }
  };

  const handleSaveAnnouncement = async (publishImmediately: boolean) => {
    setBusy(true);
    setFeedback(null);
    try {
      await createAnnouncementRecord(
        data.institute.id,
        { uid: actorUid, name: actorName, role: roleName },
        {
          title: annTitle,
          body: annBody,
          audience: annAudience,
          aiAssisted: annAiAssisted,
          publishImmediately,
          humanApproved: annHumanApproved,
        },
      );
      setAnnTitle('');
      setAnnBody('');
      setAnnAiAssisted(false);
      setAnnHumanApproved(false);
      setShowDrawer(false);
      await onChanged();
      setFeedback({
        type: 'ok',
        text: publishImmediately ? 'Notice published.' : 'Notice saved as draft.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save notice.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitParentQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const student = data.students.find((s) => s.id === (pqStudentId || data.students[0]?.id));
      if (!student) throw new Error('No linked child found to attach this query.');
      await createParentQueryRecord(
        data.institute.id,
        { uid: actorUid, name: actorName },
        student,
        { category: pqCategory, subject: pqSubject, message: pqMessage },
      );
      setPqSubject('');
      setPqMessage('');
      setShowDrawer(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Query sent to institute staff.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to send query.' });
    } finally {
      setBusy(false);
    }
  };

  const canShowPrimaryCta =
    mode === 'timetable'
      ? isStaff && canManageTimetable
      : mode === 'homework'
        ? isStaff && canManageHomework
        : isStaff
          ? canAnnounce && commsTab === 'announcements'
          : data.students.length > 0 && commsTab === 'queries';

  const primaryCtaLabel = showDrawer
    ? 'Close Form'
    : mode === 'timetable'
      ? ttTab === 'schedule'
        ? 'Add Slot'
        : 'Add Event'
      : mode === 'homework'
        ? 'Post Material'
        : isStaff
          ? 'Compose Notice'
          : 'Ask Staff';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div>
          <h1 className="font-serif text-2xl text-[#0E324D] dark:text-white">
            {mode === 'timetable'
              ? 'Timetable & Calendar'
              : mode === 'homework'
                ? 'Homework & Materials'
                : 'Communication'}
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            {mode === 'timetable'
              ? 'Weekly batch schedules and upcoming academic dates.'
              : mode === 'homework'
                ? 'Share batch assignments and validated study resource links.'
                : 'Publish reviewed circulars and resolve parent queries.'}
          </p>
        </div>

        {canShowPrimaryCta && (
          <button
            type="button"
            onClick={() => setShowDrawer((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
          >
            {showDrawer ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            {primaryCtaLabel}
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#3F6038]/40 bg-[#B0C9AB]/20 text-[#3F6038] dark:text-[#B0C9AB]'
              : 'border-red-300 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {mode === 'timetable' && (
        <div className="space-y-5">
          <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-[#171717]">
            <button
              type="button"
              onClick={() => {
                setTtTab('schedule');
                setShowDrawer(false);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                ttTab === 'schedule'
                  ? 'bg-[#204E72] text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
              }`}
            >
              Weekly Schedule ({data.timetableSlots.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTtTab('calendar');
                setShowDrawer(false);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                ttTab === 'calendar'
                  ? 'bg-[#204E72] text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
              }`}
            >
              Academic Calendar ({data.calendarEvents.length})
            </button>
          </div>

          {showDrawer && isStaff && canManageTimetable && ttTab === 'schedule' && (
            <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">Add Timetable Slot</h2>
              <form onSubmit={(e) => void handleAddSlot(e)} className="mt-3 grid gap-3 sm:grid-cols-3">
                <select
                  required
                  value={ttBatchId}
                  onChange={(e) => setTtBatchId(e.target.value)}
                  aria-label="Timetable batch"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                >
                  <option value="">Select batch...</option>
                  {data.batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <select
                  value={ttDay}
                  onChange={(e) => setTtDay(e.target.value as WeekdayShort)}
                  aria-label="Day of week"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                >
                  {WEEKDAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={ttStart}
                    onChange={(e) => setTtStart(e.target.value)}
                    placeholder="16:00"
                    className="rounded-lg border border-neutral-300 bg-white px-2.5 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                  <input
                    type="text"
                    required
                    value={ttEnd}
                    onChange={(e) => setTtEnd(e.target.value)}
                    placeholder="17:00"
                    className="rounded-lg border border-neutral-300 bg-white px-2.5 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Subject (optional)"
                  value={ttSubject}
                  onChange={(e) => setTtSubject(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="text"
                  placeholder="Room"
                  value={ttRoom}
                  onChange={(e) => setTtRoom(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white"
                >
                  Save Slot
                </button>
              </form>
            </section>
          )}

          {showDrawer && isStaff && canManageTimetable && ttTab === 'calendar' && (
            <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">Add Calendar Event / Holiday</h2>
              <form onSubmit={(e) => void handleAddEvent(e)} className="mt-3 grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  placeholder="Event or Holiday Title *"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <select
                  value={evCategory}
                  onChange={(e) => setEvCategory(e.target.value as CalendarEvent['category'])}
                  aria-label="Event category"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                >
                  <option value="event">Event</option>
                  <option value="holiday">Holiday</option>
                  <option value="exam">Exam Date</option>
                  <option value="schedule_change">Schedule Change</option>
                </select>
                <input
                  type="date"
                  required
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="text"
                  placeholder="Short description"
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111] sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white"
                >
                  Save Event
                </button>
              </form>
            </section>
          )}

          {ttTab === 'schedule' && (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">Weekly Schedule ({data.timetableSlots.length})</h2>
              {data.timetableSlots.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No timetable slots configured yet.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {data.timetableSlots.map((slot) => (
                    <div key={slot.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold">
                          {slot.dayOfWeek} · <span className="font-mono">{slot.startTime}–{slot.endTime}</span> · {slot.batchName}
                        </p>
                        <p className="mt-0.5 text-neutral-500 dark:text-neutral-400">
                          {slot.subject} · {slot.teacherName}
                          {slot.room ? ` · Room ${slot.room}` : ''}
                        </p>
                      </div>
                      {isStaff && canManageTimetable && (
                        <button
                          type="button"
                          onClick={() => void deleteTimetableSlotRecord(data.institute.id, slot.id).then(onChanged)}
                          aria-label="Delete timetable slot"
                          className="p-1.5 text-neutral-500 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {ttTab === 'calendar' && (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">
                Academic Calendar & Holidays ({data.calendarEvents.length})
              </h2>
              {data.calendarEvents.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No calendar events added yet.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {data.calendarEvents.map((ev) => (
                    <div key={ev.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold">
                          <span className="font-mono text-[#204E72] dark:text-[#B3CCE0]">{ev.eventDate}</span> · {ev.title}
                        </p>
                        <p className="mt-0.5 text-neutral-500 dark:text-neutral-400">
                          {ev.category.replace('_', ' ')}
                          {ev.description ? ` · ${ev.description}` : ''}
                        </p>
                      </div>
                      {isStaff && canManageTimetable && (
                        <button
                          type="button"
                          onClick={() => void deleteCalendarEventRecord(data.institute.id, ev.id).then(onChanged)}
                          aria-label="Delete calendar event"
                          className="p-1.5 text-neutral-500 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {mode === 'homework' && (
        <div className="space-y-5">
          {showDrawer && isStaff && canManageHomework && (
            <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">Post Homework / Study Material</h2>
              <form onSubmit={(e) => void handleCreateHomework(e)} className="mt-4 grid gap-3 sm:grid-cols-2">
                <select
                  value={hwType}
                  onChange={(e) => setHwType(e.target.value as 'homework' | 'study_material')}
                  aria-label="Resource type"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                >
                  <option value="homework">Homework</option>
                  <option value="study_material">Study Material</option>
                </select>
                <select
                  required
                  value={hwBatchId}
                  onChange={(e) => setHwBatchId(e.target.value)}
                  aria-label="Target batch"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                >
                  <option value="">Select batch...</option>
                  {data.batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Title *"
                  value={hwTitle}
                  onChange={(e) => setHwTitle(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Subject"
                    value={hwSubject}
                    onChange={(e) => setHwSubject(e.target.value)}
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                  <input
                    type="date"
                    value={hwDue}
                    onChange={(e) => setHwDue(e.target.value)}
                    aria-label="Due date"
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>
                <textarea
                  required
                  rows={3}
                  maxLength={1000}
                  placeholder="Assignment instructions or reading notes *"
                  value={hwDesc}
                  onChange={(e) => setHwDesc(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111] sm:col-span-2"
                />
                <input
                  type="url"
                  placeholder="Optional https:// study resource URL"
                  value={hwUrl}
                  onChange={(e) => setHwUrl(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111] sm:col-span-2"
                />
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white"
                  >
                    Post to Batch
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
            <h2 className="text-sm font-semibold">
              Posted Homework & Study Resources ({data.homework.length})
            </h2>
            {data.homework.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                No homework or study materials posted yet.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-neutral-100 dark:divide-neutral-800">
                {data.homework.map((hw) => (
                  <article key={hw.id} className="py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold">{hw.title}</p>
                        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                          {hw.type === 'homework' ? 'Homework' : 'Study Material'} · {hw.batchName} ·{' '}
                          {hw.subject}
                          {hw.dueDate ? ` · Due ${hw.dueDate}` : ''}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                          {hw.description}
                        </p>
                        {hw.resourceUrl && isValidHttpUrl(hw.resourceUrl) && (
                          <a
                            href={hw.resourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#204E72] hover:underline dark:text-[#B3CCE0]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            Open Reference Link
                          </a>
                        )}
                      </div>
                      {isStaff && canManageHomework && (
                        <button
                          type="button"
                          onClick={() => void deleteHomeworkRecord(data.institute.id, hw.id).then(onChanged)}
                          aria-label="Delete homework item"
                          className="p-1.5 text-neutral-500 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {mode === 'communication' && (
        <div className="space-y-5">
          <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-[#171717]">
            <button
              type="button"
              onClick={() => {
                setCommsTab('announcements');
                setShowDrawer(false);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                commsTab === 'announcements'
                  ? 'bg-[#204E72] text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
              }`}
            >
              Announcements ({data.announcements.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setCommsTab('queries');
                setShowDrawer(false);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                commsTab === 'queries'
                  ? 'bg-[#204E72] text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
              }`}
            >
              Parent Queries ({data.parentQueries.length})
            </button>
          </div>

          {showDrawer && isStaff && canAnnounce && commsTab === 'announcements' && (
            <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold text-[#0E324D] dark:text-white">
                Compose Notice / Circular
              </h2>

              {canUseAiDraft && (
                <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-[#111111]">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[#204E72] dark:text-[#B3CCE0]">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    AI Draft Assistant (Optional)
                  </p>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={aiTopic}
                      onChange={(e) => setAiTopic(e.target.value)}
                      placeholder="e.g. Saturday PTM schedule and term exam dates"
                      className="flex-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-[#181818]"
                    />
                    <button
                      type="button"
                      disabled={aiDrafting || !aiTopic.trim()}
                      onClick={() => void handleGenerateAiDraft()}
                      className="shrink-0 rounded-lg border border-[#204E72] px-3 py-1.5 text-xs font-semibold text-[#204E72] hover:bg-[#B3CCE0]/20 disabled:opacity-50 dark:border-[#B3CCE0]/50 dark:text-[#B3CCE0]"
                    >
                      {aiDrafting ? 'Drafting...' : 'Draft'}
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-4 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <select
                    value={annAudience}
                    onChange={(e) => setAnnAudience(e.target.value as Announcement['audience'])}
                    aria-label="Audience"
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  >
                    <option value="all">All Institute Members</option>
                    <option value="parents">Parents Only</option>
                    <option value="staff">Staff Only</option>
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Circular Subject / Title *"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>
                <textarea
                  required
                  rows={4}
                  maxLength={2000}
                  placeholder="Notice message body *"
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <label className="flex items-start gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={annHumanApproved}
                    onChange={(e) => setAnnHumanApproved(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I have reviewed the audience and final text and approve publishing this notice.
                  </span>
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy || !annTitle.trim() || !annBody.trim()}
                    onClick={() => void handleSaveAnnouncement(false)}
                    className="min-h-[40px] rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold dark:border-neutral-700"
                  >
                    Save as Draft
                  </button>
                  {canApproveSend && (
                    <button
                      type="button"
                      disabled={busy || !annTitle.trim() || !annBody.trim() || !annHumanApproved}
                      onClick={() => void handleSaveAnnouncement(true)}
                      className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Approve & Publish
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {showDrawer && !isStaff && data.students.length > 0 && commsTab === 'queries' && (
            <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">Send Query or Feedback</h2>
              <form onSubmit={(e) => void handleSubmitParentQuery(e)} className="mt-3 space-y-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    value={pqStudentId || data.students[0]?.id}
                    onChange={(e) => setPqStudentId(e.target.value)}
                    aria-label="Linked child"
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  >
                    {data.students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={pqCategory}
                    onChange={(e) => setPqCategory(e.target.value as ParentQuery['category'])}
                    aria-label="Query category"
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  >
                    <option value="query">Query</option>
                    <option value="feedback">Feedback</option>
                    <option value="complaint">Complaint / Grievance</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Subject *"
                  value={pqSubject}
                  onChange={(e) => setPqSubject(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <textarea
                  required
                  rows={3}
                  placeholder="Message to institute staff *"
                  value={pqMessage}
                  onChange={(e) => setPqMessage(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white"
                >
                  Send Message
                </button>
              </form>
            </section>
          )}

          {commsTab === 'announcements' && (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">
                  Announcements & Circulars ({data.announcements.length})
                </h2>
                {isStaff && (
                  <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                    Email quota: {data.institute.emailMonthlyUsed ?? 0} /{' '}
                    {data.institute.emailMonthlyLimit ?? 500}
                  </span>
                )}
              </div>
              {data.announcements.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No circulars published yet.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {data.announcements.map((a) => (
                    <article key={a.id} className="py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">{a.title}</h3>
                        <span className="text-xs text-neutral-500 dark:text-neutral-400">
                          {a.status === 'published' ? 'Published' : 'Draft'} · {a.audience} ·{' '}
                          {a.aiAssisted ? 'AI-assisted · ' : ''}
                          {formatTimestamp(a.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                        {a.body}
                      </p>
                      {isStaff && canApproveSend && a.status === 'draft' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            void publishDraftAnnouncement(
                              data.institute.id,
                              a,
                              { uid: actorUid, name: actorName, role: roleName },
                            ).then(onChanged);
                          }}
                          className="mt-2.5 rounded-lg bg-[#3F6038] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Approve & Publish Draft
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {commsTab === 'queries' && (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">
                Parent–Teacher Queries ({data.parentQueries.length})
              </h2>
              {data.parentQueries.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No parent queries logged yet.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {data.parentQueries.map((pq) => (
                    <div key={pq.id} className="py-3.5">
                      <p className="text-xs font-semibold">
                        {pq.subject} · {pq.studentName} · {pq.category} ·{' '}
                        <span className="capitalize">{pq.status}</span>
                      </p>
                      <p className="mt-1 text-xs text-neutral-700 dark:text-neutral-300">
                        {pq.message}
                      </p>
                      {pq.replyText && (
                        <p className="mt-2 rounded-lg border border-neutral-200 bg-neutral-50 p-2.5 text-xs dark:border-neutral-800 dark:bg-[#111111]">
                          Staff Reply ({pq.repliedByName}): {pq.replyText}
                        </p>
                      )}
                      {isStaff && canReplyQueries && pq.status !== 'resolved' && (
                        <div className="mt-2.5 flex gap-2">
                          <input
                            type="text"
                            placeholder="Write reply..."
                            value={replyDrafts[pq.id] ?? ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [pq.id]: e.target.value }))
                            }
                            className="flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                          />
                          <button
                            type="button"
                            disabled={busy || !(replyDrafts[pq.id] ?? '').trim()}
                            onClick={() => {
                              void replyParentQueryRecord(
                                data.institute.id,
                                pq,
                                { uid: actorUid, name: actorName },
                                replyDrafts[pq.id] ?? '',
                                'resolved',
                              ).then(onChanged);
                            }}
                            className="rounded-lg bg-[#204E72] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Reply & Resolve
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
