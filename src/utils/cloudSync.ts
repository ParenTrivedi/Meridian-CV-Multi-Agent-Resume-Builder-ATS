import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  CareerDevelopmentState,
  JobApplication,
  JobListing,
  ResumeDocument,
  ResumeVersionSnapshot,
} from '../types/resume';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    if (value instanceof Timestamp) return value;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function clampString(val: string | undefined, max: number): string {
  return (val ?? '').slice(0, max);
}

function toIsoString(ts: unknown, fallback?: string): string {
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts === 'string') return ts;
  return fallback || new Date().toISOString();
}

export async function ensureUserAccountDoc(user: User, masterResumeId?: string): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: clampString(user.email || 'user@example.com', 254),
        displayName: clampString(user.displayName || '', 160),
        ...(masterResumeId ? { masterResumeId: sanitizeId(masterResumeId) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (masterResumeId && snap.data()?.masterResumeId !== masterResumeId) {
      await updateDoc(ref, {
        masterResumeId: sanitizeId(masterResumeId),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveResumeToCloud(uid: string, resume: ResumeDocument): Promise<void> {
  const id = sanitizeId(resume.id);
  const path = `users/${uid}/resumes/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'resumes', id);
    const existingSnap = await getDoc(ref);

    const basePayload = stripUndefinedDeep({
      profileTitle: clampString(resume.profileTitle || 'Untitled Resume', 200),
      isMaster: Boolean(resume.isMaster),
      ...(resume.derivedFromMasterId
        ? { derivedFromMasterId: sanitizeId(resume.derivedFromMasterId) }
        : {}),
      ...(resume.syncedAt ? { syncedAt: clampString(resume.syncedAt, 64) } : {}),
      template: resume.template,
      accentColor: resume.accentColor,
      language: resume.language ?? 'en',
      sectionOrder: resume.sectionOrder ?? 'skills-first',
      contact: resume.contact,
      summary: clampString(resume.summary, 5000),
      experience: resume.experience.slice(0, 40),
      projects: resume.projects.slice(0, 40),
      education: resume.education.slice(0, 20),
      skills: resume.skills.slice(0, 30),
      certifications: resume.certifications.slice(0, 40),
      targetJob: resume.targetJob,
      ...(resume.agentReport ? { agentReport: resume.agentReport } : {}),
      ...(resume.coverLetter ? { coverLetter: resume.coverLetter } : {}),
      ...(resume.academicExtras ? { academicExtras: resume.academicExtras } : {}),
      ...(resume.sourceFileMeta ? { sourceFileMeta: resume.sourceFileMeta } : {}),
      updatedAt: serverTimestamp(),
    });

    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id,
        ownerId: uid,
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, basePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteResumeFromCloud(uid: string, resumeId: string): Promise<void> {
  const id = sanitizeId(resumeId);
  const path = `users/${uid}/resumes/${id}`;
  try {
    const versionsRef = collection(db, 'users', uid, 'resumes', id, 'versions');
    const verSnaps = await getDocs(query(versionsRef, where('ownerId', '==', uid), limit(50)));
    const batch = writeBatch(db);
    verSnaps.forEach((v) => batch.delete(v.ref));
    batch.delete(doc(db, 'users', uid, 'resumes', id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadUserResumesFromCloud(uid: string): Promise<ResumeDocument[]> {
  const path = `users/${uid}/resumes`;
  try {
    const q = query(collection(db, 'users', uid, 'resumes'), where('ownerId', '==', uid), limit(50));
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        profileTitle: data.profileTitle ?? 'Untitled Resume',
        isMaster: Boolean(data.isMaster),
        derivedFromMasterId: data.derivedFromMasterId,
        syncedAt: data.syncedAt,
        template: data.template ?? 'modern',
        accentColor: data.accentColor ?? 'cobalt',
        language: data.language ?? 'en',
        sectionOrder: data.sectionOrder ?? 'skills-first',
        contact: data.contact,
        summary: data.summary ?? '',
        experience: data.experience ?? [],
        projects: data.projects ?? [],
        education: data.education ?? [],
        skills: data.skills ?? [],
        certifications: data.certifications ?? [],
        targetJob: data.targetJob ?? { title: '', company: '', description: '' },
        agentReport: data.agentReport,
        coverLetter: data.coverLetter,
        academicExtras: data.academicExtras,
        sourceFileMeta: data.sourceFileMeta,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      } as ResumeDocument;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveResumeVersionToCloud(
  uid: string,
  version: ResumeVersionSnapshot,
): Promise<void> {
  const resumeId = sanitizeId(version.resumeId);
  const versionId = sanitizeId(version.id);
  const path = `users/${uid}/resumes/${resumeId}/versions/${versionId}`;
  try {
    const parentRef = doc(db, 'users', uid, 'resumes', resumeId);
    const parentSnap = await getDoc(parentRef);
    if (!parentSnap.exists()) {
      // Ensure parent exists before writing version subcollection
      await saveResumeToCloud(uid, version.snapshot);
    }
    const verRef = doc(db, 'users', uid, 'resumes', resumeId, 'versions', versionId);
    await setDoc(
      verRef,
      stripUndefinedDeep({
        id: versionId,
        ownerId: uid,
        resumeId,
        label: clampString(version.label || 'Snapshot', 200),
        trigger: version.trigger,
        atsScore: Math.max(0, Math.min(100, Math.round(version.atsScore))),
        snapshot: version.snapshot,
        createdAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadResumeVersionsFromCloud(
  uid: string,
  resumeId: string,
): Promise<ResumeVersionSnapshot[]> {
  const id = sanitizeId(resumeId);
  const path = `users/${uid}/resumes/${id}/versions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'resumes', id, 'versions'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snaps = await getDocs(q);
    return snaps.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.id,
          resumeId: data.resumeId,
          label: data.label,
          trigger: data.trigger,
          atsScore: data.atsScore ?? 0,
          snapshot: data.snapshot as ResumeDocument,
          createdAt: toIsoString(data.createdAt),
        } as ResumeVersionSnapshot;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveApplicationToCloud(uid: string, app: JobApplication): Promise<void> {
  const id = sanitizeId(app.id);
  const path = `users/${uid}/applications/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'applications', id);
    const existingSnap = await getDoc(ref);
    const mutable = stripUndefinedDeep({
      status: app.status,
      matchScore: Math.max(0, Math.min(100, Math.round(app.matchScore))),
      ...(app.appliedDate !== undefined ? { appliedDate: clampString(app.appliedDate, 40) } : {}),
      ...(app.followUpDate !== undefined ? { followUpDate: clampString(app.followUpDate, 40) } : {}),
      ...(app.reminderNote !== undefined ? { reminderNote: clampString(app.reminderNote, 500) } : {}),
      ...(app.reminderCompleted !== undefined ? { reminderCompleted: Boolean(app.reminderCompleted) } : {}),
      ...(app.recruiterName !== undefined ? { recruiterName: clampString(app.recruiterName, 160) } : {}),
      ...(app.recruiterEmail !== undefined ? { recruiterEmail: clampString(app.recruiterEmail, 254) } : {}),
      ...(app.recruiterLinkedin !== undefined
        ? { recruiterLinkedin: clampString(app.recruiterLinkedin, 300) }
        : {}),
      ...(app.attachedResumeId !== undefined
        ? { attachedResumeId: clampString(app.attachedResumeId, 128) }
        : {}),
      ...(app.attachedResumeTitle !== undefined
        ? { attachedResumeTitle: clampString(app.attachedResumeTitle, 200) }
        : {}),
      ...(app.attachedVersionId !== undefined
        ? { attachedVersionId: clampString(app.attachedVersionId, 128) }
        : {}),
      ...(app.attachedVersionLabel !== undefined
        ? { attachedVersionLabel: clampString(app.attachedVersionLabel, 200) }
        : {}),
      notes: clampString(app.notes, 4000),
      updatedAt: serverTimestamp(),
    });

    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id,
        ownerId: uid,
        ...(app.jobId ? { jobId: clampString(app.jobId, 128) } : {}),
        jobTitle: clampString(app.jobTitle || 'Role', 200),
        company: clampString(app.company || 'Company', 200),
        ...(app.location ? { location: clampString(app.location, 160) } : {}),
        ...(app.salaryRange ? { salaryRange: clampString(app.salaryRange, 120) } : {}),
        ...mutable,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutable);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteApplicationFromCloud(uid: string, appId: string): Promise<void> {
  const id = sanitizeId(appId);
  const path = `users/${uid}/applications/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'applications', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadApplicationsFromCloud(uid: string): Promise<JobApplication[]> {
  const path = `users/${uid}/applications`;
  try {
    const q = query(
      collection(db, 'users', uid, 'applications'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => {
      const data = d.data();
      return {
        ...data,
        notes: data.notes ?? '',
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      } as JobApplication;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCustomJobToCloud(uid: string, job: JobListing): Promise<void> {
  const id = sanitizeId(job.id);
  const path = `users/${uid}/customJobs/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'customJobs', id);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) return;
    await setDoc(
      ref,
      stripUndefinedDeep({
        id,
        ownerId: uid,
        title: clampString(job.title, 200),
        company: clampString(job.company, 200),
        location: clampString(job.location, 160),
        workMode: job.workMode,
        salaryRange: clampString(job.salaryRange, 120),
        ...(job.experienceLevel ? { experienceLevel: job.experienceLevel } : {}),
        postedAt: clampString(job.postedAt, 80),
        ...(job.sourceUrl ? { sourceUrl: clampString(job.sourceUrl, 500) } : {}),
        description: clampString(job.description, 20000),
        requiredSkills: job.requiredSkills.slice(0, 60),
        preferredSkills: job.preferredSkills.slice(0, 60),
        createdAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadCustomJobsFromCloud(uid: string): Promise<JobListing[]> {
  const path = `users/${uid}/customJobs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'customJobs'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        title: data.title,
        company: data.company,
        location: data.location ?? 'Remote',
        workMode: data.workMode ?? 'Remote',
        salaryRange: data.salaryRange ?? 'Competitive',
        experienceLevel: data.experienceLevel,
        postedAt: data.postedAt ?? 'Saved',
        sourceUrl: data.sourceUrl,
        description: data.description,
        requiredSkills: data.requiredSkills ?? [],
        preferredSkills: data.preferredSkills ?? [],
        isCustom: true,
      } as JobListing;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCareerPlanToCloud(
  uid: string,
  plan: CareerDevelopmentState,
): Promise<void> {
  const id = sanitizeId(plan.id || 'default_plan');
  const path = `users/${uid}/careerPlans/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'careerPlans', id);
    const existingSnap = await getDoc(ref);
    const mutable = stripUndefinedDeep({
      ...(plan.resumeId ? { resumeId: sanitizeId(plan.resumeId) } : {}),
      ...(plan.interviewPrep ? { interviewPrep: plan.interviewPrep } : {}),
      ...(plan.linkedinOptimization ? { linkedinOptimization: plan.linkedinOptimization } : {}),
      ...(plan.portfolio ? { portfolio: plan.portfolio } : {}),
      ...(plan.skillRoadmap ? { skillRoadmap: plan.skillRoadmap } : {}),
      updatedAt: serverTimestamp(),
    });
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id,
        ownerId: uid,
        ...mutable,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutable);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCareerPlansFromCloud(uid: string): Promise<CareerDevelopmentState[]> {
  const path = `users/${uid}/careerPlans`;
  try {
    const q = query(
      collection(db, 'users', uid, 'careerPlans'),
      where('ownerId', '==', uid),
      limit(20),
    );
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        resumeId: data.resumeId,
        interviewPrep: data.interviewPrep,
        linkedinOptimization: data.linkedinOptimization,
        portfolio: data.portfolio,
        skillRoadmap: data.skillRoadmap,
        updatedAt: toIsoString(data.updatedAt),
      } as CareerDevelopmentState;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteAllUserDataFromCloud(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const resumesSnap = await getDocs(
      query(collection(db, 'users', uid, 'resumes'), where('ownerId', '==', uid), limit(50)),
    );
    for (const rDoc of resumesSnap.docs) {
      await deleteResumeFromCloud(uid, rDoc.id);
    }

    const colNames = ['applications', 'customJobs', 'careerPlans'] as const;
    for (const colName of colNames) {
      const snap = await getDocs(
        query(collection(db, 'users', uid, colName), where('ownerId', '==', uid), limit(50)),
      );
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const saveVersionToCloud = saveResumeVersionToCloud;
export const saveJobToCloud = saveCustomJobToCloud;
export const saveCareerHubToCloud = saveCareerPlanToCloud;

export async function loadCloudWorkspace(uid: string): Promise<{
  resumes: ResumeDocument[];
  versions: ResumeVersionSnapshot[];
  jobs: JobListing[];
  applications: JobApplication[];
  careerHub?: CareerDevelopmentState;
}> {
  const [resumes, jobs, applications, careerPlans] = await Promise.all([
    loadUserResumesFromCloud(uid),
    loadCustomJobsFromCloud(uid),
    loadApplicationsFromCloud(uid),
    loadCareerPlansFromCloud(uid),
  ]);

  const versionArrays = await Promise.all(
    resumes.slice(0, 15).map((r) => loadResumeVersionsFromCloud(uid, r.id).catch(() => [])),
  );
  const versions = versionArrays
    .flat()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    resumes,
    versions,
    jobs,
    applications,
    careerHub: careerPlans[0],
  };
}
