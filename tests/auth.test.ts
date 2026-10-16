import { beforeEach, describe, expect, it, vi } from 'vitest';
const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signInWithOtp: vi.fn(),
  signInWithOAuth: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
  reauthenticate: vi.fn(),
}));
vi.mock('../src/lib/supabase/client', () => ({ browserClient: () => ({ auth }) }));
import {
  callbackUrl,
  callbackDestination,
  passwordSignIn,
  magicLinkSignIn,
  googleSignIn,
  recoverPassword,
  updatePassword,
  requestPasswordVerification,
} from '../src/lib/auth';

beforeEach(() => {
  vi.resetAllMocks();
  Object.values(auth).forEach((fn) => fn.mockResolvedValue({ error: null }));
  auth.getUser.mockResolvedValue({ data: { user: { id: 'existing-id' } }, error: null });
});
describe('Supabase authentication without custom password storage or registration', () => {
  it('uses existing password auth and preserves password whitespace', async () => {
    await passwordSignIn(' owner@example.com ', ' secret password ');
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'owner@example.com',
      password: ' secret password ',
    });
  });
  it('preserves magic links and uses the same PKCE callback for Google', async () => {
    await magicLinkSignIn('owner@example.com', 'https://tracker.example.com');
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'owner@example.com',
      options: { emailRedirectTo: 'https://tracker.example.com/auth/callback' },
    });
    await googleSignIn('https://tracker.example.com');
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: 'https://tracker.example.com/auth/callback',
        queryParams: { prompt: 'select_account' },
      },
    });
  });
  it('recovery goes back to account security and rejects arbitrary redirect targets', async () => {
    await recoverPassword('owner@example.com', 'https://tracker.example.com');
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('owner@example.com', {
      redirectTo: callbackUrl('https://tracker.example.com', true),
    });
    expect(callbackDestination(new URLSearchParams('type=recovery'))).toBe('/?account=password');
    expect(callbackDestination(new URLSearchParams('next=%2F%3Faccount%3Dpassword'))).toBe(
      '/?account=password',
    );
    for (const next of ['https://evil.test', '//evil.test', '/api/command', '/\\evil.test'])
      expect(callbackDestination(new URLSearchParams({ next }))).toBe('/');
  });
  it('sets the password on the existing verified identity only', async () => {
    await updatePassword('a secure password', 'a secure password');
    expect(auth.getUser).toHaveBeenCalled();
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'a secure password' });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
  it('validates confirmation and length before any request', async () => {
    await expect(updatePassword('short', 'short')).rejects.toThrow(/12 characters/);
    await expect(updatePassword('a secure password', 'something different')).rejects.toThrow(
      /match/,
    );
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
  it('rejects unauthenticated updates and surfaces provider security requirements', async () => {
    auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    await expect(updatePassword('a secure password', 'a secure password')).rejects.toThrow(
      /Sign in again/,
    );
    expect(auth.updateUser).not.toHaveBeenCalled();
    const error = Object.assign(new Error('Reauthentication required'), {
      code: 'reauthentication_needed',
    });
    auth.updateUser.mockResolvedValueOnce({ error });
    await expect(updatePassword('a secure password', 'a secure password')).rejects.toBe(error);
    await requestPasswordVerification();
    expect(auth.reauthenticate).toHaveBeenCalled();
    await updatePassword('a secure password', 'a secure password', 'old password', ' 123456 ');
    expect(auth.updateUser).toHaveBeenLastCalledWith({
      password: 'a secure password',
      current_password: 'old password',
      nonce: '123456',
    });
  });
  it('surfaces email rate limits without retrying or relaxing security', async () => {
    const error = new Error('Email rate limit exceeded');
    auth.signInWithOtp.mockResolvedValue({ error });
    await expect(magicLinkSignIn('owner@example.com', 'http://localhost:3000')).rejects.toBe(error);
    expect(auth.signInWithOtp).toHaveBeenCalledTimes(1);
  });
});
