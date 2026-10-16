import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/supabase/server';
import { callbackDestination } from '@/lib/auth';
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const redirect = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.url));
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  };
  try {
    // Provider errors and missing credentials must never lead to an authenticated screen.
    if (!params.has('error')) {
      const db = await serverClient();
      const code = params.get('code');
      const token_hash = params.get('token_hash');
      if (code) {
        const { error } = await db.auth.exchangeCodeForSession(code);
        if (!error) return redirect(callbackDestination(params));
      } else if (token_hash) {
        const requestedType = params.get('type') ?? 'email';
        if (
          requestedType === 'email' ||
          requestedType === 'magiclink' ||
          requestedType === 'signup' ||
          requestedType === 'recovery'
        ) {
          const { error } = await db.auth.verifyOtp({ token_hash, type: requestedType });
          if (!error) return redirect(callbackDestination(params));
        }
      }
    }
  } catch {
    // Do not echo provider messages, codes or token hashes into the URL or logs.
  }
  return redirect('/?auth_error=1');
}
