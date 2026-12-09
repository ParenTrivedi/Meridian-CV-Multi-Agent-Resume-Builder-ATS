import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  Briefcase,
  Check,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Globe,
  Loader2,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Target,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import type {
  AIJobAdvisorResult,
  AIRequiredChange,
  JobListing,
  ResumeDocument,
} from '../types/resume';
import { evaluateResumeAgainstJob } from '../utils/atsEngine';
import { uploadAndParseJobDescription } from '../utils/fileUpload';

export type JobMatchFilter = 'all' | 'gt60' | 'gt80' | 'gt90' | 'exact100';

interface JobMatchesViewProps {
  resume: ResumeDocument;
  jobs: JobListing[];
  trackedJobIds?: string[];
  onAddCustomJob: (job: JobListing) => void;
  onAddLiveJobs?: (jobs: JobListing[]) => void;
  onAddKeyword: (keyword: string) => void;
  onTargetJobInBuilder: (job: JobListing) => void;
  onDecodeJobInStudio?: (job: JobListing) => void;
  onApplyRequiredChange: (change: AIRequiredChange) => void;
  onTrackApplication: (job: JobListing, matchScore: number) => void;
}

export function JobMatchesView({
  resume,
  jobs,
  trackedJobIds = [],
  onAddCustomJob,
  onAddLiveJobs,
  onAddKeyword,
  onTargetJobInBuilder,
  onDecodeJobInStudio,
  onApplyRequiredChange,
  onTrackApplication,
}: JobMatchesViewProps) {
  const [filter, setFilter] = useState<JobMatchFilter>('all');
  const [workModeFilter, setWorkModeFilter] = useState<string>('All');
  const [levelFilter, setLevelFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [quickSkillsInput, setQuickSkillsInput] = useState('');
  const [selectedJobId, setSelectedJobId] = useState<string>(jobs[0]?.id ?? '');
  const [showAddForm, setShowAddForm] = useState(false);

  // Live Google Search Job Discovery state
  const [liveQuery, setLiveQuery] = useState(
    resume.targetJob.title || resume.contact.headline || 'Senior Full-Stack Engineer',
  );
  const [liveLocation, setLiveLocation] = useState('Remote');
  const [liveSalaryMin, setLiveSalaryMin] = useState<string>('150');
  const [liveSearching, setLiveSearching] = useState(false);
  const [liveSources, setLiveSources] = useState<Array<{ title: string; uri: string }>>([]);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newLocation, setNewLocation] = useState('Remote');
  const [newSkills, setNewSkills] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [uploadingJd, setUploadingJd] = useState(false);
  const [jdUploadError, setJdUploadError] = useState<string | null>(null);

  const [advisorByJob, setAdvisorByJob] = useState<Record<string, AIJobAdvisorResult>>({});
  const [loadingJobId, setLoadingJobId] = useState<string | null>(null);
  const [advisorError, setAdvisorError] = useState<string | null>(null);

  const evaluationResume = useMemo(() => {
    const extraSkills = quickSkillsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (extraSkills.length === 0) return resume;
    return {
      ...resume,
      skills: [
        ...resume.skills,
        { id: 'quick-match-skills', category: 'Quick Match Skills', items: extraSkills },
      ],
    };
  }, [quickSkillsInput, resume]);

  const evaluatedJobs = useMemo(() => {
    return jobs
      .map((job) => ({
        job,
        match: evaluateResumeAgainstJob(evaluationResume, job),
      }))
      .sort((a, b) => b.match.matchPercent - a.match.matchPercent);
  }, [jobs, evaluationResume]);

  const counts = useMemo(() => {
    const exact100 = evaluatedJobs.filter((item) => item.match.matchPercent === 100).length;
    const gt90 = evaluatedJobs.filter((item) => item.match.matchPercent >= 90).length;
    const gt80 = evaluatedJobs.filter((item) => item.match.matchPercent >= 80).length;
    const gt60 = evaluatedJobs.filter((item) => item.match.matchPercent > 60).length;
    return { total: evaluatedJobs.length, gt60, gt80, gt90, exact100 };
  }, [evaluatedJobs]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluatedJobs.filter(({ job, match }) => {
      if (filter === 'exact100' && match.matchPercent !== 100) return false;
      if (filter === 'gt90' && match.matchPercent < 90) return false;
      if (filter === 'gt80' && match.matchPercent < 80) return false;
      if (filter === 'gt60' && match.matchPercent <= 60) return false;
      if (workModeFilter !== 'All' && job.workMode !== workModeFilter) return false;
      if (levelFilter !== 'All' && (job.experienceLevel ?? 'Senior') !== levelFilter) return false;
      if (
        q &&
        !job.title.toLowerCase().includes(q) &&
        !job.company.toLowerCase().includes(q) &&
        !job.requiredSkills.some((s) => s.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [evaluatedJobs, filter, workModeFilter, levelFilter, searchQuery]);

  const activeEntry =
    evaluatedJobs.find((item) => item.job.id === selectedJobId) ??
    filteredJobs[0] ??
    evaluatedJobs[0];

  const activeAdvice = activeEntry
    ? advisorByJob[`${resume.id}::${activeEntry.job.id}`]
    : undefined;

  const handleLiveSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveQuery.trim()) return;
    setLiveSearching(true);
    setLiveError(null);
    try {
      const res = await fetch('/api/jobs/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: liveQuery.trim(),
          location: liveLocation.trim(),
          workMode: workModeFilter,
          experienceLevel: levelFilter,
          salaryMin: Number(liveSalaryMin) || undefined,
          resume,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Live job search failed.');
      }
      const discovered = (data.jobs ?? []) as JobListing[];
      setLiveSources(data.sources ?? []);
      if (onAddLiveJobs && discovered.length > 0) {
        onAddLiveJobs(discovered);
        setSelectedJobId(discovered[0].id);
      } else {
        for (const j of discovered.reverse()) {
          onAddCustomJob(j);
        }
        if (discovered[0]) setSelectedJobId(discovered[0].id);
      }
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Unable to fetch live jobs.');
    } finally {
      setLiveSearching(false);
    }
  };

  const handleRunAdvisor = async (job: JobListing) => {
    setLoadingJobId(job.id);
    setAdvisorError(null);
    const cacheKey = `${resume.id}::${job.id}`;
    try {
      const res = await fetch('/api/agents/job-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume, job }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to run Job Pros & Cons Advisor.');
      }
      setAdvisorByJob((prev) => ({
        ...prev,
        [cacheKey]: data.advice as AIJobAdvisorResult,
      }));
    } catch (err) {
      setAdvisorError(err instanceof Error ? err.message : 'Unable to analyze job fit.');
    } finally {
      setLoadingJobId(null);
    }
  };

  const handleApplyChange = (jobId: string, change: AIRequiredChange) => {
    onApplyRequiredChange(change);
    const cacheKey = `${resume.id}::${jobId}`;
    setAdvisorByJob((prev) => {
      const existing = prev[cacheKey];
      if (!existing) return prev;
      return {
        ...prev,
        [cacheKey]: {
          ...existing,
          requiredChanges: existing.requiredChanges.map((c) =>
            c.id === change.id ? { ...c, applied: true } : c,
          ),
        },
      };
    });
  };

  const handleApplyAllChanges = (jobId: string, changes: AIRequiredChange[]) => {
    for (const ch of changes) {
      if (!ch.applied) {
        onApplyRequiredChange(ch);
      }
    }
    const cacheKey = `${resume.id}::${jobId}`;
    setAdvisorByJob((prev) => {
      const existing = prev[cacheKey];
      if (!existing) return prev;
      return {
        ...prev,
        [cacheKey]: {
          ...existing,
          requiredChanges: existing.requiredChanges.map((c) => ({ ...c, applied: true })),
        },
      };
    });
  };

  const handleCreateCustomJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDesc.trim()) return;
    const required = newSkills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const created: JobListing = {
      id: `job-custom-${Date.now()}`,
      title: newTitle.trim(),
      company: newCompany.trim() || 'Custom Target Company',
      location: newLocation.trim() || 'Remote',
      workMode: 'Remote',
      salaryRange: 'Competitive',
      experienceLevel: 'Senior',
      postedAt: 'Just added',
      requiredSkills: required,
      preferredSkills: [],
      description: newDesc.trim(),
      isCustom: true,
    };
    onAddCustomJob(created);
    setSelectedJobId(created.id);
    setNewTitle('');
    setNewCompany('');
    setNewSkills('');
    setNewDesc('');
    setJdUploadError(null);
    setShowAddForm(false);
  };

  const handleJdFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingJd(true);
    setJdUploadError(null);
    try {
      const parsed = await uploadAndParseJobDescription(file);
      if (parsed.title) setNewTitle(parsed.title);
      if (parsed.company) setNewCompany(parsed.company);
      if (parsed.description) setNewDesc(parsed.description);
    } catch (err) {
      setJdUploadError(err instanceof Error ? err.message : 'Unable to parse Job Description file.');
    } finally {
      setUploadingJd(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Web Job Search Strip */}
      <form
        onSubmit={handleLiveSearch}
        className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <h1 className="text-sm font-bold text-slate-900">
              Live Web Job Discovery &amp; 6-Category Weighted Matching
            </h1>
          </div>
          <span className="text-[11px] text-slate-500">
            Weights: 30% Skills · 25% Exp · 20% Resp · 10% Edu · 5% Certs · 10% Tools
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <input
            type="text"
            aria-label="Live job search query"
            value={liveQuery}
            onChange={(e) => setLiveQuery(e.target.value)}
            placeholder="Role keywords (e.g., Staff TypeScript Engineer)"
            className="sm:col-span-4 rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <input
            type="text"
            aria-label="Location filter"
            value={liveLocation}
            onChange={(e) => setLiveLocation(e.target.value)}
            placeholder="Location (e.g., Remote, NYC)"
            className="sm:col-span-2 rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <select
            aria-label="Work mode filter"
            value={workModeFilter}
            onChange={(e) => setWorkModeFilter(e.target.value)}
            className="sm:col-span-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">Any Work Mode</option>
            <option value="Remote">Remote</option>
            <option value="Hybrid">Hybrid</option>
            <option value="On-site">On-site</option>
          </select>
          <select
            aria-label="Experience level filter"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="sm:col-span-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">Any Level</option>
            <option value="Mid">Mid-Level</option>
            <option value="Senior">Senior</option>
            <option value="Staff+">Staff+</option>
          </select>
          <button
            type="submit"
            disabled={liveSearching || !liveQuery.trim()}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {liveSearching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{liveSearching ? 'Searching...' : 'Search Live Jobs'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
          <label className="inline-flex items-center gap-1.5">
            <span>Min Salary ($k):</span>
            <input
              type="number"
              min={0}
              step={10}
              value={liveSalaryMin}
              onChange={(e) => setLiveSalaryMin(e.target.value)}
              className="w-20 rounded border border-slate-200 px-2 py-0.5 text-xs font-mono tabular-nums"
            />
          </label>
          <label className="inline-flex flex-1 min-w-[240px] items-center gap-1.5">
            <span className="font-medium text-slate-700 whitespace-nowrap">
              Match Without Resume (Quick Skills):
            </span>
            <input
              type="text"
              value={quickSkillsInput}
              onChange={(e) => setQuickSkillsInput(e.target.value)}
              placeholder="e.g., TypeScript, React, Node.js, AWS, SQL"
              className="flex-1 rounded border border-slate-200 px-2.5 py-0.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </label>
          {liveSources.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-700">Live Grounding Sources:</span>
              {liveSources.slice(0, 4).map((src, idx) => (
                <a
                  key={idx}
                  href={src.uri}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                >
                  <span className="max-w-[160px] truncate">{src.title}</span>
                  <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
        </div>

        {liveError && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {liveError}
          </p>
        )}
      </form>

      {/* Top KPI Summary & Filter Controls */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setFilter('exact100')}
          className={`rounded-lg border p-4 text-left transition-colors ${
            filter === 'exact100'
              ? 'border-emerald-600 bg-emerald-50/40'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">100% Match Jobs</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {counts.exact100}
            </span>
            <span className="text-xs text-slate-600">perfect readiness</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter('gt80')}
          className={`rounded-lg border p-4 text-left transition-colors ${
            filter === 'gt80'
              ? 'border-blue-600 bg-blue-50/40'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">80%+ High Match</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
              {counts.gt80}
            </span>
            <span className="text-xs text-slate-600">{counts.gt90} at 90%+</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter('gt60')}
          className={`rounded-lg border p-4 text-left transition-colors ${
            filter === 'gt60'
              ? 'border-blue-600 bg-blue-50/40'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">&gt; 60% Match Jobs</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {counts.gt60}
            </span>
            <span className="text-xs text-slate-600">strong matches</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`rounded-lg border p-4 text-left transition-colors ${
            filter === 'all'
              ? 'border-slate-900 bg-slate-50'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">All Job Listings</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {counts.total}
            </span>
            <span className="text-xs text-slate-600">live scored</span>
          </div>
        </button>
      </div>

      {/* Add Custom Job Drawer */}
      {showAddForm && (
        <form
          onSubmit={handleCreateCustomJob}
          className="rounded-lg border border-slate-200 bg-white p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <h2 className="text-sm font-semibold text-slate-900">Add Job Listing to Match Queue</h2>
            <div className="flex items-center gap-2">
              <label
                htmlFor="job-matches-jd-upload"
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 ${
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
                  id="job-matches-jd-upload"
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.md"
                  onChange={handleJdFileUpload}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                aria-label="Close add job form"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          {jdUploadError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {jdUploadError}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Role Title (e.g., Senior React Engineer)"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              placeholder="Company Name"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="Location (e.g., Remote)"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
          <input
            type="text"
            value={newSkills}
            onChange={(e) => setNewSkills(e.target.value)}
            placeholder="Required Skills (comma-separated, e.g., TypeScript, React, Node.js, PostgreSQL)"
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
          />
          <textarea
            rows={4}
            required
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Paste full job description..."
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
            >
              Add Job &amp; Calculate Match
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Job List + 6-Category Breakdown + Evidence Snippets + AI Advisor */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left: Filterable Job List */}
        <section
          aria-label="Matching Job List"
          className="xl:col-span-5 rounded-lg border border-slate-200 bg-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: `All (${counts.total})` },
                  { id: 'gt60', label: `>60%` },
                  { id: 'gt80', label: `80%+` },
                  { id: 'gt90', label: `90%+` },
                  { id: 'exact100', label: `100%` },
                ] as { id: JobMatchFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    filter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Add Job</span>
            </button>
          </div>

          <div className="border-b border-slate-100 px-4 py-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search jobs"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, company, or skill..."
                className="w-full rounded-md border border-slate-200 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {filteredJobs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No job listings match these filters yet. Adjust your match threshold or run a Live Job Search above.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filteredJobs.map(({ job, match }) => {
                const isSelected = activeEntry?.job.id === job.id;
                const scoreColor =
                  match.matchPercent === 100
                    ? 'text-emerald-700'
                    : match.matchPercent >= 80
                      ? 'text-blue-700'
                      : match.matchPercent > 60
                        ? 'text-slate-800'
                        : 'text-amber-700';

                return (
                  <li key={job.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedJobId(job.id)}
                      className={`w-full px-4 py-3.5 text-left transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {job.title}
                            </span>
                            {job.isLiveSearch && (
                              <span className="text-[10px] font-bold uppercase text-blue-700">
                                Live
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                            <span className="font-medium text-slate-800">{job.company}</span>
                            <span aria-hidden="true">·</span>
                            <span>{job.workMode}</span>
                            <span aria-hidden="true">·</span>
                            <span>{job.salaryRange}</span>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className={`font-mono text-lg font-bold tabular-nums ${scoreColor}`}>
                            {match.matchPercent}%
                          </div>
                          <div className="text-[11px] font-medium text-slate-500">
                            {match.matchPercent === 100
                              ? '100% Match'
                              : match.matchPercent >= 80
                                ? 'High Fit'
                                : match.matchPercent > 60
                                  ? '>60% Match'
                                  : 'Needs Edits'}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            match.matchPercent === 100
                              ? 'bg-emerald-600'
                              : match.matchPercent >= 80
                                ? 'bg-blue-600'
                                : 'bg-amber-500'
                          }`}
                          style={{ width: `${match.matchPercent}%` }}
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right: Active Job Details, 6-Category Weights, Evidence, Pros/Cons, AI Advisor */}
        {activeEntry && (
          <section
            aria-label="Selected Job Fit & AI Advisor"
            className="xl:col-span-7 space-y-5"
          >
            {/* Header Card */}
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                      <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{activeEntry.job.company}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {activeEntry.job.location} ({activeEntry.job.workMode})
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeEntry.job.salaryRange}</span>
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">{activeEntry.job.title}</h2>
                  {activeEntry.job.sourceUrl && (
                    <a
                      href={activeEntry.job.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                    >
                      <span>View original job posting</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>

                <div className="text-right">
                  <div
                    className={`font-mono text-3xl font-bold tabular-nums ${
                      activeEntry.match.matchPercent === 100
                        ? 'text-emerald-700'
                        : activeEntry.match.matchPercent > 60
                          ? 'text-blue-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {activeEntry.match.matchPercent}%
                  </div>
                  <div className="text-xs font-medium text-slate-500">
                    {activeEntry.match.keywordMatchPercent}% skill match
                  </div>
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                {activeEntry.job.description}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleRunAdvisor(activeEntry.job)}
                  disabled={loadingJobId === activeEntry.job.id}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {loadingJobId === activeEntry.job.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {loadingJobId === activeEntry.job.id
                      ? 'Analyzing Pros, Cons & Fixes...'
                      : activeAdvice
                        ? 'Re-Analyze Pros, Cons & Changes (AI)'
                        : 'Analyze Pros, Cons & Changes (AI)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onTargetJobInBuilder(activeEntry.job)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Target className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                  <span>Target Job in Builder</span>
                </button>

                {onDecodeJobInStudio && (
                  <button
                    type="button"
                    onClick={() => onDecodeJobInStudio(activeEntry.job)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-medium text-blue-800 hover:bg-blue-100"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>Decode JD in Agent Studio</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onTrackApplication(activeEntry.job, activeEntry.match.matchPercent)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>
                    {trackedJobIds.includes(activeEntry.job.id)
                      ? 'Tracked in Pipeline'
                      : 'Track Application'}
                  </span>
                </button>
              </div>
            </div>

            {advisorError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                {advisorError}
              </div>
            )}

            {/* 6-Category Weighted Match Breakdown + Evidence Snippets */}
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  6-Category Weighted Fit Breakdown
                </h3>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  Weighted Total: {activeEntry.match.matchPercent}%
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                {activeEntry.match.categoryBreakdown.map((cat) => (
                  <div key={cat.category} className="rounded-md border border-slate-200 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {cat.label} ({cat.weight}%)
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {cat.score}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full ${
                          cat.score >= 80
                            ? 'bg-emerald-600'
                            : cat.score >= 55
                              ? 'bg-blue-600'
                              : 'bg-amber-500'
                        }`}
                        style={{ width: `${cat.score}%` }}
                      />
                    </div>
                    {cat.evidence[0] && (
                      <p className="text-[11px] text-slate-500 truncate">{cat.evidence[0]}</p>
                    )}
                  </div>
                ))}
              </div>

              {activeEntry.match.evidenceSnippets.length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <h4 className="text-xs font-semibold text-slate-900 mb-2">
                    Per-Requirement Evidence from Resume
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    {activeEntry.match.evidenceSnippets.slice(0, 6).map((ev, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-baseline justify-between gap-2 rounded bg-slate-50 px-3 py-1.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {ev.matched ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <X className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                          )}
                          <span className="font-semibold text-slate-900">{ev.requirement}</span>
                          <span className="text-[11px] text-slate-500 uppercase">({ev.category})</span>
                        </div>
                        <span className="truncate max-w-md text-[11px] text-slate-600">
                          {ev.matched
                            ? `${ev.location || 'Matched'}: "${ev.snippet}"`
                            : 'Missing from current resume'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Instant Deterministic Pros & Cons + Quick Skill Fixes */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 mb-2.5">
                  <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                  <span>Resume Pros (Deterministic)</span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {activeEntry.match.deterministicPros.map((pro, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                      <span>{pro}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 mb-2.5">
                  <ThumbsDown className="h-4 w-4" aria-hidden="true" />
                  <span>Resume Cons &amp; Gaps</span>
                </div>
                {activeEntry.match.deterministicCons.length === 0 ? (
                  <p className="text-xs text-emerald-700 font-medium">
                    Zero gaps detected — this resume hits 100% of required &amp; preferred criteria.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {activeEntry.match.deterministicCons.map((con, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                          <span>{con}</span>
                        </li>
                      ))}
                    </ul>

                    {(activeEntry.match.missingCoreSkills.length > 0 ||
                      activeEntry.match.missingPreferredSkills.length > 0) && (
                      <div className="border-t border-slate-100 pt-2.5">
                        <div className="text-[11px] font-medium text-slate-500 mb-1.5">
                          Quick-add missing job skills (only if you have experience):
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            ...activeEntry.match.missingCoreSkills,
                            ...activeEntry.match.missingPreferredSkills,
                          ].map((skill) => (
                            <button
                              key={skill}
                              type="button"
                              onClick={() => onAddKeyword(skill)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:border-blue-300 hover:bg-blue-50"
                            >
                              <Plus className="h-3 w-3" aria-hidden="true" />
                              <span>{skill}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* AI Pros, Cons & Step-by-Step Changes */}
            {activeAdvice && (
              <div className="rounded-lg border border-blue-200 bg-white p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      AI Career Advisor · Pros, Cons &amp; Path to 100%
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">{activeAdvice.fitVerdict}</p>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs font-semibold tabular-nums">
                    <span className="text-slate-600">{activeEntry.match.matchPercent}%</span>
                    <ArrowRight className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                    <span className="text-emerald-700">{activeAdvice.projectedMatchAfterChanges}% target</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-emerald-800 mb-2">
                      AI Pros
                    </h4>
                    <ul className="space-y-2">
                      {activeAdvice.pros.map((pro, idx) => (
                        <li key={idx} className="rounded-md border border-emerald-200 bg-emerald-50/40 p-2.5 text-xs">
                          <div className="font-semibold text-slate-900">{pro.title}</div>
                          <p className="mt-0.5 text-slate-600">{pro.detail}</p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-amber-800 mb-2">
                      AI Cons &amp; Risks
                    </h4>
                    <ul className="space-y-2">
                      {activeAdvice.cons.map((con, idx) => (
                        <li key={idx} className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">{con.title}</span>
                            {con.severity && (
                              <span
                                className={`text-[11px] font-medium capitalize ${
                                  con.severity === 'critical'
                                    ? 'text-red-700'
                                    : con.severity === 'moderate'
                                      ? 'text-amber-700'
                                      : 'text-slate-600'
                                }`}
                              >
                                {con.severity}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-slate-600">{con.detail}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
                      Recommended Changes ({activeAdvice.requiredChanges.filter((c) => !c.applied).length} pending)
                    </h4>
                    {activeAdvice.requiredChanges.some((c) => !c.applied) && (
                      <button
                        type="button"
                        onClick={() =>
                          handleApplyAllChanges(activeEntry.job.id, activeAdvice.requiredChanges)
                        }
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Apply All Changes</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-3">
                    {activeAdvice.requiredChanges.map((change) => (
                      <div
                        key={change.id}
                        className="rounded-md border border-slate-200 p-3.5 text-xs space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-slate-900">{change.title}</span>
                            <span className="ml-2 font-mono text-[11px] uppercase text-slate-500">
                              {change.area}
                            </span>
                          </div>

                          {change.applied ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Applied</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleApplyChange(activeEntry.job.id, change)}
                              className="inline-flex items-center gap-1 rounded bg-blue-700 px-3 py-1 font-medium text-white hover:bg-blue-800"
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>Apply Change</span>
                            </button>
                          )}
                        </div>

                        <p className="text-slate-600">{change.reason}</p>

                        {change.suggestedValue && (
                          <div className="rounded border border-blue-100 bg-blue-50/40 p-2.5 text-slate-900">
                            {change.suggestedValue}
                          </div>
                        )}

                        {change.keywordsToAdd.length > 0 && (
                          <div className="text-[11px] text-slate-500">
                            Skills added: <span className="font-medium text-slate-800">{change.keywordsToAdd.join(', ')}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
