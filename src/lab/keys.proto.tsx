import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { blast } from '../components/Celebrate'
import HowTo, { HowToBtn, type Aim } from '../components/HowTo'
import Mascot, { usePi, type Mood } from '../components/Mascot'
import { Icon } from '../components/icons'
import { int, seeded, shuffle, type Rng } from '../lib/rng'
import type { HowToStep, Shot } from '../lib/howto'
import { useImmersive } from '../lib/immersive'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Keys (prototype): a memory puzzle with sums. A row of keys shows their
 * numbers for a few seconds, then they flip face down and only their pictures
 * stay. Open every lock with two keys whose numbers add up to it. Each key
 * works twice, so a key that two locks need can't also go on a third: plan
 * which pairs to spend. A wrong pair says "too high" or "too low" and costs a
 * heart, never a key.
 *
 * Fair: every vault is built from a real plan, so it can always be opened, and
 * an exact solver checks the vault after every lock. If a move leaves no way to
 * open the rest, the game says so at once, shows why in the keys' own pictures
 * and numbers, and offers to take that move back with a pair that works. A
 * dead end is a learning moment, not a loss.
 *
 * Gentle on purpose: Easy vaults have no traps at all (no order of right pairs
 * gets stuck). Normal keeps the chance that random right pairs get stuck
 * between 10% and 40%, Hard between 35% and 80%, worked out exactly.
 *
 * The solver was checked out of tree against a plain brute force (every pair
 * for every lock) on 3,000 random small vaults: no mismatches. When this becomes
 * a real mode, the solver and vault maker move to src/lib/keys.ts with that
 * brute-force test, and the How to play to src/lib/keysHowto.ts with a replay test.
 */

// ---------- rules and solver ----------

/** Uses left on each key: 2 when new, 0 when worn out. */
type Uses = readonly number[]
type Pair = readonly [number, number]
type Move = { lock: number; pair: Pair }

/** Pairs of keys with a use left whose numbers add up to `target`. */
function pairsFor(keys: readonly number[], uses: Uses, target: number): Pair[] {
  const out: Pair[] = []
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++)
    if (uses[i] > 0 && uses[j] > 0 && keys[i] + keys[j] === target) out.push([i, j])
  return out
}

const spend = (uses: Uses, [i, j]: Pair) => uses.map((u, k) => (k === i || k === j ? u - 1 : u))

/**
 * Exact solver for one vault. `shut` lists the locks still shut. Locks can be
 * opened in any order, so `solve` tries every pair for the first shut lock and
 * recurses, memoized on uses + shut locks, and returns one plan or null.
 * `deadRate` is the exact chance of getting stuck if every move is a right pair
 * picked at random: 0 means the vault has no traps.
 */
function makeSolver(keys: readonly number[], locks: readonly number[]) {
  const memo = new Map<string, Move[] | null>()
  const solve = (uses: Uses, shut: readonly number[]): Move[] | null => {
    if (shut.length === 0) return []
    const id = uses.join('') + '|' + shut.join(',')
    const hit = memo.get(id)
    if (hit !== undefined) return hit
    let res: Move[] | null = null
    const [l, ...rest] = shut
    for (const p of pairsFor(keys, uses, locks[l])) {
      const sub = solve(spend(uses, p), rest)
      if (sub) { res = [{ lock: l, pair: p }, ...sub]; break }
    }
    memo.set(id, res)
    return res
  }
  const deadMemo = new Map<string, number>()
  const deadRate = (uses: Uses, shut: readonly number[]): number => {
    if (shut.length === 0) return 0
    const id = uses.join('') + '|' + shut.join(',')
    const hit = deadMemo.get(id)
    if (hit !== undefined) return hit
    const moves = shut.flatMap(l => pairsFor(keys, uses, locks[l]).map(pair => ({ lock: l, pair })))
    const r = moves.length === 0 ? 1 : moves.reduce((s, m) => s + deadRate(spend(uses, m.pair), shut.filter(x => x !== m.lock)), 0) / moves.length
    deadMemo.set(id, r)
    return r
  }
  return { solve, deadRate }
}

/** Why a vault is stuck, built only from what the player can see. */
type Stuck =
  | { kind: 'none'; lock: number; need: Pair | null; worn: number | null }  // no two keys left add up to this lock
  | { kind: 'clash'; locks: number[]; key: number; left: number }          // these locks all need one key, which hasn't enough uses
  | { kind: 'other' }

function whyStuck(keys: readonly number[], locks: readonly number[], uses: Uses, shut: readonly number[]): Stuck {
  for (const l of shut) {
    if (pairsFor(keys, uses, locks[l]).length === 0) {
      const need = pairsFor(keys, keys.map(() => 2), locks[l])[0] ?? null
      const worn = need ? (uses[need[0]] === 0 ? need[0] : uses[need[1]] === 0 ? need[1] : null) : null
      return { kind: 'none', lock: l, need, worn }
    }
  }
  for (let k = 0; k < keys.length; k++) {
    const needK = shut.filter(l => pairsFor(keys, uses, locks[l]).every(p => p[0] === k || p[1] === k))
    if (needK.length > uses[k]) return { kind: 'clash', locks: needK, key: k, left: uses[k] }
  }
  return { kind: 'other' }
}

// ---------- vaults ----------

type Vault = { keys: number[]; locks: number[]; dead: number }
type Size = { keys: number; locks: number; lo: number; hi: number; dead: [number, number] }

/**
 * A vault with `size.keys` keys (different numbers in lo..hi) and `size.locks`
 * locks (different sums). Built from a real plan, so it can always be opened;
 * kept only when its trap rate is inside `size.dead` (else the closest of 400 tries).
 */
