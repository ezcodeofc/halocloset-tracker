import { browserClient } from './supabase/client';

export const PASSWORD_DESTINATION = '/?account=password';
export const MIN_PASSWORD_LENGTH = 12;

export function callbackUrl(origin: string, password = false) {
  return `${origin}/auth/callback${password ? '?next=' + encodeURIComponent(PASSWORD_DESTINATION) : ''}`;
}

export function callbackDestination(params: URLSearchParams) {
  // Only this fixed local destination is accepted; never redirect to a supplied URL.
  return params.get('type') === 'recovery' || params.get('next') === PASSWORD_DESTINATION
    ? PASSWORD_DESTINATION
    : '/';
}

export async function passwordSignIn(email: string, password: string) {
  const { error } = await browserClient().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
}

export async function magicLinkSignIn(email: string, origin: string) {
  const { error } = await browserClient().auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: callbackUrl(origin) },
  });
  if (error) throw error;
}

export async function googleSignIn(origin: string) {
  const { error } = await browserClient().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: callbackUrl(origin), queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
}

export async function recoverPassword(email: string, origin: string) {
  const { error } = await browserClient().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: callbackUrl(origin, true),
  });
  if (error) throw error;
}

export async function updatePassword(
  password: string,
  confirmation: string,
  currentPassword = '',
  nonce = '',
) {
  if (password.length < MIN_PASSWORD_LENGTH)
    throw new Error(`Use at least ${MIN_PASSWORD_LENGTH} characters for your new password.`);
  if (password !== confirmation) throw new Error('The new passwords do not match.');
  const auth = browserClient().auth;
  const {
    data: { user },
    error: userError,
  } = await auth.getUser();
  if (userError || !user) throw new Error('Sign in again before changing your password.');
  // The authenticated identity stays unchanged. Supabase owns password storage and policy checks.
  const { error } = await auth.updateUser({
    password,
    ...(currentPassword ? { current_password: currentPassword } : {}),
    ...(nonce.trim() ? { nonce: nonce.trim() } : {}),
  });
  if (error) throw error;
}

export async function requestPasswordVerification() {
  const { error } = await browserClient().auth.reauthenticate();
  if (error) throw error;
}
