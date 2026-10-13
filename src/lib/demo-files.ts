// Blob attachments belong to the local demo only; no Supabase calls or credentials.
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('halocloset-demo-files', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(new Error('Local demo attachment storage is unavailable.'));
  });
}
export async function saveDemoFile(file: File) {
  const db = await database(),
    id = `demo-file:${crypto.randomUUID()}`;
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction('files', 'readwrite');
    t.objectStore('files').put(file, id);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(new Error('Could not store the demo attachment.'));
    t.onabort = () => reject(new Error('Could not store the demo attachment.'));
  });
  db.close();
  return id;
}
export async function readDemoFile(id: string): Promise<Blob | null> {
  const db = await database();
  const file = await new Promise<Blob | null>((resolve, reject) => {
    const r = db.transaction('files').objectStore('files').get(id);
    r.onsuccess = () => resolve(r.result ?? null);
    r.onerror = () => reject(r.error);
  });
  db.close();
  return file;
}
export async function clearDemoFiles() {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction('files', 'readwrite');
    t.objectStore('files').clear();
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
  db.close();
}
