/**
 * Lightweight zero-dependency IndexedDB store for persisting uploaded document binaries
 * (PDFs, images) across browser reloads, avoiding ephemeral `blob:` URL invalidation.
 */

const DB_NAME = 'homedoc_file_blobs_v1';
const STORE_NAME = 'files';
const DB_VERSION = 1;

function openBlobDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveDocumentBlob(docId: string, blob: Blob): Promise<void> {
  if (!docId || !blob) return;
  const db = await openBlobDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, docId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadDocumentBlob(docId: string): Promise<Blob | null> {
  if (!docId) return null;
  const db = await openBlobDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(docId);
      req.onsuccess = () => {
        const result = req.result;
        db.close();
        resolve(result instanceof Blob ? result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteDocumentBlob(docId: string): Promise<void> {
  if (!docId) return;
  const db = await openBlobDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(docId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function copyDocumentBlob(fromDocId: string, toDocId: string): Promise<boolean> {
  if (!fromDocId || !toDocId) return false;
  const existing = await loadDocumentBlob(fromDocId);
  if (!existing) return false;
  await saveDocumentBlob(toDocId, existing);
  return true;
}
