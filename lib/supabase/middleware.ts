import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from './types'

const supabaseHostname = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : undefined
const supabaseOrigin = supabaseHostname ? `https://${supabaseHostname}` : ''

// EMERGENCY: nonce/strict-dynamic script-src stopped letting Next's own
// bootstrap/RSC scripts through in production (2027-01-01 login outage —
// every script on the page was blocked, nonce never reached the rendered
// tags). Falling back to Next's documented "without nonces" script-src
// until the nonce pipeline is root-caused; x-nonce plumbing below is left
// in place since app/layout.tsx still reads it harmlessly.
function buildCsp(_nonce: string): string {
  // unsafe-eval only in dev, for HMR/fast refresh — never shipped to prod
  const scriptSrc = process.env.NODE_ENV === 'development'
    ? `script-src 'self' 'unsafe-inline' 'unsafe-eval'`
    : `script-src 'self' 'unsafe-inline'`

  return [
    `default-src 'self'`,
    scriptSrc,
    // unsafe-inline for styles — inline style="" attrs are common here and can't execute code
    `style-src 'self' 'unsafe-inline'`,
    // blob: for the logo preview before upload, data: for inline images, https:
    // for teacher-pasted external sign images (arbitrary hosts, can't allow-list in advance)
    `img-src 'self' data: blob: https: ${supabaseOrigin}`,
    `media-src 'self' ${supabaseOrigin}`,
    // YouTube embeds for teacher-added custom sign videos (see lib/videoEmbed.ts)
    `frame-src 'self' https://www.youtube.com`,
    `connect-src 'self' ${supabaseOrigin}`,
    `font-src 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ')
}

export async function updateSession(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const csp = buildCsp(nonce)

  // forwarded to app/layout.tsx via next/headers to stamp our inline <script>
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)

  function withSecurityHeaders(response: NextResponse) {
    response.headers.set('Content-Security-Policy', csp)
    // disqualifies the page from bfcache, so hitting back after sign-out forces a fresh
    // request (and this middleware's auth check) instead of restoring a stale authenticated view
    response.headers.set('Cache-Control', 'no-store, must-revalidate')
    return response
  }

  let supabaseResponse = NextResponse.next({ request: { headers: requestHeaders } })

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request: { headers: requestHeaders } })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  const { data: { user } } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  // server action POSTs carry this header — never redirect them, they do their own auth checks
  if (request.headers.has('next-action')) {
    return withSecurityHeaders(supabaseResponse)
  }

  // mobile bridge routes (app/api/mobile/**) have no cookie session to redirect
  // from — the pre-auth ones are deliberately unauthenticated, and audit-log
  // verifies its own bearer token internally. Never redirect these to /login.
  if (pathname.startsWith('/api/mobile/')) {
    return withSecurityHeaders(supabaseResponse)
  }

  // Only set for role === 'teacher' (see below) — avoids a table lookup for
  // every request when it can't possibly matter.
  let teacherIsApproved = true
  if (user?.user_metadata?.role === 'teacher') {
    const { data: teacherRow } = await supabase.from('teachers').select('is_approved').eq('id', user.id).single()
    teacherIsApproved = teacherRow?.is_approved ?? true
  }

  function destinationFor(role: string | undefined) {
    if (role === 'admin') return '/admin/overview'
    if (role === 'teacher') return teacherIsApproved ? '/teacher/dashboard' : '/pending-approval'
    return '/dashboard'
  }

  // relies on the temporary invite/recovery session — stay accessible either way
  if (pathname === '/setup-password') {
    return withSecurityHeaders(supabaseResponse)
  }

  // Routes that don't require auth
  const publicRoutes = ['/login', '/forgot-password', '/register']
  if (publicRoutes.includes(pathname)) {
    if (user) {
      return withSecurityHeaders(NextResponse.redirect(new URL(destinationFor(user.user_metadata?.role), request.url)))
    }
    return withSecurityHeaders(supabaseResponse)
  }

  // Unauthenticated → login
  if (!user) {
    return withSecurityHeaders(NextResponse.redirect(new URL('/login', request.url)))
  }

  // An unapproved teacher can only ever see the pending-approval page —
  // everywhere else (including /teacher and the root redirect below) bounces
  // back here until approveTeacherAction flips is_approved.
  if (user.user_metadata?.role === 'teacher' && !teacherIsApproved) {
    if (pathname !== '/pending-approval') {
      return withSecurityHeaders(NextResponse.redirect(new URL('/pending-approval', request.url)))
    }
    return withSecurityHeaders(supabaseResponse)
  }
  if (pathname === '/pending-approval') {
    return withSecurityHeaders(NextResponse.redirect(new URL(destinationFor(user.user_metadata?.role), request.url)))
  }

  // Root path always sends signed-in users to their role's landing page
  if (pathname === '/') {
    return withSecurityHeaders(NextResponse.redirect(new URL(destinationFor(user.user_metadata?.role), request.url)))
  }

  // Only teachers can access /teacher routes
  if (pathname.startsWith('/teacher')) {
    if (user.user_metadata?.role !== 'teacher') {
      return withSecurityHeaders(NextResponse.redirect(new URL(destinationFor(user.user_metadata?.role), request.url)))
    }
  }

  // Only admin can access /admin routes
  if (pathname.startsWith('/admin')) {
    if (user.user_metadata?.role !== 'admin') {
      return withSecurityHeaders(NextResponse.redirect(new URL(destinationFor(user.user_metadata?.role), request.url)))
    }
  }

  // Student routes don't share a path prefix like /teacher or /admin do —
  // the (student) route group adds no URL segment — so they're listed
  // explicitly here instead of a single startsWith check.
  const studentRoutes = ['/dashboard', '/class', '/main', '/profile', '/progress']
  if (studentRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`))) {
    if (user.user_metadata?.role === 'teacher' || user.user_metadata?.role === 'admin') {
      return withSecurityHeaders(NextResponse.redirect(new URL(destinationFor(user.user_metadata?.role), request.url)))
    }
  }

  return withSecurityHeaders(supabaseResponse)
}
