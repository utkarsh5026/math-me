import { useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getData, subscribe, update, type Data, type Session } from './storage'
import { newMeta, syncOnce, type Remote, type SyncMeta } from './cloud'
import { sessionKey, type SyncedState } from './sync'

/**
 * Cloud backup through Supabase: the browser glue around `syncOnce`.
 *
 * Off unless VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are set, and
 * never in the way: the game reads and writes localStorage as before, and a
 * round runs in the background a few seconds after something changes, when
 * the tab comes back, and when the network returns. Failures just wait for
 * the next round.
 *
 * Each browser signs in as an anonymous Supabase user on first run. The
 * account lives in this browser's storage; the tables' row-level security
 * (supabase/migrations) keeps every player's rows private to them.
 */

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const cloudEnabled = Boolean(URL_ && KEY)

const META_KEY = 'mathme:sync'
/** Set by "Reset" until the cloud copy is actually erased, so an offline reset can't bring old progress back. */
const WIPE_KEY = 'mathme:sync-wipe'
/** Wait this long after a change so a burst of updates becomes one round. */
const DEBOUNCE_MS = 3000
/** Re-read this much before the cursor: rows committed slightly out of order are still seen. */
const OVERLAP_MS = 30_000
const PAGE = 1000

export type CloudStatus =
  | { kind: 'off' }
  | { kind: 'syncing'; last: number | null }
  | { kind: 'synced'; last: number }
  | { kind: 'offline'; last: number | null }
  | { kind: 'error'; last: number | null; message: string }

let status: CloudStatus = { kind: 'off' }
const statusListeners = new Set<() => void>()
function setStatus(s: CloudStatus) { status = s; statusListeners.forEach(l => l()) }
const lastOk = () => ('last' in status ? status.last : null)

export function useCloudStatus(): CloudStatus {
  return useSyncExternalStore(cb => { statusListeners.add(cb); return () => { statusListeners.delete(cb) } }, () => status)
}

function loadMeta(): SyncMeta {
  try {
    const raw = localStorage.getItem(META_KEY)
    if (raw) return JSON.parse(raw) as SyncMeta
  } catch { /* fall through to a fresh start */ }
  return newMeta(crypto.randomUUID())
}
function saveMeta(m: SyncMeta) {
  try { localStorage.setItem(META_KEY, JSON.stringify(m)) } catch { /* storage full: next round redoes the work */ }
}

let clientPromise: Promise<SupabaseClient> | null = null
function client(): Promise<SupabaseClient> {
  return (clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(URL_!, KEY!)))
}

/** Signs in anonymously the first time; afterwards the saved session is reused. Returns the user id. */
async function signIn(sb: SupabaseClient): Promise<string> {
  const { data } = await sb.auth.getSession()
  if (data.session) return data.session.user.id
  const { data: made, error } = await sb.auth.signInAnonymously()
  if (error || !made.user) throw error ?? new Error('Could not create an account')
  return made.user.id
}

