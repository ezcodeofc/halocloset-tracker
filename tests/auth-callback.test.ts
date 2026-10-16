import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const auth = vi.hoisted(() => ({ exchangeCodeForSession: vi.fn(), verifyOtp: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ serverClient: async () => ({ auth }) }));
import { GET } from '../src/app/auth/callback/route';
beforeEach(() => {
  vi.resetAllMocks();
  auth.exchangeCodeForSession.mockResolvedValue({ error: null });
  auth.verifyOtp.mockResolvedValue({ error: null });
});
const callback = (query: string) =>
  GET(new NextRequest(`https://tracker.example.com/auth/callback?${query}`));
it('exchanges OAuth and magic-link PKCE codes with uncached local redirects', async () => {
  const response = await callback('code=single-use-code&next=https://evil.test');
  expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('single-use-code');
  expect(response.headers.get('location')).toBe('https://tracker.example.com/');
  expect(response.headers.get('cache-control')).toBe('private, no-store');
});
it('retains the existing email token-hash callback', async () => {
  const response = await callback('token_hash=token');
  expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'token', type: 'email' });
  expect(response.headers.get('location')).toBe('https://tracker.example.com/');
});
it('supports recovery token hashes and PKCE password reset links', async () => {
  const response = await callback('token_hash=token&type=recovery');
  expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'token', type: 'recovery' });
  expect(response.headers.get('location')).toBe('https://tracker.example.com/?account=password');
  expect((await callback('code=code&next=%2F%3Faccount%3Dpassword')).headers.get('location')).toBe(
    'https://tracker.example.com/?account=password',
  );
});
it('fails closed for rejected, missing, unsupported and provider-error callbacks', async () => {
  auth.exchangeCodeForSession.mockResolvedValueOnce({ error: new Error('Expired') });
  for (const query of [
    'code=expired',
    '',
    'token_hash=token&type=invalid',
    'error=access_denied&code=code',
  ])
    expect((await callback(query)).headers.get('location')).toBe(
      'https://tracker.example.com/?auth_error=1',
    );
  expect(auth.verifyOtp).not.toHaveBeenCalled();
  expect(auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
});
it('handles unavailable auth without leaking tokens or exceptions', async () => {
  auth.exchangeCodeForSession.mockRejectedValueOnce(new Error('Unavailable'));
  expect((await callback('code=secret')).headers.get('location')).toBe(
    'https://tracker.example.com/?auth_error=1',
  );
});
