import { useState } from 'react';
import { Download, Shield, Trash2, Upload, X } from 'lucide-react';
import type {
  CareerDevelopmentState,
  JobApplication,
  JobListing,
  ResumeDocument,
  ResumeVersionSnapshot,
} from '../types/resume';

export interface FullWorkspaceBackup {
  exportedAt: string;
  version: number;
  resumes: ResumeDocument[];
  versions: ResumeVersionSnapshot[];
  customJobs: JobListing[];
  applications: JobApplication[];
  careerHub: CareerDevelopmentState;
}

interface PrivacyControlsModalProps {
  open: boolean;
  userEmail: string | null;
  resumes: ResumeDocument[];
  versions: ResumeVersionSnapshot[];
  customJobs: JobListing[];
  applications: JobApplication[];
  careerHub: CareerDevelopmentState;
  onClose: () => void;
  onRestoreBackup: (backup: FullWorkspaceBackup) => void;
  onDeleteAllData: () => Promise<void>;
}

export function PrivacyControlsModal({
  open,
  userEmail,
  resumes,
  versions,
  customJobs,
  applications,
  careerHub,
  onClose,
  onRestoreBackup,
  onDeleteAllData,
}: PrivacyControlsModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!open) return null;

  const handleExportJsonBackup = () => {
    const payload: FullWorkspaceBackup = {
      exportedAt: new Date().toISOString(),
      version: 2,
      resumes,
      versions,
      customJobs,
      applications,
      careerHub,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian-cv-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMessage('Full workspace JSON backup downloaded.');
    setErrorMessage(null);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FullWorkspaceBackup;
      if (!Array.isArray(parsed.resumes) || parsed.resumes.length === 0) {
        throw new Error('Backup file does not contain valid resume profiles.');
      }
      onRestoreBackup(parsed);
      setStatusMessage(`Restored ${parsed.resumes.length} resume profile(s) from backup.`);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Invalid backup JSON file.');
    }
  };

  const handleConfirmDeleteAll = async () => {
    setDeleting(true);
    setErrorMessage(null);
    try {
      await onDeleteAllData();
      setConfirmDelete(false);
      setStatusMessage('All local, IndexedDB, and cloud records were permanently deleted.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to erase all cloud data.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white p-6 shadow-xl space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <h2 id="privacy-modal-title" className="text-base font-semibold text-slate-900">
              Data Backup, Privacy &amp; Security Controls
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy controls"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-slate-600">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-1">
            <div className="font-semibold text-slate-900">Workspace Storage Summary</div>
            <p>
              {userEmail
                ? `Cloud sync active for ${userEmail} (Firestore private owner rules enforced).`
                : 'Currently storing locally in browser storage. Sign in with Google to sync privately across devices.'}
            </p>
            <p className="font-mono text-[11px] text-slate-500 tabular-nums">
              {resumes.length} profiles · {versions.length} version snapshots · {applications.length}{' '}
              tracked applications · {customJobs.length} custom jobs
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExportJsonBackup}
              className="flex items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span>Export Full JSON Backup</span>
            </button>

            <label
              htmlFor="restore-json-backup-input"
              className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span>Import JSON Backup</span>
              <input
                id="restore-json-backup-input"
                type="file"
                accept=".json,application/json"
                onChange={handleImportBackup}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {statusMessage && (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {errorMessage}
          </div>
        )}

        <div className="border-t border-slate-200 pt-4">
          <div className="text-xs font-semibold text-red-800">Danger Zone</div>
          <p className="mt-1 text-xs text-slate-600">
            Permanently erase all saved resumes, raw uploaded files, version snapshots, tracked job applications, and cloud records.
          </p>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete All My Data</span>
            </button>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDeleteAll}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{deleting ? 'Deleting Everything...' : 'Confirm Permanent Erase'}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
