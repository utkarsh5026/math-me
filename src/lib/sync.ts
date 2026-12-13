import { MAX_SESSIONS, empty, type Card, type Data, type Session } from './storage'

/**
 * Merging two copies of a player's save, for the cloud backup.
 *
 * The problem: the same progress lives on this device and in the cloud, and
 * either can change while the other isn't looking (a second device played, or
 * this one played offline). Picking "the newest copy" would throw away
 * whatever the other side earned. So every field gets a rule that keeps both
 * sides' work.
 *
 * Most rules are *three-way*: besides the local and remote copies they look at
 * the `base`, the last copy both sides agreed on. Comparing each side with the
 * base says who changed what since then:
 *
 *   - counters (XP, gems, freezes): local earned `local − base`, so the result
 *     is `remote + (local − base)`. Spending works too: a negative difference.
 *   - settings (daily goal, sound) and adaptive levels: whichever side changed
 *     since the base wins; if only the remote changed, take it.
 *   - records (bests, daily times): if both sides set a new record, keep the
 *     better one, which needs to know whether lower or higher is better.
 *   - sets (badges, freeze days, chest days, low-is-better keys): union.
 *   - review cards: a card changed on one side wins; changed on both keeps the
 *     one reviewed later (later due day).
 *
 * Sessions are a log of finished games, never edited, so merging them is a
 * union keyed by when the game started and which mode it was.
 */

/** The save without its session log: the part stored as one row in the cloud. */
export type SyncedState = Omit<Data, 'sessions'>

export function stateOf(d: Data): SyncedState {
  const { sessions: _sessions, ...rest } = d
  return rest
}

export const emptyState = (): SyncedState => stateOf(empty())

/** A game's identity: two games can't start in the same millisecond in the same mode. */
export const sessionKey = (s: Session): string => `${s.at}|${s.mode}`

/** Deep equality for JSON values, ignoring key order. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a).filter(k => (a as Record<string, unknown>)[k] !== undefined)
  const kb = Object.keys(b).filter(k => (b as Record<string, unknown>)[k] !== undefined)
  if (ka.length !== kb.length) return false
  return ka.every(k => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/** Whichever side changed since the base wins; if both changed, local does. */
function pick<T>(base: T, local: T, remote: T): T {
  return same(local, base) ? remote : local
}

const counter = (base: number, local: number, remote: number) => Math.max(0, remote + local - base)

const keysOf = (...maps: Record<string, unknown>[]) => [...new Set(maps.flatMap(m => Object.keys(m)))]

/** Merges two maps key by key; `both` settles keys that both sides changed. */
function mergeMap<V>(
  base: Record<string, V>, local: Record<string, V>, remote: Record<string, V>,
  both: (l: V | undefined, r: V | undefined, key: string) => V | undefined,
): Record<string, V> {
  const out: Record<string, V> = {}
  for (const k of keysOf(base, local, remote)) {
    const b = base[k], l = local[k], r = remote[k]
    const v = same(l, b) ? r : same(r, b) ? l : both(l, r, k)
    if (v !== undefined) out[k] = v
  }
  return out
}

const union = (a: string[], b: string[]) => [...new Set([...a, ...b])].sort()

/** The better of two records, or the one that exists. */
function better(l: number | undefined, r: number | undefined, lowerIsBetter: boolean): number | undefined {
  if (l === undefined) return r
  if (r === undefined) return l
  return lowerIsBetter ? Math.min(l, r) : Math.max(l, r)
}

/** Two edits of the same review card: keep a card over a deletion, else the later review. */
function laterCard(l: Card | undefined, r: Card | undefined): Card | undefined {
  if (!l || !r) return l ?? r
  if (l.due !== r.due) return l.due > r.due ? l : r
  return l.lapses >= r.lapses ? l : r
}

export function merge(base: SyncedState, local: SyncedState, remote: SyncedState): SyncedState {
  const lowBest = { ...remote.lowBest, ...local.lowBest }
  const badges: Record<string, string> = { ...remote.badges }
  for (const [id, day] of Object.entries(local.badges)) {
    if (badges[id] === undefined || day < badges[id]) badges[id] = day // keep the day it was first earned
  }
  const daily: Record<string, number> = {}
  for (const k of keysOf(local.daily, remote.daily)) daily[k] = better(local.daily[k], remote.daily[k], true)!

  return {
    version: 1,
    xp: counter(base.xp, local.xp, remote.xp),
    gems: counter(base.gems, local.gems, remote.gems),
    freezes: counter(base.freezes, local.freezes, remote.freezes),
    dailyGoal: pick(base.dailyGoal, local.dailyGoal, remote.dailyGoal),
    sound: pick(base.sound, local.sound, remote.sound),
    levels: mergeMap(base.levels as Record<string, number>, local.levels as Record<string, number>, remote.levels as Record<string, number>, l => l),
    best: mergeMap(base.best, local.best, remote.best, (l, r, k) => better(l, r, lowBest[k] === true)),
    cards: mergeMap(base.cards, local.cards, remote.cards, laterCard),
    lowBest,
    daily,
    badges,
    frozenDays: union(local.frozenDays, remote.frozenDays),
    chests: union(local.chests, remote.chests),
  }
}

/** Union of two session logs by game identity, oldest first, keeping the newest `max`. */
export function mergeSessions(local: Session[], incoming: Session[], max = MAX_SESSIONS): Session[] {
  const byKey = new Map<string, Session>()
  for (const s of [...local, ...incoming]) if (!byKey.has(sessionKey(s))) byKey.set(sessionKey(s), s)
  const all = [...byKey.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  return all.length > max ? all.slice(-max) : all
}
