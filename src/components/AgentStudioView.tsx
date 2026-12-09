import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  FileText,
  FileUp,
  Loader2,
  PenTool,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type { JobListing, ResumeDocument, TargetJob } from '../types/resume';
import { extractJobKeywords, verifyProposalProvenance } from '../utils/atsEngine';
import { uploadAndParseJobDescription } from '../utils/fileUpload';
import type { WorkspaceTab } from './TopBar';

export type AgentId =
  | 'jd_strategist'
  | 'ats_auditor'
  | 'recruiter_simulator'
  | 'technical_reviewer'
  | 'impact_writer'
  | 'career_advisor'
  | 'pitch_architect'
  | 'quality_auditor';

export interface AgentExecutionState {
  status: 'idle' | 'running' | 'complete' | 'error';
  durationMs?: number;
  error?: string;
}

interface AgentStudioViewProps {
  resume: ResumeDocument;
  masterResume?: ResumeDocument;
  jobs: JobListing[];
  atsScore: number;
  agentStates: Record<AgentId, AgentExecutionState>;
  isPipelineRunning: boolean;
  pipelineError: string | null;
  onRunPipeline: () => void;
  onRunSingleAgent: (agent: AgentId) => void;
  onAcceptProposal: (proposalId: string) => void;
  onUpdateProposalText: (proposalId: string, proposedText: string) => void;
  onDismissProposal: (proposalId: string) => void;
  onAcceptAllPending: () => void;
  onOpenResumeWriter: () => void;
  onUpdateTargetJob: (targetJob: TargetJob) => void;
  onAddSkill: (skill: string) => void;
  onAddLiveJobs?: (jobs: JobListing[]) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
}

const AGENT_CARDS: { id: AgentId; step: string; title: string; role: string }[] = [
  {
    id: 'jd_strategist',
    step: '01',
    title: 'JD Deconstructor',
    role: 'Extracts canonical skills, seniority signals, and must-have criteria.',
  },
  {
    id: 'ats_auditor',
    step: '02',
    title: 'ATS Auditor',
    role: 'Scores semantic alignment, recruiter impression, and structural gaps.',
  },
  {
    id: 'recruiter_simulator',
    step: '03',
    title: 'Recruiter Simulator',
    role: 'Simulates an 8-second recruiter pass with callback score and screening Qs.',
  },
  {
    id: 'technical_reviewer',
    step: '04',
    title: 'Technical Reviewer',
    role: 'Audits architecture depth, stack coherence, and buzzword bloat.',
  },
  {
    id: 'impact_writer',
    step: '05',
    title: 'Impact Refiner',
    role: 'Drafts evidence-based XYZ bullet rewrites grounded in verified facts.',
  },
  {
    id: 'career_advisor',
    step: '06',
    title: 'Career Advisor',
    role: 'Calibrates seniority level, trajectory narrative, and positioning moves.',
  },
  {
    id: 'pitch_architect',
    step: '07',
    title: 'Pitch Architect',
    role: 'Synthesizes tailored cover letter and recruiter outreach note.',
  },
  {
    id: 'quality_auditor',
    step: '08',
    title: 'Final Quality Auditor',
    role: 'Verifies pre-export truthfulness, dates, and zero-contradiction polish.',
  },
];

