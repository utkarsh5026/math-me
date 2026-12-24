import type { AuthClient as AuthClientClass, Session } from '@supabase/auth-js'
import { useSyncExternalStore } from 'react'
import { isImmersive, onImmersive } from './immersive'
import { applyReply, erased, forget, join, leave, prepare, toBody, type Reply } from './sync'
import { getData, reload, setUpdateHook, update } from './storage'

/**
 * Optional accounts: signing in, and when to sync. What to send and how to
 * merge is in sync.ts. Without the three settings below (see .env.example) the
 * whole feature is off and the app works as it always has. None are secrets.
 */
const AUTH_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const AUTH_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '')
export const accountsOn = !!(AUTH_URL && AUTH_KEY && API_URL)

const SESSION_KEY = 'mathme:auth'

export interface Account {
  status: 'loading' | 'out' | 'in'
  email?: string
  sync: 'busy' | 'saved' | 'offline' | 'error'
}

let account: Account = { status: 'loading', sync: 'busy' }
const listeners = new Set<() => void>()
function set(next: Partial<Account>) { account = { ...account, ...next }; listeners.forEach(l => l()) }
export function useAccount(): Account {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb) } }, () => account)
}

// ---------- Signing in ----------
type AuthClient = InstanceType<typeof AuthClientClass>
let auth: Promise<AuthClient> | undefined
let session: Session | null = null

/** The sign-in library, fetched only for players who have an account or are opening one. */
function client(): Promise<AuthClient> {
  auth ??= import('@supabase/auth-js').then(async ({ AuthClient }) => {
    const c = new AuthClient({
      url: `${AUTH_URL}/auth/v1`, headers: { apikey: AUTH_KEY! },
      storageKey: SESSION_KEY, flowType: 'pkce', autoRefreshToken: true, persistSession: true, detectSessionInUrl: true,
    })
    c.onAuthStateChange((_, s) => onSession(s))
    await c.initialize()
    return c
  }).catch(e => { auth = undefined; throw e })
  return auth
}

function onSession(s: Session | null) {
  session = s
  if (!s) return set({ status: 'out', email: undefined })
  const d = getData()
  if (!d.sync?.active || d.sync.userId !== s.user.id) quietly(() => update(x => join(x, s.user.id, crypto.randomUUID())))
  const fresh = account.status !== 'in'
  set({ status: 'in', email: s.user.email })
  if (fresh) void syncNow()
}

/** Load the sign-in library for the Account page. */
export async function openAccount() {
  try { await client(); if (!session) set({ status: 'out' }) } catch { set({ status: 'out', sync: 'offline' }) }
}

