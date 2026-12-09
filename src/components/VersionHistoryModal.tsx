import { useMemo, useState } from 'react';
import { Clock, GitCompare, Plus, RotateCcw, X } from 'lucide-react';
import type { ResumeDocument, ResumeVersionSnapshot } from '../types/resume';
import { computeResumeDiff } from '../utils/atsEngine';

interface VersionHistoryModalProps {
  open: boolean;
  resume: ResumeDocument;
  atsScore: number;
  versions: ResumeVersionSnapshot[];
  onClose: () => void;
  onCreateSnapshot: (label: string, trigger: ResumeVersionSnapshot['trigger']) => void;
  onRestoreVersion: (snapshot: ResumeVersionSnapshot) => void;
}

export function VersionHistoryModal({
  open,
  resume,
  atsScore,
  versions,
  onClose,
  onCreateSnapshot,
  onRestoreVersion,
}: VersionHistoryModalProps) {
  const [label, setLabel] = useState('');
  const [selectedId, setSelectedId] = useState<string>(versions[0]?.id ?? '');

  const sortedVersions = useMemo(
    () =>
      versions
        .filter((v) => v.resumeId === resume.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [versions, resume.id],
  );

  const selectedSnapshot =
    sortedVersions.find((v) => v.id === selectedId) ?? sortedVersions[0] ?? null;

  const diffEntries = useMemo(() => {
    if (!selectedSnapshot) return [];
    return computeResumeDiff(selectedSnapshot.snapshot, resume);
  }, [selectedSnapshot, resume]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed =
      label.trim() ||
      `Snapshot · ${resume.targetJob.company || resume.targetJob.title || 'Draft'}`;
    onCreateSnapshot(trimmed, 'manual');
    setLabel('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="version-history-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="version-history-title" className="text-base font-semibold text-slate-900">
              Version History &amp; Visual Diff
            </h2>
            <p className="text-xs text-slate-500">
              Save named checkpoints, compare changes line-by-line against current{' '}
              <span className="font-medium text-slate-800">{resume.profileTitle}</span> (ATS{' '}
              {atsScore}/100), or restore any snapshot.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close version history"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSave}
          className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-3"
        >
          <input
            type="text"
            aria-label="Snapshot label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Checkpoint name (e.g., Pre-Stripe AI Rewrite v2)"
            className="min-w-[240px] flex-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save Snapshot</span>
          </button>
        </form>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Timeline List */}
          <div className="border-b border-slate-200 lg:col-span-5 lg:border-b-0 lg:border-r">
            {sortedVersions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No snapshots saved for this profile yet. Save a manual checkpoint above or apply an AI rewrite to auto-snapshot.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {sortedVersions.map((ver) => {
                  const active = selectedSnapshot?.id === ver.id;
                  return (
                    <li key={ver.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(ver.id)}
                        className={`w-full px-5 py-3.5 text-left transition-colors ${
                          active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-slate-900">
                              {ver.label}
                            </div>
                            <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              <span>{new Date(ver.createdAt).toLocaleString()}</span>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                              ATS {ver.atsScore}
                            </span>
                            <div className="text-[10px] uppercase tracking-wide text-slate-500">
                              {ver.trigger}
                            </div>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Diff & Restore Panel */}
          <div className="p-5 lg:col-span-7 space-y-4">
            {!selectedSnapshot ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Select a version snapshot to inspect its diff against your current live resume.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <GitCompare className="h-4 w-4 text-blue-700" aria-hidden="true" />
                      <span>Diff: {selectedSnapshot.label} → Live Resume</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {diffEntries.length} difference{diffEntries.length === 1 ? '' : 's'} detected
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRestoreVersion(selectedSnapshot)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-blue-700 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Restore This Snapshot</span>
                  </button>
                </div>

                {diffEntries.length === 0 ? (
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                    Live resume matches this snapshot identically.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {diffEntries.map((entry, idx) => (
                      <div key={idx} className="rounded-md border border-slate-200 p-3 text-xs space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {entry.section} · {entry.fieldLabel}
                          </span>
                          <span
                            className={`text-[11px] font-semibold uppercase ${
                              entry.changeType === 'added'
                                ? 'text-emerald-700'
                                : entry.changeType === 'removed'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {entry.changeType}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div className="rounded border border-red-100 bg-red-50/50 p-2 text-slate-700">
                            <div className="mb-0.5 text-[10px] font-semibold uppercase text-red-700">
                              Snapshot
                            </div>
                            <p className="whitespace-pre-line">{entry.before || '—'}</p>
                          </div>
                          <div className="rounded border border-emerald-100 bg-emerald-50/50 p-2 text-slate-800">
                            <div className="mb-0.5 text-[10px] font-semibold uppercase text-emerald-700">
                              Current Live
                            </div>
                            <p className="whitespace-pre-line">{entry.after || '—'}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
