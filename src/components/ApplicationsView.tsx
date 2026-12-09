import { useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  ApplicationStatus,
  JobApplication,
  ResumeDocument,
  ResumeVersionSnapshot,
} from '../types/resume';

interface ApplicationsViewProps {
  applications: JobApplication[];
  resumes: ResumeDocument[];
  versions: ResumeVersionSnapshot[];
  onAddApplication: (app: JobApplication) => void;
  onUpdateApplication: (id: string, patch: Partial<JobApplication>) => void;
  onDeleteApplication: (id: string) => void;
  onDecodeInStudio?: (app: JobApplication) => void;
}

const STATUSES: ApplicationStatus[] = [
  'Saved',
  'Applied',
  'Shortlisted',
  'Interview',
  'Offered',
  'Rejected',
];

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function ApplicationsView({
  applications,
  resumes,
  versions,
  onAddApplication,
  onUpdateApplication,
  onDeleteApplication,
  onDecodeInStudio,
}: ApplicationsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | ApplicationStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(applications[0]?.id ?? '');
  const [showNewForm, setShowNewForm] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newStatus, setNewStatus] = useState<ApplicationStatus>('Applied');
  const [newAppliedDate, setNewAppliedDate] = useState(getTodayIsoDate());
  const [newFollowUpDate, setNewFollowUpDate] = useState('');
  const [newResumeId, setNewResumeId] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const today = getTodayIsoDate();

  const analytics = useMemo(() => {
    const total = applications.length;
    const byStatus: Record<ApplicationStatus, number> = {
      Saved: 0,
      Applied: 0,
      Shortlisted: 0,
      Interview: 0,
      Offered: 0,
      Rejected: 0,
    };
    let matchSum = 0;
    for (const app of applications) {
      byStatus[app.status] = (byStatus[app.status] ?? 0) + 1;
      matchSum += app.matchScore || 0;
    }
    const submitted = total - byStatus.Saved;
    const advancedCount = byStatus.Shortlisted + byStatus.Interview + byStatus.Offered;
    const interviewRate = submitted > 0 ? Math.round((advancedCount / submitted) * 100) : 0;
    const offerRate = submitted > 0 ? Math.round((byStatus.Offered / submitted) * 100) : 0;
    const avgMatch = total > 0 ? Math.round(matchSum / total) : 0;

    const dueReminders = applications.filter(
      (a) => a.followUpDate && !a.reminderCompleted && a.followUpDate <= today,
    );

    return { total, byStatus, interviewRate, offerRate, avgMatch, dueReminders };
  }, [applications, today]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications
      .filter((a) => {
        if (statusFilter !== 'All' && a.status !== statusFilter) return false;
        if (
          q &&
          !a.jobTitle.toLowerCase().includes(q) &&
          !a.company.toLowerCase().includes(q) &&
          !a.notes.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [applications, statusFilter, searchQuery]);

  const activeApp =
    applications.find((a) => a.id === selectedId) ?? filteredApps[0] ?? applications[0] ?? null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newCompany.trim()) return;
    const chosenResume = resumes.find((r) => r.id === newResumeId);
    const now = new Date().toISOString();
    const created: JobApplication = {
      id: `app-${Date.now()}`,
      jobTitle: newTitle.trim(),
      company: newCompany.trim(),
      status: newStatus,
      matchScore: chosenResume ? 75 : 0,
      appliedDate: newAppliedDate || today,
      followUpDate: newFollowUpDate || undefined,
      reminderNote: newFollowUpDate ? 'Follow up with hiring manager / recruiter' : undefined,
      reminderCompleted: false,
      attachedResumeId: chosenResume?.id,
      attachedResumeTitle: chosenResume?.profileTitle ?? 'External / No Profile',
      notes: newNotes.trim(),
      createdAt: now,
      updatedAt: now,
    };
    onAddApplication(created);
    setSelectedId(created.id);
    setNewTitle('');
    setNewCompany('');
    setNewFollowUpDate('');
    setNewNotes('');
    setShowNewForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Analytics Strip */}
      <section aria-label="Application Analytics" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Tracked Applications</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {analytics.total}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            {analytics.byStatus.Interview + analytics.byStatus.Shortlisted} active interviews
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Response / Interview Rate</div>
          <div className="mt-1 font-mono text-2xl font-bold text-blue-700 tabular-nums">
            {analytics.interviewRate}%
          </div>
          <div className="mt-1 text-xs text-slate-600">Shortlisted, Interview, or Offer</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Average Match Score</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {analytics.avgMatch}%
          </div>
          <div className="mt-1 text-xs text-slate-600">Offer rate: {analytics.offerRate}%</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Follow-up Reminders Due</div>
          <div
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              analytics.dueReminders.length > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {analytics.dueReminders.length}
          </div>
          <div className="mt-1 text-xs text-slate-600">Due today or overdue</div>
        </div>
      </section>

      {/* Pipeline Funnel Bar */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h1 className="text-sm font-bold text-slate-900">Application Funnel &amp; Pipeline</h1>
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Application</span>
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 text-xs">
          {STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === st ? 'All' : st))}
              className={`rounded-md border p-2.5 text-left transition-colors ${
                statusFilter === st
                  ? 'border-blue-700 bg-blue-50/50'
                  : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-500">{st}</div>
              <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
                {analytics.byStatus[st]}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Due Follow-up Reminders Banner */}
      {analytics.dueReminders.length > 0 && (
        <section
          aria-label="Due Follow-up Reminders"
          className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-2"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
            <Bell className="h-4 w-4 text-amber-700" aria-hidden="true" />
            <span>Action Needed: {analytics.dueReminders.length} Follow-Up Reminder(s) Due</span>
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {analytics.dueReminders.map((app) => (
              <div
                key={app.id}
                className="flex items-center justify-between gap-3 rounded-md border border-amber-200 bg-white px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    {app.jobTitle} · {app.company}
                  </div>
                  <div className="text-[11px] text-amber-800">
                    Due {app.followUpDate} — {app.reminderNote || 'Follow up with recruiter'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateApplication(app.id, { reminderCompleted: true })}
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-800"
                >
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>Done</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* New Application Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-lg border border-slate-200 bg-white p-5 space-y-3 text-xs"
        >
          <h2 className="text-sm font-semibold text-slate-900">Track New Application</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Role Title"
              className="rounded-md border border-slate-200 px-3 py-2 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              required
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              placeholder="Company Name"
              className="rounded-md border border-slate-200 px-3 py-2 focus:border-blue-600 focus:outline-none"
            />
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as ApplicationStatus)}
              className="rounded-md border border-slate-200 bg-white px-3 py-2 focus:border-blue-600 focus:outline-none"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1">
              <span className="block text-slate-600 font-medium">Applied Date</span>
              <input
                type="date"
                value={newAppliedDate}
                onChange={(e) => setNewAppliedDate(e.target.value)}
                className="w-full rounded-md border border-slate-200 px-3 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-slate-600 font-medium">Follow-Up Reminder Date</span>
              <input
                type="date"
                value={newFollowUpDate}
                onChange={(e) => setNewFollowUpDate(e.target.value)}
                className="w-full rounded-md border border-slate-200 px-3 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-slate-600 font-medium">Resume Profile Used (Optional)</span>
              <select
                value={newResumeId}
                onChange={(e) => setNewResumeId(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5"
              >
                <option value="">External / No Profile Needed</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.profileTitle}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <textarea
            rows={2}
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            placeholder="Optional job link, JD notes, or referral details..."
            className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-md border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-700 px-4 py-1.5 font-semibold text-white hover:bg-blue-800"
            >
              Save Application
            </button>
          </div>
        </form>
      )}

      {/* Split List + Detail Editor */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <section className="xl:col-span-5 rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 text-xs">
            <span className="font-semibold text-slate-900">
              Applications ({filteredApps.length})
            </span>
            {statusFilter !== 'All' && (
              <button
                type="button"
                onClick={() => setStatusFilter('All')}
                className="text-blue-700 hover:underline"
              >
                Clear Filter ({statusFilter})
              </button>
            )}
          </div>
          <div className="border-b border-slate-100 px-4 py-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search tracked applications"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search role, company, or notes..."
                className="w-full rounded border border-slate-200 py-1 pl-8 pr-2.5 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {filteredApps.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No tracked applications yet. Click &ldquo;Track Application&rdquo; inside Job Matches or &ldquo;Add Application&rdquo; above.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filteredApps.map((app) => {
                const isSelected = activeApp?.id === app.id;
                const reminderOverdue =
                  app.followUpDate && !app.reminderCompleted && app.followUpDate <= today;
                return (
                  <li key={app.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(app.id)}
                      className={`w-full px-4 py-3 text-left transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900">
                            {app.jobTitle}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-600">{app.company}</div>
                        </div>
                        <div className="text-right shrink-0 text-xs">
                          <span className="font-semibold text-blue-700">{app.status}</span>
                          <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {app.matchScore}% match
                          </div>
                        </div>
                      </div>
                      {reminderOverdue && (
                        <div className="mt-1 text-[11px] font-medium text-amber-700">
                          Follow-up due: {app.followUpDate}
                        </div>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {activeApp && (
          <section className="xl:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-5 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{activeApp.jobTitle}</h2>
                <p className="text-slate-600">
                  {activeApp.company}
                  {activeApp.location ? ` · ${activeApp.location}` : ''}
                  {activeApp.salaryRange ? ` · ${activeApp.salaryRange}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onDecodeInStudio && (
                  <button
                    type="button"
                    onClick={() => onDecodeInStudio(activeApp)}
                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-blue-800 hover:bg-blue-100"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open in Studio</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteApplication(activeApp.id)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="block font-medium text-slate-700">Pipeline Status</span>
                <select
                  value={activeApp.status}
                  onChange={(e) =>
                    onUpdateApplication(activeApp.id, {
                      status: e.target.value as ApplicationStatus,
                    })
                  }
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-slate-900"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block font-medium text-slate-700">Applied Date</span>
                <input
                  type="date"
                  value={activeApp.appliedDate ?? ''}
                  onChange={(e) =>
                    onUpdateApplication(activeApp.id, { appliedDate: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-1.5"
                />
              </label>

              <label className="space-y-1">
                <span className="block font-medium text-slate-700">Match Score (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={activeApp.matchScore}
                  onChange={(e) =>
                    onUpdateApplication(activeApp.id, {
                      matchScore: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-1.5 font-mono tabular-nums"
                />
              </label>
            </div>

            {/* Attached Resume & Version */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="block font-medium text-slate-700">Submitted Resume Profile</span>
                <select
                  value={activeApp.attachedResumeId ?? ''}
                  onChange={(e) => {
                    const found = resumes.find((r) => r.id === e.target.value);
                    onUpdateApplication(activeApp.id, {
                      attachedResumeId: found?.id,
                      attachedResumeTitle: found?.profileTitle,
                      attachedVersionId: undefined,
                      attachedVersionLabel: undefined,
                    });
                  }}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5"
                >
                  <option value="">External / No Profile Used</option>
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.profileTitle}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block font-medium text-slate-700">Submitted Version Snapshot</span>
                <select
                  value={activeApp.attachedVersionId ?? ''}
                  onChange={(e) => {
                    const ver = versions.find((v) => v.id === e.target.value);
                    onUpdateApplication(activeApp.id, {
                      attachedVersionId: ver?.id,
                      attachedVersionLabel: ver?.label,
                    });
                  }}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5"
                >
                  <option value="">Latest live version</option>
                  {versions
                    .filter(
                      (v) =>
                        !activeApp.attachedResumeId || v.resumeId === activeApp.attachedResumeId,
                    )
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} (ATS {v.atsScore})
                      </option>
                    ))}
                </select>
              </label>
            </div>

            {/* Follow-up Reminder */}
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <Calendar className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Follow-Up Reminder</span>
                </div>
                {activeApp.followUpDate && (
                  <label className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(activeApp.reminderCompleted)}
                      onChange={(e) =>
                        onUpdateApplication(activeApp.id, { reminderCompleted: e.target.checked })
                      }
                    />
                    <span>Completed</span>
                  </label>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="date"
                  aria-label="Follow-up reminder date"
                  value={activeApp.followUpDate ?? ''}
                  onChange={(e) =>
                    onUpdateApplication(activeApp.id, {
                      followUpDate: e.target.value || undefined,
                      reminderCompleted: false,
                    })
                  }
                  className="rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
                <input
                  type="text"
                  aria-label="Follow-up reminder note"
                  value={activeApp.reminderNote ?? ''}
                  onChange={(e) =>
                    onUpdateApplication(activeApp.id, { reminderNote: e.target.value })
                  }
                  placeholder="Reminder note (e.g., Send thank-you email)"
                  className="sm:col-span-2 rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </div>
            </div>

            {/* Recruiter Contact */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <UserCheck className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Recruiter &amp; Hiring Contact</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={activeApp.recruiterName ?? ''}
                  onChange={(e) =>
                    onUpdateApplication(activeApp.id, { recruiterName: e.target.value })
                  }
                  placeholder="Recruiter Name"
                  className="rounded border border-slate-200 px-2.5 py-1.5"
                />
                <input
                  type="email"
                  value={activeApp.recruiterEmail ?? ''}
                  onChange={(e) =>
                    onUpdateApplication(activeApp.id, { recruiterEmail: e.target.value })
                  }
                  placeholder="recruiter@company.com"
                  className="rounded border border-slate-200 px-2.5 py-1.5"
                />
                <input
                  type="text"
                  value={activeApp.recruiterLinkedin ?? ''}
                  onChange={(e) =>
                    onUpdateApplication(activeApp.id, { recruiterLinkedin: e.target.value })
                  }
                  placeholder="LinkedIn URL"
                  className="rounded border border-slate-200 px-2.5 py-1.5"
                />
              </div>
            </div>

            {/* Interview Notes */}
            <div>
              <label htmlFor="app-interview-notes" className="block font-semibold text-slate-900 mb-1">
                Interview Notes &amp; Feedback
              </label>
              <textarea
                id="app-interview-notes"
                rows={4}
                value={activeApp.notes}
                onChange={(e) => onUpdateApplication(activeApp.id, { notes: e.target.value })}
                placeholder="Log phone screen questions, interviewer names, compensation notes, or next round prep..."
                className="w-full rounded-md border border-slate-200 px-3 py-2 leading-relaxed focus:border-blue-600 focus:outline-none"
              />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
