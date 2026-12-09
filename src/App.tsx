import { useEffect, useMemo, useState } from 'react';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { WorkspaceSidebar } from './components/WorkspaceSidebar';
import { ResumeEditor } from './components/ResumeEditor';
import { ResumePreview } from './components/ResumePreview';
import { ATSInspectorView } from './components/ATSInspectorView';
import { AgentStudioView, type AgentExecutionState, type AgentId } from './components/AgentStudioView';
import { CoverLetterView } from './components/CoverLetterView';
import { ImportModal, type ImportNextAction } from './components/ImportModal';
import { WritingGuideModal } from './components/WritingGuideModal';
import { JobMatchesView } from './components/JobMatchesView';
import { ResumeWriterModal } from './components/ResumeWriterModal';
import { SEED_RESUMES, createBlankResume } from './data/seedResumes';
import { SEED_JOB_LISTINGS } from './data/jobListings';
import type {
  AIAtsAuditResult,
  CoverLetterData,
  JDStrategyResult,
  JobListing,
  ResumeDocument,
  RewriteProposal,
} from './types/resume';
import {
  addKeywordToResumeSkills,
  applyAIRequiredChange,
  applyAIResumeDraft,
  applyRewriteProposal,
  evaluateResumeATS,
} from './utils/atsEngine';
import { mergeParsedResumeIntoDocument } from './utils/fileUpload';

const STORAGE_RESUMES_KEY = 'meridian_cv_resumes_v1';
const STORAGE_ACTIVE_ID_KEY = 'meridian_cv_active_id_v1';
const STORAGE_CUSTOM_JOBS_KEY = 'meridian_cv_custom_jobs_v1';

const INITIAL_AGENT_STATES: Record<AgentId, AgentExecutionState> = {
  jd_strategist: { status: 'idle' },
  ats_auditor: { status: 'idle' },
  impact_writer: { status: 'idle' },
  pitch_architect: { status: 'idle' },
};

