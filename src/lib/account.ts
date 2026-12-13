/**
 * Who the player is signed in as, and the small facts the sign-in screen needs.
 * Pure helpers, so they can be tested without a browser or Supabase.
 *
 * Every browser starts with an anonymous account (no name, no email). Signing
 * in with Google either attaches Google to that same account ("linking": the
 * account id stays the same, so its saved progress stays put), or, on a second
 * device, switches to the account Google is already attached to.
 */

export type Account =
  | { kind: 'none' }
  | { kind: 'anonymous'; id: string }
  | { kind: 'member'; id: string; email: string | null; name: string | null }

/** The parts of a Supabase user this needs. */
export interface UserLike {
  id: string
  is_anonymous?: boolean
  email?: string | null
  user_metadata?: Record<string, unknown> | null
}

export function accountOf(user: UserLike | null | undefined): Account {
  if (!user) return { kind: 'none' }
  if (user.is_anonymous) return { kind: 'anonymous', id: user.id }
  const meta = user.user_metadata ?? {}
  const name = typeof meta.full_name === 'string' ? meta.full_name : typeof meta.name === 'string' ? meta.name : null
  return { kind: 'member', id: user.id, email: user.email ?? null, name }
}

export interface RedirectError { code: string; message: string }

const ERROR_PARAMS = ['error', 'error_code', 'error_description']

/**
 * A failed sign-in comes back as `?error=…&error_code=…&error_description=…`
 * (in the query or after `#`). The common one here is `identity_already_exists`:
 * that Google account already belongs to another MathMe account.
 */
export function redirectError(href: string): RedirectError | null {
  const url = new URL(href)
  for (const params of [url.searchParams, new URLSearchParams(url.hash.slice(1))]) {
    if (params.has('error') || params.has('error_code')) {
      return {
        code: params.get('error_code') ?? params.get('error') ?? 'unknown',
        message: params.get('error_description') ?? 'Sign-in did not finish',
      }
    }
  }
  return null
}

/** `href` without the sign-in error parameters, so a refresh doesn't show the error again. */
export function withoutRedirectError(href: string): string {
  const url = new URL(href)
  for (const p of ERROR_PARAMS) url.searchParams.delete(p)
  const hash = new URLSearchParams(url.hash.slice(1))
  if (ERROR_PARAMS.some(p => hash.has(p))) {
    for (const p of ERROR_PARAMS) hash.delete(p)
    url.hash = hash.toString()
  }
  return url.toString()
}

/**
 * Browsers built into other apps (Instagram, Facebook, WhatsApp, Line, Android
 * web views). Google refuses to sign in inside them (`disallowed_useragent`),
 * so the screen asks the player to open MathMe in their normal browser first.
 */
export function isInAppBrowser(userAgent: string): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Snapchat|; wv\)/i.test(userAgent)
}
