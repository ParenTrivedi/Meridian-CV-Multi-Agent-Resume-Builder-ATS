const DB_NAME = 'meridian_cv_raw_files_v1';
const STORE_NAME = 'files';

export interface StoredRawFile {
  resumeId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  blob: Blob;
}

function openFileDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'resumeId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open file store'));
  });
}

export async function saveRawFileBlob(resumeId: string, file: File): Promise<void> {
  try {
    const db = await openFileDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: StoredRawFile = {
      resumeId,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      uploadedAt: new Date().toISOString(),
      blob: file,
    };
    store.put(record);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to store original file'));
    });
    db.close();
  } catch {
    // Gracefully ignore if IndexedDB is blocked in private browsing
  }
}

export async function getRawFileBlob(resumeId: string): Promise<StoredRawFile | null> {
  try {
    const db = await openFileDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(resumeId);
    const result = await new Promise<StoredRawFile | null>((resolve, reject) => {
      req.onsuccess = () => resolve((req.result as StoredRawFile | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read file'));
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function deleteRawFileBlob(resumeId: string): Promise<void> {
  try {
    const db = await openFileDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(resumeId);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function clearAllRawFileBlobs(): Promise<void> {
  try {
    const db = await openFileDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function downloadRawFileBlob(resumeId: string): Promise<boolean> {
  const stored = await getRawFileBlob(resumeId);
  if (!stored) return false;
  const url = URL.createObjectURL(stored.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = stored.fileName || 'original-resume';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
