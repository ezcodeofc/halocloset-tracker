// Blob attachments belong to the local demo only; no Supabase calls or credentials.
import { demoUUID } from './demo';
import { demoStorageError } from './demo-storage';

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let r: IDBOpenDBRequest;
    try {
      if (!globalThis.indexedDB) throw new Error('IndexedDB is not supported');
      r = globalThis.indexedDB.open('halocloset-demo-files', 1);
    } catch (cause) {
      reject(demoStorageError(cause, true));
      return;
    }
    let blocked = false;
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => {
      if (blocked) r.result.close();
      else {
        r.result.onversionchange = () => r.result.close();
        resolve(r.result);
      }
    };
    r.onerror = () => reject(demoStorageError(r.error, true));
    r.onblocked = () => {
      blocked = true;
      reject(
        new Error('Demo attachment storage is busy. Close other HaloCloset tabs and try again.'),
      );
    };
  });
}
export async function saveDemoFile(file: File) {
  const id = `demo-file:${demoUUID()}`;
  // Prepare bytes before opening a transaction: Safari may close an idle transaction
  // across an await, and some WebKit storage implementations cannot persist Blobs.
  const stored = { bytes: await file.arrayBuffer(), type: file.type };
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction('files', 'readwrite');
      t.objectStore('files').put(stored, id);
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
    return id;
  } catch (cause) {
    throw demoStorageError(cause, true);
  } finally {
    db.close();
  }
}
export async function readDemoFile(id: string): Promise<Blob | null> {
  const db = await database();
  try {
    const stored = await new Promise<Blob | { bytes: ArrayBuffer; type: string } | null>(
      (resolve, reject) => {
        const t = db.transaction('files');
        const r = t.objectStore('files').get(id);
        t.oncomplete = () => resolve(r.result ?? null);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      },
    );
    // Keep attachments saved by earlier versions readable without a migration.
    return !stored
      ? null
      : stored instanceof Blob
        ? stored
        : new Blob([stored.bytes], { type: stored.type });
  } catch (cause) {
    throw demoStorageError(cause, true);
  } finally {
    db.close();
  }
}
export async function clearDemoFiles() {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction('files', 'readwrite');
      t.objectStore('files').clear();
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } catch (cause) {
    throw demoStorageError(cause, true);
  } finally {
    db.close();
  }
}