/** Email a sign-in code. Signing in and signing up are the same step. */
export async function sendCode(email: string): Promise<string | null> {
  try {
    const { error } = await (await client()).signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}${import.meta.env.BASE_URL}account` } })
    if (!error) return null
    return error.status === 429 ? 'Too many tries. Wait a minute, then ask again.' : error.status === 400 || error.status === 422 ? 'That email didn’t work. Check it and try again.' : OFFLINE
  } catch { return OFFLINE }
}

export async function enterCode(email: string, token: string): Promise<string | null> {
  try {
    const { error } = await (await client()).verifyOtp({ email, token, type: 'email' })
    if (!error) return null
    return error.status === 403 || error.status === 400 ? 'That code is wrong or too old. Check it, or get a new one.' : error.status === 429 ? 'Too many tries. Wait a minute, then try again.' : OFFLINE
  } catch { return OFFLINE }
}

const OFFLINE = 'Can’t reach the server. Check your connection and try again.'

/** Returns false, and stays signed in, if the latest games couldn't be saved first (unless `anyway`). */
export async function signOut(anyway = false): Promise<boolean> {
  if (!(await syncNow()) && !anyway) return false
  await dropSession()
  quietly(() => update(leave))
  return true
}

/** Erase the progress on every device. Nothing changes here unless the server has done it. */
export async function eraseEverywhere(): Promise<boolean> {
  const r = await call('DELETE', '/v1/progress')
  if (!r?.ok) return false
  const { epoch } = await r.json() as { epoch: number }
  quietly(() => update(d => erased(d, epoch)))
  return true
}

export async function deleteAccount(): Promise<boolean> {
  const r = await call('DELETE', '/v1/account')
  if (!r?.ok) return false
  await dropSession()
  quietly(() => update(forget))
  return true
}

async function dropSession() {
  clearTimeout(timer)
  try { await (await client()).signOut({ scope: 'local' }) } catch { /* offline: the next line still ends it here */ }
  // The library keeps the session when it can't reach the server, which would sign the player back in.
  try { localStorage.removeItem(SESSION_KEY) } catch { /* storage disabled: nothing was kept */ }
  onSession(null)
}

// ---------- Syncing ----------
/** A signed-in request. A refused token is refreshed once. null means the network failed. */
async function call(method: string, path: string, body?: unknown): Promise<Response | null> {
  try {
    const c = await client()
    let token = (await c.getSession()).data.session?.access_token
    for (let again = false; ; again = true) {
      if (!token) return null
      const r = await fetch(API_URL + path, {
        method, signal: AbortSignal.timeout(15_000),
        headers: { Authorization: `Bearer ${token}`, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      if (r.status !== 401 || again) return r
      token = (await c.refreshSession()).data.session?.access_token
    }
  } catch { return null }
}

/** Changes made by syncing itself must not set off another sync. */
let quiet = false
function quietly(fn: () => void) { quiet = true; try { fn() } finally { quiet = false } }

const SETTLE_MS = 3000
const STALE_MS = 60_000
let timer: ReturnType<typeof setTimeout> | undefined
let waiting = false
let lastSync = 0
let running: Promise<boolean> | null = null

/** True once this device and the account agree. */
export function syncNow(): Promise<boolean> {
  clearTimeout(timer)
  timer = undefined
  running ??= oneTab(run).finally(() => { running = null })
  return running
}

/** Two tabs share one device's bookkeeping, so they take turns. */
const oneTab = (fn: () => Promise<boolean>): Promise<boolean> =>
  navigator.locks ? navigator.locks.request('mathme:sync', fn) as Promise<boolean> : fn()

async function run(): Promise<boolean> {
  set({ sync: 'busy' })
  reload() // another tab may have synced while this one waited its turn
  for (let tries = 0; tries < 5; tries++) {
    const user = session?.user.id
    if (!user || getData().sync?.userId !== user || !getData().sync?.active) return false
    quietly(() => update(d => prepare(d, Date.now())))
    const sent = getData()
    const res = await call('POST', '/v1/progress/sync', toBody(sent))
    if (!res) { set({ sync: 'offline' }); return false }
    if (res.status === 409) { quietly(() => update(d => { if (d.sync) d.sync.epoch = null })); continue }
    if (!res.ok) { set({ sync: 'error' }); return false }
    const reply = await res.json().catch(() => null) as Reply | null
    if (!reply) { set({ sync: 'offline' }); return false }
    // Never swap the numbers under a game being played. The server has them; pick up the rest afterwards.
    if (isImmersive()) { waiting = true; set({ sync: 'saved' }); return true }
    if (getData() !== sent) continue // something changed on the way: this reply is already out of date
    quietly(() => update(d => applyReply(d, reply)))
    lastSync = Date.now()
    set({ sync: 'saved' })
    return true
  }
  set({ sync: 'error' })
  return false
}

function soon() {
  if (quiet || account.status !== 'in') return
  if (isImmersive()) { waiting = true; return }
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), SETTLE_MS)
}

const hasSession = () => { try { return localStorage.getItem(SESSION_KEY) !== null } catch { return false } }

/**
 * Call once when the app opens. Resolves when the account's progress is in, or
 * can't be had, so streak freezes aren't spent on days played on another device.
 */
export async function startAccount(): Promise<void> {
  if (!accountsOn) return
  setUpdateHook(soon)
  onImmersive(() => { if (!isImmersive() && waiting) { waiting = false; soon() } })
  window.addEventListener('online', soon)
  // Coming back: see what other devices did. Leaving: don't wait out the timer, the tab may be closed.
  document.addEventListener('visibilitychange', () => {
    const due = document.visibilityState === 'visible' ? Date.now() - lastSync > STALE_MS : timer !== undefined
    if (due && account.status === 'in' && !isImmersive()) void syncNow()
  })
  if (!hasSession()) return set({ status: 'out' }) // guests never download the sign-in library
  await openAccount()
  if (running) await Promise.race([running, new Promise(r => setTimeout(r, 8000))])
}
