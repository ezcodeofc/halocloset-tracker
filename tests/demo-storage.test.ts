import { webcrypto } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_KEY, demoUUID, emptyDemo, sampleDemo } from '../src/lib/demo';
import { loadDemo, saveDemo } from '../src/lib/demo-storage';
import { readDemoFile, saveDemoFile } from '../src/lib/demo-files';
import { totals } from '../src/lib/money';

afterEach(() => vi.unstubAllGlobals());

function storage() {
  const values = new Map<string, string>();
  const api = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      values.set(key, value);
    }),
  };
  vi.stubGlobal('localStorage', api);
  return { values, api };
}

describe('demo on local-network HTTP', () => {
  it('initialises and persists the full demo without randomUUID, preserving calculations', () => {
    const baseline = totals(sampleDemo());
    const { values } = storage();
    vi.stubGlobal('crypto', { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) });
    const snapshot = loadDemo();
    const ids = [
      snapshot.workspace.id,
      ...snapshot.lots.map((x) => x.id),
      ...snapshot.items.map((x) => x.id),
      ...snapshot.sales.map((x) => x.id),
      ...snapshot.lines.map((x) => x.id),
    ];
    expect(
      ids.every((id) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id),
      ),
    ).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(totals(snapshot)).toEqual(baseline);
    expect(JSON.parse(values.get(DEMO_KEY)!)).toEqual(snapshot);
    expect(loadDemo()).toEqual(snapshot);
  });

  it('uses the native UUID API when available', () => {
    const randomUUID = vi.fn(() => '00000000-0000-4000-8000-000000000001');
    vi.stubGlobal('crypto', { randomUUID });
    expect(demoUUID()).toBe('00000000-0000-4000-8000-000000000001');
    expect(randomUUID).toHaveBeenCalledOnce();
  });

  it('does not misreport unavailable crypto as blocked storage', () => {
    const { api } = storage();
    vi.stubGlobal('crypto', undefined);
    expect(() => loadDemo()).toThrow('This browser cannot create demo IDs');
    expect(api.setItem).not.toHaveBeenCalled();
  });
});

describe('genuine storage failures and saved data errors', () => {
  it('reports blocked reads', () => {
    const { api } = storage();
    api.getItem.mockImplementation(() => {
      throw new DOMException('Denied', 'SecurityError');
    });
    expect(() => loadDemo()).toThrow('Browser storage for demo records is unavailable or blocked');
  });

  it('checks writes before entering even when reading is allowed', () => {
    const { api } = storage();
    api.setItem.mockImplementation(() => {
      throw new DOMException('Denied', 'SecurityError');
    });
    expect(() => loadDemo()).toThrow('Allow website storage in Safari settings');
  });

  it('reports a full store without overwriting existing records', () => {
    const { api, values } = storage();
    const snapshot = emptyDemo();
    saveDemo(snapshot);
    api.setItem.mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    expect(() => saveDemo(sampleDemo())).toThrow('Browser storage for demo records is full');
    expect(JSON.parse(values.get(DEMO_KEY)!)).toEqual(snapshot);
  });

  it.each(['{broken', 'null', '{}', ''])(
    'preserves invalid saved data (%s) with its own message',
    (value) => {
      const { values, api } = storage();
      values.set(DEMO_KEY, value);
      expect(() => loadDemo()).toThrow('Saved demo data is invalid. It has not been changed.');
      expect(values.get(DEMO_KEY)).toBe(value);
      expect(api.setItem).not.toHaveBeenCalled();
    },
  );

  it('does not label serialisation errors as storage errors', () => {
    const { api } = storage();
    const snapshot = emptyDemo();
    Object.defineProperty(snapshot, 'toJSON', {
      value: () => {
        throw new Error('Unexpected serialisation failure');
      },
    });
    expect(() => saveDemo(snapshot)).toThrow('Unexpected serialisation failure');
    expect(api.setItem).not.toHaveBeenCalled();
  });
});

describe('demo attachment availability', () => {
  function readableDatabase(value: unknown) {
    const transaction: {
      objectStore: () => { get: () => { result: unknown } };
      oncomplete?: () => void;
    } = {
      objectStore: () => ({ get: () => ({ result: value }) }),
    };
    const db = {
      close: vi.fn(),
      transaction: () => {
        queueMicrotask(() => transaction.oncomplete?.());
        return transaction;
      },
    };
    const request: { result: typeof db; onsuccess?: () => void } = { result: db };
    vi.stubGlobal('indexedDB', {
      open: () => {
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
    });
    return db;
  }

  it('reconstructs portable attachment bytes with the original MIME type', async () => {
    const file = new File(['photo contents'], 'photo.png', { type: 'image/png' });
    const db = readableDatabase({ bytes: await file.arrayBuffer(), type: file.type });
    const restored = await readDemoFile('demo-file:example');
    expect(restored?.type).toBe('image/png');
    expect(await restored?.text()).toBe('photo contents');
    expect(db.close).toHaveBeenCalledOnce();
  });

  it('keeps existing Blob attachments readable', async () => {
    const original = new Blob(['existing receipt'], { type: 'application/pdf' });
    readableDatabase(original);
    expect(await readDemoFile('demo-file:legacy')).toBe(original);
  });

  it('reports missing IndexedDB without preventing record initialisation', async () => {
    storage();
    vi.stubGlobal('indexedDB', undefined);
    expect(loadDemo().items.length).toBe(8);
    await expect(saveDemoFile(new File(['image'], 'photo.png'))).rejects.toThrow(
      'Demo attachment storage is unavailable or blocked',
    );
  });

  it('reports synchronous IndexedDB permission errors', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new DOMException('Denied', 'SecurityError');
      },
    });
    await expect(saveDemoFile(new File(['image'], 'photo.png'))).rejects.toThrow(
      'Demo attachment storage is unavailable or blocked',
    );
  });
});
