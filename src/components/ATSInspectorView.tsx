import { useMemo, useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, Plus, Search, Sparkles, XCircle } from 'lucide-react';
import type { DeterministicATSReport, ResumeDocument } from '../types/resume';

interface ATSInspectorViewProps {
  resume: ResumeDocument;
  atsReport: DeterministicATSReport;
  onAddKeyword: (keyword: string) => void;
  onRunAuditAgent: () => void;
  isAuditRunning: boolean;
  onGoToTargetJob: () => void;
  onOpenWritingGuide: () => void;
}

type KeywordFilter = 'all' | 'matched' | 'missing' | 'core';

export function ATSInspectorView({
  resume,
  atsReport,
  onAddKeyword,
  onRunAuditAgent,
  isAuditRunning,
  onGoToTargetJob,
  onOpenWritingGuide,
}: ATSInspectorViewProps) {
  const [filter, setFilter] = useState<KeywordFilter>('all');
  const [query, setQuery] = useState('');

  const filteredKeywords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return atsReport.keywords.filter((kw) => {
      if (filter === 'matched' && !kw.matched) return false;
      if (filter === 'missing' && kw.matched) return false;
      if (filter === 'core' && kw.tier !== 'core') return false;
      if (q && !kw.term.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [atsReport.keywords, filter, query]);

  const aiAudit = resume.agentReport?.atsAudit;

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Overall ATS Score</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {atsReport.overallScore}
            </span>
            <span className="text-xs text-slate-500">/ 100</span>
          </div>
          <div className="mt-1 text-xs text-slate-600">Weighted deterministic index</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Keyword Coverage</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {atsReport.stats.matchedKeywordCount}
            </span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              / {atsReport.stats.totalKeywordCount}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-600">
            {atsReport.breakdown.keywordScore}% weighted match
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Quantified Bullets</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {atsReport.stats.quantificationRate}%
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-600 tabular-nums">
            {atsReport.stats.quantifiedBulletCount} of {atsReport.stats.bulletCount} bullets with metrics
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">AI Recruiter Audit</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {aiAudit ? aiAudit.semanticScore : '—'}
            </span>
            {aiAudit && <span className="text-xs text-slate-500">/ 100</span>}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            {aiAudit ? 'Semantic evaluation ready' : 'Run Agent 2 to evaluate'}
          </div>
        </div>
      </div>

      {/* Main Split: Keyword Matrix + Hygiene & AI Audit */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Keyword Gap Matrix */}
        <section
          aria-label="Keyword Gap Matrix"
          className="xl:col-span-7 rounded-lg border border-slate-200 bg-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Keyword Gap Matrix</h2>
              <p className="text-xs text-slate-500">
                {resume.targetJob.title
                  ? `Target: ${resume.targetJob.title}${resume.targetJob.company ? ` · ${resume.targetJob.company}` : ''}`
                  : 'Add a target job description to scan role-specific keywords'}
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'matched', label: 'Matched' },
                  { id: 'missing', label: 'Missing' },
                  { id: 'core', label: 'Core' },
                ] as { id: KeywordFilter; label: string }[]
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
          </div>

          <div className="border-b border-slate-100 px-5 py-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filter keywords"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search extracted keywords..."
                className="w-full rounded-md border border-slate-200 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {atsReport.keywords.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-900">No target job description found</p>
              <p className="mt-1 text-xs text-slate-500">
                Paste a job posting in the Target Job tab to extract required skills and compute your gap matrix.
              </p>
              <button
                type="button"
                onClick={onGoToTargetJob}
                className="mt-4 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                Open Builder
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                    <th className="px-5 py-2.5 font-medium">Keyword</th>
                    <th className="px-3 py-2.5 font-medium">Tier</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 text-right font-medium">Count</th>
                    <th className="px-5 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredKeywords.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-slate-500">
                        No keywords match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredKeywords.map((kw) => (
                      <tr key={kw.term} className="hover:bg-slate-50/70">
                        <td className="px-5 py-2.5 font-medium text-slate-900">
                          <div>{kw.term}</div>
                          {kw.locations.length > 0 && (
                            <div className="text-[11px] font-normal text-slate-500">
                              Found in {kw.locations.join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 capitalize text-slate-600">{kw.tier}</td>
                        <td className="px-3 py-2.5">
                          {kw.matched ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Matched</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-red-700">
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Missing</span>
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {kw.matchCount}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          {kw.matched ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onAddKeyword(kw.term)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-blue-700 hover:border-blue-300 hover:bg-blue-50 whitespace-nowrap"
                            >
                              <Plus className="h-3 w-3" aria-hidden="true" />
                              <span>Add to Skills</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Column: Hygiene & AI Auditor */}
        <div className="xl:col-span-5 space-y-6">
          <section aria-label="ATS Hygiene Checks" className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-base font-semibold text-slate-900">Parseability &amp; Hygiene</h2>
              <button
                type="button"
                onClick={onOpenWritingGuide}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Writing Guide</span>
              </button>
            </div>
            <ul className="divide-y divide-slate-100">
              {atsReport.hygieneChecks.map((check) => (
                <li key={check.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                  {check.status === 'pass' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : check.status === 'warn' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">{check.label}</span>
                      <span
                        className={`text-[11px] font-medium uppercase ${
                          check.status === 'pass'
                            ? 'text-emerald-700'
                            : check.status === 'warn'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {check.status === 'pass' ? 'Pass' : check.status === 'warn' ? 'Review' : 'Action'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">{check.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section aria-label="AI Recruiter Evaluation" className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-base font-semibold text-slate-900">Agent 2 · Semantic Audit</h2>
              <button
                type="button"
                onClick={onRunAuditAgent}
                disabled={isAuditRunning || !resume.targetJob.description.trim()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>{isAuditRunning ? 'Auditing...' : aiAudit ? 'Re-Run Audit' : 'Run Audit Agent'}</span>
              </button>
            </div>

            {!aiAudit ? (
              <p className="text-xs text-slate-500 leading-relaxed">
                Run the ATS Auditor agent to get a candid recruiter first-impression critique, semantic role alignment score, and prioritized gaps beyond exact keyword matching.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="rounded-md bg-slate-50 p-3 text-xs text-slate-800 space-y-1.5">
                  <p className="font-semibold text-slate-900">{aiAudit.verdict}</p>
                  <p className="text-slate-600">{aiAudit.recruiterFirstImpression}</p>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-900 mb-1.5">Key Strengths</h3>
                  <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                    {aiAudit.strengths.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-900 mb-1.5">Prioritized Gaps</h3>
                  <ul className="space-y-2">
                    {aiAudit.gaps.map((g, idx) => (
                      <li key={idx} className="rounded-md border border-slate-200 p-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{g.issue}</span>
                          <span
                            className={`font-medium capitalize ${
                              g.severity === 'critical'
                                ? 'text-red-700'
                                : g.severity === 'recommended'
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                            }`}
                          >
                            {g.severity}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">{g.fixHint}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
