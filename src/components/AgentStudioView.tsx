import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  FileUp,
  Loader2,
  PenTool,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import type { JobListing, ResumeDocument, TargetJob } from '../types/resume';
import { uploadAndParseJobDescription } from '../utils/fileUpload';
import type { WorkspaceTab } from './TopBar';

export type AgentId = 'jd_strategist' | 'ats_auditor' | 'impact_writer' | 'pitch_architect';

export interface AgentExecutionState {
  status: 'idle' | 'running' | 'complete' | 'error';
  durationMs?: number;
  error?: string;
}

interface AgentStudioViewProps {
  resume: ResumeDocument;
  jobs: JobListing[];
  atsScore: number;
  agentStates: Record<AgentId, AgentExecutionState>;
  isPipelineRunning: boolean;
  pipelineError: string | null;
  onRunPipeline: () => void;
  onRunSingleAgent: (agent: AgentId) => void;
  onAcceptProposal: (proposalId: string) => void;
  onDismissProposal: (proposalId: string) => void;
  onAcceptAllPending: () => void;
  onOpenResumeWriter: () => void;
  onUpdateTargetJob: (targetJob: TargetJob) => void;
  onAddSkill: (skill: string) => void;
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
    id: 'impact_writer',
    step: '03',
    title: 'Impact Refiner',
    role: 'Drafts XYZ bullet rewrites weaving missing target keywords.',
  },
  {
    id: 'pitch_architect',
    step: '04',
    title: 'Pitch Architect',
    role: 'Synthesizes tailored cover letter and recruiter outreach note.',
  },
];

export function AgentStudioView({
  resume,
  jobs,
  atsScore,
  agentStates,
  isPipelineRunning,
  pipelineError,
  onRunPipeline,
  onRunSingleAgent,
  onAcceptProposal,
  onDismissProposal,
  onAcceptAllPending,
  onOpenResumeWriter,
  onUpdateTargetJob,
  onAddSkill,
  onNavigateTab,
}: AgentStudioViewProps) {
  const [inputsExpanded, setInputsExpanded] = useState(true);
  const [skillDraft, setSkillDraft] = useState('');
  const [copiedNote, setCopiedNote] = useState(false);
  const [jdUploading, setJdUploading] = useState(false);
  const [jdUploadMessage, setJdUploadMessage] = useState<string | null>(null);
  const [jdUploadError, setJdUploadError] = useState<string | null>(null);

  const report = resume.agentReport;
  const proposals = report?.rewriteProposals ?? [];
  const pendingCount = proposals.filter((p) => p.status === 'pending').length;
  const totalSkillsCount = resume.skills.reduce((sum, group) => sum + group.items.length, 0);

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

  return (
    <div className="space-y-6">
      {/* Header Control Strip */}
      <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold text-slate-900">Multi-Agent Optimization Pipeline</h1>
          <p className="mt-1 text-sm text-slate-600">
            Your saved resume is loaded automatically. Paste any Job Description and add your custom goals below to run{' '}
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
            onClick={onRunPipeline}
            disabled={isPipelineRunning || !resume.targetJob.description.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {isPipelineRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isPipelineRunning ? 'Pipeline Running...' : 'Run Full 4-Agent Pipeline'}</span>
          </button>
        </div>
      </section>

      {/* Saved Resume Status + Inline Target JD & User Preferences Input */}
      <section
        aria-label="Target JD and User Preferences"
        className="rounded-lg border border-slate-200 bg-white p-5"
      >
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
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
            </div>
            <h2 className="mt-1 text-base font-semibold text-slate-900">
              Target Job Description &amp; What You Want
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
          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 lg:grid-cols-2">
            {/* Left: Target Role & JD */}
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
                  placeholder="Paste the job description here or upload a PDF/DOC/DOCX file above..."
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

            {/* Right: User Preferences / Extra Data + Quick Skill Addition */}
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
                  placeholder="Tell the agents what you want: e.g., Emphasize distributed systems architecture, target 100% ATS match, highlight fintech/HIPAA leadership, add extra achievements or tools you want woven in..."
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <form onSubmit={handleAddSkillsSubmit} className="space-y-1.5">
                <label htmlFor="studio-quick-skill" className="block text-xs font-medium text-slate-700">
                  Quick-Add Skills to Saved Resume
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
        )}
      </section>

      {!resume.targetJob.description.trim() && (
        <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Paste a target Job Description above or pick one from &ldquo;Load Job from Job Matches&rdquo; to run the 4-agent pipeline.
        </div>
      )}

      {pipelineError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {pipelineError}
        </div>
      )}

      {/* 4-Agent Orchestration Grid */}
      <section aria-label="Specialized AI Agents" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {AGENT_CARDS.map((card) => {
          const state = agentStates[card.id];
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
                disabled={isPipelineRunning || state.status === 'running' || (card.id === 'jd_strategist' && !resume.targetJob.description.trim())}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>{state.status === 'complete' ? `Re-run ${card.title}` : `Run ${card.title}`}</span>
              </button>
            </div>
          );
        })}
      </section>

      {/* Agent 1 Strategy Summary */}
      {report?.jdStrategy && (
        <section aria-label="JD Strategy Findings" className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Agent 1 · Target Role Intelligence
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

      {/* Agent 2 ATS Audit Summary */}
      {report?.atsAudit && (
        <section aria-label="ATS Audit Findings" className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Agent 2 · ATS Audit &amp; Recruiter Scan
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
            <span className="font-semibold text-slate-900">5-Second Recruiter Scan: </span>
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

      {/* Agent 3 Rewrite Proposals Queue */}
      <section aria-label="Rewrite Proposals Queue" className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Agent 3 · Impact Rewrite Proposals
            </h2>
            <p className="text-xs text-slate-500">
              Review side-by-side improvements and apply directly to your live resume.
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
            No rewrite proposals generated yet. Run the pipeline or Agent 3 (Impact Refiner) to generate tailored bullet and summary upgrades.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {proposals.map((prop) => (
              <div
                key={prop.id}
                data-testid={`proposal-card-${prop.id}`}
                className="rounded-lg border border-slate-200 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="text-xs">
                    <span className="font-semibold text-slate-900">{prop.contextLabel}</span>
                    {prop.keywordsAdded.length > 0 && (
                      <span className="text-slate-500">
                        {' '}
                        · Keywords added: {prop.keywordsAdded.join(', ')}
                      </span>
                    )}
                  </div>

                  {prop.status === 'pending' ? (
                    <div className="flex items-center gap-2">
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
                        onClick={() => onAcceptProposal(prop.id)}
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
                    <div className="font-semibold text-blue-800 mb-1">Agent Proposal</div>
                    <p className="text-slate-900 leading-relaxed">{prop.proposedText}</p>
                  </div>
                </div>

                <p className="mt-2.5 text-xs text-slate-600">{prop.rationale}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Agent 4 Pitch Architect Output Preview */}
      {resume.coverLetter && (
        <section aria-label="Pitch Architect Output" className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Agent 4 · Tailored Cover Letter &amp; Recruiter Outreach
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
