import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const AUTH_TIMEOUT_MS = 4000;

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANT: Do NOT use getSession() here. getUser() validates with the Auth server.
  // If Supabase is unreachable, supabase-js keeps retrying the token refresh for ~30s,
  // which stalls every request. Give up after AUTH_TIMEOUT_MS and treat the user as signed out.
  let user = null;
  try {
    const result = await Promise.race([
      supabase.auth.getUser(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Supabase auth timed out')), AUTH_TIMEOUT_MS)
      ),
    ]);
    user = result.data.user;
  } catch (error) {
    console.error('Proxy: could not reach Supabase auth:', error);
  }

  // Redirect unauthenticated users from protected routes
  const isAuthRoute = request.nextUrl.pathname.startsWith('/login') ||
    request.nextUrl.pathname.startsWith('/signup');
  const isPublicRoute = request.nextUrl.pathname === '/' ||
    request.nextUrl.pathname.startsWith('/terms') ||
    request.nextUrl.pathname === '/privacy' ||
    request.nextUrl.pathname === '/about' ||
    request.nextUrl.pathname === '/guides' ||
    request.nextUrl.pathname.startsWith('/guides/') ||
    request.nextUrl.pathname.startsWith('/auth/callback');

  if (!user && !isAuthRoute && !isPublicRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    // Send them back to where they were going after they log in
    url.search = '';
    url.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  // Redirect authenticated users away from auth routes
  if (user && isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/listings';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
