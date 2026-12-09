import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileUp,
  Loader2,
  PenTool,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import type { AIResumeWriterResult, ResumeDocument, SourceFileMeta } from '../types/resume';
import { uploadAndParseResume } from '../utils/fileUpload';

interface ResumeWriterModalProps {
  open: boolean;
  resume: ResumeDocument;
  onClose: () => void;
  onSyncParsedResume?: (
    parsed: Partial<ResumeDocument>,
    sourceFileMeta?: SourceFileMeta,
  ) => ResumeDocument;
  onApplyDraft: (
    draft: AIResumeWriterResult,
    sections?: Array<'headline' | 'summary' | 'experience' | 'projects' | 'skills'>,
  ) => void;
}

export function ResumeWriterModal({
  open,
  resume,
  onClose,
  onSyncParsedResume,
  onApplyDraft,
}: ResumeWriterModalProps) {
  const [careerPrompt, setCareerPrompt] = useState('');
  const [targetRole, setTargetRole] = useState(resume.targetJob.title || '');
  const [isWriting, setIsWriting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<AIResumeWriterResult | null>(null);
  const [appliedSections, setAppliedSections] = useState<string[]>([]);

  useEffect(() => {
    setTargetRole(resume.targetJob.title || '');
    setDraft(null);
    setError(null);
    setAppliedSections([]);
    setUploadedFileName(null);
  }, [resume.id, resume.targetJob.title]);

  if (!open) return null;

  const runWriterAgents = async (sourceResume: ResumeDocument, promptOverride?: string) => {
    setIsWriting(true);
    setError(null);
    setAppliedSections([]);

    try {
      const effectiveRole = targetRole.trim() || sourceResume.targetJob.title || sourceResume.contact.headline;
      const res = await fetch('/api/agents/write-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resume: sourceResume,
          careerPrompt:
            (promptOverride ?? careerPrompt).trim() ||
            `Write, refine, and strengthen an ATS-optimized resume for ${effectiveRole || 'my target role'} based on my resume profile.`,
          targetRole: effectiveRole,
          targetJobDescription: sourceResume.targetJob.description,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Multi-agent resume writer failed.');
      }
      setDraft(data.draft as AIResumeWriterResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate resume draft.');
    } finally {
      setIsWriting(false);
    }
  };

  const handleGenerateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    await runWriterAgents(resume);
  };

  const handleUploadAndRefine = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploading(true);
    setError(null);
    setUploadedFileName(null);
    try {
      const { parsed, sourceFileMeta } = await uploadAndParseResume(file, resume.id);
      const updatedResume = onSyncParsedResume
        ? onSyncParsedResume(parsed, sourceFileMeta)
        : {
            ...resume,
            contact: { ...resume.contact, ...(parsed.contact ?? {}) },
            summary: parsed.summary ?? resume.summary,
            experience: parsed.experience?.length ? parsed.experience : resume.experience,
            projects: parsed.projects?.length ? parsed.projects : resume.projects,
            education: parsed.education?.length ? parsed.education : resume.education,
            skills: parsed.skills?.length ? parsed.skills : resume.skills,
            certifications: parsed.certifications?.length
              ? parsed.certifications
              : resume.certifications,
            sourceFileMeta,
          };
      setUploadedFileName(file.name);
      const roleHint =
        targetRole.trim() ||
        updatedResume.targetJob.title ||
        parsed.contact?.headline ||
        updatedResume.experience[0]?.role ||
        '';
      if (roleHint && !targetRole.trim()) {
        setTargetRole(roleHint);
      }
      const promptText = `Refine and rewrite my uploaded resume (${file.name}) using strong Harvard action verbs and Google XYZ impact metrics while keeping all real employers, roles, and dates truthful.`;
      setCareerPrompt(promptText);
      setIsUploading(false);
      await runWriterAgents(updatedResume, promptText);
    } catch (err) {
      setIsUploading(false);
      setError(err instanceof Error ? err.message : 'Unable to parse and rewrite uploaded resume.');
    }
  };

  const applyOne = (
    section: 'headline' | 'summary' | 'experience' | 'projects' | 'skills',
  ) => {
    if (!draft) return;
    onApplyDraft(draft, [section]);
    setAppliedSections((prev) => Array.from(new Set([...prev, section])));
  };

  const applyAll = () => {
    if (!draft) return;
    onApplyDraft(draft);
    setAppliedSections(['headline', 'summary', 'experience', 'projects', 'skills']);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="resume-writer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-xl space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
          <div>
            <h2 id="resume-writer-title" className="text-base font-semibold text-slate-900">
              Multi-Agent Resume Writer &amp; Critic
            </h2>
            <p className="text-xs text-slate-500">
              Upload an existing PDF/DOC resume or enter notes—Architect Agent drafts your XYZ resume in {resume.language === 'es' ? 'Spanish' : 'English'} while Critic Reviewer highlights pros, cons, and edits.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close resume writer"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleGenerateDraft} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="writer-target-role" className="block text-xs font-medium text-slate-700 mb-1">
                Target Job Title
              </label>
              <input
                id="writer-target-role"
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g., Senior Full-Stack Engineer"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <label
                htmlFor="writer-upload-resume"
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800 hover:bg-blue-100 ${
                  isUploading || isWriting ? 'pointer-events-none opacity-60' : ''
                }`}
              >
                {isUploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isUploading ? 'Parsing File...' : 'Upload PDF / DOC'}</span>
                <input
                  id="writer-upload-resume"
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.md,image/*"
                  onChange={handleUploadAndRefine}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={() =>
                  setCareerPrompt(
                    'Draft a strong 1-page resume using my current work history and target job, optimizing every bullet with Google XYZ metrics and domain context.',
                  )
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Use Current Profile
              </button>
              <button
                type="button"
                onClick={() =>
                  setCareerPrompt(
                    '5 years software engineering experience building React/TypeScript web apps and Node.js/PostgreSQL APIs, cut latency 40%, led 3 engineers, built CI/CD with Docker and AWS.',
                  )
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Sample Notes
              </button>
            </div>
          </div>

          {uploadedFileName && (
            <p className="text-xs font-medium text-emerald-700">
              Loaded {uploadedFileName} into workspace for AI rewrite and critic review.
            </p>
          )}

          <div>
            <label htmlFor="writer-career-brief" className="block text-xs font-medium text-slate-700 mb-1">
              Your Experience Notes, Skills &amp; Achievements
            </label>
            <textarea
              id="writer-career-brief"
              rows={4}
              value={careerPrompt}
              onChange={(e) => setCareerPrompt(e.target.value)}
              placeholder="Paste rough bullet points, years of experience, companies, tech stack, or upload your PDF/DOC above to rewrite & refine it..."
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 leading-relaxed focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">
              Coordinates Architect Agent + Pros/Cons AI Reviewer Agent
            </span>
            <button
              type="submit"
              disabled={isWriting || isUploading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {isWriting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isWriting ? 'Writing & Reviewing Draft...' : 'Write & Review with AI Agents'}</span>
            </button>
          </div>
        </form>

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            {error}
          </div>
        )}

        {draft && (
          <div className="space-y-5 border-t border-slate-200 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Generated Resume &amp; Critique</h3>
                <p className="text-xs text-slate-600">{draft.strategyNotes}</p>
              </div>
              <button
                type="button"
                onClick={applyAll}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Apply Full Draft to Resume</span>
              </button>
            </div>

            {/* Critic Agent Pros & Cons */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-900 mb-2">
                  <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>AI Reviewer Pros</span>
                </div>
                <ul className="space-y-1.5 text-slate-700">
                  {draft.pros.map((pro, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                      <span>{pro}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-amber-900 mb-2">
                  <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>AI Reviewer Cons &amp; Things to Verify</span>
                </div>
                <ul className="space-y-1.5 text-slate-700">
                  {draft.cons.map((con, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                      <span>{con}</span>
                    </li>
                  ))}
                </ul>
                {draft.recommendedEdits.length > 0 && (
                  <div className="mt-2.5 border-t border-amber-200/70 pt-2 text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-800">Next tweaks: </span>
                    {draft.recommendedEdits.join(' · ')}
                  </div>
                )}
              </div>
            </div>

            {/* Draft Sections Preview with Per-Section Apply */}
            <div className="space-y-3 text-xs">
              <div className="rounded-md border border-slate-200 p-3.5">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-semibold text-slate-900">Headline &amp; Summary</span>
                  <button
                    type="button"
                    onClick={() => {
                      applyOne('headline');
                      applyOne('summary');
                    }}
                    className="rounded border border-slate-200 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-50"
                  >
                    {appliedSections.includes('summary') ? 'Applied' : 'Apply Summary'}
                  </button>
                </div>
                <p className="font-medium text-slate-800">{draft.headline}</p>
                <p className="mt-1 text-slate-600 leading-relaxed">{draft.summary}</p>
              </div>

              <div className="rounded-md border border-slate-200 p-3.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-slate-900">
                    Experience ({draft.experience.length} roles)
                  </span>
                  <button
                    type="button"
                    onClick={() => applyOne('experience')}
                    className="rounded border border-slate-200 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-50"
                  >
                    {appliedSections.includes('experience') ? 'Applied' : 'Apply Experience'}
                  </button>
                </div>
                <div className="space-y-3">
                  {draft.experience.map((exp) => (
                    <div key={exp.id} className="border-t border-slate-100 pt-2 first:border-0 first:pt-0">
                      <div className="font-semibold text-slate-900">
                        {exp.role} · {exp.company} ({exp.startDate} – {exp.current ? 'Present' : exp.endDate})
                      </div>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-700">
                        {exp.bullets.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-md border border-slate-200 p-3.5">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-semibold text-slate-900">Skills</span>
                  <button
                    type="button"
                    onClick={() => applyOne('skills')}
                    className="rounded border border-slate-200 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-50"
                  >
                    {appliedSections.includes('skills') ? 'Applied' : 'Apply Skills'}
                  </button>
                </div>
                <div className="space-y-1 text-slate-700">
                  {draft.skills.map((s) => (
                    <div key={s.id}>
                      <span className="font-semibold text-slate-900">{s.category}: </span>
                      <span>{s.items.join(', ')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
