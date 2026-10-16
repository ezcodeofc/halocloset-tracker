import { DEMO_KEY, sampleDemo } from './demo';
import type { Snapshot } from './types';

export function demoStorageError(cause: unknown, attachments = false): Error {
  const name = cause && typeof cause === 'object' && 'name' in cause ? cause.name : '';
  const area = attachments ? 'Demo attachment storage' : 'Browser storage for demo records';
  const message =
    name === 'QuotaExceededError'
      ? `${area} is full. Free up space in this site's browser storage and try again.`
      : `${area} is unavailable or blocked. Allow website storage in Safari settings or try a regular browsing tab.`;
  return new Error(message, { cause });
}

export function saveDemo(snapshot: Snapshot): void {
  // Keep serialisation errors separate from failures of the browser storage API.
  const value = JSON.stringify(snapshot);
  try {
    globalThis.localStorage.setItem(DEMO_KEY, value);
  } catch (cause) {
    throw demoStorageError(cause);
  }
}

export function loadDemo(): Snapshot {
  let stored: string | null;
  try {
    stored = globalThis.localStorage.getItem(DEMO_KEY);
  } catch (cause) {
    throw demoStorageError(cause);
  }
  let next: Snapshot;
  if (stored !== null) {
    try {
      next = JSON.parse(stored);
      if (
        !next?.workspace ||
        typeof next.workspace.id !== 'string' ||
        typeof next.workspace.name !== 'string' ||
        !['lots', 'items', 'sales', 'lines', 'expenses', 'members'].every((key) =>
          Array.isArray(next[key as keyof Snapshot]),
        )
      )
        throw new Error('Invalid demo snapshot');
    } catch (cause) {
      throw new Error(
        "Saved demo data is invalid. It has not been changed. Restore a backup or clear this site's demo data to start again.",
        { cause },
      );
    }
  } else next = sampleDemo();
  // A successful read alone does not prove Safari permits writes. Persist before entering.
  saveDemo(next);
  return next;
}
