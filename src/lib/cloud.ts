import type { Data, Session } from './storage'
import { emptyState, merge, mergeSessions, same, stateOf, type SyncedState } from './sync'

/**
 * One round of cloud sync, independent of Supabase so it can be tested
 * against an in-memory server (see cloud.test.ts). `supabase.ts` supplies the
 * real server and decides when to run a round.
 *
 * The device's own copy (localStorage) is always the main one: a round only
 * ever adds what other devices did, and a failed round changes nothing here.
 *
 * A round:
 *   1. Upload games finished since the last round (the server ignores repeats).
 *   2. Download games other devices uploaded since the last round.
 *   3. Merge the progress row. Ask only for its revision number first: if no
 *      other device wrote since our last round, the server still holds our
 *      `base`, so the full row needn't be downloaded. Write the merge back
 *      with "only if the revision is still N"; if another device wrote in
 *      between, start step 3 again with its copy.
 *   4. Apply the result here, keeping anything the player did during the round.
 */

export interface Remote {
  /** Revision of the saved progress, or 0 if there is none. */
  rev(): Promise<number>
  /** The saved progress, or null if there is none. */
  load(): Promise<{ rev: number; state: SyncedState } | null>
  /** Saves `state` if the server is still at `rev` (0: nothing saved yet). False if another device got there first. */
  save(state: SyncedState, rev: number): Promise<boolean>
  /** Uploads games; ones the server already has are ignored. */
  push(sessions: Session[], device: string): Promise<void>
  /** Games uploaded by other devices after `cursor` (null: all), and the new cursor. */
  pull(cursor: string | null, device: string): Promise<{ sessions: Session[]; cursor: string | null }>
  /** Deletes everything saved for this player. */
  wipe(): Promise<void>
}

export interface Local {
  read(): Data
  write(next: Data): void
}

/** What a device remembers between rounds. */
export interface SyncMeta {
  /** Random id of this browser, so it never downloads its own games. */
  device: string
  /** The account this state belongs to (unset in saves made before sign-in existed). */
  uid?: string
  /** Revision of the progress row after the last round (0: never synced). */
  rev: number
  /** The progress both sides agreed on after the last round: the base of the next three-way merge. */
  base: SyncedState | null
  /** Start time of the newest game already uploaded. */
  pushedUpTo: string | null
  /** Server time of the newest game downloaded from another device. */
  cursor: string | null
}

export const newMeta = (device: string, uid?: string): SyncMeta => ({ device, uid, rev: 0, base: null, pushedUpTo: null, cursor: null })

/**
 * The sync state to use for account `uid`.
 *
 * Same account: carry on. Another account (signed in with Google on a second
 * device, or signed out and back in): start over. With no shared base, the
 * first round treats this device's progress as new and *adds* it to the
 * account's, and uploads all of this device's games, so nothing played here is
 * lost and nothing already in the account is counted twice.
 */
export function metaFor(meta: SyncMeta, uid: string): SyncMeta {
  if (meta.uid === uid) return meta
  if (meta.uid === undefined) return { ...meta, uid } // from before sign-in existed: it was this account
  return newMeta(meta.device, uid)
}

/** How many times step 3 retries when other devices keep writing first. */
export const MAX_ATTEMPTS = 3

export async function syncOnce(local: Local, remote: Remote, meta: SyncMeta): Promise<SyncMeta> {
  const start = local.read()

  // 1. Upload new games.
  const fresh = start.sessions.filter(s => meta.pushedUpTo === null || s.at > meta.pushedUpTo)
  if (fresh.length) await remote.push(fresh, meta.device)
  const pushedUpTo = start.sessions.reduce<string | null>((m, s) => (m === null || s.at > m ? s.at : m), meta.pushedUpTo)

  // 2. Download other devices' games.
  const pulled = await remote.pull(meta.cursor, meta.device)

  // 3. Merge the progress row.
  const mine = stateOf(start)
  let merged: SyncedState | null = null
  let rev = 0
  for (let attempt = 0; attempt < MAX_ATTEMPTS && !merged; attempt++) {
    let theirs: SyncedState | null
    let theirRev = await remote.rev()
    if (theirRev === 0) theirs = null
    else if (theirRev === meta.rev && meta.base) theirs = meta.base // nobody else wrote: they still hold our base
    else {
      const row = await remote.load()
      theirs = row?.state ?? null
      theirRev = row?.rev ?? 0
    }
    // No base yet (this device's first round): treat it as a fresh save, so both sides' progress adds up.
    const next = theirs ? merge(meta.base ?? emptyState(), mine, theirs) : mine
    if (theirs && same(next, theirs)) { merged = next; rev = theirRev; break }
    if (await remote.save(next, theirRev)) { merged = next; rev = theirRev + 1 }
  }
  if (!merged) throw new Error('Cloud save is busy; will retry')

  // 4. Apply here. The player may have kept playing during the round, so
  //    merge again with the start of the round as the base: their new changes
  //    land on top of the merged copy and go up next round.
  const now = local.read()
  const next: Data = {
    ...merge(mine, stateOf(now), merged),
    sessions: mergeSessions(now.sessions, pulled.sessions),
  }
  if (!same(next, now)) local.write(next)

  return { ...meta, rev, base: merged, pushedUpTo, cursor: pulled.cursor ?? meta.cursor }
}
