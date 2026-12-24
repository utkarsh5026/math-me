import { empty, lowerIsBetter, type Card, type Data, type Session } from './storage'

/**
 * Keeping one player's progress the same on every device, without a network in
 * sight: this file only works out what to send and what a reply means.
 *
 * The danger is counting something twice. If a phone sends "add 100 XP" and the
 * reply is lost, it can't tell whether the server heard, so it asks again and
 * the player gets 200. So a device never says "add". It says "I have earned 100
 * in total", which is just as true the second time. The server keeps one such
 * total per device and adds them up. Everything else merges by a rule where a
 * repeat changes nothing either: the better record, the union of two lists, the
 * latest version of a review card.
 */

export interface Totals { xp: number; gems: number; freezes: number }
interface Stamped<T> { at: number; value: T }

/** Things that change rather than grow, each with when it last changed. A null value was removed. */
interface Stamps {
  cards: Record<string, Stamped<Card | null>>
  levels: Record<string, Stamped<number | null>>
  dailyGoal: Stamped<number> | null
}

export interface SyncMeta {
  userId: string
  /** False after signing out: the progress on this device no longer belongs to the account. */
  active: boolean
  deviceId: string
  /** Which "life" of the account this is. It goes up when the player erases everything. */
  epoch: number | null
  /** Goes up whenever `own` changes, so the server can tell a late message from a new one. */
  seq: number
  /** What this device has earned minus what it has spent, for this account. */
  own: Totals
  /** The numbers on screen when `own` was last worked out. Any difference since then was earned here. */
  shown: Totals
  /** null until this device has first joined in. */
  stamps: Stamps | null
}

type Best = [number, 'min' | 'max']
type Lists = Pick<Data, 'chests' | 'frozenDays' | 'tried' | 'howto' | 'news' | 'bossLooks' | 'untanglePics'>

export interface Progress extends Lists, Stamps {
  sessions: Session[]
  best: Record<string, Best>
  daily: Record<string, number>
  badges: Record<string, string>
  chunks: boolean
}

export interface SyncBody { deviceId: string; epoch: number | null; counter: Totals & { seq: number }; progress: Progress }
export interface Reply { epoch: number; stale: boolean; others: Totals; progress: Progress }

const zero = (): Totals => ({ xp: 0, gems: 0, freezes: 0 })
const same = (a: unknown, b: unknown) => canonical(a) === canonical(b)

/** The same text for the same value, whatever order its keys are in (the server's database reorders them). */
function canonical(v: unknown): string {
  return JSON.stringify(v, (_, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))
}

/** The daily goal nobody has touched yet: a new device must not overrule the goal the player chose elsewhere. */
const DEFAULT_GOAL = empty().dailyGoal

/** Notice what changed since the last look, and note when. */
function restamp<T>(now: Record<string, T>, before: Record<string, Stamped<T | null>>, at: number): Record<string, Stamped<T | null>> {
  const out: Record<string, Stamped<T | null>> = {}
  for (const [k, value] of Object.entries(now)) {
    const b = before[k]
    out[k] = b && same(b.value, value) ? b : { at, value }
  }
  // Gone from here but not marked: it was removed on this device. Leaving it out would
  // look like "never had it", and another device would bring it back.
  for (const [k, b] of Object.entries(before)) if (!(k in out)) out[k] = b.value === null ? b : { at, value: null }
  return out
}

function stamp(d: Data, before: Stamps | null, now: number): Stamps {
  // Joining: these may be months old, so time 0 lets anything the account already has win.
  const at = before ? now : 0
  const b = before ?? { cards: {}, levels: {}, dailyGoal: null }
  const goalSame = b.dailyGoal ? b.dailyGoal.value === d.dailyGoal : d.dailyGoal === DEFAULT_GOAL
  return {
    cards: restamp(d.cards, b.cards, at),
    levels: restamp(d.levels as Record<string, number>, b.levels, at),
    dailyGoal: goalSame ? b.dailyGoal : { at, value: d.dailyGoal },
  }
}

const numbers = (o: Record<string, number>) => Object.entries(o).filter(([, v]) => Number.isFinite(v))
const plausible = (s: Session) => [s.durationMs, s.attempted, s.correct].every(n => Number.isFinite(n) && n >= 0) && Number.isFinite(s.score)

