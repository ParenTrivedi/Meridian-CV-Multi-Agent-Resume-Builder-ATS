import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { WorkspaceSidebar } from './components/WorkspaceSidebar';
import { ResumeEditor } from './components/ResumeEditor';
import { ResumePreview } from './components/ResumePreview';
import { ATSInspectorView } from './components/ATSInspectorView';
import {
  AgentStudioView,
  type AgentExecutionState,
  type AgentId,
} from './components/AgentStudioView';
import { CoverLetterView } from './components/CoverLetterView';
import { ImportModal, type ImportNextAction } from './components/ImportModal';
import { WritingGuideModal } from './components/WritingGuideModal';
import { JobMatchesView } from './components/JobMatchesView';
import { ResumeWriterModal } from './components/ResumeWriterModal';
import { VersionHistoryModal } from './components/VersionHistoryModal';
import {
  PrivacyControlsModal,
  type FullWorkspaceBackup,
} from './components/PrivacyControlsModal';
import { ApplicationsView } from './components/ApplicationsView';
import { CareerHubView } from './components/CareerHubView';
import { SEED_RESUMES, createBlankResume } from './data/seedResumes';
import { SEED_JOB_LISTINGS } from './data/jobListings';
import {
  auth,
  signInWithGooglePopup,
  signOutFirebase,
  testConnection,
} from './firebase';
import type {
  AIAtsAuditResult,
  CareerAdvisorResult,
  CareerDevelopmentState,
  CoverLetterData,
  JDStrategyResult,
  JobApplication,
  JobListing,
  QualityAuditResult,
  RecruiterSimulationResult,
  ResumeDocument,
  ResumeVersionSnapshot,
  RewriteProposal,
  SourceFileMeta,
  TechnicalReviewResult,
} from './types/resume';
import {
  addKeywordToResumeSkills,
  applyAIRequiredChange,
  applyAIResumeDraft,
  applyRewriteProposal,
  evaluateResumeATS,
  promoteFactsToMaster,
  syncMasterIntoDerived,
} from './utils/atsEngine';
import {
  deleteAllUserDataFromCloud,
  deleteApplicationFromCloud,
  deleteResumeFromCloud,
  loadCloudWorkspace,
  saveApplicationToCloud,
  saveCareerHubToCloud,
  saveJobToCloud,
  saveResumeToCloud,
  saveVersionToCloud,
} from './utils/cloudSync';
import { downloadResumeDocx } from './utils/docxExport';
import { mergeParsedResumeIntoDocument } from './utils/fileUpload';
import { clearAllRawFileBlobs, saveRawFileBlob } from './utils/rawFileStore';

const STORAGE_RESUMES_KEY = 'meridian_cv_resumes_v1';
const STORAGE_ACTIVE_ID_KEY = 'meridian_cv_active_id_v1';
const STORAGE_CUSTOM_JOBS_KEY = 'meridian_cv_custom_jobs_v1';
const STORAGE_VERSIONS_KEY = 'meridian_cv_versions_v1';
const STORAGE_APPLICATIONS_KEY = 'meridian_cv_applications_v1';
const STORAGE_CAREER_HUB_KEY = 'meridian_cv_career_hub_v1';