function loadInitialResumes(): ResumeDocument[] {
  try {
    const raw = localStorage.getItem(STORAGE_RESUMES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ResumeDocument[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return SEED_RESUMES;
}

function loadInitialActiveId(resumes: ResumeDocument[]): string {
  try {
    const stored = localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
    if (stored && resumes.some((r) => r.id === stored)) return stored;
  } catch {
    // ignore
  }
  return resumes[0].id;
}

function loadInitialCustomJobs(): JobListing[] {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_JOBS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as JobListing[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export default function App() {
  const [resumes, setResumes] = useState<ResumeDocument[]>(loadInitialResumes);
  const [activeId, setActiveId] = useState<string>(() => loadInitialActiveId(resumes));
  const [customJobs, setCustomJobs] = useState<JobListing[]>(loadInitialCustomJobs);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('builder');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [writerOpen, setWriterOpen] = useState(false);

  const [agentStates, setAgentStates] = useState<Record<AgentId, AgentExecutionState>>(
    INITIAL_AGENT_STATES,
  );
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [pipelineError, setPipelineError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RESUMES_KEY, JSON.stringify(resumes));
      localStorage.setItem(STORAGE_ACTIVE_ID_KEY, activeId);
    } catch {
      // ignore quota errors
    }
  }, [resumes, activeId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM_JOBS_KEY, JSON.stringify(customJobs));
    } catch {
      // ignore quota errors
    }
  }, [customJobs]);

  const allJobs = useMemo(() => [...customJobs, ...SEED_JOB_LISTINGS], [customJobs]);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === activeId) ?? resumes[0],
    [resumes, activeId],
  );

  const atsReport = useMemo(() => evaluateResumeATS(activeResume), [activeResume]);

  const updateActiveResume = (updater: (prev: ResumeDocument) => ResumeDocument) => {
    setResumes((prevList) =>
      prevList.map((item) => (item.id === activeResume.id ? updater(item) : item)),
    );
  };

  const handleSelectResume = (id: string) => {
    setActiveId(id);
    setMobileMenuOpen(false);
    setPipelineError(null);
    setAgentStates(INITIAL_AGENT_STATES);
  };

  const handleCreateResume = () => {
    const next = createBlankResume(`Resume ${resumes.length + 1}`);
    setResumes((prev) => [next, ...prev]);
    setActiveId(next.id);
    setActiveTab('builder');
    setMobileMenuOpen(false);
  };

  const handleDuplicateResume = (id: string) => {
    const source = resumes.find((r) => r.id === id);
    if (!source) return;
    const copy: ResumeDocument = {
      ...structuredClone(source),
      id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      profileTitle: `${source.profileTitle || 'Resume'} (Copy)`,
      updatedAt: new Date().toISOString(),
    };
    setResumes((prev) => [copy, ...prev]);
    setActiveId(copy.id);
  };

  const handleDeleteResume = (id: string) => {
    if (resumes.length <= 1) return;
    const filtered = resumes.filter((r) => r.id !== id);
    setResumes(filtered);
    if (activeId === id) {
      setActiveId(filtered[0].id);
    }
  };

  const handleImportedResume = (
    parsed: Partial<ResumeDocument>,
    nextAction: ImportNextAction = 'builder',
  ) => {
    const base = createBlankResume(parsed.profileTitle || parsed.contact?.fullName || 'Imported Resume');
    const merged = mergeParsedResumeIntoDocument(base, parsed);
    setResumes((prev) => [merged, ...prev]);
    setActiveId(merged.id);
    if (nextAction === 'review') {
      setActiveTab('agents');
    } else if (nextAction === 'writer') {
      setActiveTab('builder');
      setWriterOpen(true);
    } else {
      setActiveTab('builder');
    }
  };

  const handleRunPipeline = async () => {
    if (!activeResume.targetJob.description.trim()) {
      setActiveTab('agents');
      setPipelineError('Please enter a target job description first.');
      return;
    }

    setActiveTab('agents');
    setIsPipelineRunning(true);
    setPipelineError(null);
    setAgentStates({
      jd_strategist: { status: 'running' },
      ats_auditor: { status: 'idle' },
      impact_writer: { status: 'idle' },
      pitch_architect: { status: 'idle' },
    });

    const targetResumeId = activeResume.id;

    try {
      const response = await fetch('/api/agents/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resume: activeResume,
          tone: activeResume.coverLetter?.tone ?? 'executive',
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Multi-agent pipeline failed to start.');
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Streaming response unavailable.');

      const decoder = new TextDecoder();
      let buffer = '';

      const processEventBlock = (block: string) => {
        const lines = block.split('\n');
        let eventName = 'message';
        let dataStr = '';
        for (const line of lines) {
          if (line.startsWith('event: ')) eventName = line.slice(7).trim();
          if (line.startsWith('data: ')) dataStr += line.slice(6);
        }
        if (!dataStr) return;
        const data = JSON.parse(dataStr);

        if (eventName === 'agent_start') {
          const agent = data.agent as AgentId;
          setAgentStates((prev) => ({ ...prev, [agent]: { status: 'running' } }));
        } else if (eventName === 'agent_complete') {
          const agent = data.agent as AgentId;
          setAgentStates((prev) => ({
            ...prev,
            [agent]: { status: 'complete', durationMs: data.durationMs },
          }));

          setResumes((prevList) =>
            prevList.map((r) => {
              if (r.id !== targetResumeId) return r;
              const existingReport = r.agentReport ?? {
                runAt: new Date().toISOString(),
                rewriteProposals: [],
              };
              if (agent === 'jd_strategist') {
                return {
                  ...r,
                  agentReport: { ...existingReport, jdStrategy: data.payload as JDStrategyResult },
                };
              }
              if (agent === 'ats_auditor') {
                return {
                  ...r,
                  agentReport: { ...existingReport, atsAudit: data.payload as AIAtsAuditResult },
                };
              }
              if (agent === 'impact_writer') {
                return {
                  ...r,
                  agentReport: {
                    ...existingReport,
                    rewriteProposals: data.payload as RewriteProposal[],
                  },
                };
              }
              if (agent === 'pitch_architect') {
                return {
                  ...r,
                  coverLetter: data.payload as CoverLetterData,
                };
              }
              return r;
            }),
          );
        } else if (eventName === 'pipeline_error') {
          throw new Error(data.error || 'Agent execution error.');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';
        for (const part of parts) {
          if (part.trim()) processEventBlock(part);
        }
      }
      if (buffer.trim()) processEventBlock(buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Pipeline execution failed.';
      setPipelineError(msg);
      setAgentStates((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(next) as AgentId[]) {
          if (next[key].status === 'running') {
            next[key] = { status: 'error', error: msg };
          }
        }
        return next;
      });
    } finally {
      setIsPipelineRunning(false);
    }
  };

  const handleRunSingleAgent = async (
    agent: AgentId,
    overrideTone?: 'executive' | 'concise' | 'technical',
  ) => {
    setPipelineError(null);
    setAgentStates((prev) => ({ ...prev, [agent]: { status: 'running' } }));
    const targetResumeId = activeResume.id;

    try {
      const res = await fetch('/api/agents/run-single', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent,
          resume: activeResume,
          tone: overrideTone ?? activeResume.coverLetter?.tone ?? 'executive',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Agent ${agent} failed.`);
      }

      setAgentStates((prev) => ({
        ...prev,
        [agent]: { status: 'complete', durationMs: data.durationMs },
      }));

      setResumes((prevList) =>
        prevList.map((r) => {
          if (r.id !== targetResumeId) return r;
          const existingReport = r.agentReport ?? {
            runAt: new Date().toISOString(),
            rewriteProposals: [],
          };
          if (agent === 'jd_strategist') {
            return {
              ...r,
              agentReport: {
                ...existingReport,
                runAt: new Date().toISOString(),
                jdStrategy: data.payload as JDStrategyResult,
              },
            };
          }
          if (agent === 'ats_auditor') {
            return {
              ...r,
              agentReport: {
                ...existingReport,
                runAt: new Date().toISOString(),
                atsAudit: data.payload as AIAtsAuditResult,
              },
            };
          }
          if (agent === 'impact_writer') {
            return {
              ...r,
              agentReport: {
                ...existingReport,
                runAt: new Date().toISOString(),
                rewriteProposals: data.payload as RewriteProposal[],
              },
            };
          }
          if (agent === 'pitch_architect') {
            return { ...r, coverLetter: data.payload as CoverLetterData };
          }
          return r;
        }),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Agent request failed.';
      setAgentStates((prev) => ({ ...prev, [agent]: { status: 'error', error: msg } }));
      setPipelineError(msg);
    }
  };

  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setMobileMenuOpen(false);
        }}
        onExportPdf={() => window.print()}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
      />

      <div className="mx-auto flex max-w-[1440px]">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Workspace controls"
          className="no-print hidden w-[264px] shrink-0 border-r border-slate-200 bg-slate-50/70 lg:block"
        >
          <WorkspaceSidebar
            resumes={resumes}
            activeResume={activeResume}
            atsReport={atsReport}
            onSelectResume={handleSelectResume}
            onCreateResume={handleCreateResume}
            onDuplicateResume={handleDuplicateResume}
            onDeleteResume={handleDeleteResume}
            onOpenImport={() => setImportOpen(true)}
            onUpdateTemplate={(template) =>
              updateActiveResume((r) => ({ ...r, template, updatedAt: new Date().toISOString() }))
            }
            onUpdateAccent={(accentColor) =>
              updateActiveResume((r) => ({ ...r, accentColor, updatedAt: new Date().toISOString() }))
            }
            onUpdateLanguage={(language) =>
              updateActiveResume((r) => ({ ...r, language, updatedAt: new Date().toISOString() }))
            }
            onUpdateSectionOrder={(sectionOrder) =>
              updateActiveResume((r) => ({ ...r, sectionOrder, updatedAt: new Date().toISOString() }))
            }
            onOpenInspector={() => setActiveTab('inspector')}
          />
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 h-full w-72 overflow-y-auto bg-slate-50 shadow-xl">
              <WorkspaceSidebar
                resumes={resumes}
                activeResume={activeResume}
                atsReport={atsReport}
                onSelectResume={handleSelectResume}
                onCreateResume={handleCreateResume}
                onDuplicateResume={handleDuplicateResume}
                onDeleteResume={handleDeleteResume}
                onOpenImport={() => {
                  setMobileMenuOpen(false);
                  setImportOpen(true);
                }}
                onUpdateTemplate={(template) =>
                  updateActiveResume((r) => ({ ...r, template, updatedAt: new Date().toISOString() }))
                }
                onUpdateAccent={(accentColor) =>
                  updateActiveResume((r) => ({ ...r, accentColor, updatedAt: new Date().toISOString() }))
                }
                onUpdateLanguage={(language) =>
                  updateActiveResume((r) => ({ ...r, language, updatedAt: new Date().toISOString() }))
                }
                onUpdateSectionOrder={(sectionOrder) =>
                  updateActiveResume((r) => ({ ...r, sectionOrder, updatedAt: new Date().toISOString() }))
                }
                onOpenInspector={() => {
                  setMobileMenuOpen(false);
                  setActiveTab('inspector');
                }}
              />
            </aside>
          </div>
        )}

        {/* Main Workspace Content */}
        <main className="min-w-0 flex-1 p-4 sm:p-6">
          {activeTab === 'builder' && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
              <div className="no-print xl:col-span-6">
                <ResumeEditor
                  resume={activeResume}
                  onChange={(updated) => updateActiveResume(() => updated)}
                  onRunPipeline={handleRunPipeline}
                  isPipelineRunning={isPipelineRunning}
                  onOpenResumeWriter={() => setWriterOpen(true)}
                />
              </div>
              <div className="xl:col-span-6">
                <ResumePreview resume={activeResume} atsReport={atsReport} />
              </div>
            </div>
          )}

          {activeTab === 'jobs' && (
            <JobMatchesView
              resume={activeResume}
              jobs={allJobs}
              onAddCustomJob={(job) => setCustomJobs((prev) => [job, ...prev])}
              onAddKeyword={(kw) => updateActiveResume((r) => addKeywordToResumeSkills(r, kw))}
              onTargetJobInBuilder={(job) => {
                updateActiveResume((r) => ({
                  ...r,
                  targetJob: {
                    title: job.title,
                    company: job.company,
                    description: job.description,
                  },
                  updatedAt: new Date().toISOString(),
                }));
                setActiveTab('builder');
              }}
              onApplyRequiredChange={(change) =>
                updateActiveResume((r) => applyAIRequiredChange(r, change))
              }
            />
          )}

          {activeTab === 'inspector' && (
            <ATSInspectorView
              resume={activeResume}
              atsReport={atsReport}
              onAddKeyword={(kw) => updateActiveResume((r) => addKeywordToResumeSkills(r, kw))}
              onRunAuditAgent={() => handleRunSingleAgent('ats_auditor')}
              isAuditRunning={agentStates.ats_auditor.status === 'running'}
              onGoToTargetJob={() => setActiveTab('builder')}
              onOpenWritingGuide={() => setGuideOpen(true)}
            />
          )}

          {activeTab === 'agents' && (
            <AgentStudioView
              resume={activeResume}
              jobs={allJobs}
              atsScore={atsReport.overallScore}
              agentStates={agentStates}
              isPipelineRunning={isPipelineRunning}
              pipelineError={pipelineError}
              onRunPipeline={handleRunPipeline}
              onRunSingleAgent={(agent) => handleRunSingleAgent(agent)}
              onOpenResumeWriter={() => setWriterOpen(true)}
              onUpdateTargetJob={(targetJob) =>
                updateActiveResume((r) => ({
                  ...r,
                  targetJob,
                  updatedAt: new Date().toISOString(),
                }))
              }
              onAddSkill={(kw) => updateActiveResume((r) => addKeywordToResumeSkills(r, kw))}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onAcceptProposal={(proposalId) =>
                updateActiveResume((r) => applyRewriteProposal(r, proposalId))
              }
              onDismissProposal={(proposalId) =>
                updateActiveResume((r) => {
                  if (!r.agentReport) return r;
                  return {
                    ...r,
                    agentReport: {
                      ...r.agentReport,
                      rewriteProposals: r.agentReport.rewriteProposals.map((p) =>
                        p.id === proposalId ? { ...p, status: 'dismissed' as const } : p,
                      ),
                    },
                  };
                })
              }
              onAcceptAllPending={() =>
                updateActiveResume((r) => {
                  if (!r.agentReport) return r;
                  let updated = r;
                  for (const prop of r.agentReport.rewriteProposals) {
                    if (prop.status === 'pending') {
                      updated = applyRewriteProposal(updated, prop.id);
                    }
                  }
                  return updated;
                })
              }
            />
          )}

          {activeTab === 'cover-letter' && (
            <CoverLetterView
              resume={activeResume}
              onUpdateCoverLetter={(coverLetter) =>
                updateActiveResume((r) => ({
                  ...r,
                  coverLetter,
                  updatedAt: new Date().toISOString(),
                }))
              }
              onRegenerateCoverLetter={(tone) => handleRunSingleAgent('pitch_architect', tone)}
              isGenerating={agentStates.pitch_architect.status === 'running'}
            />
          )}
        </main>
      </div>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={handleImportedResume}
      />
      <WritingGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
      />
      <ResumeWriterModal
        open={writerOpen}
        resume={activeResume}
        onClose={() => setWriterOpen(false)}
        onSyncParsedResume={(parsed) => {
          const merged = mergeParsedResumeIntoDocument(activeResume, parsed);
          updateActiveResume(() => merged);
          return merged;
        }}
        onApplyDraft={(draft, sections) =>
          updateActiveResume((r) => applyAIResumeDraft(r, draft, sections))
        }
      />
    </div>
  );
}