export function AgentStudioView({
  resume,
  masterResume,
  jobs,
  atsScore,
  agentStates,
  isPipelineRunning,
  pipelineError,
  onRunPipeline,
  onRunSingleAgent,
  onAcceptProposal,
  onUpdateProposalText,
  onDismissProposal,
  onAcceptAllPending,
  onOpenResumeWriter,
  onUpdateTargetJob,
  onAddSkill,
  onAddLiveJobs,
  onNavigateTab,
}: AgentStudioViewProps) {
  const [inputsExpanded, setInputsExpanded] = useState(true);
  const [skillDraft, setSkillDraft] = useState('');
  const [copiedNote, setCopiedNote] = useState(false);
  const [jdUploading, setJdUploading] = useState(false);
  const [jdUploadMessage, setJdUploadMessage] = useState<string | null>(null);
  const [jdUploadError, setJdUploadError] = useState<string | null>(null);
  const [editingProposalId, setEditingProposalId] = useState<string | null>(null);
  const [editingDraftText, setEditingDraftText] = useState('');
  const [jdSearchQuery, setJdSearchQuery] = useState('');
  const [jdLiveResults, setJdLiveResults] = useState<JobListing[]>([]);
  const [jdSearching, setJdSearching] = useState(false);
  const [jdSearchError, setJdSearchError] = useState<string | null>(null);

  const report = resume.agentReport;
  const proposals = report?.rewriteProposals ?? [];
  const pendingCount = proposals.filter((p) => p.status === 'pending').length;
  const totalSkillsCount = resume.skills.reduce((sum, group) => sum + group.items.length, 0);
  const hasResumeContent =
    Boolean(resume.contact.fullName.trim()) ||
    resume.experience.some((e) => e.company.trim() || e.bullets.some((b) => b.trim())) ||
    totalSkillsCount > 0;
  const decodedPreviewKeywords = resume.targetJob.description.trim()
    ? extractJobKeywords(resume.targetJob.description, report?.jdStrategy)
    : [];
  const matchingCatalogJobs = jdSearchQuery.trim()
    ? jobs
        .filter((j) => {
          const q = jdSearchQuery.trim().toLowerCase();
          return (
            j.title.toLowerCase().includes(q) ||
            j.company.toLowerCase().includes(q) ||
            j.requiredSkills.some((s) => s.toLowerCase().includes(q))
          );
        })
        .slice(0, 4)
    : [];

  const handleLoadJob = (jobId: string) => {
    const selected = jobs.find((j) => j.id === jobId);
    if (!selected) return;
    onUpdateTargetJob({
      ...resume.targetJob,
      title: selected.title,
      company: selected.company,
      description: selected.description,
    });
  };

  const handleAddSkillsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tokens = skillDraft
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    for (const token of tokens) {
      onAddSkill(token);
    }
    setSkillDraft('');
  };

  const handleCopyOutreach = async () => {
    if (!resume.coverLetter?.recruiterOutreachNote) return;
    try {
      await navigator.clipboard.writeText(resume.coverLetter.recruiterOutreachNote);
      setCopiedNote(true);
      setTimeout(() => setCopiedNote(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleJdFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setJdUploading(true);
    setJdUploadError(null);
    setJdUploadMessage(null);
    try {
      const parsed = await uploadAndParseJobDescription(file);
      onUpdateTargetJob({
        ...resume.targetJob,
        title: parsed.title || resume.targetJob.title,
        company: parsed.company || resume.targetJob.company,
        description: parsed.description || resume.targetJob.description,
      });
      setJdUploadMessage(`Loaded JD from ${file.name}`);
    } catch (err) {
      setJdUploadError(err instanceof Error ? err.message : 'Unable to read Job Description file.');
    } finally {
      setJdUploading(false);
    }
  };

  const handleSearchLiveJDs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jdSearchQuery.trim()) return;
    setJdSearching(true);
    setJdSearchError(null);
    try {
      const res = await fetch('/api/jobs/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: jdSearchQuery.trim(),
          resume: hasResumeContent ? resume : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to search job descriptions.');
      const found = (data.jobs ?? []) as JobListing[];
      setJdLiveResults(found);
      if (onAddLiveJobs && found.length > 0) {
        onAddLiveJobs(found);
      }
    } catch (err) {
      setJdSearchError(err instanceof Error ? err.message : 'Unable to search live jobs.');
    } finally {
      setJdSearching(false);
    }
  };

  const handleSelectAndDecodeJob = (job: JobListing) => {
    onUpdateTargetJob({
      ...resume.targetJob,
      title: job.title,
      company: job.company,
      description: job.description,
    });
    setJdUploadMessage(`Loaded "${job.title}" at ${job.company}. Click Decode JD (Agent 01) for deep AI extraction.`);
  };

  return (
    <div className="space-y-6">
      {/* Header Control Strip */}
      <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold text-slate-900">
            8-Agent Optimization &amp; Verification Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Coordinating specialist agents across ATS audit, recruiter scan simulation, technical depth, XYZ rewrites, career positioning, and final truthfulness checks for{' '}
            <span className="font-medium text-slate-900">
              {resume.targetJob.title || 'your target role'}
            </span>
            {resume.targetJob.company ? ` at ${resume.targetJob.company}` : ''}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenResumeWriter}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <PenTool className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <span>AI Resume Writer</span>
          </button>

          <button
            type="button"
            onClick={() => onRunSingleAgent('jd_strategist')}
            disabled={
              isPipelineRunning ||
              agentStates.jd_strategist?.status === 'running' ||
              !resume.targetJob.description.trim()
            }
            className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-medium text-blue-800 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {agentStates.jd_strategist?.status === 'running' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Decode JD Only</span>
          </button>

          <button
            type="button"
            onClick={onRunPipeline}
            disabled={isPipelineRunning || !resume.targetJob.description.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {isPipelineRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isPipelineRunning ? 'Pipeline Running...' : 'Run Full 8-Agent Pipeline'}</span>
          </button>
        </div>
      </section>

      {/* Target JD & Preferences Input */}
      <section
        aria-label="Target JD and User Preferences"
        className="rounded-lg border border-slate-200 bg-white p-5"
      >
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              {hasResumeContent ? (
                <>
                  <span className="font-semibold text-emerald-700">Saved Resume Loaded</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-900">
                    {resume.contact.fullName || resume.profileTitle || 'Active Profile'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{resume.experience.length} roles</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{totalSkillsCount} skills</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">ATS {atsScore}/100</span>
                </>
              ) : (
                <span className="font-semibold text-blue-700">
                  Standalone JD Mode · No Resume Required (Search, Paste, or Upload any JD to decode)
                </span>
              )}
            </div>
            <h2 className="mt-1 text-base font-semibold text-slate-900">
              Search &amp; Decode Target Job Description
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Load job listing from Job Matches"
              value=""
              onChange={(e) => handleLoadJob(e.target.value)}
              className="max-w-[215px] truncate rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="">Load Job from Job Matches...</option>
              {jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title} · {job.company}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => onNavigateTab('builder')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <span>Edit Resume</span>
            </button>

            <button
              type="button"
              onClick={() => setInputsExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {inputsExpanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hide Inputs</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add JD &amp; Goals</span>
                </>
              )}
            </button>
          </div>
        </div>

        {inputsExpanded && (
          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            {/* Search Role / Live JD Lookup inside Agent Studio */}
            <form
              onSubmit={handleSearchLiveJDs}
              className="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search roles or companies to load JD"
                    value={jdSearchQuery}
                    onChange={(e) => setJdSearchQuery(e.target.value)}
                    placeholder="Search role or company (e.g., Staff Frontend Engineer, Data Engineer Stripe) to fetch JD..."
                    className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={jdSearching || !jdSearchQuery.trim()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  {jdSearching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{jdSearching ? 'Searching...' : 'Search Web JDs'}</span>
                </button>
              </div>

              {jdSearchError && (
                <p role="alert" className="text-[11px] font-medium text-red-700">
                  {jdSearchError}
                </p>
              )}

              {(matchingCatalogJobs.length > 0 || jdLiveResults.length > 0) && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[...jdLiveResults, ...matchingCatalogJobs]
                    .filter((job, index, self) => self.findIndex((x) => x.id === job.id) === index)
                    .slice(0, 4)
                    .map((job) => (
                      <div
                        key={job.id}
                        className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{job.title}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {job.company} · {job.location}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectAndDecodeJob(job)}
                          className="shrink-0 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-800 hover:bg-blue-100"
                        >
                          Use JD
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </form>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="studio-job-title" className="block text-xs font-medium text-slate-700 mb-1">
                      Target Job Title
                    </label>
                    <input
                      id="studio-job-title"
                      type="text"
                      value={resume.targetJob.title}
                      onChange={(e) =>
                        onUpdateTargetJob({ ...resume.targetJob, title: e.target.value })
                      }
                      placeholder="e.g., Staff Product Engineer"
                      className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="studio-job-company" className="block text-xs font-medium text-slate-700 mb-1">
                      Target Company
                    </label>
                    <input
                      id="studio-job-company"
                      type="text"
                      value={resume.targetJob.company}
                      onChange={(e) =>
                        onUpdateTargetJob({ ...resume.targetJob, company: e.target.value })
                      }
                      placeholder="e.g., Linearity Cloud"
                      className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="studio-job-description" className="text-xs font-medium text-slate-700">
                      Target Job Description (JD)
                    </label>
                    <label
                      htmlFor="studio-jd-file-upload"
                      className={`inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 ${
                        jdUploading ? 'pointer-events-none opacity-60' : ''
                      }`}
                    >
                      {jdUploading ? (
                        <Loader2 className="h-3 w-3 animate-spin text-blue-700" aria-hidden="true" />
                      ) : (
                        <FileUp className="h-3 w-3 text-blue-700" aria-hidden="true" />
                      )}
                      <span>{jdUploading ? 'Extracting JD...' : 'Upload JD (PDF / DOC)'}</span>
                      <input
                        id="studio-jd-file-upload"
                        type="file"
                        accept=".pdf,.doc,.docx,.txt,.md"
                        onChange={handleJdFileUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <textarea
                    id="studio-job-description"
                    rows={5}
                    value={resume.targetJob.description}
                    onChange={(e) =>
                      onUpdateTargetJob({ ...resume.targetJob, description: e.target.value })
                    }
                    placeholder="Paste the job description here, search above, or upload a PDF/DOC/DOCX file..."
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  {jdUploadMessage && (
                    <p className="mt-1 text-[11px] font-medium text-emerald-700">{jdUploadMessage}</p>
                  )}
                  {jdUploadError && (
                    <p role="alert" className="mt-1 text-[11px] font-medium text-red-700">{jdUploadError}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-col justify-between space-y-3">
                <div>
                  <label htmlFor="studio-user-goals" className="block text-xs font-medium text-slate-700 mb-1">
                    What You Want · Custom Goals &amp; Extra Data (Optional)
                  </label>
                  <textarea
                    id="studio-user-goals"
                    rows={4}
                    value={resume.targetJob.userGoals ?? ''}
                    onChange={(e) =>
                      onUpdateTargetJob({ ...resume.targetJob, userGoals: e.target.value })
                    }
                    placeholder="Tell the agents what you want: e.g., Emphasize distributed systems architecture, target 100% ATS match, highlight fintech/HIPAA leadership..."
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <form onSubmit={handleAddSkillsSubmit} className="space-y-1.5">
                  <label htmlFor="studio-quick-skill" className="block text-xs font-medium text-slate-700">
                    Quick-Add Skills to Active Profile
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="studio-quick-skill"
                      type="text"
                      value={skillDraft}
                      onChange={(e) => setSkillDraft(e.target.value)}
                      placeholder="e.g., Kubernetes, GraphQL, OpenTelemetry"
                      className="min-w-0 flex-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!skillDraft.trim()}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Skill</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>

            {decodedPreviewKeywords.length > 0 && (
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <span className="font-semibold text-slate-900">
                    Instant JD Keyword Decode ({decodedPreviewKeywords.length} signals detected)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Click any term to add it to your Skills, or run Agent 01 for full AI decoding
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {decodedPreviewKeywords.slice(0, 14).map((kw) => (
                    <button
                      key={kw.term}
                      type="button"
                      onClick={() => onAddSkill(kw.term)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700"
                    >
                      <span>+ {kw.term}</span>
                      <span className="text-[10px] uppercase text-slate-400">{kw.tier}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {!resume.targetJob.description.trim() && (
        <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Paste a target Job Description above or pick one from &ldquo;Load Job from Job Matches&rdquo; to run the 8-agent pipeline.
        </div>
      )}

      {pipelineError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {pipelineError}
        </div>
      )}

      {/* 8-Agent Orchestration Grid */}
      <section aria-label="Specialized AI Agents" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {AGENT_CARDS.map((card) => {
          const state = agentStates[card.id] ?? { status: 'idle' };
          return (
            <div
              key={card.id}
              data-testid={`agent-card-${card.id}`}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-slate-500 tabular-nums">
                    Agent {card.step}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      state.status === 'running'
                        ? 'text-blue-700'
                        : state.status === 'complete'
                          ? 'text-emerald-700'
                          : state.status === 'error'
                            ? 'text-red-700'
                            : 'text-slate-500'
                    }`}
                  >
                    {state.status === 'running' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    {state.status === 'complete' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    {state.status === 'error' && <XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>
                      {state.status === 'running'
                        ? 'Running'
                        : state.status === 'complete'
                          ? `Done${state.durationMs ? ` · ${(state.durationMs / 1000).toFixed(1)}s` : ''}`
                          : state.status === 'error'
                            ? 'Error'
                            : 'Idle'}
                    </span>
                  </span>
                </div>

                <h2 className="mt-2 text-sm font-semibold text-slate-900">{card.title}</h2>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{card.role}</p>
                {state.error && <p className="mt-2 text-xs text-red-700">{state.error}</p>}
              </div>

              <button
                type="button"
                onClick={() => onRunSingleAgent(card.id)}
                disabled={
                  isPipelineRunning ||
                  state.status === 'running' ||
                  (card.id === 'jd_strategist' && !resume.targetJob.description.trim())
                }
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>{state.status === 'complete' ? `Re-run ${card.title}` : `Run ${card.title}`}</span>
              </button>
            </div>
          );
        })}
      </section>

      {/* Agent 1: JD Strategy */}
      {report?.jdStrategy && (
        <section aria-label="JD Strategy Findings" className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Agent 01 · Target Role Intelligence
              </h2>
              <p className="text-xs text-slate-500">
                {report.jdStrategy.roleTitle} · {report.jdStrategy.seniorityLevel}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
            <div>
              <h3 className="font-semibold text-slate-900 mb-1.5">Core Skills</h3>
              <p className="text-slate-700 leading-relaxed">
                {report.jdStrategy.coreSkills.join(' · ') || 'None extracted'}
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 mb-1.5">Preferred Skills</h3>
              <p className="text-slate-700 leading-relaxed">
                {report.jdStrategy.preferredSkills.join(' · ') || 'None extracted'}
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 mb-1.5">Must-Have Criteria</h3>
              <ul className="list-disc space-y-1 pl-4 text-slate-700">
                {report.jdStrategy.mustHaveRequirements.slice(0, 4).map((req, idx) => (
                  <li key={idx}>{req}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Agent 2: ATS Audit */}
      {report?.atsAudit && (
        <section aria-label="ATS Audit Findings" className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Agent 02 · ATS Audit &amp; Semantic Fit
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">{report.atsAudit.verdict}</p>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-lg font-bold text-blue-700 tabular-nums">
                  {report.atsAudit.semanticScore}/100
                </div>
                <div className="text-xs text-slate-500">Semantic fit</div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('inspector')}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Full ATS Inspector</span>
              </button>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">First Impression: </span>
            {report.atsAudit.recruiterFirstImpression}
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
            <div>
              <h3 className="font-semibold text-emerald-800 mb-1.5">Audit Strengths</h3>
              <ul className="list-disc space-y-1 pl-4 text-slate-700">
                {report.atsAudit.strengths.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-semibold text-amber-800 mb-1.5">Prioritized Gaps &amp; Fixes</h3>
              <ul className="space-y-2 text-slate-700">
                {report.atsAudit.gaps.map((gap, idx) => (
                  <li key={idx} className="border-b border-slate-100 pb-2 last:border-b-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-slate-900">{gap.issue}</span>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          gap.severity === 'critical'
                            ? 'text-red-700'
                            : gap.severity === 'recommended'
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {gap.severity}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-600">{gap.fixHint}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Agent 3 & 4: Recruiter Simulator + Technical Reviewer */}
      {(report?.recruiterSimulation || report?.technicalReview) && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {report.recruiterSimulation && (
            <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Agent 03 · Recruiter Simulator
                  </h2>
                  <p className="text-slate-500">
                    {report.recruiterSimulation.persona} · {report.recruiterSimulation.scanDurationSeconds}s scan
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-mono text-base font-bold text-blue-700 tabular-nums">
                    {report.recruiterSimulation.callbackLikelihood}% callback
                  </div>
                  <div className="font-semibold text-slate-800">{report.recruiterSimulation.verdict}</div>
                </div>
              </div>
              <p className="text-slate-700 leading-relaxed">{report.recruiterSimulation.firstImpression}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <h3 className="font-semibold text-emerald-800 mb-1">Attention Hotspots</h3>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {report.recruiterSimulation.attentionHotspots.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold text-amber-800 mb-1">Screening Red Flags</h3>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {report.recruiterSimulation.redFlags.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="border-t border-slate-100 pt-2.5">
                <h3 className="font-semibold text-slate-900 mb-1">Likely Recruiter Screening Questions</h3>
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {report.recruiterSimulation.interviewQuestions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {report.technicalReview && (
            <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Agent 04 · Principal Technical Reviewer
                  </h2>
                  <p className="text-slate-500">Engineering depth &amp; stack authenticity</p>
                </div>
                <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                  {report.technicalReview.depthScore}/100 depth
                </div>
              </div>
              <p className="text-slate-700 leading-relaxed">{report.technicalReview.stackCoherence}</p>
              <div>
                <h3 className="font-semibold text-emerald-800 mb-1">Architecture Signals</h3>
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {report.technicalReview.architectureSignals.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
              {report.technicalReview.buzzwordWarnings.length > 0 && (
                <div>
                  <h3 className="font-semibold text-amber-800 mb-1">Buzzword Warnings</h3>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {report.technicalReview.buzzwordWarnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <h3 className="font-semibold text-blue-800 mb-1">Differentiation Upgrades</h3>
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {report.technicalReview.differentiationTips.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Agent 5: Evidence-Based Rewrite Proposals with Inline Editing & Provenance */}
      <section aria-label="Rewrite Proposals Queue" className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Agent 05 · Evidence-Based Impact Rewrites
            </h2>
            <p className="text-xs text-slate-500">
              Edit proposals inline, verify provenance against your Master Career Profile, and apply directly to your resume.
            </p>
          </div>

          {pendingCount > 0 && (
            <button
              type="button"
              onClick={onAcceptAllPending}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Accept All ({pendingCount})</span>
            </button>
          )}
        </div>

        {proposals.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No rewrite proposals generated yet. Run the pipeline or Agent 05 (Impact Refiner) to generate evidence-grounded upgrades.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {proposals.map((prop) => {
              const provenance = verifyProposalProvenance(prop, masterResume ?? resume);
              const isEditing = editingProposalId === prop.id;

              return (
                <div
                  key={prop.id}
                  data-testid={`proposal-card-${prop.id}`}
                  className="rounded-lg border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="space-y-0.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">{prop.contextLabel}</span>
                        <span
                          className={`font-medium ${
                            provenance.verified ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          · {provenance.verified ? 'Provenance Verified' : 'Verify Metric Claim'}
                        </span>
                        {prop.editedManually && (
                          <span className="text-[11px] font-medium text-blue-700">· Edited</span>
                        )}
                      </div>
                      {prop.keywordsAdded.length > 0 && (
                        <div className="text-slate-500">
                          Keywords added: {prop.keywordsAdded.join(', ')}
                        </div>
                      )}
                    </div>

                    {prop.status === 'pending' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingProposalId(null);
                            } else {
                              setEditingProposalId(prop.id);
                              setEditingDraftText(prop.proposedText);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          <span>{isEditing ? 'Cancel Edit' : 'Edit Inline'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDismissProposal(prop.id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                          <span>Dismiss</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing && editingDraftText.trim()) {
                              onUpdateProposalText(prop.id, editingDraftText.trim());
                              setEditingProposalId(null);
                            }
                            onAcceptProposal(prop.id);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-blue-700 px-3 py-1 text-xs font-medium text-white hover:bg-blue-800"
                        >
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>Accept Rewrite</span>
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`text-xs font-semibold ${
                          prop.status === 'accepted' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {prop.status === 'accepted' ? 'Applied to Resume' : 'Dismissed'}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                      <div className="font-semibold text-slate-500 mb-1">Original</div>
                      <p className="text-slate-700 leading-relaxed">{prop.originalText}</p>
                    </div>
                    <div className="rounded-md border border-blue-200 bg-blue-50/40 p-3">
                      <div className="font-semibold text-blue-800 mb-1">Proposed Upgrade</div>
                      {isEditing ? (
                        <div className="space-y-2">
                          <textarea
                            rows={3}
                            value={editingDraftText}
                            onChange={(e) => setEditingDraftText(e.target.value)}
                            className="w-full rounded border border-blue-300 bg-white p-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (editingDraftText.trim()) {
                                onUpdateProposalText(prop.id, editingDraftText.trim());
                              }
                              setEditingProposalId(null);
                            }}
                            className="rounded bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800"
                          >
                            Save Inline Edit
                          </button>
                        </div>
                      ) : (
                        <p className="text-slate-900 leading-relaxed">{prop.proposedText}</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                    <p>{prop.rationale}</p>
                    <p className="text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-700">Master Profile Provenance: </span>
                      {prop.provenanceSource ? `${prop.provenanceSource} — ` : ''}
                      {provenance.source}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Agent 6 & Agent 8: Career Advisor + Final Quality Auditor */}
      {(report?.careerAdvisor || report?.qualityAudit) && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {report.careerAdvisor && (
            <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3 text-xs">
              <h2 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
                Agent 06 · Career Positioning Advisor
              </h2>
              <p className="text-slate-800 font-medium">{report.careerAdvisor.seniorityCalibration}</p>
              <p className="text-slate-600 leading-relaxed">{report.careerAdvisor.trajectoryNarrative}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                <div>
                  <h3 className="font-semibold text-emerald-800 mb-1">Positioning Strengths</h3>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {report.careerAdvisor.positioningStrengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold text-blue-800 mb-1">Strategic Recommendations</h3>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {report.careerAdvisor.strategicRecommendations.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          )}

          {report.qualityAudit && (
            <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <h2 className="text-base font-semibold text-slate-900">
                  Agent 08 · Final Quality &amp; Truthfulness Audit
                </h2>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    report.qualityAudit.exportReady ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {report.qualityAudit.exportReady ? (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {report.qualityAudit.exportReady ? 'Export Ready' : 'Review Required'} ({report.qualityAudit.consistencyScore}/100)
                  </span>
                </span>
              </div>

              <p className="text-slate-700 leading-relaxed">{report.qualityAudit.summary}</p>

              {report.qualityAudit.contradictions.length > 0 && (
                <div>
                  <h3 className="font-semibold text-red-700 mb-1">Contradictions Detected</h3>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {report.qualityAudit.contradictions.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {report.qualityAudit.unverifiedClaims.length > 0 && (
                <div>
                  <h3 className="font-semibold text-amber-800 mb-1">Claims / Metrics to Verify</h3>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {report.qualityAudit.unverifiedClaims.map((u, i) => (
                      <li key={i}>{u}</li>
                    ))}
                  </ul>
                </div>
              )}

              {report.qualityAudit.formattingWarnings.length > 0 && (
                <div>
                  <h3 className="font-semibold text-slate-800 mb-1">Formatting Notes</h3>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600">
                    {report.qualityAudit.formattingWarnings.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Agent 7 Pitch Architect Output Preview */}
      {resume.coverLetter && (
        <section aria-label="Pitch Architect Output" className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Agent 07 · Tailored Cover Letter &amp; Recruiter Outreach
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {resume.coverLetter.subjectLine} · Tone: {resume.coverLetter.tone}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('cover-letter')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Edit Cover Letter</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12 text-xs">
            <div className="lg:col-span-5 rounded-md border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="font-semibold text-slate-900">Recruiter Outreach Note</span>
                <button
                  type="button"
                  onClick={handleCopyOutreach}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>{copiedNote ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-slate-700 leading-relaxed">
                {resume.coverLetter.recruiterOutreachNote}
              </p>
            </div>

            <div className="lg:col-span-7 space-y-2 text-slate-700 leading-relaxed">
              <p className="font-medium text-slate-900">{resume.coverLetter.salutation}</p>
              {resume.coverLetter.paragraphs.slice(0, 2).map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
              {resume.coverLetter.paragraphs.length > 2 && (
                <p className="text-slate-500">
                  + {resume.coverLetter.paragraphs.length - 2} more paragraph(s) in Cover Letter view
                </p>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