/** Bring the bookkeeping up to date. Save the result before sending, so a retry repeats itself exactly. */
export function prepare(d: Data, now: number): Data {
  const s = d.sync!
  const at: Totals = { xp: Math.round(d.xp), gems: Math.round(d.gems), freezes: Math.round(d.freezes) }
  const own: Totals = {
    xp: Math.max(0, s.own.xp + at.xp - s.shown.xp),
    gems: s.own.gems + at.gems - s.shown.gems,
    freezes: s.own.freezes + at.freezes - s.shown.freezes,
  }
  return { ...d, sync: { ...s, own, shown: at, seq: same(own, s.own) ? s.seq : s.seq + 1, stamps: stamp(d, s.stamps, now) } }
}

/** What to send. Call it on what prepare() returned. */
export function toBody(d: Data): SyncBody {
  const { deviceId, epoch, seq, own, stamps } = d.sync!
  return {
    deviceId, epoch, counter: { seq, ...own },
    progress: {
      ...stamps!,
      sessions: d.sessions.filter(plausible),
      best: Object.fromEntries(numbers(d.best).map(([k, v]): [string, Best] => [k, [v, lowerIsBetter(k) ? 'min' : 'max']])),
      daily: Object.fromEntries(numbers(d.daily)),
      badges: d.badges, chunks: d.chunks,
      chests: d.chests, frozenDays: d.frozenDays, tried: d.tried, howto: d.howto, news: d.news, bossLooks: d.bossLooks, untanglePics: d.untanglePics,
    },
  }
}

const present = <T,>(m: Record<string, Stamped<T | null>>) =>
  Object.fromEntries(Object.entries(m).flatMap(([k, v]) => (v.value === null ? [] : [[k, v.value]])))

/**
 * Take on the merged progress. Only safe if nothing changed here since the body
 * was made: otherwise drop the reply and sync again, which costs nothing.
 */
export function applyReply(d: Data, r: Reply): Data {
  const s = d.sync!
  // Stale: the player erased everything on another device, so what this one had earned is gone too.
  const own = r.stale ? zero() : s.own
  const shown: Totals = {
    xp: own.xp + r.others.xp,
    gems: Math.max(0, own.gems + r.others.gems), // two offline devices can spend the same gems
    freezes: Math.max(0, own.freezes + r.others.freezes),
  }
  const { cards, levels, dailyGoal, best, ...rest } = r.progress
  return {
    ...d, ...rest, ...shown,
    best: Object.fromEntries(Object.entries(best).map(([k, [v]]) => [k, v])),
    cards: present(cards), levels: present(levels), dailyGoal: dailyGoal?.value ?? DEFAULT_GOAL,
    sync: { ...s, epoch: r.epoch, own, shown, seq: r.stale ? 0 : s.seq, stamps: { cards, levels, dailyGoal } },
  }
}

/** Sound is a setting of the device, so it outlives whoever's progress was here. */
const cleared = (d: Data): Data => ({ ...empty(), sound: d.sound })

/** Sign in. Progress made as a guest comes along; another player's never does. */
export function join(d: Data, userId: string, deviceId: string): Data {
  const s = d.sync
  if (s?.userId === userId) return s.active ? d : { ...d, sync: { ...s, active: true } }
  const mine = s?.active ? cleared(d) : d
  return { ...mine, sync: { userId, active: true, deviceId, epoch: null, seq: 0, own: zero(), shown: zero(), stamps: null } }
}

/** Sign out. The progress stays safe in the account and leaves this device, so the next person starts fresh. */
export function leave(d: Data): Data {
  return { ...cleared(d), sync: d.sync && { ...d.sync, active: false, shown: zero(), stamps: null } }
}

/** The player erased everything, and the server has said so. */
export function erased(d: Data, epoch: number): Data {
  return { ...cleared(d), sync: d.sync && { ...d.sync, epoch, seq: 0, own: zero(), shown: zero(), stamps: null } }
}

/** The account is deleted. The progress stays on this device, as a guest's. */
export function forget(d: Data): Data { return { ...d, sync: undefined } }
