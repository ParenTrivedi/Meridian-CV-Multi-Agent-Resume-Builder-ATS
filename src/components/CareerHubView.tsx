import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileUp,
  Globe,
  GraduationCap,
  Linkedin,
  Loader2,
  MessageSquare,
  Search,
  Sparkles,
} from 'lucide-react';
import type {
  CareerDevelopmentState,
  DeterministicATSReport,
  InterviewPrepResult,
  JDStrategyResult,
  JobListing,
  LinkedInOptimizationResult,
  PortfolioResult,
  ResumeDocument,
  SkillDevelopmentPlanResult,
  TargetJob,
} from '../types/resume';
import { extractJobKeywords } from '../utils/atsEngine';
import { uploadAndParseJobDescription } from '../utils/fileUpload';

interface CareerHubViewProps {
  resume: ResumeDocument;
  atsReport: DeterministicATSReport;
  careerHub: CareerDevelopmentState;
  jobs?: JobListing[];
  onUpdateCareerHub: (patch: Partial<CareerDevelopmentState>) => void;
  onUpdateTargetJob?: (targetJob: TargetJob) => void;
  onAddLiveJobs?: (jobs: JobListing[]) => void;
  onOpenAgentStudio?: () => void;
}

type HubSection = 'interview' | 'linkedin' | 'portfolio' | 'skills';

