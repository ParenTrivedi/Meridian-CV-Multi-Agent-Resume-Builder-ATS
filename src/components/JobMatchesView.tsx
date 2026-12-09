import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  FileUp,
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

export type JobMatchFilter = 'all' | 'gt60' | 'exact100';

interface JobMatchesViewProps {
  resume: ResumeDocument;
  jobs: JobListing[];
  onAddCustomJob: (job: JobListing) => void;
  onAddKeyword: (keyword: string) => void;
  onTargetJobInBuilder: (job: JobListing) => void;
  onApplyRequiredChange: (change: AIRequiredChange) => void;
}

export function JobMatchesView({
  resume,
  jobs,
  onAddCustomJob,
  onAddKeyword,
  onTargetJobInBuilder,
  onApplyRequiredChange,
}: JobMatchesViewProps) {
  const [filter, setFilter] = useState<JobMatchFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedJobId, setSelectedJobId] = useState<string>(jobs[0]?.id ?? '');
  const [showAddForm, setShowAddForm] = useState(false);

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

  const evaluatedJobs = useMemo(() => {
    return jobs
      .map((job) => ({
        job,
        match: evaluateResumeAgainstJob(resume, job),
      }))
      .sort((a, b) => b.match.matchPercent - a.match.matchPercent);
  }, [jobs, resume]);

  const counts = useMemo(() => {
    const exact100 = evaluatedJobs.filter((item) => item.match.matchPercent === 100).length;
    const gt60 = evaluatedJobs.filter((item) => item.match.matchPercent > 60).length;
    return { total: evaluatedJobs.length, gt60, exact100 };
  }, [evaluatedJobs]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluatedJobs.filter(({ job, match }) => {
      if (filter === 'exact100' && match.matchPercent !== 100) return false;
      if (filter === 'gt60' && match.matchPercent <= 60) return false;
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
  }, [evaluatedJobs, filter, searchQuery]);

  const activeEntry =
    evaluatedJobs.find((item) => item.job.id === selectedJobId) ??
    filteredJobs[0] ??
    evaluatedJobs[0];

  const activeAdvice = activeEntry
    ? advisorByJob[`${resume.id}::${activeEntry.job.id}`]
    : undefined;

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
      {/* Top KPI Summary & Filter Controls */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
            <span className="text-xs text-slate-600">ready to apply now</span>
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
            <span className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
              {counts.gt60}
            </span>
            <span className="text-xs text-slate-600">strong matches &amp; near-100%</span>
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
            <span className="text-xs text-slate-600">live scored against {resume.contact.fullName || 'active resume'}</span>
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

      {/* Main Split: Job List + Pros/Cons & AI Change Advisor */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left: Filterable Job List */}
        <section
          aria-label="Matching Job List"
          className="xl:col-span-5 rounded-lg border border-slate-200 bg-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: `All (${counts.total})` },
                  { id: 'gt60', label: `>60% (${counts.gt60})` },
                  { id: 'exact100', label: `100% (${counts.exact100})` },
                ] as { id: JobMatchFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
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
              No job listings match this filter yet. Try switching to All or &gt;60%, or apply AI changes on a role to reach 100%.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filteredJobs.map(({ job, match }) => {
                const isSelected = activeEntry?.job.id === job.id;
                const scoreColor =
                  match.matchPercent === 100
                    ? 'text-emerald-700'
                    : match.matchPercent > 60
                      ? 'text-blue-700'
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
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {job.title}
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
                              : match.matchPercent > 60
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

        {/* Right: Active Job Details, Pros & Cons, and AI Required Changes */}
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
              </div>
            </div>

            {advisorError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                {advisorError}
              </div>
            )}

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

            {/* AI Pros, Cons & Step-by-Step Changes to Reach 100% */}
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
