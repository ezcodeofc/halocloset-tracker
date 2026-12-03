'use client';
import { useState, type FormEvent } from 'react';
import { configured } from '@/lib/supabase/client';
import {
  magicLinkSignIn,
  passwordSignIn,
  recoverPassword,
  updatePassword,
  requestPasswordVerification,
  MIN_PASSWORD_LENGTH,
} from '@/lib/auth';

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function SignIn({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const [method, setMethod] = useState<'password' | 'link' | 'recovery'>('password');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function select(next: typeof method) {
    setMethod(next);
    setError('');
    setNotice('');
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const password = String(new FormData(form).get('password') ?? '');
    await run(async () => {
      if (method === 'password') {
        await passwordSignIn(email, password);
        form.reset();
        await onSignedIn();
      } else if (method === 'link') {
        await magicLinkSignIn(email, location.origin);
        setNotice('Check your inbox for a sign-in link. Open it in this browser.');
      } else {
        await recoverPassword(email, location.origin);
        setNotice(
          'If an account exists for this email, you’ll receive a password reset link. Open it in this browser.',
        );
      }
    });
  }
  return (
    <div className="auth-controls">
      <div className="auth-methods" role="group" aria-label="Email sign-in method">
        <button
          type="button"
          className="secondary"
          aria-pressed={method === 'password'}
          disabled={busy}
          onClick={() => select('password')}
        >
          Password
        </button>
        <button
          type="button"
          className="secondary"
          aria-pressed={method === 'link'}
          disabled={busy}
          onClick={() => select('link')}
        >
          Email link
        </button>
      </div>
      <form onSubmit={submit}>
        <label className="field">
          <span>Email address</span>
          <input
            name="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@halocloset.co.uk"
            disabled={busy}
          />
        </label>
        {method === 'password' && (
          <label className="field">
            <span>Password</span>
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              disabled={busy}
            />
          </label>
        )}
        <button className="primary" disabled={busy || !configured} type="submit">
          {busy
            ? 'Please wait…'
            : method === 'password'
              ? 'Sign in'
              : method === 'link'
                ? 'Email me a sign-in link'
                : 'Send password reset link'}
        </button>
      </form>
      <button
        type="button"
        className="text-link"
        disabled={busy}
        onClick={() => select(method === 'recovery' ? 'password' : 'recovery')}
      >
        {method === 'recovery' ? 'Back to sign in' : 'Forgot password?'}
      </button>
      <p className="form-note">
        Sign in with your email and password. New here? Use a verified email link, then set a
        password in Account &amp; security. Use the email your workspace invitation was sent to.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="success" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}

export function PasswordSettings({
  email,
  showEmail = true,
}: {
  email: string;
  showEmail?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verification, setVerification] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await updatePassword(
        String(fields.get('password') ?? ''),
        String(fields.get('confirmation') ?? ''),
        String(fields.get('currentPassword') ?? ''),
        String(fields.get('nonce') ?? ''),
      );
      form.reset();
      setOpen(false);
      setVerification(false);
      setNotice('Password saved. You can now sign in with your email and password.');
    } catch (e) {
      if ((e as { code?: string })?.code === 'reauthentication_needed') {
        setVerification(true);
        setError(
          'Verify your account using the email code below, or sign out and sign in again before saving.',
        );
      } else setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function verify() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await requestPasswordVerification();
      setVerification(true);
      setNotice('Check your email for a verification code.');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel password-panel">
      <h2>Account security</h2>
      {showEmail && <p className="muted">{email}</p>}
      {!open ? (
        <button
          className="secondary"
          onClick={() => {
            setOpen(true);
            setNotice('');
          }}
        >
          Set or change password
        </button>
      ) : (
        <form onSubmit={submit}>
          <p className="form-note">
            Use a unique password with at least {MIN_PASSWORD_LENGTH} characters. You can set your
            first password after signing in with an email link.
          </p>
          <label className="field">
            <span>Current password (if you have one)</span>
            <input
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              disabled={busy}
            />
          </label>
          <label className="field">
            <span>New password</span>
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              required
              disabled={busy}
            />
          </label>
          <label className="field">
            <span>Confirm new password</span>
            <input
              name="confirmation"
              type="password"
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              required
              disabled={busy}
            />
          </label>
          {verification && (
            <label className="field">
              <span>Email verification code</span>
              <input
                name="nonce"
                autoComplete="one-time-code"
                inputMode="numeric"
                required
                disabled={busy}
              />
            </label>
          )}
          <div className="settings-buttons">
            <button className="primary" disabled={busy}>
              Save password
            </button>
            <button
              className="secondary"
              type="button"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setError('');
                setNotice('');
                setVerification(false);
              }}
            >
              Cancel
            </button>
          </div>
          {verification && (
            <button className="text-link" type="button" disabled={busy} onClick={verify}>
              Send verification code
            </button>
          )}
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="success" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