export function CareerHubView({
  resume,
  atsReport,
  careerHub,
  jobs = [],
  onUpdateCareerHub,
  onUpdateTargetJob,
  onAddLiveJobs,
  onOpenAgentStudio,
}: CareerHubViewProps) {
  const [section, setSection] = useState<HubSection>('interview');
  const [loading, setLoading] = useState<HubSection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Standalone Search & JD Decoder controls (usable without building a resume)
  const [showJdStudio, setShowJdStudio] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchingJobs, setSearchingJobs] = useState(false);
  const [liveResults, setLiveResults] = useState<JobListing[]>([]);
  const [targetRole, setTargetRole] = useState(resume.targetJob.title || '');
  const [targetCompany, setTargetCompany] = useState(resume.targetJob.company || '');
  const [targetJd, setTargetJd] = useState(resume.targetJob.description || '');
  const [focusSkillsInput, setFocusSkillsInput] = useState('');
  const [candidateNotes, setCandidateNotes] = useState(resume.targetJob.userGoals || '');
  const [uploadingJd, setUploadingJd] = useState(false);
  const [decodingJd, setDecodingJd] = useState(false);
  const [decodedStrategy, setDecodedStrategy] = useState<JDStrategyResult | undefined>(
    resume.agentReport?.jdStrategy,
  );
  const [itemFilterQuery, setItemFilterQuery] = useState('');

  useEffect(() => {
    setTargetRole(resume.targetJob.title || '');
    setTargetCompany(resume.targetJob.company || '');
    setTargetJd(resume.targetJob.description || '');
    setCandidateNotes(resume.targetJob.userGoals || '');
    setDecodedStrategy(resume.agentReport?.jdStrategy);
  }, [
    resume.id,
    resume.targetJob.title,
    resume.targetJob.company,
    resume.targetJob.description,
    resume.targetJob.userGoals,
    resume.agentReport?.jdStrategy,
  ]);

  const parsedFocusSkills = useMemo(
    () =>
      focusSkillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [focusSkillsInput],
  );

  const missingSkills = useMemo(() => {
    const fromReport = atsReport.keywords
      .filter((k) => !k.matched)
      .map((k) => k.term);
    const fromDecoded = decodedStrategy?.coreSkills ?? [];
    return Array.from(new Set([...parsedFocusSkills, ...fromReport, ...fromDecoded])).slice(0, 10);
  }, [atsReport.keywords, decodedStrategy?.coreSkills, parsedFocusSkills]);

  const offlineDecodedKeywords = useMemo(
    () => (targetJd.trim() ? extractJobKeywords(targetJd, decodedStrategy) : []),
    [targetJd, decodedStrategy],
  );

  const filteredCatalogJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const combined = [...liveResults, ...jobs].filter(
      (job, idx, arr) => arr.findIndex((x) => x.id === job.id) === idx,
    );
    if (!q) return liveResults.slice(0, 4);
    return combined
      .filter(
        (j) =>
          j.title.toLowerCase().includes(q) ||
          j.company.toLowerCase().includes(q) ||
          j.requiredSkills.some((s) => s.toLowerCase().includes(q)),
      )
      .slice(0, 6);
  }, [jobs, liveResults, searchQuery]);

  const standalonePayload = {
    targetRole: targetRole.trim() || undefined,
    targetCompany: targetCompany.trim() || undefined,
    jobDescription: targetJd.trim() || undefined,
    focusSkills: parsedFocusSkills.length > 0 ? parsedFocusSkills : undefined,
    candidateNotes: candidateNotes.trim() || undefined,
  };

  const syncTargetContextToWorkspace = (nextTitle: string, nextCompany: string, nextDesc: string, nextNotes?: string) => {
    if (onUpdateTargetJob) {
      onUpdateTargetJob({
        ...resume.targetJob,
        title: nextTitle,
        company: nextCompany,
        description: nextDesc,
        userGoals: nextNotes ?? candidateNotes,
      });
    }
  };

  const handleSearchRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchingJobs(true);
    setError(null);
    try {
      const res = await fetch('/api/jobs/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery.trim(), resume }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to search live roles.');
      const found = (data.jobs ?? []) as JobListing[];
      setLiveResults(found);
      if (onAddLiveJobs && found.length > 0) {
        onAddLiveJobs(found);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search live jobs.');
    } finally {
      setSearchingJobs(false);
    }
  };

  const handleDecodeJd = async () => {
    if (!targetJd.trim()) {
      setError('Paste, upload, or search a Job Description first to decode it.');
      return;
    }
    setDecodingJd(true);
    setError(null);
    syncTargetContextToWorkspace(targetRole, targetCompany, targetJd, candidateNotes);
    try {
      const res = await fetch('/api/agents/decode-jd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: targetRole,
          company: targetCompany,
          description: targetJd,
          userGoals: candidateNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to decode job description.');
      setDecodedStrategy(data.payload as JDStrategyResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to decode job description.');
    } finally {
      setDecodingJd(false);
    }
  };

  const handleUploadJdFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingJd(true);
    setError(null);
    try {
      const parsed = await uploadAndParseJobDescription(file);
      const nextTitle = parsed.title || targetRole;
      const nextComp = parsed.company || targetCompany;
      const nextDesc = parsed.description || targetJd;
      setTargetRole(nextTitle);
      setTargetCompany(nextComp);
      setTargetJd(nextDesc);
      syncTargetContextToWorkspace(nextTitle, nextComp, nextDesc, candidateNotes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse uploaded JD.');
    } finally {
      setUploadingJd(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const generateInterviewPrep = async () => {
    setLoading('interview');
    setError(null);
    try {
      const res = await fetch('/api/career/interview-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume, standalone: standalonePayload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate interview prep.');
      onUpdateCareerHub({
        resumeId: resume.id,
        interviewPrep: data.result as InterviewPrepResult,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build interview prep.');
    } finally {
      setLoading(null);
    }
  };

  const generateLinkedIn = async () => {
    setLoading('linkedin');
    setError(null);
    try {
      const res = await fetch('/api/career/linkedin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume, standalone: standalonePayload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to optimize LinkedIn profile.');
      onUpdateCareerHub({
        resumeId: resume.id,
        linkedinOptimization: data.result as LinkedInOptimizationResult,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to optimize LinkedIn.');
    } finally {
      setLoading(null);
    }
  };

  const generatePortfolio = async () => {
    setLoading('portfolio');
    setError(null);
    try {
      const res = await fetch('/api/career/portfolio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume, standalone: standalonePayload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate portfolio.');
      onUpdateCareerHub({
        resumeId: resume.id,
        portfolio: data.result as PortfolioResult,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build portfolio.');
    } finally {
      setLoading(null);
    }
  };

  const generateSkillRoadmap = async () => {
    setLoading('skills');
    setError(null);
    try {
      const res = await fetch('/api/career/skill-roadmap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume, missingSkills, standalone: standalonePayload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate skill development plan.');
      onUpdateCareerHub({
        resumeId: resume.id,
        skillRoadmap: data.result as SkillDevelopmentPlanResult,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build skill roadmap.');
    } finally {
      setLoading(null);
    }
  };

  const handleDownloadPortfolioHtml = () => {
    if (!careerHub.portfolio?.htmlDocument) return;
    const blob = new Blob([careerHub.portfolio.htmlDocument], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(resume.contact.fullName || targetRole || 'portfolio')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const filteredQuestions = useMemo(() => {
    const list = careerHub.interviewPrep?.questions ?? [];
    const q = itemFilterQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.starOutline.toLowerCase().includes(q),
    );
  }, [careerHub.interviewPrep?.questions, itemFilterQuery]);

  const filteredRoadmapSteps = useMemo(() => {
    const list = careerHub.skillRoadmap?.steps ?? [];
    const q = itemFilterQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (step) =>
        step.skill.toLowerCase().includes(q) ||
        step.learningGoal.toLowerCase().includes(q) ||
        step.handsOnProject.toLowerCase().includes(q),
    );
  }, [careerHub.skillRoadmap?.steps, itemFilterQuery]);

  return (
    <div className="space-y-6">
      {/* Header & Sub-Nav */}
      <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Career Development Hub</h1>
          <p className="mt-1 text-xs text-slate-600">
            Search roles, decode any JD, and generate interview prep, LinkedIn SEO, portfolio sites, and upskilling roadmaps —{' '}
            <span className="font-medium text-blue-700">works with or without a resume</span>
            {resume.contact.fullName ? ` (${resume.contact.fullName})` : ''}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {[
            { id: 'interview', label: 'Interview Prep', icon: MessageSquare },
            { id: 'linkedin', label: 'LinkedIn SEO', icon: Linkedin },
            { id: 'portfolio', label: 'Portfolio Site', icon: Globe },
            { id: 'skills', label: 'Skill Planner', icon: GraduationCap },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id as HubSection)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Search Roles & Standalone JD Decoder Panel */}
      <section
        aria-label="Search Roles and Decode JD"
        className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Search Roles &amp; Decode Target JD (No Resume Required)
            </h2>
            <p className="text-xs text-slate-500">
              Search live postings, pick a saved job, or paste/upload any JD to decode required skills before generating prep kits.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onOpenAgentStudio && (
              <button
                type="button"
                onClick={() => {
                  syncTargetContextToWorkspace(targetRole, targetCompany, targetJd, candidateNotes);
                  onOpenAgentStudio();
                }}
                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Open in Agent Studio
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowJdStudio((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {showJdStudio ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hide Search &amp; JD</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Search &amp; Decode JD</span>
                </>
              )}
            </button>
          </div>
        </div>

        {showJdStudio && (
          <div className="space-y-4 border-t border-slate-100 pt-4">
            {/* Role Search Bar */}
            <form onSubmit={handleSearchRoles} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search roles, companies, or skills in Career Hub"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search live roles or catalog JDs (e.g., Staff Backend Engineer, Product Manager, React)..."
                  className="w-full rounded-md border border-slate-200 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <select
                aria-label="Quick-pick saved job description"
                value=""
                onChange={(e) => {
                  const found = jobs.find((j) => j.id === e.target.value);
                  if (!found) return;
                  setTargetRole(found.title);
                  setTargetCompany(found.company);
                  setTargetJd(found.description);
                  syncTargetContextToWorkspace(found.title, found.company, found.description);
                }}
                className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
              >
                <option value="">Pick Saved Job...</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} · {j.company}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={searchingJobs || !searchQuery.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                {searchingJobs ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{searchingJobs ? 'Searching...' : 'Search Web Roles'}</span>
              </button>
            </form>

            {filteredCatalogJobs.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {filteredCatalogJobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{job.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {job.company} · {job.workMode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTargetRole(job.title);
                        setTargetCompany(job.company);
                        setTargetJd(job.description);
                        syncTargetContextToWorkspace(job.title, job.company, job.description);
                      }}
                      className="shrink-0 rounded border border-blue-200 bg-white px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                    >
                      Load JD
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Standalone Inputs */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              <div className="lg:col-span-5 space-y-2.5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    aria-label="Target Role Title"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="Target Role (e.g. Solutions Architect)"
                    className="rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    aria-label="Target Company"
                    value={targetCompany}
                    onChange={(e) => setTargetCompany(e.target.value)}
                    placeholder="Company (Optional)"
                    className="rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  aria-label="Focus Skills"
                  value={focusSkillsInput}
                  onChange={(e) => setFocusSkillsInput(e.target.value)}
                  placeholder="Your focus skills (comma-separated, e.g., TypeScript, AWS, Kafka)"
                  className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <input
                  type="text"
                  aria-label="Background or Career Goal Notes"
                  value={candidateNotes}
                  onChange={(e) => setCandidateNotes(e.target.value)}
                  placeholder="Goal / background note (e.g., 4 yrs backend, transitioning to FinTech)"
                  className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="lg:col-span-7 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Target Job Description (Optional — paste, search, or upload)
                  </span>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="career-jd-upload"
                      className={`inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 ${
                        uploadingJd ? 'pointer-events-none opacity-60' : ''
                      }`}
                    >
                      <FileUp className="h-3 w-3 text-blue-700" aria-hidden="true" />
                      <span>{uploadingJd ? 'Reading...' : 'Upload JD'}</span>
                      <input
                        id="career-jd-upload"
                        type="file"
                        accept=".pdf,.doc,.docx,.txt,.md"
                        onChange={handleUploadJdFile}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleDecodeJd}
                      disabled={decodingJd || !targetJd.trim()}
                      className="inline-flex items-center gap-1 rounded bg-blue-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      {decodingJd ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{decodingJd ? 'Decoding JD...' : 'Decode JD (Agent 01)'}</span>
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={targetJd}
                  onChange={(e) => setTargetJd(e.target.value)}
                  onBlur={() => syncTargetContextToWorkspace(targetRole, targetCompany, targetJd, candidateNotes)}
                  placeholder="Paste any JD here and click Decode JD (Agent 01) — works even if you haven't created a resume..."
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Decoded JD Output inside Career Hub */}
            {(decodedStrategy || offlineDecodedKeywords.length > 0) && (
              <div className="rounded-md border border-blue-200 bg-blue-50/40 p-3.5 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {decodedStrategy
                      ? `AI Decoded JD: ${decodedStrategy.roleTitle} (${decodedStrategy.seniorityLevel})`
                      : `Instant JD Signal Decode (${offlineDecodedKeywords.length} keywords detected)`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const terms = decodedStrategy
                        ? [...decodedStrategy.coreSkills, ...decodedStrategy.preferredSkills]
                        : offlineDecodedKeywords.map((k) => k.term);
                      setFocusSkillsInput(Array.from(new Set([...parsedFocusSkills, ...terms])).join(', '));
                    }}
                    className="rounded border border-blue-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                  >
                    Send Skills to Skill Planner
                  </button>
                </div>

                {decodedStrategy ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div>
                      <span className="font-semibold text-slate-800">Core Skills: </span>
                      <span className="text-slate-700">{decodedStrategy.coreSkills.join(' · ')}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">Preferred: </span>
                      <span className="text-slate-700">{decodedStrategy.preferredSkills.join(' · ')}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">Must-Haves: </span>
                      <span className="text-slate-700">
                        {decodedStrategy.mustHaveRequirements.slice(0, 3).join(' · ')}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {offlineDecodedKeywords.slice(0, 14).map((kw) => (
                      <span
                        key={kw.term}
                        className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-800"
                      >
                        {kw.term} <span className="text-[10px] text-slate-400">({kw.tier})</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* 1. Interview Prep */}
      {section === 'interview' && (
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Role &amp; Gap-Tailored Interview Preparation
              </h2>
              <p className="text-xs text-slate-500">
                Behavioral, technical, system-design, and gap-defense questions tailored to{' '}
                {targetRole || resume.targetJob.title || 'your target role'}.
              </p>
            </div>
            <button
              type="button"
              onClick={generateInterviewPrep}
              disabled={loading === 'interview'}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {loading === 'interview' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {loading === 'interview'
                  ? 'Building Question Bank...'
                  : careerHub.interviewPrep
                    ? 'Regenerate Prep Kit'
                    : 'Generate Interview Prep'}
              </span>
            </button>
          </div>

          {!careerHub.interviewPrep ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Enter or search any target role above (resume optional) and generate tailored STAR outlines and technical interview questions.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">Focus Areas:</span>
                  <span>{careerHub.interviewPrep.focusAreas.join(' · ')}</span>
                </div>
                <input
                  type="search"
                  aria-label="Filter interview questions"
                  value={itemFilterQuery}
                  onChange={(e) => setItemFilterQuery(e.target.value)}
                  placeholder="Search questions or topics..."
                  className="rounded-md border border-slate-200 px-3 py-1 text-xs focus:border-blue-600 focus:outline-none sm:w-56"
                />
              </div>

              <div className="space-y-4">
                {filteredQuestions.map((q) => (
                  <div key={q.id} className="rounded-lg border border-slate-200 p-4 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold uppercase text-blue-700">
                        {q.category}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (!careerHub.interviewPrep) return;
                          onUpdateCareerHub({
                            interviewPrep: {
                              ...careerHub.interviewPrep,
                              questions: careerHub.interviewPrep.questions.map((item) =>
                                item.id === q.id
                                  ? {
                                      ...item,
                                      confidence: item.confidence === 'ready' ? 'needs-work' : 'ready',
                                    }
                                  : item,
                              ),
                            },
                          });
                        }}
                        className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium ${
                          q.confidence === 'ready'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>{q.confidence === 'ready' ? 'Ready' : 'Mark Ready'}</span>
                      </button>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{q.question}</div>
                    <p className="text-slate-600">
                      <strong className="text-slate-800">Why asked:</strong> {q.whyAsked}
                    </p>
                    <div className="rounded bg-slate-50 p-3 text-slate-800">
                      <strong className="block text-slate-900 mb-0.5">STAR / Technical Outline</strong>
                      <p className="leading-relaxed">{q.starOutline}</p>
                    </div>
                    <textarea
                      rows={2}
                      value={q.userNotes ?? ''}
                      onChange={(e) => {
                        if (!careerHub.interviewPrep) return;
                        onUpdateCareerHub({
                          interviewPrep: {
                            ...careerHub.interviewPrep,
                            questions: careerHub.interviewPrep.questions.map((item) =>
                              item.id === q.id ? { ...item, userNotes: e.target.value } : item,
                            ),
                          },
                        });
                      }}
                      placeholder="Write your personalized story, metrics, or edge-case notes..."
                      className="w-full rounded border border-slate-200 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 2. LinkedIn Optimizer */}
      {section === 'linkedin' && (
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                LinkedIn Profile &amp; Recruiter SEO Optimizer
              </h2>
              <p className="text-xs text-slate-500">
                Generate searchable headlines, About narrative, and recruiter DM copy from your resume or target role alone.
              </p>
            </div>
            <button
              type="button"
              onClick={generateLinkedIn}
              disabled={loading === 'linkedin'}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {loading === 'linkedin' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {loading === 'linkedin' ? 'Optimizing...' : 'Optimize LinkedIn Profile'}
              </span>
            </button>
          </div>

          {!careerHub.linkedinOptimization ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Click Optimize LinkedIn Profile to create recruiter-discoverable headlines and narrative copy (works with or without a resume).
            </p>
          ) : (
            <div className="space-y-5 text-xs">
              <div>
                <h3 className="font-semibold text-slate-900 mb-2">Headline Options</h3>
                <div className="space-y-2">
                  {careerHub.linkedinOptimization.headlines.map((hl, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
                    >
                      <span className="font-medium text-slate-900">{hl}</span>
                      <button
                        type="button"
                        onClick={() => copyText(`hl-${i}`, hl)}
                        className="inline-flex shrink-0 items-center gap-1 text-blue-700 hover:underline"
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>{copiedKey === `hl-${i}` ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <h3 className="font-semibold text-slate-900">About Section</h3>
                  <button
                    type="button"
                    onClick={() =>
                      copyText('about', careerHub.linkedinOptimization?.aboutSection ?? '')
                    }
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>{copiedKey === 'about' ? 'Copied' : 'Copy About'}</span>
                  </button>
                </div>
                <p className="whitespace-pre-line rounded-md border border-slate-200 p-3.5 leading-relaxed text-slate-800">
                  {careerHub.linkedinOptimization.aboutSection}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-md border border-slate-200 p-3.5 space-y-2">
                  <h3 className="font-semibold text-slate-900">Boolean Search SEO Keywords</h3>
                  <p className="text-slate-700 leading-relaxed">
                    {careerHub.linkedinOptimization.seoKeywords.join(' · ')}
                  </p>
                </div>

                <div className="rounded-md border border-slate-200 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-slate-900">Hiring Manager DM</h3>
                    <button
                      type="button"
                      onClick={() =>
                        copyText('dm', careerHub.linkedinOptimization?.recruiterMessage ?? '')
                      }
                      className="text-blue-700 hover:underline"
                    >
                      {copiedKey === 'dm' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="text-slate-700 leading-relaxed">
                    {careerHub.linkedinOptimization.recruiterMessage}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 3. Portfolio Generator */}
      {section === 'portfolio' && (
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Single-File Portfolio Website Generator
              </h2>
              <p className="text-xs text-slate-500">
                Synthesize a deploy-ready static HTML portfolio from your resume or target role &amp; focus skills.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {careerHub.portfolio && (
                <button
                  type="button"
                  onClick={handleDownloadPortfolioHtml}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Download HTML</span>
                </button>
              )}
              <button
                type="button"
                onClick={generatePortfolio}
                disabled={loading === 'portfolio'}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {loading === 'portfolio' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {loading === 'portfolio'
                    ? 'Generating Site...'
                    : careerHub.portfolio
                      ? 'Regenerate Portfolio'
                      : 'Generate Portfolio'}
                </span>
              </button>
            </div>
          </div>

          {!careerHub.portfolio ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Generate a responsive, zero-dependency HTML portfolio page you can preview live or host anywhere — even before building a full resume.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  <strong className="text-slate-900">{careerHub.portfolio.headline}</strong> —{' '}
                  {careerHub.portfolio.tagline}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  Theme: {careerHub.portfolio.themeName}
                </span>
              </div>
              <iframe
                title="Generated Portfolio Live Preview"
                srcDoc={careerHub.portfolio.htmlDocument}
                sandbox=""
                className="h-[520px] w-full rounded-lg border border-slate-200 bg-white"
              />
            </div>
          )}
        </section>
      )}

      {/* 4. Skill Development Planner */}
      {section === 'skills' && (
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Missing-Skill Upskilling &amp; Project Roadmap
              </h2>
              <p className="text-xs text-slate-500">
                {missingSkills.length > 0
                  ? `Targeting skills: ${missingSkills.join(', ')}`
                  : 'Builds a targeted roadmap around your target role, decoded JD, or custom focus skills.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {careerHub.skillRoadmap && (
                <input
                  type="search"
                  aria-label="Filter roadmap skills"
                  value={itemFilterQuery}
                  onChange={(e) => setItemFilterQuery(e.target.value)}
                  placeholder="Filter roadmap..."
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              )}
              <button
                type="button"
                onClick={generateSkillRoadmap}
                disabled={loading === 'skills'}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {loading === 'skills' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {loading === 'skills' ? 'Planning Roadmap...' : 'Generate Skill Roadmap'}
                </span>
              </button>
            </div>
          </div>

          {!careerHub.skillRoadmap ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Search or paste a JD above (or enter Focus Skills) and generate a week-by-week learning roadmap with portfolio proof projects.
            </p>
          ) : (
            <div className="space-y-3">
              {filteredRoadmapSteps.map((step) => (
                <div
                  key={step.id}
                  className={`rounded-lg border p-4 text-xs space-y-2 transition-colors ${
                    step.completed
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(step.completed)}
                        aria-label={`Mark ${step.skill} complete`}
                        onChange={(e) => {
                          if (!careerHub.skillRoadmap) return;
                          onUpdateCareerHub({
                            skillRoadmap: {
                              ...careerHub.skillRoadmap,
                              steps: careerHub.skillRoadmap.steps.map((s) =>
                                s.id === step.id ? { ...s, completed: e.target.checked } : s,
                              ),
                            },
                          });
                        }}
                        className="rounded border-slate-300 text-emerald-700"
                      />
                      <span className="text-sm font-semibold text-slate-900">{step.skill}</span>
                      <span className="font-mono text-[11px] uppercase text-blue-700">
                        {step.timeframe}
                      </span>
                    </div>
                    <span
                      className={`font-semibold uppercase text-[11px] ${
                        step.priority === 'critical'
                          ? 'text-red-700'
                          : step.priority === 'high'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {step.priority} priority
                    </span>
                  </div>
                  <p className="text-slate-700">{step.learningGoal}</p>
                  <p className="rounded bg-slate-50 p-2.5 text-slate-800">
                    <strong>Hands-on Proof Project:</strong> {step.handsOnProject}
                  </p>
                  {step.resources.length > 0 && (
                    <div className="text-[11px] text-slate-500">
                      Resources: {step.resources.join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
