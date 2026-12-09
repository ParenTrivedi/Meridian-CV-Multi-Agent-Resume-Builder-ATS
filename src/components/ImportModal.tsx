import { useState } from 'react';
import { FileUp, Loader2, X } from 'lucide-react';
import type { ResumeDocument, SourceFileMeta } from '../types/resume';
import { readUploadedFilePayload } from '../utils/fileUpload';

export type ImportNextAction = 'builder' | 'writer' | 'review';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (
    parsed: Partial<ResumeDocument>,
    nextAction?: ImportNextAction,
    rawFile?: { file: File; sourceFileMeta: SourceFileMeta },
  ) => void;
}

export function ImportModal({ open, onClose, onImported }: ImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [filePayload, setFilePayload] = useState<{
    base64: string;
    mimeType: string;
    fileName: string;
  } | null>(null);
  const [nextAction, setNextAction] = useState<ImportNextAction>('builder');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSelectedFile(file);
    setFileName(file.name);

    try {
      const payload = await readUploadedFilePayload(file);
      if (payload.text !== undefined) {
        setRawText(payload.text);
        setFilePayload({
          base64: '',
          mimeType: payload.mimeType,
          fileName: payload.fileName,
        });
      } else if (payload.fileBase64) {
        setFilePayload({
          base64: payload.fileBase64,
          mimeType: payload.mimeType,
          fileName: payload.fileName,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read selected file.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim() && !filePayload?.base64) {
      setError('Paste your resume text or select a PDF, DOC, DOCX, TXT, or image file.');
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/agents/parse-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: rawText.trim() || undefined,
          fileBase64: filePayload?.base64 || undefined,
          mimeType: filePayload?.mimeType,
          fileName: filePayload?.fileName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to parse resume.');
      }

      const rawAttachment = selectedFile
        ? {
            file: selectedFile,
            sourceFileMeta: {
              fileName: selectedFile.name,
              mimeType: filePayload?.mimeType || selectedFile.type || 'application/octet-stream',
              sizeBytes: selectedFile.size,
              uploadedAt: new Date().toISOString(),
            },
          }
        : undefined;

      onImported(data.parsed, nextAction, rawAttachment);
      setRawText('');
      setSelectedFile(null);
      setFileName(null);
      setFilePayload(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse resume.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
          <h2 id="import-modal-title" className="text-base font-semibold text-slate-900">
            Import Existing Resume
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="resume-file-input"
              className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs font-medium text-slate-700 hover:border-blue-500 hover:bg-blue-50/40"
            >
              <FileUp className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span>
                {fileName
                  ? `Selected: ${fileName}`
                  : 'Upload PDF, DOC, DOCX, TXT, Markdown, or Resume Image'}
              </span>
            </label>
            <input
              id="resume-file-input"
              type="file"
              accept=".pdf,.doc,.docx,.txt,.md,image/*"
              onChange={handleFileChange}
              className="sr-only"
            />
          </div>

          <div>
            <label htmlFor="import-raw-text" className="block text-xs font-medium text-slate-700 mb-1">
              Or Paste Resume Content
            </label>
            <textarea
              id="import-raw-text"
              rows={7}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste your plain-text or LinkedIn resume copy here..."
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              After Importing
            </span>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
              {[
                { id: 'builder', label: 'Edit in Builder' },
                { id: 'writer', label: 'Rewrite with AI Writer' },
                { id: 'review', label: 'Open AI Reviewer' },
              ].map((opt) => {
                const active = nextAction === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNextAction(opt.id as ImportNextAction)}
                    className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                      active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>
                {loading
                  ? 'Parsing Resume...'
                  : nextAction === 'writer'
                    ? 'Parse & Open AI Writer'
                    : nextAction === 'review'
                      ? 'Parse & Open AI Reviewer'
                      : 'Parse & Create Profile'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