function makeVault(size: Size, rng: Rng): Vault {
  let best: { v: Vault; gap: number } | null = null
  for (let tries = 0; tries < 400; tries++) {
    const keys = shuffle(rng, Array.from({ length: size.hi - size.lo + 1 }, (_, i) => size.lo + i)).slice(0, size.keys)
    const uses = keys.map(() => 2)
    const locks: number[] = []
    for (let g = 0; g < 50 && locks.length < size.locks; g++) {
      const i = int(rng, 0, keys.length - 1), j = int(rng, 0, keys.length - 1)
      if (i === j || uses[i] === 0 || uses[j] === 0 || locks.includes(keys[i] + keys[j])) continue
      uses[i]--; uses[j]--; locks.push(keys[i] + keys[j])
    }
    if (locks.length < size.locks) continue
    locks.sort((a, b) => a - b)
    const dead = makeSolver(keys, locks).deadRate(keys.map(() => 2), locks.map((_, l) => l))
    const v = { keys, locks, dead }
    const [a, b] = size.dead
    if (dead >= a && dead <= b) return v
    const gap = dead < a ? a - dead : dead - b
    if (!best || gap < best.gap) best = { v, gap }
  }
  return best!.v
}

type Level = 'easy' | 'normal' | 'hard'
const LEVELS: Record<Level, { label: string; size: Size }> = {
  easy: { label: 'Easy', size: { keys: 4, locks: 2, lo: 1, hi: 9, dead: [0, 0] } },
  normal: { label: 'Normal', size: { keys: 5, locks: 3, lo: 1, hi: 12, dead: [0.1, 0.4] } },
  hard: { label: 'Hard', size: { keys: 6, locks: 4, lo: 2, hi: 15, dead: [0.35, 0.8] } },
}
/** The run grows a key every two vaults: 4 keys and 2 locks, up to 7 keys and 5 locks. */
const runSize = (cracked: number): Size => {
  const k = Math.min(7, 4 + Math.floor(cracked / 2))
  return k === 7 ? { keys: 7, locks: 5, lo: 2, hi: 18, dead: [0.35, 0.85] } : LEVELS[k === 4 ? 'easy' : k === 5 ? 'normal' : 'hard'].size
}
/** How long the numbers show before the keys flip: 1.5 s plus 0.9 s a key. */
const studyMs = (keys: number) => 1500 + 900 * keys
const HEARTS = 3
const starsFor = (slips: number) => Math.max(1, 3 - slips)

// ---------- proposed sounds (move into sfx when built) ----------

let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const proto = {
  /** Keys flip face down: a soft falling tick per key, 45 ms apart. Triangle 900→600 Hz, 0.04 s each. */
  flip(n = 4) { for (let i = 0; i < Math.min(n, 7); i++) tone(900, i * 0.045, 0.04, 'triangle', 0.05, 600) },
  /** A lock opens: a low click, then two bright notes. Square 220 Hz 0.05 s, triangle 1320 and 1760 Hz. */
  unlock() { tone(220, 0, 0.05, 'square', 0.05); tone(1320, 0.06, 0.06, 'triangle', 0.08); tone(1760, 0.11, 0.14, 'triangle', 0.08) },
  /** A key wears out: a soft drooping note. Sine 520→260 Hz, 0.16 s. */
  worn() { tone(520, 0, 0.16, 'sine', 0.07, 260) },
  /** Stuck: the lock rattles but won't turn. Three quick low square clicks, 150 Hz. */
  jam() { [0, 0.07, 0.14].forEach(t => tone(150, t, 0.05, 'square', 0.05)) },
}

// ---------- pieces ----------

/** Each key's picture, kept when it is face down, and its colour. */
const LOOKS: { shape: string; tone: Tone }[] = [
  { shape: 'star', tone: 'sun' }, { shape: 'heart', tone: 'pink' }, { shape: 'moon', tone: 'violet' }, { shape: 'drop', tone: 'sky' },
  { shape: 'diamond', tone: 'mint' }, { shape: 'triangle', tone: 'orange' }, { shape: 'circle', tone: 'lime' },
]
const SHAPE_NAMES: Record<string, string> = { star: 'star', heart: 'heart', moon: 'moon', drop: 'drop', diamond: 'diamond', triangle: 'triangle', circle: 'circle' }

function Shape({ shape, size, fill }: { shape: string; size: number; fill: string }) {
  const p = { fill, stroke: 'rgb(42 31 92 / .35)', strokeWidth: 1.2, strokeLinejoin: 'round' as const }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="block">
      {shape === 'star' && <polygon {...p} points="12,2.8 14.7,8.6 21,9.3 16.3,13.6 17.6,19.9 12,16.7 6.4,19.9 7.7,13.6 3,9.3 9.3,8.6" />}
      {shape === 'heart' && <path {...p} d="M12 20.5s-8-4.9-8-10.6A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 8 2.6c0 5.7-8 10.6-8 10.6z" />}
      {shape === 'moon' && <path {...p} d="M15.5 3.2a8.8 8.8 0 1 0 5.3 13.5A7.2 7.2 0 0 1 15.5 3.2z" />}
      {shape === 'drop' && <path {...p} d="M12 2.8c4.3 5.2 6.5 8.6 6.5 11.7a6.5 6.5 0 0 1-13 0c0-3.1 2.2-6.5 6.5-11.7z" />}
      {shape === 'diamond' && <polygon {...p} points="12,2.5 20.5,12 12,21.5 3.5,12" />}
      {shape === 'triangle' && <polygon {...p} points="12,3.5 21,19.5 3,19.5" />}
      {shape === 'circle' && <circle {...p} cx="12" cy="12" r="8" />}
    </svg>
  )
}

type KeyState = 'idle' | 'picked' | 'good' | 'bad' | 'worn' | 'trouble'

