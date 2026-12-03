import { afterEach, expect, it, vi } from 'vitest';
import { PhotoUrls } from '../src/lib/photo-urls';

afterEach(() => vi.useRealTimers());

it('shares in-flight and valid URLs, and signs again before token expiry', async () => {
  vi.useFakeTimers();
  const sign = vi.fn().mockResolvedValueOnce('first').mockResolvedValueOnce('second');
  const urls = new PhotoUrls('workspace', sign);
  const initial = urls.get('workspace/photo.jpg');
  expect(urls.get('workspace/photo.jpg')).toBe(initial);
  expect(await initial).toBe('first');
  vi.advanceTimersByTime(569_000);
  expect(await urls.get('workspace/photo.jpg')).toBe('first');
  vi.advanceTimersByTime(1_000);
  expect(await urls.get('workspace/photo.jpg')).toBe('second');
  expect(sign.mock.calls).toEqual([
    ['workspace/photo.jpg', 600],
    ['workspace/photo.jpg', 600],
  ]);
});

it('rejects other workspaces and discards results from a retired session', async () => {
  let resolveOld: (url: string) => void = () => {};
  const sign = vi.fn(() => new Promise<string>((resolve) => (resolveOld = resolve)));
  const before = new PhotoUrls('one', sign);
  expect(await before.get('two/photo.jpg')).toBeNull();
  const pending = before.get('one/photo.jpg');
  await Promise.resolve();
  before.retire();
  resolveOld('old');
  expect(await pending).toBeNull();
  expect(await before.get('one/photo.jpg')).toBeNull();
  expect(sign).toHaveBeenCalledTimes(1);
  const after = new PhotoUrls('one', async () => 'new');
  expect(await after.get('one/photo.jpg')).toBe('new');
});

it('retries signing failures and invalidates only the URL that failed to load', async () => {
  const sign = vi.fn().mockRejectedValueOnce(new Error('unavailable')).mockResolvedValue('valid');
  const urls = new PhotoUrls('workspace', sign);
  const path = 'workspace/updated.jpg';
  expect(await urls.get(path)).toBeNull();
  expect(await urls.get(path)).toBe('valid');
  urls.forget(path, 'stale');
  expect(await urls.get(path)).toBe('valid');
  expect(sign).toHaveBeenCalledTimes(2);
  urls.forget(path, 'valid');
  expect(await urls.get(path)).toBe('valid');
  expect(sign).toHaveBeenCalledTimes(3);
});
