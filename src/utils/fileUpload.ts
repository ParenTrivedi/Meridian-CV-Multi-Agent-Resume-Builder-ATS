import type { ResumeDocument, SourceFileMeta } from '../types/resume';
import { saveRawFileBlob } from './rawFileStore';

export interface UploadedFilePayload {
  fileName: string;
  mimeType: string;
  fileBase64?: string;
  text?: string;
}

export async function readUploadedFilePayload(file: File): Promise<UploadedFilePayload> {
  const lower = file.name.toLowerCase();
  if (file.type === 'text/plain' || lower.endsWith('.txt') || lower.endsWith('.md')) {
    const text = await file.text();
    return {
      fileName: file.name,
      mimeType: file.type || 'text/plain',
      text,
    };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });

  const commaIdx = dataUrl.indexOf(',');
  const fileBase64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;

  let mimeType = file.type;
  if (!mimeType) {
    if (lower.endsWith('.docx')) {
      mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    } else if (lower.endsWith('.doc')) {
      mimeType = 'application/msword';
    } else {
      mimeType = 'application/pdf';
    }
  }

  return {
    fileName: file.name,
    mimeType,
    fileBase64,
  };
}

export async function uploadAndParseJobDescription(
  file: File,
): Promise<{ title: string; company: string; description: string }> {
  const payload = await readUploadedFilePayload(file);
  const res = await fetch('/api/agents/parse-jd', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to extract Job Description from uploaded file.');
  }
  return data.parsed as { title: string; company: string; description: string };
}

export async function uploadAndParseResume(
  file: File,
  resumeIdToPreserve?: string,
): Promise<{ parsed: Partial<ResumeDocument>; sourceFileMeta: SourceFileMeta }> {
  const payload = await readUploadedFilePayload(file);
  const res = await fetch('/api/agents/parse-resume', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to parse uploaded resume file.');
  }

  const sourceFileMeta: SourceFileMeta = {
    fileName: file.name,
    mimeType: payload.mimeType,
    sizeBytes: file.size,
    uploadedAt: new Date().toISOString(),
  };

  if (resumeIdToPreserve) {
    try {
      await saveRawFileBlob(resumeIdToPreserve, file);
    } catch {
      // ignore IndexedDB failure in non-browser/restricted environments
    }
  }

  return {
    parsed: data.parsed as Partial<ResumeDocument>,
    sourceFileMeta,
  };
}

export function mergeParsedResumeIntoDocument(
  base: ResumeDocument,
  parsed: Partial<ResumeDocument>,
  sourceFileMeta?: SourceFileMeta,
): ResumeDocument {
  const c = parsed.contact;
  return {
    ...base,
    profileTitle: parsed.profileTitle?.trim() || c?.fullName?.trim() || base.profileTitle,
    contact: {
      fullName: c?.fullName?.trim() ?? '',
      headline: c?.headline?.trim() ?? '',
      email: c?.email?.trim() ?? '',
      phone: c?.phone?.trim() ?? '',
      location: c?.location?.trim() ?? '',
      website: c?.website?.trim() ?? '',
      linkedin: c?.linkedin?.trim() ?? '',
      github: c?.github?.trim() ?? '',
    },
    summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
    experience: parsed.experience?.length
      ? parsed.experience
      : [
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
    projects: parsed.projects ?? [],
    education: parsed.education ?? [],
    skills: parsed.skills?.length
      ? parsed.skills
      : [{ id: `sk-${Date.now()}`, category: 'Core Skills', items: [] }],
    certifications: parsed.certifications ?? [],
    sourceFileMeta: sourceFileMeta ?? base.sourceFileMeta,
    agentReport: undefined,
    coverLetter: undefined,
    updatedAt: new Date().toISOString(),
  };
}
