import { useState } from 'react';
import { Download, FileUp, Loader2, PenTool, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { ResumeDocument } from '../types/resume';
import {
  bulletHasMetric,
  bulletHasPersonalPronoun,
  findWeakOrSuperfluousVerbs,
} from '../utils/atsEngine';
import {
  mergeParsedResumeIntoDocument,
  uploadAndParseJobDescription,
  uploadAndParseResume,
} from '../utils/fileUpload';
import { downloadRawFileBlob } from '../utils/rawFileStore';

interface ResumeEditorProps {
  resume: ResumeDocument;
  onChange: (updated: ResumeDocument) => void;
  onRunPipeline: () => void;
  isPipelineRunning: boolean;
  onOpenResumeWriter: () => void;
}

type EditorSection = 'profile' | 'experience' | 'projects-edu' | 'skills' | 'target-job';

const SECTIONS: { id: EditorSection; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'experience', label: 'Experience' },
  { id: 'projects-edu', label: 'Projects & Edu' },
  { id: 'skills', label: 'Skills' },
  { id: 'target-job', label: 'Target Job' },
];

export function ResumeEditor({
  resume,
  onChange,
  onRunPipeline,
  isPipelineRunning,
  onOpenResumeWriter,
}: ResumeEditorProps) {
  const [section, setSection] = useState<EditorSection>('profile');
  const [skillDrafts, setSkillDrafts] = useState<Record<string, string>>({});
  const [certDraft, setCertDraft] = useState('');
  const [refiningKey, setRefiningKey] = useState<string | null>(null);
  const [refineError, setRefineError] = useState<string | null>(null);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [uploadedResumeName, setUploadedResumeName] = useState<string | null>(null);
  const [uploadingJd, setUploadingJd] = useState(false);
  const [uploadedJdName, setUploadedJdName] = useState<string | null>(null);

  const patchResume = (patch: Partial<ResumeDocument>) => {
    onChange({
      ...resume,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRefineSingleBullet = async (expId: string, bulletIdx: number, bulletText: string, role: string) => {
    if (!bulletText.trim()) return;
    const key = `${expId}-${bulletIdx}`;
    setRefiningKey(key);
    setRefineError(null);
    try {
      const res = await fetch('/api/agents/refine-bullet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bullet: bulletText,
          roleContext: role,
          targetJobDescription: resume.targetJob.description,
          language: resume.language ?? 'en',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to refine bullet.');
      }
      if (data.refined) {
        const nextExp = resume.experience.map((exp) => {
          if (exp.id !== expId) return exp;
          const bullets = [...exp.bullets];
          bullets[bulletIdx] = data.refined;
          return { ...exp, bullets };
        });
        patchResume({ experience: nextExp });
      }
    } catch (err) {
      setRefineError(err instanceof Error ? err.message : 'Unable to refine bullet.');
    } finally {
      setRefiningKey(null);
    }
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingResume(true);
    setRefineError(null);
    setUploadedResumeName(null);
    try {
      const { parsed, sourceFileMeta } = await uploadAndParseResume(file, resume.id);
      onChange(mergeParsedResumeIntoDocument(resume, parsed, sourceFileMeta));
      setUploadedResumeName(file.name);
    } catch (err) {
      setRefineError(err instanceof Error ? err.message : 'Unable to parse uploaded resume.');
    } finally {
      setUploadingResume(false);
    }
  };

  const handleDownloadOriginal = async () => {
    const ok = await downloadRawFileBlob(resume.id);
    if (!ok) {
      setRefineError('Original file binary is only stored on the browser where it was uploaded.');
    }
  };

  const handleJdUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingJd(true);
    setRefineError(null);
    setUploadedJdName(null);
    try {
      const parsed = await uploadAndParseJobDescription(file);
      patchResume({
        targetJob: {
          ...resume.targetJob,
          title: parsed.title || resume.targetJob.title,
          company: parsed.company || resume.targetJob.company,
          description: parsed.description || resume.targetJob.description,
        },
      });
      setUploadedJdName(file.name);
    } catch (err) {
      setRefineError(err instanceof Error ? err.message : 'Unable to extract Job Description file.');
    } finally {
      setUploadingJd(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Editor Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2">
        <div role="tablist" aria-label="Resume sections" className="flex flex-wrap items-center gap-0.5">
          {SECTIONS.map((s) => {
            const active = section === s.id;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(s.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenResumeWriter}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <PenTool className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            <span>AI Writer</span>
          </button>

          <button
            type="button"
            onClick={onRunPipeline}
            disabled={isPipelineRunning || !resume.targetJob.description.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isPipelineRunning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isPipelineRunning ? 'Running...' : 'Run AI Review'}</span>
          </button>
        </div>
      </div>

      {refineError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
          {refineError}
        </div>
      )}

      {/* Section 1: Profile & Summary */}
      {section === 'profile' && (
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
          {/* Existing Resume PDF/DOC Upload Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                Upload Existing Resume (PDF / DOC / DOCX)
              </div>
              <div className="text-[11px] text-slate-500">
                {uploadedResumeName
                  ? `Loaded ${uploadedResumeName} — refine with AI Writer or AI Reviewer`
                  : 'Have a resume already? Upload it to load, refine, and rewrite with AI.'}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="builder-resume-upload"
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap ${
                  uploadingResume ? 'pointer-events-none opacity-60' : ''
                }`}
              >
                {uploadingResume ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" aria-hidden="true" />
                ) : (
                  <FileUp className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                )}
                <span>{uploadingResume ? 'Parsing Resume...' : 'Upload PDF / DOC'}</span>
                <input
                  id="builder-resume-upload"
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.md,image/*"
                  onChange={handleResumeUpload}
                  className="sr-only"
                />
              </label>

              {resume.sourceFileMeta && (
                <button
                  type="button"
                  onClick={handleDownloadOriginal}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3 w-3 text-blue-700" aria-hidden="true" />
                  <span>Original ({resume.sourceFileMeta.fileName})</span>
                </button>
              )}

              {uploadedResumeName && (
                <>
                  <button
                    type="button"
                    onClick={onOpenResumeWriter}
                    className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                  >
                    <PenTool className="h-3 w-3" aria-hidden="true" />
                    <span>Rewrite (AI Writer)</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRunPipeline}
                    disabled={isPipelineRunning || !resume.targetJob.description.trim()}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>AI Reviewer</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="profile-title" className="block text-xs font-medium text-slate-700 mb-1">
              Workspace Profile Name
            </label>
            <input
              id="profile-title"
              type="text"
              value={resume.profileTitle}
              onChange={(e) => patchResume({ profileTitle: e.target.value })}
              placeholder="e.g., Staff Full-Stack Application"
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="contact-fullname" className="block text-xs font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                id="contact-fullname"
                type="text"
                value={resume.contact.fullName}
                onChange={(e) =>
                  patchResume({ contact: { ...resume.contact, fullName: e.target.value } })
                }
                placeholder="Elena Vance"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="contact-headline" className="block text-xs font-medium text-slate-700 mb-1">
                Professional Headline
              </label>
              <input
                id="contact-headline"
                type="text"
                value={resume.contact.headline}
                onChange={(e) =>
                  patchResume({ contact: { ...resume.contact, headline: e.target.value } })
                }
                placeholder="Senior Full-Stack Engineer"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="contact-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email Address
              </label>
              <input
                id="contact-email"
                type="email"
                value={resume.contact.email}
                onChange={(e) =>
                  patchResume({ contact: { ...resume.contact, email: e.target.value } })
                }
                placeholder="elena@example.com"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="contact-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Phone
              </label>
              <input
                id="contact-phone"
                type="text"
                value={resume.contact.phone}
                onChange={(e) =>
                  patchResume({ contact: { ...resume.contact, phone: e.target.value } })
                }
                placeholder="+1 (415) 555-0148"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="contact-location" className="block text-xs font-medium text-slate-700 mb-1">
                Location
              </label>
              <input
                id="contact-location"
                type="text"
                value={resume.contact.location}
                onChange={(e) =>
                  patchResume({ contact: { ...resume.contact, location: e.target.value } })
                }
                placeholder="San Francisco, CA"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="contact-linkedin" className="block text-xs font-medium text-slate-700 mb-1">
                LinkedIn
              </label>
              <input
                id="contact-linkedin"
                type="text"
                value={resume.contact.linkedin}
                onChange={(e) =>
                  patchResume({ contact: { ...resume.contact, linkedin: e.target.value } })
                }
                placeholder="linkedin.com/in/username"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="contact-github" className="block text-xs font-medium text-slate-700 mb-1">
                GitHub
              </label>
              <input
                id="contact-github"
                type="text"
                value={resume.contact.github}
                onChange={(e) =>
                  patchResume({ contact: { ...resume.contact, github: e.target.value } })
                }
                placeholder="github.com/username"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="contact-website" className="block text-xs font-medium text-slate-700 mb-1">
                Portfolio / Website
              </label>
              <input
                id="contact-website"
                type="text"
                value={resume.contact.website}
                onChange={(e) =>
                  patchResume({ contact: { ...resume.contact, website: e.target.value } })
                }
                placeholder="yoursite.dev"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="resume-summary" className="text-xs font-medium text-slate-700">
                Professional Summary
              </label>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {resume.summary.trim() ? resume.summary.trim().split(/\s+/).length : 0} words
              </span>
            </div>
            <textarea
              id="resume-summary"
              rows={4}
              value={resume.summary}
              onChange={(e) => patchResume({ summary: e.target.value })}
              placeholder="Summarize your years of experience, core technical stack, and measurable domain impact..."
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Section 2: Work Experience */}
      {section === 'experience' && (
        <div className="space-y-4">
          {resume.experience.map((exp, expIdx) => (
            <div key={exp.id} className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  {exp.role || exp.company ? `${exp.role || 'Role'} · ${exp.company || 'Company'}` : `Experience ${expIdx + 1}`}
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    patchResume({
                      experience: resume.experience.filter((item) => item.id !== exp.id),
                    })
                  }
                  aria-label={`Remove experience ${exp.company || expIdx + 1}`}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`exp-role-${exp.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                    Job Title
                  </label>
                  <input
                    id={`exp-role-${exp.id}`}
                    type="text"
                    value={exp.role}
                    onChange={(e) =>
                      patchResume({
                        experience: resume.experience.map((item) =>
                          item.id === exp.id ? { ...item, role: e.target.value } : item,
                        ),
                      })
                    }
                    placeholder="Senior Software Engineer"
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor={`exp-company-${exp.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                    Company
                  </label>
                  <input
                    id={`exp-company-${exp.id}`}
                    type="text"
                    value={exp.company}
                    onChange={(e) =>
                      patchResume({
                        experience: resume.experience.map((item) =>
                          item.id === exp.id ? { ...item, company: e.target.value } : item,
                        ),
                      })
                    }
                    placeholder="Acme Corp"
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor={`exp-start-${exp.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                    Start Date
                  </label>
                  <input
                    id={`exp-start-${exp.id}`}
                    type="text"
                    value={exp.startDate}
                    onChange={(e) =>
                      patchResume({
                        experience: resume.experience.map((item) =>
                          item.id === exp.id ? { ...item, startDate: e.target.value } : item,
                        ),
                      })
                    }
                    placeholder="Mar 2023"
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label htmlFor={`exp-end-${exp.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                      End Date
                    </label>
                    <input
                      id={`exp-end-${exp.id}`}
                      type="text"
                      disabled={exp.current}
                      value={exp.current ? 'Present' : exp.endDate}
                      onChange={(e) =>
                        patchResume({
                          experience: resume.experience.map((item) =>
                            item.id === exp.id ? { ...item, endDate: e.target.value } : item,
                          ),
                        })
                      }
                      placeholder="Feb 2025"
                      className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 pb-2 text-xs text-slate-700 whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={exp.current}
                      onChange={(e) =>
                        patchResume({
                          experience: resume.experience.map((item) =>
                            item.id === exp.id ? { ...item, current: e.target.checked } : item,
                          ),
                        })
                      }
                      className="rounded border-slate-300 text-blue-700"
                    />
                    <span>Current</span>
                  </label>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">Impact Bullets</span>
                  <button
                    type="button"
                    onClick={() =>
                      patchResume({
                        experience: resume.experience.map((item) =>
                          item.id === exp.id ? { ...item, bullets: [...item.bullets, ''] } : item,
                        ),
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Bullet</span>
                  </button>
                </div>

                {exp.bullets.map((bullet, bIdx) => {
                  const hasMetric = bullet.trim() ? bulletHasMetric(bullet) : false;
                  const weakVerbs = bullet.trim() ? findWeakOrSuperfluousVerbs(bullet) : [];
                  const hasPronoun = bullet.trim() ? bulletHasPersonalPronoun(bullet) : false;
                  const key = `${exp.id}-${bIdx}`;
                  const isRefining = refiningKey === key;

                  let hintText = 'Empty bullet';
                  let hintClass = 'text-slate-400';
                  if (bullet.trim()) {
                    if (weakVerbs.length > 0) {
                      hintText = `Replace "${weakVerbs[0]}" with a direct action verb`;
                      hintClass = 'text-amber-700 font-medium';
                    } else if (hasPronoun) {
                      hintText = 'Remove first-person pronouns (I, my, we)';
                      hintClass = 'text-amber-700 font-medium';
                    } else if (hasMetric) {
                      hintText = 'Quantified metric detected';
                      hintClass = 'text-emerald-700 font-medium';
                    } else {
                      hintText = 'Tip: Add a measurable number or %';
                      hintClass = 'text-amber-700';
                    }
                  }

                  return (
                    <div key={bIdx} className="space-y-1">
                      <div className="flex items-start gap-2">
                        <textarea
                          rows={2}
                          aria-label={`Experience bullet ${bIdx + 1} for ${exp.company || `Role ${expIdx + 1}`}`}
                          value={bullet}
                          onChange={(e) =>
                            patchResume({
                              experience: resume.experience.map((item) => {
                                if (item.id !== exp.id) return item;
                                const nextBullets = [...item.bullets];
                                nextBullets[bIdx] = e.target.value;
                                return { ...item, bullets: nextBullets };
                              }),
                            })
                          }
                          placeholder="Accomplished [X] as measured by [Y], by doing [Z]..."
                          className="flex-1 rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patchResume({
                              experience: resume.experience.map((item) => {
                                if (item.id !== exp.id) return item;
                                return {
                                  ...item,
                                  bullets: item.bullets.filter((_, idx) => idx !== bIdx),
                                };
                              }),
                            })
                          }
                          aria-label={`Delete bullet ${bIdx + 1}`}
                          className="mt-1 inline-flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-xs px-0.5">
                        <span className={hintClass}>{hintText}</span>
                        <button
                          type="button"
                          disabled={isRefining || !bullet.trim()}
                          onClick={() => handleRefineSingleBullet(exp.id, bIdx, bullet, `${exp.role} at ${exp.company}`)}
                          className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-800 disabled:opacity-40"
                        >
                          {isRefining ? (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          ) : (
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{isRefining ? 'Refining...' : 'Refine with AI'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-100 pt-2.5">
                <label htmlFor={`exp-tech-${exp.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                  Technologies Used in Role (comma-separated, optional)
                </label>
                <input
                  id={`exp-tech-${exp.id}`}
                  type="text"
                  value={(exp.technologies ?? []).join(', ')}
                  onChange={(e) =>
                    patchResume({
                      experience: resume.experience.map((item) =>
                        item.id === exp.id
                          ? {
                              ...item,
                              technologies: e.target.value
                                .split(',')
                                .map((t) => t.trim())
                                .filter(Boolean),
                            }
                          : item,
                      ),
                    })
                  }
                  placeholder="React, TypeScript, Node.js, PostgreSQL, Docker"
                  className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={() =>
              patchResume({
                experience: [
                  ...resume.experience,
                  {
                    id: `exp-${Date.now()}`,
                    company: '',
                    role: '',
                    location: '',
                    startDate: '',
                    endDate: '',
                    current: false,
                    bullets: [''],
                  },
                ],
              })
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white py-3 text-sm font-medium text-slate-700 transition-colors hover:border-blue-500 hover:text-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Work Experience</span>
          </button>
        </div>
      )}

      {/* Section 3: Projects & Education */}
      {section === 'projects-edu' && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Projects</h3>
              <button
                type="button"
                onClick={() =>
                  patchResume({
                    projects: [
                      ...resume.projects,
                      { id: `proj-${Date.now()}`, name: '', role: '', link: '', highlights: [''] },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Project</span>
              </button>
            </div>

            {resume.projects.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No projects listed. Add open-source tools, research, or side projects to strengthen technical signal.
              </p>
            ) : (
              resume.projects.map((proj, idx) => (
                <div key={proj.id} className="space-y-2.5 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">Project {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        patchResume({
                          projects: resume.projects.filter((p) => p.id !== proj.id),
                        })
                      }
                      aria-label={`Remove project ${proj.name || idx + 1}`}
                      className="text-xs text-slate-500 hover:text-red-700"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      aria-label="Project name"
                      value={proj.name}
                      onChange={(e) =>
                        patchResume({
                          projects: resume.projects.map((p) =>
                            p.id === proj.id ? { ...p, name: e.target.value } : p,
                          ),
                        })
                      }
                      placeholder="Project name"
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                    />
                    <input
                      type="text"
                      aria-label="Project role"
                      value={proj.role}
                      onChange={(e) =>
                        patchResume({
                          projects: resume.projects.map((p) =>
                            p.id === proj.id ? { ...p, role: e.target.value } : p,
                          ),
                        })
                      }
                      placeholder="Creator / Maintainer"
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <textarea
                    rows={2}
                    aria-label="Project highlight"
                    value={proj.highlights[0] ?? ''}
                    onChange={(e) =>
                      patchResume({
                        projects: resume.projects.map((p) =>
                          p.id === proj.id ? { ...p, highlights: [e.target.value] } : p,
                        ),
                      })
                    }
                    placeholder="Key technical outcome or scale achieved..."
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Education</h3>
              <button
                type="button"
                onClick={() =>
                  patchResume({
                    education: [
                      ...resume.education,
                      {
                        id: `edu-${Date.now()}`,
                        institution: '',
                        degree: '',
                        field: '',
                        graduationDate: '',
                        details: '',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Education</span>
              </button>
            </div>

            {resume.education.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">No degrees added yet.</p>
            ) : (
              resume.education.map((ed, idx) => (
                <div key={ed.id} className="space-y-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Education {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        patchResume({
                          education: resume.education.filter((item) => item.id !== ed.id),
                        })
                      }
                      className="text-xs text-slate-500 hover:text-red-700"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      aria-label="Institution"
                      value={ed.institution}
                      onChange={(e) =>
                        patchResume({
                          education: resume.education.map((item) =>
                            item.id === ed.id ? { ...item, institution: e.target.value } : item,
                          ),
                        })
                      }
                      placeholder="University Name"
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                    />
                    <input
                      type="text"
                      aria-label="Degree"
                      value={ed.degree}
                      onChange={(e) =>
                        patchResume({
                          education: resume.education.map((item) =>
                            item.id === ed.id ? { ...item, degree: e.target.value } : item,
                          ),
                        })
                      }
                      placeholder="B.S. / M.S."
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                    />
                    <input
                      type="text"
                      aria-label="Field of study"
                      value={ed.field}
                      onChange={(e) =>
                        patchResume({
                          education: resume.education.map((item) =>
                            item.id === ed.id ? { ...item, field: e.target.value } : item,
                          ),
                        })
                      }
                      placeholder="Computer Science"
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                    />
                    <input
                      type="text"
                      aria-label="Graduation year"
                      value={ed.graduationDate}
                      onChange={(e) =>
                        patchResume({
                          education: resume.education.map((item) =>
                            item.id === ed.id ? { ...item, graduationDate: e.target.value } : item,
                          ),
                        })
                      }
                      placeholder="2020"
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Academic CV Extras */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Academic CV Sections (Optional)</h3>
              <p className="text-xs text-slate-500">
                Include research interests, peer-reviewed publications, teaching, and grants when using the Academic CV layout.
              </p>
            </div>
            <div>
              <label htmlFor="academic-research" className="block text-xs font-medium text-slate-700 mb-1">
                Research Interests
              </label>
              <input
                id="academic-research"
                type="text"
                value={resume.academicExtras?.researchInterests ?? ''}
                onChange={(e) =>
                  patchResume({
                    academicExtras: {
                      researchInterests: e.target.value,
                      publications: resume.academicExtras?.publications ?? [],
                      teachingExperience: resume.academicExtras?.teachingExperience ?? [],
                      grantsAwards: resume.academicExtras?.grantsAwards ?? [],
                    },
                  })
                }
                placeholder="Distributed Systems, Formal Verification, Applied Machine Learning"
                className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="academic-publications" className="block text-xs font-medium text-slate-700 mb-1">
                Publications (one citation per line)
              </label>
              <textarea
                id="academic-publications"
                rows={3}
                value={(resume.academicExtras?.publications ?? []).join('\n')}
                onChange={(e) =>
                  patchResume({
                    academicExtras: {
                      researchInterests: resume.academicExtras?.researchInterests ?? '',
                      publications: e.target.value.split('\n'),
                      teachingExperience: resume.academicExtras?.teachingExperience ?? [],
                      grantsAwards: resume.academicExtras?.grantsAwards ?? [],
                    },
                  })
                }
                placeholder="Doe, A., & Smith, B. (2024). High-Throughput Telemetry Engines. USENIX ATC."
                className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="academic-teaching" className="block text-xs font-medium text-slate-700 mb-1">
                  Teaching Experience (one per line)
                </label>
                <textarea
                  id="academic-teaching"
                  rows={2}
                  value={(resume.academicExtras?.teachingExperience ?? []).join('\n')}
                  onChange={(e) =>
                    patchResume({
                      academicExtras: {
                        researchInterests: resume.academicExtras?.researchInterests ?? '',
                        publications: resume.academicExtras?.publications ?? [],
                        teachingExperience: e.target.value.split('\n'),
                        grantsAwards: resume.academicExtras?.grantsAwards ?? [],
                      },
                    })
                  }
                  placeholder="Head Teaching Assistant, CS 162 Operating Systems (2022)"
                  className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="academic-grants" className="block text-xs font-medium text-slate-700 mb-1">
                  Grants &amp; Awards (one per line)
                </label>
                <textarea
                  id="academic-grants"
                  rows={2}
                  value={(resume.academicExtras?.grantsAwards ?? []).join('\n')}
                  onChange={(e) =>
                    patchResume({
                      academicExtras: {
                        researchInterests: resume.academicExtras?.researchInterests ?? '',
                        publications: resume.academicExtras?.publications ?? [],
                        teachingExperience: resume.academicExtras?.teachingExperience ?? [],
                        grantsAwards: e.target.value.split('\n'),
                      },
                    })
                  }
                  placeholder="NSF Graduate Research Fellowship (2023)"
                  className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 4: Skills & Certifications */}
      {section === 'skills' && (
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Skill Categories</h3>
            <button
              type="button"
              onClick={() =>
                patchResume({
                  skills: [
                    ...resume.skills,
                    { id: `sk-${Date.now()}`, category: 'New Category', items: [] },
                  ],
                })
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Group</span>
            </button>
          </div>

          {resume.skills.map((group) => (
            <div key={group.id} className="space-y-2 border-t border-slate-100 pt-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="Skill category name"
                  value={group.category}
                  onChange={(e) =>
                    patchResume({
                      skills: resume.skills.map((s) =>
                        s.id === group.id ? { ...s, category: e.target.value } : s,
                      ),
                    })
                  }
                  className="flex-1 rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium focus:border-blue-600 focus:outline-none"
                />
                {resume.skills.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      patchResume({ skills: resume.skills.filter((s) => s.id !== group.id) })
                    }
                    className="text-xs text-slate-500 hover:text-red-700"
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-slate-700">
                {group.items.map((skill, idx) => (
                  <span
                    key={`${skill}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      aria-label={`Remove skill ${skill}`}
                      onClick={() =>
                        patchResume({
                          skills: resume.skills.map((s) =>
                            s.id === group.id
                              ? { ...s, items: s.items.filter((_, i) => i !== idx) }
                              : s,
                          ),
                        })
                      }
                      className="text-slate-400 hover:text-red-700"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = (skillDrafts[group.id] ?? '').trim();
                  if (!val) return;
                  const additions = val
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  patchResume({
                    skills: resume.skills.map((s) =>
                      s.id === group.id
                        ? { ...s, items: Array.from(new Set([...s.items, ...additions])) }
                        : s,
                    ),
                  });
                  setSkillDrafts((prev) => ({ ...prev, [group.id]: '' }));
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  aria-label={`Add skill to ${group.category}`}
                  value={skillDrafts[group.id] ?? ''}
                  onChange={(e) =>
                    setSkillDrafts((prev) => ({ ...prev, [group.id]: e.target.value }))
                  }
                  placeholder="Add skill (e.g., Kubernetes, GraphQL)..."
                  className="flex-1 rounded-md border border-slate-200 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                >
                  Add
                </button>
              </form>
            </div>
          ))}

          <div className="border-t border-slate-100 pt-3">
            <h3 className="text-sm font-semibold text-slate-900 mb-2">Certifications</h3>
            <ul className="space-y-1.5 mb-2">
              {resume.certifications.map((cert, idx) => (
                <li key={idx} className="flex items-center justify-between text-sm text-slate-800">
                  <span>{cert}</span>
                  <button
                    type="button"
                    onClick={() =>
                      patchResume({
                        certifications: resume.certifications.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-xs text-slate-500 hover:text-red-700"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!certDraft.trim()) return;
                patchResume({ certifications: [...resume.certifications, certDraft.trim()] });
                setCertDraft('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                aria-label="Add certification"
                value={certDraft}
                onChange={(e) => setCertDraft(e.target.value)}
                placeholder="Add certification..."
                className="flex-1 rounded-md border border-slate-200 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
              >
                Add
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Section 5: Target Job Description */}
      {section === 'target-job' && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Upload Job Description File (PDF / DOC / DOCX)
              </div>
              <div className="text-[11px] text-slate-500">
                {uploadedJdName
                  ? `Extracted job details from ${uploadedJdName}`
                  : 'Upload a job posting document or paste the role details below.'}
              </div>
            </div>

            <label
              htmlFor="builder-jd-upload"
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap ${
                uploadingJd ? 'pointer-events-none opacity-60' : ''
              }`}
            >
              {uploadingJd ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" aria-hidden="true" />
              ) : (
                <FileUp className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              )}
              <span>{uploadingJd ? 'Extracting JD...' : 'Upload JD (PDF / DOC)'}</span>
              <input
                id="builder-jd-upload"
                type="file"
                accept=".pdf,.doc,.docx,.txt,.md"
                onChange={handleJdUpload}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="target-job-title" className="block text-xs font-medium text-slate-700 mb-1">
                Target Role Title
              </label>
              <input
                id="target-job-title"
                type="text"
                value={resume.targetJob.title}
                onChange={(e) =>
                  patchResume({ targetJob: { ...resume.targetJob, title: e.target.value } })
                }
                placeholder="Staff Product Engineer"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="target-job-company" className="block text-xs font-medium text-slate-700 mb-1">
                Target Company
              </label>
              <input
                id="target-job-company"
                type="text"
                value={resume.targetJob.company}
                onChange={(e) =>
                  patchResume({ targetJob: { ...resume.targetJob, company: e.target.value } })
                }
                placeholder="Linearity Cloud"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="target-job-desc" className="block text-xs font-medium text-slate-700 mb-1">
              Target Job Description (powers real-time ATS scoring &amp; all 4 AI agents)
            </label>
            <textarea
              id="target-job-desc"
              rows={9}
              value={resume.targetJob.description}
              onChange={(e) =>
                patchResume({ targetJob: { ...resume.targetJob, description: e.target.value } })
              }
              placeholder="Paste the full job posting responsibilities and requirements here..."
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm leading-relaxed focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="target-job-goals" className="block text-xs font-medium text-slate-700 mb-1">
              Your Goals &amp; Extra Context for AI Agents (Optional)
            </label>
            <textarea
              id="target-job-goals"
              rows={3}
              value={resume.targetJob.userGoals ?? ''}
              onChange={(e) =>
                patchResume({ targetJob: { ...resume.targetJob, userGoals: e.target.value } })
              }
              placeholder="e.g., Focus on distributed systems leadership, target 100% ATS match, or add recent achievements to weave in..."
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm leading-relaxed focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