const INITIAL_AGENT_STATES: Record<AgentId, AgentExecutionState> = {
  jd_strategist: { status: 'idle' },
  ats_auditor: { status: 'idle' },
  recruiter_simulator: { status: 'idle' },
  technical_reviewer: { status: 'idle' },
  impact_writer: { status: 'idle' },
  career_advisor: { status: 'idle' },
  pitch_architect: { status: 'idle' },
  quality_auditor: { status: 'idle' },
};

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      return JSON.parse(raw) as T;
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function loadInitialResumes(): ResumeDocument[] {
  const loaded = loadJsonStorage<ResumeDocument[]>(STORAGE_RESUMES_KEY, []);
  if (Array.isArray(loaded) && loaded.length > 0) {
    if (!loaded.some((r) => r.isMaster)) {
      return loaded.map((r, i) => (i === 0 ? { ...r, isMaster: true } : r));
    }
    return loaded;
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

export default function App() {
  const [resumes, setResumes] = useState<ResumeDocument[]>(loadInitialResumes);
  const [activeId, setActiveId] = useState<string>(() => loadInitialActiveId(resumes));
  const [customJobs, setCustomJobs] = useState<JobListing[]>(() =>
    loadJsonStorage<JobListing[]>(STORAGE_CUSTOM_JOBS_KEY, []),
  );
  const [versions, setVersions] = useState<ResumeVersionSnapshot[]>(() =>
    loadJsonStorage<ResumeVersionSnapshot[]>(STORAGE_VERSIONS_KEY, []),
  );
  const [applications, setApplications] = useState<JobApplication[]>(() =>
    loadJsonStorage<JobApplication[]>(STORAGE_APPLICATIONS_KEY, []),
  );
  const [careerHub, setCareerHub] = useState<CareerDevelopmentState>(() =>
    loadJsonStorage<CareerDevelopmentState>(STORAGE_CAREER_HUB_KEY, {
      id: 'default',
      updatedAt: new Date().toISOString(),
    }),
  );

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('builder');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [writerOpen, setWriterOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const cloudHydratedRef = useRef(false);

  const [agentStates, setAgentStates] = useState<Record<AgentId, AgentExecutionState>>(
    INITIAL_AGENT_STATES,
  );
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [pipelineError, setPipelineError] = useState<string | null>(null);

  // Persist locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RESUMES_KEY, JSON.stringify(resumes));
      localStorage.setItem(STORAGE_ACTIVE_ID_KEY, activeId);
    } catch {
      // ignore quota
    }
  }, [resumes, activeId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM_JOBS_KEY, JSON.stringify(customJobs));
    } catch {
      // ignore
    }
  }, [customJobs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_VERSIONS_KEY, JSON.stringify(versions));
    } catch {
      // ignore
    }
  }, [versions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_APPLICATIONS_KEY, JSON.stringify(applications));
    } catch {
      // ignore
    }
  }, [applications]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CAREER_HUB_KEY, JSON.stringify(careerHub));
    } catch {
      // ignore
    }
  }, [careerHub]);

  // Firebase connectivity + auth hydration
  useEffect(() => {
    testConnection().catch(() => {
      // non-fatal during local session
    });

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        cloudHydratedRef.current = false;
        return;
      }
      setCloudSyncing(true);
      setCloudError(null);
      try {
        const cloud = await loadCloudWorkspace(user.uid);
        if (cloud.resumes.length > 0) {
          setResumes(cloud.resumes);
          setActiveId((prev) =>
            cloud.resumes.some((r) => r.id === prev) ? prev : cloud.resumes[0].id,
          );
        } else {
          // Seed user's initial resumes into Firestore on first sign-in
          for (const r of resumes) {
            await saveResumeToCloud(user.uid, r);
          }
        }
        if (cloud.versions.length > 0) setVersions(cloud.versions);
        if (cloud.jobs.length > 0) setCustomJobs(cloud.jobs);
        if (cloud.applications.length > 0) setApplications(cloud.applications);
        if (cloud.careerHub) setCareerHub(cloud.careerHub);
        cloudHydratedRef.current = true;
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Unable to sync with Firestore.');
      } finally {
        setCloudSyncing(false);
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced cloud sync for active resume edits when signed in
  const activeResume = useMemo(
    () => resumes.find((r) => r.id === activeId) ?? resumes[0],
    [resumes, activeId],
  );

  useEffect(() => {
    if (!firebaseUser || !cloudHydratedRef.current || !activeResume) return;
    const timer = setTimeout(() => {
      saveResumeToCloud(firebaseUser.uid, activeResume).catch((err) => {
        setCloudError(err instanceof Error ? err.message : 'Failed to sync resume.');
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [firebaseUser, activeResume]);

  const masterResume = useMemo(
    () => resumes.find((r) => r.isMaster) ?? resumes[0],
    [resumes],
  );

  const allJobs = useMemo(() => {
    const map = new Map<string, JobListing>();
    for (const j of customJobs) map.set(j.id, j);
    for (const j of SEED_JOB_LISTINGS) {
      if (!map.has(j.id)) map.set(j.id, j);
    }
    return Array.from(map.values());
  }, [customJobs]);

  const atsReport = useMemo(() => evaluateResumeATS(activeResume), [activeResume]);

  const activeVersions = useMemo(
    () => versions.filter((v) => v.resumeId === activeResume.id),
    [versions, activeResume.id],
  );

  const dueRemindersCount = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return applications.filter(
      (a) => a.followUpDate && !a.reminderCompleted && a.followUpDate <= today,
    ).length;
  }, [applications]);

  const createVersionSnapshot = (
    target: ResumeDocument,
    label: string,
    trigger: ResumeVersionSnapshot['trigger'],
  ) => {
    const score = evaluateResumeATS(target).overallScore;
    const snap: ResumeVersionSnapshot = {
      id: `ver-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      resumeId: target.id,
      label,
      trigger,
      atsScore: score,
      snapshot: structuredClone(target),
      createdAt: new Date().toISOString(),
    };
    setVersions((prev) => [snap, ...prev].slice(0, 60));
    if (firebaseUser) {
      saveVersionToCloud(firebaseUser.uid, snap).catch(() => {});
    }
    return snap;
  };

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
    if (firebaseUser) saveResumeToCloud(firebaseUser.uid, next).catch(() => {});
  };

  const handleDuplicateResume = (id: string) => {
    const source = resumes.find((r) => r.id === id);
    if (!source) return;
    const copy: ResumeDocument = {
      ...structuredClone(source),
      id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isMaster: false,
      derivedFromMasterId: masterResume?.id,
      profileTitle: `${source.profileTitle || 'Resume'} (Copy)`,
      updatedAt: new Date().toISOString(),
    };
    setResumes((prev) => [copy, ...prev]);
    setActiveId(copy.id);
    if (firebaseUser) saveResumeToCloud(firebaseUser.uid, copy).catch(() => {});
  };

  const handleDeleteResume = (id: string) => {
    if (resumes.length <= 1) return;
    const filtered = resumes.filter((r) => r.id !== id);
    setResumes(filtered);
    if (activeId === id) {
      setActiveId(filtered[0].id);
    }
    if (firebaseUser) deleteResumeFromCloud(firebaseUser.uid, id).catch(() => {});
  };

  const handleSetMasterResume = (id: string) => {
    setResumes((prev) =>
      prev.map((r) => ({
        ...r,
        isMaster: r.id === id,
        updatedAt: r.id === id || r.isMaster ? new Date().toISOString() : r.updatedAt,
      })),
    );
  };

  const handleSyncFromMaster = () => {
    if (!masterResume || activeResume.isMaster) return;
    createVersionSnapshot(activeResume, 'Pre-Master Sync Backup', 'master-sync');
    updateActiveResume((r) => syncMasterIntoDerived(r, masterResume));
  };

  const handlePushToMaster = () => {
    if (!masterResume || activeResume.isMaster) return;
    createVersionSnapshot(masterResume, `Before Merge from ${activeResume.profileTitle}`, 'master-sync');
    const updatedMaster = promoteFactsToMaster(masterResume, activeResume);
    setResumes((prev) => prev.map((r) => (r.id === masterResume.id ? updatedMaster : r)));
  };

  const handleRestoreVersion = (snap: ResumeVersionSnapshot) => {
    createVersionSnapshot(activeResume, 'Pre-Restore Backup', 'pre-restore');
    const restored: ResumeDocument = {
      ...structuredClone(snap.snapshot),
      id: activeResume.id,
      updatedAt: new Date().toISOString(),
    };
    updateActiveResume(() => restored);
    setVersionsOpen(false);
  };

  const handleImportedResume = async (
    parsed: Partial<ResumeDocument>,
    nextAction: ImportNextAction = 'builder',
    rawFile?: { file: File; sourceFileMeta: SourceFileMeta },
  ) => {
    const base = createBlankResume(parsed.profileTitle || parsed.contact?.fullName || 'Imported Resume');
    if (rawFile) {
      try {
        await saveRawFileBlob(base.id, rawFile.file);
      } catch {
        // ignore storage restrictions
      }
    }
    const merged = mergeParsedResumeIntoDocument(base, parsed, rawFile?.sourceFileMeta);
    setResumes((prev) => [merged, ...prev]);
    setActiveId(merged.id);
    createVersionSnapshot(merged, 'Initial Import', 'import');
    if (firebaseUser) saveResumeToCloud(firebaseUser.uid, merged).catch(() => {});
    if (nextAction === 'review') {
      setActiveTab('agents');
    } else if (nextAction === 'writer') {
      setActiveTab('builder');
      setWriterOpen(true);
    } else {
      setActiveTab('builder');
    }
  };

  const handleExportDocx = async () => {
    setExportingDocx(true);
    try {
      await downloadResumeDocx(activeResume);
    } finally {
      setExportingDocx(false);
    }
  };

  const handleAddCustomJob = (job: JobListing) => {
    setCustomJobs((prev) => [job, ...prev]);
    if (firebaseUser) saveJobToCloud(firebaseUser.uid, job).catch(() => {});
  };

  const handleAddLiveJobs = (discovered: JobListing[]) => {
    setCustomJobs((prev) => [...discovered, ...prev]);
    if (firebaseUser) {
      for (const job of discovered) {
        saveJobToCloud(firebaseUser.uid, job).catch(() => {});
      }
    }
  };

  const handleTrackApplication = (job: JobListing, matchScore: number) => {
    const existing = applications.find((a) => a.jobId === job.id);
    if (existing) {
      setActiveTab('tracker');
      return;
    }
    const now = new Date().toISOString();
    const followUp = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
    const created: JobApplication = {
      id: `app-${Date.now()}`,
      jobId: job.id,
      jobTitle: job.title,
      company: job.company,
      location: job.location,
      salaryRange: job.salaryRange,
      status: 'Applied',
      matchScore,
      appliedDate: now.slice(0, 10),
      followUpDate: followUp,
      reminderNote: `Follow up with ${job.company} recruiting team`,
      reminderCompleted: false,
      attachedResumeId: activeResume.id,
      attachedResumeTitle: activeResume.profileTitle,
      attachedVersionId: activeVersions[0]?.id,
      attachedVersionLabel: activeVersions[0]?.label,
      notes: '',
      createdAt: now,
      updatedAt: now,
    };
    setApplications((prev) => [created, ...prev]);
    if (firebaseUser) saveApplicationToCloud(firebaseUser.uid, created).catch(() => {});
    setActiveTab('tracker');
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
      recruiter_simulator: { status: 'idle' },
      technical_reviewer: { status: 'idle' },
      impact_writer: { status: 'idle' },
      career_advisor: { status: 'idle' },
      pitch_architect: { status: 'idle' },
      quality_auditor: { status: 'idle' },
    });

    const targetResumeId = activeResume.id;

    try {
      const response = await fetch('/api/agents/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resume: activeResume,
          masterResume: masterResume && masterResume.id !== activeResume.id ? masterResume : undefined,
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
              if (agent === 'recruiter_simulator') {
                return {
                  ...r,
                  agentReport: {
                    ...existingReport,
                    recruiterSimulation: data.payload as RecruiterSimulationResult,
                  },
                };
              }
              if (agent === 'technical_reviewer') {
                return {
                  ...r,
                  agentReport: {
                    ...existingReport,
                    technicalReview: data.payload as TechnicalReviewResult,
                  },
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
              if (agent === 'career_advisor') {
                return {
                  ...r,
                  agentReport: {
                    ...existingReport,
                    careerAdvisor: data.payload as CareerAdvisorResult,
                  },
                };
              }
              if (agent === 'pitch_architect') {
                return {
                  ...r,
                  coverLetter: data.payload as CoverLetterData,
                };
              }
              if (agent === 'quality_auditor') {
                return {
                  ...r,
                  agentReport: {
                    ...existingReport,
                    qualityAudit: data.payload as QualityAuditResult,
                  },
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
          masterResume: masterResume && masterResume.id !== activeResume.id ? masterResume : undefined,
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
          const stamp = { ...existingReport, runAt: new Date().toISOString() };
          if (agent === 'jd_strategist') {
            return { ...r, agentReport: { ...stamp, jdStrategy: data.payload as JDStrategyResult } };
          }
          if (agent === 'ats_auditor') {
            return { ...r, agentReport: { ...stamp, atsAudit: data.payload as AIAtsAuditResult } };
          }
          if (agent === 'recruiter_simulator') {
            return {
              ...r,
              agentReport: { ...stamp, recruiterSimulation: data.payload as RecruiterSimulationResult },
            };
          }
          if (agent === 'technical_reviewer') {
            return {
              ...r,
              agentReport: { ...stamp, technicalReview: data.payload as TechnicalReviewResult },
            };
          }
          if (agent === 'impact_writer') {
            return { ...r, agentReport: { ...stamp, rewriteProposals: data.payload as RewriteProposal[] } };
          }
          if (agent === 'career_advisor') {
            return { ...r, agentReport: { ...stamp, careerAdvisor: data.payload as CareerAdvisorResult } };
          }
          if (agent === 'pitch_architect') {
            return { ...r, coverLetter: data.payload as CoverLetterData };
          }
          if (agent === 'quality_auditor') {
            return { ...r, agentReport: { ...stamp, qualityAudit: data.payload as QualityAuditResult } };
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

  const handleRestoreBackup = (backup: FullWorkspaceBackup) => {
    setResumes(backup.resumes);
    setActiveId(backup.resumes[0].id);
    if (Array.isArray(backup.versions)) setVersions(backup.versions);
    if (Array.isArray(backup.customJobs)) setCustomJobs(backup.customJobs);
    if (Array.isArray(backup.applications)) setApplications(backup.applications);
    if (backup.careerHub) setCareerHub(backup.careerHub);
  };

  const handleDeleteAllData = async () => {
    if (firebaseUser) {
      await deleteAllUserDataFromCloud(firebaseUser.uid);
    }
    await clearAllRawFileBlobs().catch(() => {});
    localStorage.removeItem(STORAGE_RESUMES_KEY);
    localStorage.removeItem(STORAGE_ACTIVE_ID_KEY);
    localStorage.removeItem(STORAGE_CUSTOM_JOBS_KEY);
    localStorage.removeItem(STORAGE_VERSIONS_KEY);
    localStorage.removeItem(STORAGE_APPLICATIONS_KEY);
    localStorage.removeItem(STORAGE_CAREER_HUB_KEY);

    const fresh = createBlankResume('Master Career Profile');
    fresh.isMaster = true;
    setResumes([fresh]);
    setActiveId(fresh.id);
    setVersions([]);
    setCustomJobs([]);
    setApplications([]);
    setCareerHub({ id: 'default', updatedAt: new Date().toISOString() });
  };

  const sidebarProps = {
    resumes,
    activeResume,
    atsReport,
    versionCount: activeVersions.length,
    userEmail: firebaseUser?.email ?? null,
    cloudSyncing,
    cloudError,
    onSignInGoogle: () => {
      setCloudError(null);
      signInWithGooglePopup().catch((err) => {
        setCloudError(err instanceof Error ? err.message : 'Google sign-in failed.');
      });
    },
    onSignOut: () => {
      signOutFirebase().catch(() => {});
    },
    onSelectResume: handleSelectResume,
    onCreateResume: handleCreateResume,
    onDuplicateResume: handleDuplicateResume,
    onDeleteResume: handleDeleteResume,
    onSetMasterResume: handleSetMasterResume,
    onSyncFromMaster: handleSyncFromMaster,
    onPushToMaster: handlePushToMaster,
    onOpenImport: () => setImportOpen(true),
    onOpenVersions: () => setVersionsOpen(true),
    onOpenPrivacy: () => setPrivacyOpen(true),
    onUpdateTemplate: (template: ResumeDocument['template']) =>
      updateActiveResume((r) => ({ ...r, template, updatedAt: new Date().toISOString() })),
    onUpdateAccent: (accentColor: ResumeDocument['accentColor']) =>
      updateActiveResume((r) => ({ ...r, accentColor, updatedAt: new Date().toISOString() })),
    onUpdateLanguage: (language: ResumeDocument['language']) =>
      updateActiveResume((r) => ({ ...r, language, updatedAt: new Date().toISOString() })),
    onUpdateSectionOrder: (sectionOrder: ResumeDocument['sectionOrder']) =>
      updateActiveResume((r) => ({ ...r, sectionOrder, updatedAt: new Date().toISOString() })),
    onOpenInspector: () => setActiveTab('inspector'),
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
        onExportDocx={handleExportDocx}
        exportingDocx={exportingDocx}
        dueRemindersCount={dueRemindersCount}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
      />

      <div className="mx-auto flex max-w-[1440px]">
        <aside
          aria-label="Workspace controls"
          className="no-print hidden w-[272px] shrink-0 border-r border-slate-200 bg-slate-50/70 lg:block"
        >
          <WorkspaceSidebar {...sidebarProps} />
        </aside>

        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 h-full w-72 overflow-y-auto bg-slate-50 shadow-xl">
              <WorkspaceSidebar
                {...sidebarProps}
                onOpenImport={() => {
                  setMobileMenuOpen(false);
                  setImportOpen(true);
                }}
                onOpenVersions={() => {
                  setMobileMenuOpen(false);
                  setVersionsOpen(true);
                }}
                onOpenPrivacy={() => {
                  setMobileMenuOpen(false);
                  setPrivacyOpen(true);
                }}
                onOpenInspector={() => {
                  setMobileMenuOpen(false);
                  setActiveTab('inspector');
                }}
              />
            </aside>
          </div>
        )}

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
              trackedJobIds={applications.map((a) => a.jobId).filter(Boolean) as string[]}
              onAddCustomJob={handleAddCustomJob}
              onAddLiveJobs={handleAddLiveJobs}
              onAddKeyword={(kw) => updateActiveResume((r) => addKeywordToResumeSkills(r, kw))}
              onTargetJobInBuilder={(job) => {
                updateActiveResume((r) => ({
                  ...r,
                  targetJob: {
                    ...r.targetJob,
                    title: job.title,
                    company: job.company,
                    description: job.description,
                  },
                  updatedAt: new Date().toISOString(),
                }));
                setActiveTab('builder');
              }}
              onDecodeJobInStudio={(job) => {
                updateActiveResume((r) => ({
                  ...r,
                  targetJob: {
                    ...r.targetJob,
                    title: job.title,
                    company: job.company,
                    description: job.description,
                  },
                  updatedAt: new Date().toISOString(),
                }));
                setActiveTab('agents');
              }}
              onApplyRequiredChange={(change) => {
                createVersionSnapshot(activeResume, `Pre-Job Fix (${change.title})`, 'ai-rewrite');
                updateActiveResume((r) => applyAIRequiredChange(r, change));
              }}
              onTrackApplication={handleTrackApplication}
            />
          )}

          {activeTab === 'tracker' && (
            <ApplicationsView
              applications={applications}
              resumes={resumes}
              versions={versions}
              onAddApplication={(app) => {
                setApplications((prev) => [app, ...prev]);
                if (firebaseUser) saveApplicationToCloud(firebaseUser.uid, app).catch(() => {});
              }}
              onUpdateApplication={(id, patch) => {
                setApplications((prev) =>
                  prev.map((a) => {
                    if (a.id !== id) return a;
                    const updated = { ...a, ...patch, updatedAt: new Date().toISOString() };
                    if (firebaseUser) saveApplicationToCloud(firebaseUser.uid, updated).catch(() => {});
                    return updated;
                  }),
                );
              }}
              onDeleteApplication={(id) => {
                setApplications((prev) => prev.filter((a) => a.id !== id));
                if (firebaseUser) deleteApplicationFromCloud(firebaseUser.uid, id).catch(() => {});
              }}
              onDecodeInStudio={(app) => {
                const matchedJob = app.jobId ? allJobs.find((j) => j.id === app.jobId) : undefined;
                updateActiveResume((r) => ({
                  ...r,
                  targetJob: {
                    ...r.targetJob,
                    title: matchedJob?.title || app.jobTitle,
                    company: matchedJob?.company || app.company,
                    description: matchedJob?.description || r.targetJob.description,
                  },
                  updatedAt: new Date().toISOString(),
                }));
                setActiveTab('agents');
              }}
            />
          )}

          {activeTab === 'inspector' && (
            <ATSInspectorView
              resume={activeResume}
              atsReport={atsReport}
              jobs={allJobs}
              onAddKeyword={(kw) => updateActiveResume((r) => addKeywordToResumeSkills(r, kw))}
              onUpdateTargetJob={(targetJob) =>
                updateActiveResume((r) => ({
                  ...r,
                  targetJob,
                  updatedAt: new Date().toISOString(),
                }))
              }
              onDecodeJd={() => handleRunSingleAgent('jd_strategist')}
              isDecodingJd={agentStates.jd_strategist.status === 'running'}
              onRunAuditAgent={() => handleRunSingleAgent('ats_auditor')}
              onRunQualityAuditor={() => handleRunSingleAgent('quality_auditor')}
              isAuditRunning={agentStates.ats_auditor.status === 'running'}
              isQualityRunning={agentStates.quality_auditor.status === 'running'}
              onGoToTargetJob={() => setActiveTab('builder')}
              onOpenWritingGuide={() => setGuideOpen(true)}
            />
          )}

          {activeTab === 'agents' && (
            <AgentStudioView
              resume={activeResume}
              masterResume={masterResume}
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
              onAddLiveJobs={handleAddLiveJobs}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onUpdateProposalText={(proposalId, proposedText) =>
                updateActiveResume((r) => {
                  if (!r.agentReport) return r;
                  return {
                    ...r,
                    agentReport: {
                      ...r.agentReport,
                      rewriteProposals: r.agentReport.rewriteProposals.map((p) =>
                        p.id === proposalId ? { ...p, proposedText, editedManually: true } : p,
                      ),
                    },
                  };
                })
              }
              onAcceptProposal={(proposalId) => {
                createVersionSnapshot(activeResume, 'Before AI Rewrite Accept', 'ai-rewrite');
                updateActiveResume((r) => applyRewriteProposal(r, proposalId));
              }}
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
              onAcceptAllPending={() => {
                createVersionSnapshot(activeResume, 'Before Accept All AI Rewrites', 'ai-rewrite');
                updateActiveResume((r) => {
                  if (!r.agentReport) return r;
                  let updated = r;
                  for (const prop of r.agentReport.rewriteProposals) {
                    if (prop.status === 'pending') {
                      updated = applyRewriteProposal(updated, prop.id);
                    }
                  }
                  return updated;
                });
              }}
            />
          )}

          {activeTab === 'cover-letter' && (
            <CoverLetterView
              resume={activeResume}
              jobs={allJobs}
              onUpdateCoverLetter={(coverLetter) =>
                updateActiveResume((r) => ({
                  ...r,
                  coverLetter,
                  updatedAt: new Date().toISOString(),
                }))
              }
              onUpdateTargetJob={(targetJob) =>
                updateActiveResume((r) => ({
                  ...r,
                  targetJob,
                  updatedAt: new Date().toISOString(),
                }))
              }
              onUpdateCandidateName={(fullName) =>
                updateActiveResume((r) => ({
                  ...r,
                  contact: { ...r.contact, fullName },
                  updatedAt: new Date().toISOString(),
                }))
              }
              onRegenerateCoverLetter={(tone) => handleRunSingleAgent('pitch_architect', tone)}
              isGenerating={agentStates.pitch_architect.status === 'running'}
            />
          )}

          {activeTab === 'career-hub' && (
            <CareerHubView
              resume={activeResume}
              atsReport={atsReport}
              careerHub={careerHub}
              jobs={allJobs}
              onUpdateCareerHub={(patch) => {
                const updated: CareerDevelopmentState = {
                  ...careerHub,
                  ...patch,
                  updatedAt: new Date().toISOString(),
                };
                setCareerHub(updated);
                if (firebaseUser) saveCareerHubToCloud(firebaseUser.uid, updated).catch(() => {});
              }}
              onUpdateTargetJob={(targetJob) =>
                updateActiveResume((r) => ({
                  ...r,
                  targetJob,
                  updatedAt: new Date().toISOString(),
                }))
              }
              onAddLiveJobs={handleAddLiveJobs}
              onOpenAgentStudio={() => setActiveTab('agents')}
            />
          )}
        </main>
      </div>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={handleImportedResume}
      />
      <WritingGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
      <ResumeWriterModal
        open={writerOpen}
        resume={activeResume}
        onClose={() => setWriterOpen(false)}
        onSyncParsedResume={(parsed, sourceFileMeta) => {
          const merged = mergeParsedResumeIntoDocument(activeResume, parsed, sourceFileMeta);
          updateActiveResume(() => merged);
          return merged;
        }}
        onApplyDraft={(draft, sections) => {
          createVersionSnapshot(activeResume, 'Before AI Writer Draft', 'ai-rewrite');
          updateActiveResume((r) => applyAIResumeDraft(r, draft, sections));
        }}
      />
      <VersionHistoryModal
        open={versionsOpen}
        resume={activeResume}
        atsScore={atsReport.overallScore}
        versions={versions}
        onClose={() => setVersionsOpen(false)}
        onCreateSnapshot={(label, trigger) => createVersionSnapshot(activeResume, label, trigger)}
        onRestoreVersion={handleRestoreVersion}
      />
      <PrivacyControlsModal
        open={privacyOpen}
        userEmail={firebaseUser?.email ?? null}
        resumes={resumes}
        versions={versions}
        customJobs={customJobs}
        applications={applications}
        careerHub={careerHub}
        onClose={() => setPrivacyOpen(false)}
        onRestoreBackup={handleRestoreBackup}
        onDeleteAllData={handleDeleteAllData}
      />
    </div>
  );
}
