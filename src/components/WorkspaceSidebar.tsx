import { Copy, FilePlus2, Trash2, Upload } from 'lucide-react';
import type {
  AccentTheme,
  DeterministicATSReport,
  ResumeDocument,
  ResumeLanguage,
  ResumeTemplate,
  SectionOrder,
} from '../types/resume';

interface WorkspaceSidebarProps {
  resumes: ResumeDocument[];
  activeResume: ResumeDocument;
  atsReport: DeterministicATSReport;
  onSelectResume: (id: string) => void;
  onCreateResume: () => void;
  onDuplicateResume: (id: string) => void;
  onDeleteResume: (id: string) => void;
  onOpenImport: () => void;
  onUpdateTemplate: (template: ResumeTemplate) => void;
  onUpdateAccent: (accent: AccentTheme) => void;
  onUpdateLanguage: (language: ResumeLanguage) => void;
  onUpdateSectionOrder: (order: SectionOrder) => void;
  onOpenInspector: () => void;
}

function getScoreTone(score: number): { label: string; stroke: string; text: string } {
  if (score >= 80) return { label: 'Strong Match', stroke: '#16a34a', text: 'text-emerald-700' };
  if (score >= 55) return { label: 'Needs Tuning', stroke: '#d97706', text: 'text-amber-700' };
  return { label: 'Low Alignment', stroke: '#dc2626', text: 'text-red-700' };
}

export function WorkspaceSidebar({
  resumes,
  activeResume,
  atsReport,
  onSelectResume,
  onCreateResume,
  onDuplicateResume,
  onDeleteResume,
  onOpenImport,
  onUpdateTemplate,
  onUpdateAccent,
  onUpdateLanguage,
  onUpdateSectionOrder,
  onOpenInspector,
}: WorkspaceSidebarProps) {
  const tone = getScoreTone(atsReport.overallScore);
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (atsReport.overallScore / 100) * circumference;

  return (
    <div className="flex h-full flex-col gap-6 p-4">
      {/* Live ATS Score Summary */}
      <section aria-label="ATS Readiness Summary" className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-xs font-semibold tracking-tight text-slate-900">ATS Readiness</h2>
          <span className={`text-xs font-medium ${tone.text}`}>{tone.label}</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative h-20 w-20 shrink-0">
            <svg className="h-20 w-20 -rotate-90" viewBox="0 0 72 72" aria-hidden="true">
              <circle cx="36" cy="36" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="6" />
              <circle
                cx="36"
                cy="36"
                r={radius}
                fill="none"
                stroke={tone.stroke}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-xl font-bold text-slate-900 tabular-nums" data-testid="sidebar-ats-score">
                {atsReport.overallScore}
              </span>
              <span className="text-[10px] text-slate-500">/ 100</span>
            </div>
          </div>

          <div className="flex-1 space-y-2 text-xs">
            <div>
              <div className="flex justify-between text-slate-600 mb-0.5">
                <span>Keywords</span>
                <span className="font-mono tabular-nums text-slate-900">{atsReport.breakdown.keywordScore}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-blue-700 transition-all duration-200"
                  style={{ width: `${atsReport.breakdown.keywordScore}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-slate-600 mb-0.5">
                <span>Impact</span>
                <span className="font-mono tabular-nums text-slate-900">{atsReport.breakdown.impactScore}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-slate-700 transition-all duration-200"
                  style={{ width: `${atsReport.breakdown.impactScore}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenInspector}
          className="mt-3 w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          Inspect {atsReport.stats.matchedKeywordCount}/{atsReport.stats.totalKeywordCount} Keywords
        </button>
      </section>

      {/* Saved Resumes */}
      <section aria-label="Resume Profiles" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-900 whitespace-nowrap">Profiles</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenImport}
              aria-label="Import resume file or text"
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import</span>
            </button>
            <button
              type="button"
              onClick={onCreateResume}
              aria-label="Create new resume profile"
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New</span>
            </button>
          </div>
        </div>

        <ul className="space-y-1.5">
          {resumes.map((item) => {
            const isActive = item.id === activeResume.id;
            const title = item.profileTitle.trim() || item.contact.fullName.trim() || 'Untitled Resume';
            return (
              <li
                key={item.id}
                className={`group flex items-center justify-between gap-1 rounded-lg border px-2.5 py-2 transition-colors ${
                  isActive
                    ? 'border-blue-700/30 bg-white shadow-xs'
                    : 'border-transparent hover:border-slate-200 hover:bg-white/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectResume(item.id)}
                  className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <div
                    className={`truncate text-sm ${
                      isActive ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'
                    }`}
                  >
                    {title}
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {item.targetJob.company ? `${item.targetJob.company}` : 'No target company'}
                  </div>
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onDuplicateResume(item.id)}
                    aria-label={`Duplicate ${title}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {resumes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteResume(item.id)}
                      aria-label={`Delete ${title}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Template & Accent Styling */}
      <section aria-label="Document Formatting" className="space-y-3 border-t border-slate-200 pt-4">
        <div>
          <span className="block text-xs font-semibold text-slate-900 mb-1.5">Template Layout</span>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-1">
            {(['modern', 'harvard', 'executive', 'compact'] as ResumeTemplate[]).map((tpl) => {
              const active = activeResume.template === tpl;
              return (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => onUpdateTemplate(tpl)}
                  aria-pressed={active}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                    active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tpl}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-900 mb-1.5">Section Order</span>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-200/70 p-1">
            {(
              [
                { id: 'skills-first', label: 'Skills' },
                { id: 'experience-first', label: 'Exp' },
                { id: 'education-first', label: 'Edu' },
              ] as { id: SectionOrder; label: string }[]
            ).map((ord) => {
              const currentOrder = activeResume.sectionOrder ?? 'skills-first';
              const active = currentOrder === ord.id;
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => onUpdateSectionOrder(ord.id)}
                  aria-pressed={active}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ord.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className="block text-xs font-semibold text-slate-900 mb-1.5">Accent</span>
            <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-slate-200/70 p-1">
              {(['cobalt', 'slate', 'emerald'] as AccentTheme[]).map((acc) => {
                const active = activeResume.accentColor === acc;
                return (
                  <button
                    key={acc}
                    type="button"
                    onClick={() => onUpdateAccent(acc)}
                    aria-label={`Accent ${acc}`}
                    aria-pressed={active}
                    className={`rounded-md px-1 py-1 text-[11px] font-medium capitalize transition-colors ${
                      active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {acc.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-900 mb-1.5">Language</span>
            <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-slate-200/70 p-1">
              {(['en', 'es'] as ResumeLanguage[]).map((lang) => {
                const active = (activeResume.language ?? 'en') === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => onUpdateLanguage(lang)}
                    aria-label={lang === 'en' ? 'Language English' : 'Language Spanish'}
                    aria-pressed={active}
                    className={`rounded-md px-1.5 py-1 text-[11px] font-medium uppercase transition-colors ${
                      active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
