import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, FileUp, Loader2, Printer, Sparkles } from 'lucide-react';
import type { CoverLetterData, JobListing, ResumeDocument, TargetJob } from '../types/resume';
import { uploadAndParseJobDescription } from '../utils/fileUpload';

interface CoverLetterViewProps {
  resume: ResumeDocument;
  jobs?: JobListing[];
  onUpdateCoverLetter: (data: CoverLetterData) => void;
  onUpdateTargetJob?: (targetJob: TargetJob) => void;
  onUpdateCandidateName?: (fullName: string) => void;
  onRegenerateCoverLetter: (tone: 'executive' | 'concise' | 'technical') => void;
  isGenerating: boolean;
}

export function CoverLetterView({
  resume,
  jobs = [],
  onUpdateCoverLetter,
  onUpdateTargetJob,
  onUpdateCandidateName,
  onRegenerateCoverLetter,
  isGenerating,
}: CoverLetterViewProps) {
  const [copiedLetter, setCopiedLetter] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);
  const [showContext, setShowContext] = useState(!resume.targetJob.description.trim());
  const [uploadingJd, setUploadingJd] = useState(false);

  const handleJdUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateTargetJob) return;
    setUploadingJd(true);
    try {
      const parsed = await uploadAndParseJobDescription(file);
      onUpdateTargetJob({
        ...resume.targetJob,
        title: parsed.title || resume.targetJob.title,
        company: parsed.company || resume.targetJob.company,
        description: parsed.description || resume.targetJob.description,
      });
    } finally {
      setUploadingJd(false);
    }
  };

  const letter: CoverLetterData = resume.coverLetter ?? {
    subjectLine: `Application: ${resume.targetJob.title || 'Target Role'} — ${resume.contact.fullName || 'Candidate'}`,
    salutation: `Dear ${resume.targetJob.company ? `${resume.targetJob.company} Hiring Team` : 'Hiring Team'},`,
    paragraphs: [''],
    closing: `Sincerely,\n${resume.contact.fullName || 'Your Name'}`,
    recruiterOutreachNote: '',
    tone: 'executive',
  };

  const handleCopyLetter = async () => {
    const full = [
      letter.subjectLine,
      '',
      letter.salutation,
      '',
      ...letter.paragraphs,
      '',
      letter.closing,
    ].join('\n');
    await navigator.clipboard.writeText(full);
    setCopiedLetter(true);
    setTimeout(() => setCopiedLetter(false), 1800);
  };

  const handleCopyNote = async () => {
    await navigator.clipboard.writeText(letter.recruiterOutreachNote);
    setCopiedNote(true);
    setTimeout(() => setCopiedNote(false), 1800);
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left Controls & Recruiter Note */}
      <div className="no-print xl:col-span-5 space-y-5">
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-base font-semibold text-slate-900">Agent 07 · Cover Letter Studio</h1>
              <p className="mt-1 text-xs text-slate-600">
                Draft from your saved resume or enter target role, JD, and highlights below — no resume required.
              </p>
            </div>
            {onUpdateTargetJob && (
              <button
                type="button"
                onClick={() => setShowContext((v) => !v)}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                {showContext ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                <span>{showContext ? 'Hide JD' : 'Target JD'}</span>
              </button>
            )}
          </div>

          {showContext && onUpdateTargetJob && (
            <div className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
              {onUpdateCandidateName && (
                <input
                  type="text"
                  aria-label="Your Full Name"
                  value={resume.contact.fullName}
                  onChange={(e) => onUpdateCandidateName(e.target.value)}
                  placeholder="Your Name (Optional)"
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              )}
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Target Role"
                  value={resume.targetJob.title}
                  onChange={(e) =>
                    onUpdateTargetJob({ ...resume.targetJob, title: e.target.value })
                  }
                  placeholder="Target Role"
                  className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  aria-label="Target Company"
                  value={resume.targetJob.company}
                  onChange={(e) =>
                    onUpdateTargetJob({ ...resume.targetJob, company: e.target.value })
                  }
                  placeholder="Company"
                  className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {jobs.length > 0 && (
                  <select
                    aria-label="Load JD from Job Matches"
                    value=""
                    onChange={(e) => {
                      const found = jobs.find((j) => j.id === e.target.value);
                      if (!found) return;
                      onUpdateTargetJob({
                        ...resume.targetJob,
                        title: found.title,
                        company: found.company,
                        description: found.description,
                      });
                    }}
                    className="max-w-[175px] truncate rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                  >
                    <option value="">Load Saved Job...</option>
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title} · {j.company}
                      </option>
                    ))}
                  </select>
                )}
                <label
                  htmlFor="cover-letter-jd-upload"
                  className={`inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 ${
                    uploadingJd ? 'pointer-events-none opacity-60' : ''
                  }`}
                >
                  <FileUp className="h-3 w-3 text-blue-700" aria-hidden="true" />
                  <span>{uploadingJd ? 'Reading...' : 'Upload JD'}</span>
                  <input
                    id="cover-letter-jd-upload"
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.md"
                    onChange={handleJdUpload}
                    className="sr-only"
                  />
                </label>
              </div>
              <textarea
                rows={3}
                value={resume.targetJob.description}
                onChange={(e) =>
                  onUpdateTargetJob({ ...resume.targetJob, description: e.target.value })
                }
                placeholder="Paste target Job Description..."
                className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                value={resume.targetJob.userGoals ?? ''}
                onChange={(e) =>
                  onUpdateTargetJob({ ...resume.targetJob, userGoals: e.target.value })
                }
                placeholder="Key highlights or points to emphasize (even without a resume)..."
                className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          )}

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Voice &amp; Tone</span>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
              {(['executive', 'concise', 'technical'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onUpdateCoverLetter({ ...letter, tone: t })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    letter.tone === t
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onRegenerateCoverLetter(letter.tone)}
            disabled={isGenerating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isGenerating ? 'Drafting Letter...' : 'Generate with Pitch Agent'}</span>
          </button>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div>
              <label htmlFor="cl-subject" className="block text-xs font-medium text-slate-700 mb-1">
                Email Subject Line
              </label>
              <input
                id="cl-subject"
                type="text"
                value={letter.subjectLine}
                onChange={(e) => onUpdateCoverLetter({ ...letter, subjectLine: e.target.value })}
                className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="cl-outreach" className="text-xs font-medium text-slate-700">
                  Recruiter Outreach Note (LinkedIn / Email)
                </label>
                <button
                  type="button"
                  onClick={handleCopyNote}
                  disabled={!letter.recruiterOutreachNote.trim()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 disabled:opacity-40"
                >
                  {copiedNote ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedNote ? 'Copied' : 'Copy Note'}</span>
                </button>
              </div>
              <textarea
                id="cl-outreach"
                rows={5}
                value={letter.recruiterOutreachNote}
                onChange={(e) =>
                  onUpdateCoverLetter({ ...letter, recruiterOutreachNote: e.target.value })
                }
                placeholder="Concise 2-sentence outreach pitch to send directly to the hiring manager..."
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Right Editable Cover Letter Sheet */}
      <div className="xl:col-span-7 space-y-3">
        <div className="no-print flex items-center justify-between">
          <span className="text-xs font-medium text-slate-600">Editable Cover Letter Paper</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLetter}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copiedLetter ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedLetter ? 'Copied' : 'Copy Text'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print Letter</span>
            </button>
          </div>
        </div>

        <article className="print-only-container rounded-lg border border-slate-200 bg-white p-8 sm:p-10 shadow-xs space-y-4">
          <header className="border-b border-slate-200 pb-4">
            <h2 className="text-xl font-bold text-slate-950">
              {resume.contact.fullName || 'Your Name'}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {[resume.contact.email, resume.contact.phone, resume.contact.location]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </header>

          <div>
            <input
              type="text"
              aria-label="Cover letter salutation"
              value={letter.salutation}
              onChange={(e) => onUpdateCoverLetter({ ...letter, salutation: e.target.value })}
              className="w-full border-0 p-0 text-sm font-medium text-slate-900 focus:outline-none"
            />
          </div>

          <div className="space-y-3">
            {letter.paragraphs.map((para, idx) => (
              <textarea
                key={idx}
                rows={6}
                aria-label={`Cover letter paragraph ${idx + 1}`}
                value={para}
                onChange={(e) => {
                  const next = [...letter.paragraphs];
                  next[idx] = e.target.value;
                  onUpdateCoverLetter({ ...letter, paragraphs: next });
                }}
                placeholder="Write or generate cover letter paragraph..."
                className="w-full resize-y rounded border border-transparent p-1 text-sm leading-relaxed text-slate-800 hover:border-slate-200 focus:border-blue-600 focus:outline-none"
              />
            ))}
          </div>

          <div>
            <textarea
              rows={2}
              aria-label="Cover letter closing"
              value={letter.closing}
              onChange={(e) => onUpdateCoverLetter({ ...letter, closing: e.target.value })}
              className="w-full resize-none border-0 p-0 text-sm text-slate-900 focus:outline-none"
            />
          </div>
        </article>
      </div>
    </div>
  );
}