/** A key tag: its number face up, its picture face down, and a pip for each use left. */
function KeyTag({ i, value, up, uses, state, onClick, size = 'md' }: {
  i: number; value: number; up: boolean; uses: number; state: KeyState; onClick?: () => void; size?: 'sm' | 'md'
}) {
  const look = LOOKS[i % LOOKS.length]
  const [face, side, ink] = PALETTE[look.tone]
  const worn = state === 'worn'
  const h = size === 'sm' ? 'h-14' : 'h-[clamp(62px,10dvh,86px)]'
  const ring = state === 'picked' ? '0 0 0 4px var(--color-violet)' : state === 'good' ? '0 0 0 4px var(--color-mint)' : state === 'bad' ? '0 0 0 4px var(--color-coral)' : state === 'trouble' ? '0 0 0 4px var(--color-coral)' : ''
  const body = (
    <motion.div className="relative w-full" style={{ perspective: 500 }}
      animate={{ y: state === 'picked' ? -7 : 0, rotate: worn ? -7 : 0, opacity: worn ? 0.4 : 1, x: state === 'bad' ? [0, -6, 6, -4, 4, 0] : 0 }}
      transition={{ type: 'spring', stiffness: 600, damping: 30, x: { type: 'tween', duration: 0.3 } }}>
      <motion.div className={`relative w-full ${h}`} style={{ transformStyle: 'preserve-3d' }} initial={false}
        animate={{ rotateY: up ? 0 : 180 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
        {[true, false].map(front => (
          <div key={String(front)} className="absolute inset-0 grid place-items-center rounded-2xl"
            style={{
              background: worn ? 'var(--color-soft)' : face, boxShadow: `0 5px 0 ${worn ? 'var(--color-line)' : side}${ring ? ', ' + ring : ''}`,
              backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: front ? undefined : 'rotateY(180deg)',
            }}>
            {/* the tag's hole, so it reads as a key tag */}
            <span className="absolute left-1/2 top-1.5 size-2.5 -translate-x-1/2 rounded-full bg-bg" />
            {front
              ? <>
                  <span className="num pt-1.5 font-display font-bold leading-none" style={{ color: worn ? 'var(--color-muted)' : ink, fontSize: size === 'sm' ? 24 : 'clamp(26px,4.4dvh,36px)' }}>{value}</span>
                  <span className="absolute bottom-1 right-1.5"><Shape shape={look.shape} size={size === 'sm' ? 12 : 15} fill="#fff" /></span>
                </>
              : <span className="pt-1.5"><Shape shape={look.shape} size={size === 'sm' ? 26 : 34} fill={worn ? 'var(--color-line)' : '#fff'} /></span>}
          </div>
        ))}
      </motion.div>
      <div className="mt-2.5 flex justify-center gap-1" aria-hidden>
        {[0, 1].map(u => (
          <motion.span key={u} className="block size-2.5 rounded-full" initial={false} style={{ background: u < uses ? '#ffc83d' : 'var(--color-line)' }}
            animate={{ scale: u < uses ? 1 : 0.7 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} />
        ))}
      </div>
    </motion.div>
  )
  const label = `${SHAPE_NAMES[look.shape]} key${up ? `, ${value}` : ''}, ${uses === 0 ? 'worn out' : uses === 1 ? 'one use left' : 'two uses left'}`
  return onClick
    ? <button type="button" onClick={onClick} disabled={worn} aria-pressed={state === 'picked'} aria-label={label} className="block w-full">{body}</button>
    : <div aria-label={label}>{body}</div>
}

type LockState = 'shut' | 'sel' | 'open' | 'trouble'

/** A padlock with the number its two keys must add up to. */
function Lock({ target, state, onClick, size = 'md', shake = 0 }: { target: number; state: LockState; onClick?: () => void; size?: 'sm' | 'md'; shake?: number }) {
  const open = state === 'open'
  const [face, side, ink] = state === 'sel' ? PALETTE.sun : open ? PALETTE.mint : state === 'trouble' ? PALETTE.coral : PALETTE.white
  const w = size === 'sm' ? 54 : 64
  const body = (
    <motion.div key={shake} className="flex flex-col items-center" style={{ width: w }}
      animate={shake ? { x: [0, -5, 5, -3, 3, 0] } : { x: 0 }} transition={{ duration: 0.32 }}>
      <svg width={w * 0.62} height={w * 0.42} viewBox="0 0 40 27" aria-hidden className="overflow-visible">
        <motion.path d="M9 27V15a11 11 0 0 1 22 0v12" fill="none" strokeWidth={6} strokeLinecap="round"
          stroke={open ? 'var(--color-mint-d)' : state === 'sel' ? 'var(--color-sun-d)' : 'var(--color-muted)'}
          initial={false} animate={open ? { y: -7, rotate: -28, x: -3 } : { y: 0, rotate: 0, x: 0 }}
          style={{ originX: '31px', originY: '27px' }} transition={{ type: 'spring', stiffness: 380, damping: 16 }} />
      </svg>
      <motion.div className="-mt-0.5 grid w-full place-items-center rounded-2xl" initial={false}
        animate={{ scale: state === 'sel' ? 1.06 : 1 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
        style={{ height: size === 'sm' ? 40 : 'clamp(44px,6.6dvh,54px)', background: face, boxShadow: `0 4px 0 ${side}`, border: state === 'shut' ? '2px solid var(--color-line)' : undefined }}>
        {open
          ? <Icon name="check" size={size === 'sm' ? 22 : 26} weight={3} style={{ color: ink }} />
          : <span className="num font-display font-bold leading-none" style={{ color: ink, fontSize: size === 'sm' ? 22 : 'clamp(22px,3.4dvh,28px)' }}>{target}</span>}
      </motion.div>
    </motion.div>
  )
  return onClick && !open
    ? <button type="button" onClick={onClick} aria-pressed={state === 'sel'} aria-label={`Lock ${target}`}>{body}</button>
    : <div aria-label={`Lock ${target}${open ? ', open' : ''}`}>{body}</div>
}

/** A key named inline in text: its picture, and its number when shown. */
function K({ i, keys, show }: { i: number; keys: readonly number[]; show?: boolean }) {
  const look = LOOKS[i % LOOKS.length]
  const [face, side, ink] = PALETTE[look.tone]
  return (
    <span className="mx-0.5 inline-flex translate-y-[3px] items-center gap-0.5 rounded-lg px-1 align-baseline leading-none" style={{ background: face, boxShadow: `0 2px 0 ${side}`, color: ink }}>
      <Shape shape={look.shape} size={14} fill="#fff" />
      {show && <b className="num font-display text-[15px]">{keys[i]}</b>}
    </span>
  )
}

const Hearts = ({ n, of = HEARTS }: { n: number; of?: number }) => (
  <div className="flex gap-1" aria-label={`${n} hearts left`}>
    {Array.from({ length: of }, (_, i) => (
      <motion.span key={i} initial={false} animate={{ scale: i < n ? 1 : 0.8, opacity: i < n ? 1 : 0.35 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
        <Icon name="heart" size={22} weight={2} style={{ fill: i < n ? '#ff6b6b' : 'transparent', color: i < n ? '#d64545' : 'var(--color-line)' }} />
      </motion.span>
    ))}
  </div>
)

const Stars = ({ n, size = 30 }: { n: number; size?: number }) => (
  <div className="flex justify-center gap-1">{[0, 1, 2].map(i => <Icon key={i} name="star" size={size} weight={2} style={{ fill: i < n ? '#ffc83d' : 'transparent', color: i < n ? '#d99a00' : 'var(--color-line)' }} />)}</div>
)

function PiSays({ pi, children }: { pi: { mood: Mood; play: number; rest: Mood }; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <Mascot mood={pi.mood} play={pi.play} size={54} />
      <div className="relative min-h-12 flex-1 rounded-2xl bg-card px-3 py-2 font-semibold leading-snug text-body shadow-[0_3px_0_var(--color-side)]">
        <span className="absolute -left-1.5 top-1/2 size-3 -translate-y-1/2 rotate-45 bg-card" />
        <div className="relative">{children}</div>
      </div>
    </div>
  )
}

/** The two keys you're trying, and what they add up to against the chosen lock. */
function Tray({ keys, picks, flash, target }: { keys: readonly number[]; picks: number[]; flash: Flash | null; target: number | null }) {
  const slot = (k: number | undefined) => {
    if (k === undefined) return <span className="grid size-11 place-items-center rounded-xl border-2 border-dashed border-line font-display text-xl font-bold text-muted">?</span>
    const look = LOOKS[k % LOOKS.length]
    const [face, side, ink] = PALETTE[look.tone]
    return (
      <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 24 }}
        className="grid size-11 place-items-center rounded-xl" style={{ background: face, boxShadow: `0 3px 0 ${side}`, color: ink }}>
        {flash ? <b className="num font-display text-xl">{keys[k]}</b> : <Shape shape={look.shape} size={22} fill="#fff" />}
      </motion.span>
    )
  }
  const sorted = flash ? [flash.pair[0], flash.pair[1]] : picks
  return (
    <div className="flex items-center justify-center gap-2 font-display text-2xl font-bold text-muted" aria-live="polite">
      {slot(sorted[0])}<span>+</span>{slot(sorted[1])}<span>=</span>
      {flash && !flash.ok
        ? <span className="flex items-center gap-1.5">
            <span className="num text-bad line-through decoration-2">{flash.sum}</span>
            <span className="rounded-full bg-coral px-2 py-0.5 text-sm text-white">{flash.sum > (target ?? 0) ? 'too high' : 'too low'}</span>
          </span>
        : <span className={`num ${flash?.ok ? 'text-mint-d' : 'text-ink'}`}>{target ?? ''}</span>}
    </div>
  )
}

// ---------- one vault ----------

type Flash = { pair: Pair; sum: number; ok: boolean }
type Snap = { uses: number[]; shut: number[]; move: Move }
type Result = { won: boolean; stars: number; hearts: number }
type Phase = 'study' | 'play' | 'stuck' | 'won' | 'lost'

function Play({ vault, kind, hearts: startHearts, title, cracked = 0, onNext, onRetry, onQuit, onHelp }: {
  vault: Vault; kind: 'vault' | 'run'; hearts: number; title: string; cracked?: number
  onNext: (r: Result) => void; onRetry?: (r: Result) => void; onQuit: () => void; onHelp: () => void
}) {
  const { keys, locks } = vault
  const solver = useMemo(() => makeSolver(keys, locks), [keys, locks])
  const reduced = !!useReducedMotion()
  const [phase, setPhase] = useState<Phase>('study')
  const [uses, setUses] = useState<number[]>(() => keys.map(() => 2))
  const [shut, setShut] = useState<number[]>(() => locks.map((_, l) => l))
  const [sel, setSel] = useState(0)
  const [picks, setPicks] = useState<number[]>([])
  const [flash, setFlash] = useState<Flash | null>(null)
  const [hearts, setHearts] = useState(startHearts)
  const [slips, setSlips] = useState(0)
  const [hist, setHist] = useState<Snap[]>([])
  const [stuck, setStuck] = useState<Stuck | null>(null)
  const [hint, setHint] = useState<Move | null>(null)
  const [shake, setShake] = useState(0)
  const [pi, react] = usePi(phase === 'study' ? 'memorize' : phase === 'stuck' ? 'worried' : phase === 'lost' ? 'dizzy' : phase === 'won' ? 'idle' : 'focus')
  const timers = useRef<number[]>([])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useImmersive(true)

  const hidden = useRef(false)
  const hide = () => {
    if (hidden.current) return
    hidden.current = true
    proto.flip(keys.length)
    setPhase('play')
  }
  useEffect(() => {
    later(hide, studyMs(keys.length))
  }, [])

  const lose = () => { setPhase('lost'); later(() => sfx.womp(), 150) }

  const open = (l: number, pair: Pair) => {
    const nu = spend(uses, pair), ns = shut.filter(x => x !== l)
    setHist(h => [...h, { uses, shut, move: { lock: l, pair } }])
    setUses(nu); setShut(ns); setFlash(null); setPicks([])
    if (nu[pair[0]] === 0 || nu[pair[1]] === 0) later(() => proto.worn(), 140)
    if (hint?.lock === l) setHint(null)
    if (ns.length === 0) {
      setPhase('won'); react('party')
      later(() => { sfx.win(); blast(slips === 0 ? 0.9 : 0.5) }, 200)
      return
    }
    if (!solver.solve(nu, ns)) {
      // Before this move the vault could still be opened, so the solver's plan from there names a pair for this lock that works.
      const better = solver.solve(uses, shut)!.find(m => m.lock === l)!
      setStuck(whyStuck(keys, locks, nu, ns)); setHint(better); setPhase('stuck')
      react('oops'); buzz(30); later(() => proto.jam(), 220)
      return
    }
    setSel(ns[0])
  }

  const tapKey = (i: number) => {
    if (phase !== 'play' || flash || uses[i] === 0) return
    if (picks.includes(i)) { sfx.tap(); setPicks(p => p.filter(x => x !== i)); return }
    sfx.tap(); buzz(8)
    if (picks.length === 0) { setPicks([i]); return }
    const pair: Pair = picks[0] < i ? [picks[0], i] : [i, picks[0]]
    const sum = keys[pair[0]] + keys[pair[1]], ok = sum === locks[sel]
    setPicks([pair[0], pair[1]])
    setFlash({ pair, sum, ok })
    if (ok) {
      proto.unlock(); react('correct')
      later(() => open(sel, pair), 950)
      return
    }
    sfx.wrong(); buzz(40); react('oops'); setShake(n => n + 1)
    const h = hearts - 1
    setHearts(h); setSlips(s => s + 1)
    later(() => { setFlash(null); setPicks([]); if (h <= 0) lose() }, 1500)
  }

  const tapLock = (l: number) => {
    if (phase !== 'play' || flash || !shut.includes(l) || l === sel) return
    sfx.tap(); setSel(l)
  }

  const takeBack = () => {
    const last = hist[hist.length - 1]
    if (!last || phase !== 'stuck') return
    setHist(h => h.slice(0, -1)); setUses(last.uses); setShut(last.shut); setSel(last.move.lock); setStuck(null); setPicks([])
    setSlips(s => s + 1)
    proto.flip(2)
    if (kind === 'run') {
      const h = hearts - 1
      setHearts(h)
      if (h <= 0) { lose(); return }
    }
    setPhase('play')
  }

  // What to show face up and what to mark.
  const slip = phase === 'stuck' ? hist[hist.length - 1]?.move ?? null : null
  const troubleLocks = stuck?.kind === 'none' ? [stuck.lock] : stuck?.kind === 'clash' ? stuck.locks : []
  const troubleKeys = stuck?.kind === 'none' ? (stuck.worn !== null ? [stuck.worn] : []) : stuck?.kind === 'clash' ? [stuck.key] : []
  const shownInStuck = new Set<number>([...troubleKeys, ...(slip ? slip.pair : []), ...(hint ? hint.pair : []), ...(stuck?.kind === 'none' && stuck.need ? stuck.need : [])])
  const isUp = (i: number) => phase === 'study' || phase === 'won' || phase === 'lost'
    || (flash !== null && (flash.pair[0] === i || flash.pair[1] === i))
    || (phase === 'stuck' && shownInStuck.has(i))
  const keyState = (i: number): KeyState =>
    flash && (flash.pair[0] === i || flash.pair[1] === i) ? (flash.ok ? 'good' : 'bad')
      : uses[i] === 0 ? 'worn'
        : troubleKeys.includes(i) ? 'trouble'
          : picks.includes(i) ? 'picked' : 'idle'
  const lockState = (l: number): LockState =>
    !shut.includes(l) ? 'open' : troubleLocks.includes(l) ? 'trouble' : phase === 'play' && l === sel ? 'sel' : 'shut'

  const t = locks[sel]
  const kk = (i: number, show = false) => <K i={i} keys={keys} show={show} />
  const L = (l: number) => <b className="num font-display text-lg text-ink">{locks[l]}</b>

  const bubble: ReactNode = (() => {
    if (phase === 'study') return <span>Remember which <b className="text-ink">picture</b> has which number. They flip over soon.</span>
    if (phase === 'won') return <span>{slips === 0 ? 'Every lock, no slips. Clean!' : 'All open!'}</span>
    if (phase === 'lost') return kind === 'run' ? <span>Out of hearts. You cracked <b className="num font-display text-lg text-ink">{cracked}</b> {cracked === 1 ? 'vault' : 'vaults'}.</span> : <span>Out of hearts. Here’s one way to open them all.</span>
    if (phase === 'stuck' && stuck) {
      const why = stuck.kind === 'none'
        ? stuck.need && stuck.worn !== null
          ? <>Stuck! {L(stuck.lock)} needs {kk(stuck.need[0], true)} + {kk(stuck.need[1], true)}, but {kk(stuck.worn, true)} is worn out.</>
          : <>Stuck! No two keys left add up to {L(stuck.lock)}.</>
        : stuck.kind === 'clash'
          ? <>Stuck! {stuck.locks.map((l, k) => <span key={l}>{k > 0 && (k === stuck.locks.length - 1 ? ' and ' : ', ')}{L(l)}</span>)} each need {kk(stuck.key, true)}, but it has {stuck.left === 0 ? 'no uses' : 'one use'} left.</>
          : <>Stuck! The keys left can’t open every lock.</>
      return <span>{why}</span>
    }
    if (flash) return flash.ok
      ? <span>{kk(flash.pair[0], true)} + {kk(flash.pair[1], true)} = {flash.sum}. It opens!</span>
      : <span>{kk(flash.pair[0], true)} + {kk(flash.pair[1], true)} = {flash.sum}, {flash.sum > t ? 'too high' : 'too low'} for {L(sel)}. That cost a heart.</span>
    if (hint && shut.includes(hint.lock)) return <span>Try {kk(hint.pair[0], true)} + {kk(hint.pair[1], true)} for {L(hint.lock)}. That keeps every lock open.</span>
    if (picks.length === 1) return <span>{kk(picks[0])} and one more key for {L(sel)}.</span>
    return <span>Pick two keys that add up to {L(sel)}.{shut.length > 1 && hist.length === 0 ? ' Tap another lock to switch.' : ''}</span>
  })()

  const plan = phase === 'lost' && kind === 'vault' ? solver.solve(keys.map(() => 2), locks.map((_, l) => l)) : null
  const stars = starsFor(slips)

  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-bg">
      <div className="relative flex h-dvh w-full max-w-md select-none flex-col gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onQuit} aria-label="Quit" className="grid size-10 place-items-center rounded-2xl bg-card text-muted shadow-[0_3px_0_var(--color-side)]"><Icon name="x" size={18} /></button>
          <div className="flex flex-1 items-center justify-center gap-3">
            <span className="font-display text-lg font-bold text-ink">{title}</span>
            <Hearts n={hearts} />
          </div>
          <HowToBtn onClick={onHelp} />
        </div>

        <PiSays pi={pi}>{bubble}</PiSays>

        <div className="mt-1 text-center text-[11px] font-extrabold tracking-widest text-muted">LOCKS</div>
        <div className="flex flex-wrap items-end justify-center gap-x-2 gap-y-1">
          {locks.map((target, l) => <Lock key={l} target={target} state={lockState(l)} shake={l === sel ? shake : 0} onClick={() => tapLock(l)} />)}
        </div>

        <div className="flex min-h-[56px] items-center justify-center">
          {phase === 'play' && <Tray keys={keys} picks={picks} flash={flash} target={t} />}
          {phase === 'study' && (
            <div className="w-full max-w-[260px]">
              <div className="mb-1 text-center text-xs font-extrabold tracking-widest text-muted">REMEMBER THE KEYS</div>
              <div className="h-2.5 overflow-hidden rounded-full bg-soft">
                <motion.div className="h-full rounded-full bg-violet" initial={{ width: '100%' }} animate={{ width: '0%' }} transition={{ duration: studyMs(keys.length) / 1000, ease: 'linear' }} />
              </div>
            </div>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col justify-center">
          <div className="grid gap-x-3 gap-y-3" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
            {keys.map((v, i) => <KeyTag key={i} i={i} value={v} up={isUp(i)} uses={uses[i]} state={phase === 'won' || phase === 'lost' ? (uses[i] === 0 ? 'worn' : 'idle') : keyState(i)} onClick={() => tapKey(i)} />)}
          </div>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={phase} initial={reduced ? false : { y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}>
            {phase === 'study' && <Btn tone="violet" onClick={hide} className="w-full text-xl">I’ve got them</Btn>}
            {phase === 'play' && (
              <p className="min-h-12 text-center text-xs font-bold text-muted">
                {hist.length === 0 && !flash ? 'Each key works twice: the dots under it show the uses left.' : ''}
              </p>
            )}
            {phase === 'stuck' && slip && hint && (
              <div className="rounded-3xl bg-card p-3 text-center shadow-[0_4px_0_var(--color-side)]">
                <p className="text-sm font-semibold text-body">
                  The slip was {kk(slip.pair[0], true)} + {kk(slip.pair[1], true)} for {L(slip.lock)}. {kk(hint.pair[0], true)} + {kk(hint.pair[1], true)} opens it and leaves a way through.
                </p>
                <Btn tone="sun" onClick={takeBack} className="mt-2 w-full text-xl">Take it back <span className="text-base opacity-80">({kind === 'run' ? 'costs a heart' : 'costs a star'})</span></Btn>
              </div>
            )}
            {phase === 'won' && (
              <div className="rounded-3xl bg-card p-3 text-center shadow-[0_4px_0_var(--color-side)]">
                {kind === 'vault'
                  ? <>
                      <Stars n={stars} />
                      <div className="font-display text-2xl font-bold text-violet-d">Vault open!</div>
                      <p className="text-sm font-semibold text-muted">{slips === 0 ? 'No wrong pairs and no take-backs.' : `${slips} ${slips === 1 ? 'slip' : 'slips'}: a wrong pair or a take-back costs a star.`}</p>
                      <div className="mt-2 grid grid-cols-[2fr_1fr] gap-2">
                        <Btn tone="mint" onClick={() => onNext({ won: true, stars, hearts })} className="text-xl">Next vault</Btn>
                        <Btn tone="white" onClick={() => onRetry?.({ won: true, stars, hearts })}>Retry</Btn>
                      </div>
                    </>
                  : <>
                      <div className="font-display text-2xl font-bold text-violet-d">Vault {cracked + 1} cracked!</div>
                      <p className="text-sm font-semibold text-muted">{runSize(cracked + 1).keys > runSize(cracked).keys ? 'The next vault has one more key and one more lock.' : 'Hearts carry on to the next vault.'}</p>
                      <Btn tone="mint" onClick={() => onNext({ won: true, stars, hearts })} className="mt-2 w-full text-xl">Next vault</Btn>
                    </>}
              </div>
            )}
            {phase === 'lost' && (
              <div className="rounded-3xl bg-card p-3 text-center shadow-[0_4px_0_var(--color-side)]">
                {plan && (
                  <div className="mb-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-sm font-semibold text-body">
                    {[...plan].sort((a, b) => a.lock - b.lock).map(m => <span key={m.lock}>{L(m.lock)} = {kk(m.pair[0], true)} + {kk(m.pair[1], true)}</span>)}
                  </div>
                )}
                <div className="grid grid-cols-[2fr_1fr] gap-2">
                  <Btn tone="mint" onClick={() => onNext({ won: false, stars: 0, hearts: 0 })} className="text-xl">{kind === 'run' ? 'New run' : 'New vault'}</Btn>
                  {kind === 'vault' ? <Btn tone="white" onClick={() => onRetry?.({ won: false, stars: 0, hearts: 0 })}>Retry</Btn> : <Btn tone="white" onClick={onQuit}>Done</Btn>}
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

// ---------- How to play (moves to src/lib/keysHowto.ts + a component, with a replay test) ----------

/** The demo vault from the roadmap: 12 = 3 + 9 looks natural, but then 8 and 10 both need key 3. */
const DK = [3, 5, 7, 9]
const DL = [8, 10, 12]
type Demo = { up: boolean; uses: number[]; open: boolean[]; sel: number; picks: number[]; ok: boolean; pi: Mood }
type Target = 'k0' | 'k1' | 'k2' | 'k3'
type Step = HowToStep<Demo, Target>
const D0: Demo = { up: false, uses: [2, 2, 2, 2], open: [false, false, false], sel: 0, picks: [], ok: false, pi: 'focus' }

const HOWTO: Step[] = [
  {
    caption: 'Remember each key’s number',
    sub: 'Then the keys flip face down. Only their **pictures** stay.',
    start: { ...D0, up: true, pi: 'memorize' },
    frames: [{ ms: 2000 }, { set: { up: false, pi: 'focus' }, ms: 2000 }],
    still: { up: true, pi: 'memorize' },
  },
  {
    caption: 'Two keys that add up open a lock',
    sub: '**3 + 5 = 8**. A wrong pair says _too high_ or _too low_ and costs a heart.',
    start: D0,
    frames: [
      { hand: 'k0', ms: 600 }, { tap: true, set: { picks: [0] }, ms: 450 },
      { hand: 'k1', ms: 550 }, { tap: true, set: { picks: [0, 1], ok: true, pi: 'correct' }, ms: 1100 },
      { set: { open: [true, false, false], uses: [1, 1, 2, 2], picks: [], ok: false, sel: 2, pi: 'focus' }, ms: 1300 },
      { hand: null, ms: 300 },
    ],
    still: { picks: [0, 1], ok: true, hand: 'k1' },
  },
  {
    caption: 'Each key works twice, so plan',
    sub: 'Open 12 with **5 + 7**, not 3 + 9: then 8 and 10 would both need the last use of **3**.',
    start: { ...D0, open: [true, false, false], uses: [1, 1, 2, 2], sel: 2 },
    frames: [
      { hand: 'k1', ms: 600 }, { tap: true, set: { picks: [1] }, ms: 400 },
      { hand: 'k2', ms: 500 }, { tap: true, set: { picks: [1, 2], ok: true }, ms: 1000 },
      { set: { open: [true, false, true], uses: [1, 0, 1, 2], picks: [], ok: false, sel: 1 }, ms: 800 },
      { hand: 'k0', ms: 550 }, { tap: true, set: { picks: [0] }, ms: 400 },
      { hand: 'k2', ms: 500 }, { tap: true, set: { picks: [0, 2], ok: true }, ms: 1000 },
      { set: { open: [true, true, true], uses: [0, 0, 0, 2], picks: [], ok: false, pi: 'party' }, ms: 1500 },
      { hand: null, ms: 300 },
    ],
    still: { open: [true, false, true], uses: [1, 0, 1, 2], sel: 1 },
  },
]

function DemoBoard(_s: Step, { demo: d }: Shot<Demo, Target>, aim: Aim<Target>) {
  const done = d.open.every(Boolean)
  return (
    <div style={{ minHeight: 280 }} className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Mascot mood={d.pi} size={44} />
        <Hearts n={3} />
      </div>
      <div className="flex justify-center gap-2">
        {DL.map((target, l) => <Lock key={l} size="sm" target={target} state={d.open[l] ? 'open' : !done && l === d.sel && !d.up ? 'sel' : 'shut'} />)}
      </div>
      <div className="flex min-h-11 items-center justify-center font-display text-lg font-bold text-muted">
        {d.ok && d.picks.length === 2 ? <span><span className="num text-ink">{DK[d.picks[0]]} + {DK[d.picks[1]]} = {DL[d.sel]}</span> <span className="text-mint-d">opens</span></span> : null}
      </div>
      <div className="grid grid-cols-4 gap-3">
        {DK.map((v, i) => (
          <div key={i} ref={aim(`k${i}` as Target)}>
            <KeyTag i={i} value={v} size="sm" up={d.up || (d.ok && d.picks.includes(i))} uses={d.uses[i]}
              state={d.uses[i] === 0 ? 'worn' : d.ok && d.picks.includes(i) ? 'good' : d.picks.includes(i) ? 'picked' : 'idle'} />
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------- the page ----------

type Dir = 'vault' | 'run'
type Game = { vault: Vault; key: number; run?: { cracked: number; hearts: number } }
const freshRng = () => seeded((Date.now() ^ (Math.random() * 1e9)) >>> 0)

export default function KeysProto() {
  const [dir, setDir] = useState<Dir>('vault')
  const [level, setLevel] = useState<Level>('normal')
  const [game, setGame] = useState<Game | null>(null)
  const [tally, setTally] = useState({ vaults: 0, stars: 0, bestRun: 0 })
  const [help, setHelp] = useState(true)
  const nextKey = () => (game?.key ?? 0) + 1

  const start = () => setGame(dir === 'vault'
    ? { vault: makeVault(LEVELS[level].size, freshRng()), key: nextKey() }
    : { vault: makeVault(runSize(0), freshRng()), key: nextKey(), run: { cracked: 0, hearts: HEARTS } })

  const next = (r: Result) => {
    if (!game) return
    if (!game.run) {
      if (r.won) setTally(t => ({ ...t, vaults: t.vaults + 1, stars: t.stars + r.stars }))
      setGame({ vault: makeVault(LEVELS[level].size, freshRng()), key: nextKey() })
      return
    }
    if (r.won) {
      const cracked = game.run.cracked + 1
      setGame({ vault: makeVault(runSize(cracked), freshRng()), key: nextKey(), run: { cracked, hearts: r.hearts } })
      return
    }
    setTally(t => ({ ...t, bestRun: Math.max(t.bestRun, game.run!.cracked) }))
    setGame({ vault: makeVault(runSize(0), freshRng()), key: nextKey(), run: { cracked: 0, hearts: HEARTS } })
  }
  const retry = (r: Result) => {
    if (!game) return
    if (r.won) setTally(t => ({ ...t, vaults: t.vaults + 1, stars: t.stars + r.stars }))
    setGame({ ...game, key: nextKey() })
  }
  const quit = () => {
    if (game?.run) setTally(t => ({ ...t, bestRun: Math.max(t.bestRun, game.run!.cracked) }))
    setGame(null)
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Keys" back="/lab" sub="Remember the keys, then open every lock with two that add up." action={<HowToBtn onClick={() => setHelp(true)} />} />
      <div className="mb-4 rounded-3xl bg-card p-4 text-sm font-semibold text-body shadow-[0_4px_0_var(--color-side)]">
        Keys show their numbers for a few seconds, then flip face down. Tap two keys whose numbers <b>add up</b> to a lock. Each key works <b>twice</b>, so save the keys other locks need. Every vault can be opened, and if a move gets you stuck, you see why and can take it back.
      </div>
      <div className="mb-3 flex flex-col items-center gap-1">
        <span className="text-xs font-extrabold tracking-widest text-muted">DIRECTION</span>
        <Segmented value={dir} onChange={setDir} options={[{ v: 'vault', label: 'A · One vault' }, { v: 'run', label: 'B · Heist run' }]} />
      </div>
      {dir === 'vault'
        ? <div className="mb-5 flex flex-wrap items-center justify-center gap-2">
            {(Object.keys(LEVELS) as Level[]).map(l => <Chip key={l} on={level === l} onClick={() => setLevel(l)}>{LEVELS[l].label} · {LEVELS[l].size.keys} keys, {LEVELS[l].size.locks} locks</Chip>)}
          </div>
        : <p className="mb-5 text-center text-sm font-semibold text-muted">Vault after vault on 3 hearts. Every two vaults add a key and a lock (4 keys up to 7). A take-back costs a heart.</p>}
      <Btn tone="mint" onClick={start} className="w-full text-2xl">Play</Btn>
      {(tally.vaults > 0 || tally.bestRun > 0) && (
        <p className="mt-2 text-center text-sm font-bold text-muted">
          This visit: {tally.vaults > 0 ? `${tally.vaults} opened, ${tally.stars} of ${tally.vaults * 3} stars` : ''}{tally.vaults > 0 && tally.bestRun > 0 ? ' · ' : ''}{tally.bestRun > 0 ? `best run ${tally.bestRun}` : ''}
        </p>
      )}
      <div className="mt-6 rounded-3xl bg-card p-4 shadow-[0_4px_0_var(--color-side)]">
        <div className="mb-2 text-xs font-extrabold tracking-widest text-muted">PROPOSED NEW SOUNDS</div>
        <div className="flex flex-wrap gap-2">
          <Btn tone="lilac" depth={4} className="!px-3 !py-2 text-base" silent onClick={() => proto.flip(5)}>Keys flip</Btn>
          <Btn tone="lilac" depth={4} className="!px-3 !py-2 text-base" silent onClick={() => proto.unlock()}>Lock opens</Btn>
          <Btn tone="lilac" depth={4} className="!px-3 !py-2 text-base" silent onClick={() => proto.worn()}>Key worn out</Btn>
          <Btn tone="lilac" depth={4} className="!px-3 !py-2 text-base" silent onClick={() => proto.jam()}>Stuck</Btn>
        </div>
      </div>
      {game && (
        <Play key={game.key} vault={game.vault} kind={game.run ? 'run' : 'vault'} hearts={game.run ? game.run.hearts : HEARTS}
          title={game.run ? `Vault ${game.run.cracked + 1}` : LEVELS[level].label} cracked={game.run?.cracked ?? 0}
          onNext={next} onRetry={retry} onQuit={quit} onHelp={() => setHelp(true)} />
      )}
      <AnimatePresence>{help && <HowTo<Demo, Target, Step> title="Keys" steps={HOWTO} board={DemoBoard} onClose={() => setHelp(false)} />}</AnimatePresence>
    </div>
  )
}
