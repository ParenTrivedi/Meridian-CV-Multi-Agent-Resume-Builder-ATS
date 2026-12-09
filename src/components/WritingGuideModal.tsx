import { X } from 'lucide-react';

interface WritingGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function WritingGuideModal({ open, onClose }: WritingGuideModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="writing-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
          <h2 id="writing-guide-title" className="text-base font-semibold text-slate-900">
            Harvard &amp; XYZ Resume Playbook
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close writing guide"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-5 text-xs text-slate-700 leading-relaxed">
          <section>
            <h3 className="text-sm font-semibold text-slate-900 mb-1">1. Google XYZ Formula</h3>
            <p className="text-slate-600 mb-2">
              Structure every experience bullet as: <span className="font-semibold text-slate-900">Accomplished [X] as measured by [Y] by doing [Z]</span>. Omit personal pronouns (I, my, we) and trailing periods.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                <div className="font-semibold text-red-700 mb-1">Avoid (Responsibility)</div>
                <p>Responsible for developing web applications using React and NestJS.</p>
              </div>
              <div className="rounded-md border border-emerald-200 bg-emerald-50/40 p-3">
                <div className="font-semibold text-emerald-800 mb-1">Preferred (Domain + XYZ)</div>
                <p>Developed fintech credit risk applications using React and NestJS, processing 500K+ annual loan applications with PCI-DSS compliance.</p>
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-slate-900 mb-1">2. Action Verbs vs. Flagged Phrasing</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="font-semibold text-slate-900 mb-1">Strong Verbs (EN / ES)</div>
                <p className="text-slate-600">
                  Architected, Automated, Built, Decreased, Designed, Developed, Implemented, Migrated, Optimized, Reduced, Refactored, Scaled · Arquitecté, Desarrollé, Implementé, Optimicé, Reduje
                </p>
              </div>
              <div>
                <div className="font-semibold text-slate-900 mb-1">Weak or Superfluous (Flagged by ATS Audit)</div>
                <p className="text-slate-600">
                  Helped, Worked on, Responsible for, Assisted, Handled, Utilized, Leveraged, Spearheaded, Orchestrated, Pioneered
                </p>
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-slate-900 mb-1">3. The 5-Second Recruiter Scan</h3>
            <ul className="list-disc space-y-1 pl-4 text-slate-600">
              <li>Place <span className="font-medium text-slate-900">Skills First</span> for technical roles so stack keywords appear immediately above the fold.</li>
              <li>Use the <span className="font-medium text-slate-900">Harvard</span> layout for a strict single-column, black-and-white ATS-safe format with pipe-separated contact links and per-role <span className="font-medium text-slate-900">Technologies</span> lines.</li>
              <li>Use digits instead of spelled-out numbers (<span className="font-mono">8</span> instead of &ldquo;eight&rdquo;) and en-dashes (<span className="font-mono">–</span>) with <span className="font-mono">Present</span> for active roles.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