function supabaseRemote(sb: SupabaseClient, uid: string): Remote {
  const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message) }
  return {
    async rev() {
      const { data, error } = await sb.from('progress').select('rev').eq('user_id', uid).maybeSingle()
      fail(error)
      return data?.rev ?? 0
    },
    async load() {
      const { data, error } = await sb.from('progress').select('rev, state').eq('user_id', uid).maybeSingle()
      fail(error)
      return data ? { rev: data.rev as number, state: data.state as SyncedState } : null
    },
    async save(state, rev) {
      if (rev === 0) {
        const { error } = await sb.from('progress').insert({ user_id: uid, state, rev: 1 })
        if (error?.code === '23505') return false // another device created it first
        fail(error)
        return true
      }
      const { data, error } = await sb.from('progress').update({ state, rev: rev + 1 }).eq('user_id', uid).eq('rev', rev).select('rev')
      fail(error)
      return (data?.length ?? 0) === 1
    },
    async push(sessions, device) {
      for (let i = 0; i < sessions.length; i += 500) {
        const rows = sessions.slice(i, i + 500).map(s => ({ user_id: uid, id: sessionKey(s), device, at: s.at, body: s }))
        const { error } = await sb.from('sessions').upsert(rows, { onConflict: 'user_id,id', ignoreDuplicates: true })
        fail(error)
      }
    },
    async pull(cursor, device) {
      const out: Session[] = []
      let newest = cursor
      for (let from = 0; ; from += PAGE) {
        let q = sb.from('sessions').select('body, synced_at').eq('user_id', uid).neq('device', device)
        if (cursor) q = q.gt('synced_at', new Date(Date.parse(cursor) - OVERLAP_MS).toISOString())
        const { data, error } = await q.order('synced_at').range(from, from + PAGE - 1)
        fail(error)
        for (const r of data ?? []) {
          out.push(r.body as Session)
          if (newest === null || Date.parse(r.synced_at) > Date.parse(newest)) newest = r.synced_at as string
        }
        if ((data?.length ?? 0) < PAGE) break
      }
      return { sessions: out, cursor: newest }
    },
    async wipe() {
      const s = await sb.from('sessions').delete().eq('user_id', uid)
      fail(s.error)
      const p = await sb.from('progress').delete().eq('user_id', uid)
      fail(p.error)
    },
  }
}

let meta: SyncMeta | null = null
let running: Promise<void> | null = null
let again = false
let timer: ReturnType<typeof setTimeout> | undefined
/** True while a round writes its result here, so that write doesn't schedule another round. */
let applying = false

const local = {
  read: getData,
  write: (next: Data) => {
    if (localStorage.getItem(WIPE_KEY)) return // the player reset while this round ran: don't bring progress back
    applying = true
    try { update(() => next) } finally { applying = false }
  },
}

async function round() {
  if (!navigator.onLine) { setStatus({ kind: 'offline', last: lastOk() }); return }
  setStatus({ kind: 'syncing', last: lastOk() })
  try {
    const sb = await client()
    const uid = await signIn(sb)
    const remote = supabaseRemote(sb, uid)
    if (localStorage.getItem(WIPE_KEY)) {
      await remote.wipe()
      localStorage.removeItem(WIPE_KEY)
      meta = newMeta(meta?.device ?? crypto.randomUUID())
    }
    meta = await syncOnce(local, remote, meta ?? loadMeta())
    saveMeta(meta)
    setStatus({ kind: 'synced', last: Date.now() })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    setStatus(navigator.onLine ? { kind: 'error', last: lastOk(), message } : { kind: 'offline', last: lastOk() })
  }
}

function run() {
  if (running) { again = true; return }
  running = round().finally(() => {
    running = null
    if (again) { again = false; run() }
  })
}

/** Asks for a sync round after `delay` ms (sooner requests win). */
export function requestSync(delay = DEBOUNCE_MS) {
  if (!cloudEnabled) return
  clearTimeout(timer)
  timer = setTimeout(() => { timer = undefined; run() }, delay)
}

let started = false
/** Starts background sync. Call once when the app opens. */
export function startCloud() {
  if (!cloudEnabled || started) return
  started = true
  meta = loadMeta()
  subscribe(() => { if (!applying) requestSync() })
  addEventListener('online', () => requestSync(0))
  document.addEventListener('visibilitychange', () => {
    // Coming back: fetch what other devices did. Leaving: send pending changes now.
    if (document.visibilityState === 'visible' || timer !== undefined) requestSync(0)
  })
  requestSync(0)
}

/** After "Reset": erase the cloud copy too. The next round does it before anything else, and keeps trying until it succeeds. */
export function resetCloud() {
  if (!cloudEnabled) return
  try { localStorage.setItem(WIPE_KEY, '1') } catch { /* storage disabled: nothing was backed up either */ }
  requestSync(0)
}

/** After "Import": games older than the last upload may have arrived, so upload them all (repeats are ignored). */
export function afterImport() {
  if (!cloudEnabled || !meta) return
  meta = { ...meta, pushedUpTo: null }
  saveMeta(meta)
  requestSync(0)
}
