import { describe, expect, it } from 'vitest'
import { accountOf, isInAppBrowser, redirectError, withoutRedirectError } from './account'

describe('accountOf', () => {
  it('is none without a user', () => {
    expect(accountOf(null)).toEqual({ kind: 'none' })
    expect(accountOf(undefined)).toEqual({ kind: 'none' })
  })
  it('recognises an anonymous account', () => {
    expect(accountOf({ id: 'u1', is_anonymous: true })).toEqual({ kind: 'anonymous', id: 'u1' })
  })
  it('reads name and email for a signed-in member', () => {
    expect(accountOf({ id: 'u2', email: 'a@b.c', user_metadata: { full_name: 'Ada L', name: 'Ada' } }))
      .toEqual({ kind: 'member', id: 'u2', email: 'a@b.c', name: 'Ada L' })
    expect(accountOf({ id: 'u3', is_anonymous: false, user_metadata: { name: 'Bo' } }))
      .toEqual({ kind: 'member', id: 'u3', email: null, name: 'Bo' })
    expect(accountOf({ id: 'u4', user_metadata: null })).toEqual({ kind: 'member', id: 'u4', email: null, name: null })
  })
})

describe('redirectError', () => {
  it('reads an error from the query', () => {
    expect(redirectError('https://x.dev/stats?error=server_error&error_code=identity_already_exists&error_description=Identity+is+already+linked'))
      .toEqual({ code: 'identity_already_exists', message: 'Identity is already linked' })
  })
  it('reads an error from the hash', () => {
    expect(redirectError('https://x.dev/stats#error=access_denied&error_description=User+cancelled'))
      .toEqual({ code: 'access_denied', message: 'User cancelled' })
  })
  it('falls back to a plain message', () => {
    expect(redirectError('https://x.dev/?error_code=weird')).toEqual({ code: 'weird', message: 'Sign-in did not finish' })
  })
  it('is null for ordinary addresses', () => {
    expect(redirectError('https://x.dev/stats?tab=1#top')).toBeNull()
  })
})

describe('withoutRedirectError', () => {
  it('removes only the error parameters', () => {
    expect(withoutRedirectError('https://x.dev/stats?tab=1&error=a&error_code=b&error_description=c')).toBe('https://x.dev/stats?tab=1')
    expect(withoutRedirectError('https://x.dev/stats#error=a&error_description=c')).toBe('https://x.dev/stats')
    expect(withoutRedirectError('https://x.dev/stats#top')).toBe('https://x.dev/stats#top')
  })
})

describe('isInAppBrowser', () => {
  it('spots browsers built into other apps', () => {
    expect(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Instagram 300.0')).toBe(true)
    expect(isInAppBrowser('Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/400.0]')).toBe(true)
    expect(isInAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36')).toBe(true)
  })
  it('lets ordinary browsers through', () => {
    expect(isInAppBrowser('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36')).toBe(false)
    expect(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')).toBe(false)
  })
})
