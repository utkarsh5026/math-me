import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { Burst, PopTile } from '../components/Celebrate'
import { CantBtn } from '../components/PuzzleKit'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * One Lie prototype (ROADMAP Phase 8, row 12: Liar's twenty questions, Ulam's
 * game). Nothing is saved, no XP. Pi hides a number from 1 to N. Pick any set of
 * numbers and ask "is it one of these?". Pi may lie once.
 *
 * The toy: every number has two lives. An answer hits every number it disagrees
 * with. After one hit the number can still be Pi's, but only if that answer was
 * the lie. After two it is out, because Pi can't lie twice.
 *
 * Three looks: Shields (a grid of candies, each in a shell), Shelves (numbers
 * fall from "no lie yet" to "only if Pi lied" to out) and Towers (a number line
 * of two-block towers, where a question is a range).
 */

// ---------- maths (the real mode moves this to src/lib/onelie.ts with tests) ----------
// a = numbers no answer has hit yet, b = numbers hit once, q = questions left.

const memo = new Map<string, boolean>()
/** Can you always corner Pi in q questions? Exact, over every split of a and b. */
function can(a: number, b: number, q: number): boolean {
  if (a + b <= 1) return true
  if (a * (q + 1) + b > 2 ** q) return false
  const k = `${a},${b},${q}`, hit = memo.get(k)
  if (hit !== undefined) return hit
  let r = false
  for (let x = 0; x <= a >> 1 && !r; x++) for (let y = 0; y <= b && !r; y++) r = can(x, a - x + y, q - 1) && can(a - x, b - y + x, q - 1)
  memo.set(k, r)
  return r
}
/** Fewest questions that always corner Pi from here. */
function need(a: number, b: number) { let q = 0; while (!can(a, b, q)) q++; return q }

interface Q { set: number[]; yes: boolean }
const hitBy = (n: number, q: Q) => q.set.includes(n) !== q.yes
/** Lives left for number n: 2, 1 or 0. */
const lives = (n: number, log: readonly Q[]) => Math.max(0, 2 - log.filter(q => hitBy(n, q)).length)
const tally = (N: number, log: readonly Q[]) => {
  let a = 0, b = 0
  for (let n = 1; n <= N; n++) { const l = lives(n, log); if (l === 2) a++; else if (l === 1) b++ }
  return [a, b] as const
}
/** Pi gives whichever answer keeps you asking longest. It never commits to a number, but one always fits with at most one lie. */
function piSays(N: number, log: readonly Q[], set: number[]): boolean {
  const [ya, yb] = tally(N, [...log, { set, yes: true }]), [na, nb] = tally(N, [...log, { set, yes: false }])
  if (ya + yb === 0) return false
  if (na + nb === 0) return true
  const y = need(ya, yb), n = need(na, nb)
  if (y !== n) return y > n
  const wy = ya * (y + 1) + yb, wn = na * (y + 1) + nb
  return wy === wn ? Math.random() < 0.5 : wy > wn
}

// ---------- fake boards ----------

type BoardId = 'learn' | 'easy' | 'trap' | 'hard' | 'max'
const BOARDS: Record<BoardId, { label: string; N: number; q: number }> = {
  learn: { label: '4 in 5', N: 4, q: 5 },
  easy: { label: '8 in 6', N: 8, q: 6 },
  trap: { label: '8 in 5', N: 8, q: 5 },
  hard: { label: '16 in 7', N: 16, q: 7 },
  max: { label: '28 in 8', N: 28, q: 8 },
}

// ---------- proposed new sounds (move into sfx when built) ----------

let ctx: AudioContext | null = null
function note(f: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(f, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
/** Shells crack: up to six quick glassy ticks, falling, one per number hit. */
const crack = (n = 1) => { for (let i = 0; i < Math.min(n, 6); i++) { note(2400 - i * 160, i * 0.035, 0.04, 'triangle', 0.07); note(900 - i * 60, i * 0.035 + 0.008, 0.03, 'square', 0.02) } }
/** The lie is unmasked: a slide whistle up, then down (E5 to E6, then to C5). */
const fib = () => { note(659, 0, 0.22, 'sine', 0.12, 1318); note(1318, 0.24, 0.34, 'sine', 0.12, 523) }

// ---------- one game, shared by the three looks ----------

type End = null | 'caught' | 'escaped' | 'proved'

function useGame(id: BoardId) {
  const { N, q } = BOARDS[id]
  const reduce = !!useReducedMotion()
  const [log, setLog] = useState<Q[]>([])
  const [sel, setSel] = useState<number[]>([])
  const [thinking, setThinking] = useState(false)
  const [end, setEnd] = useState<End>(null)
  const [claimed, setClaimed] = useState(false)
  const [msg, setMsg] = useState('')
  const [say, setSay] = useState<{ yes: boolean; n: number } | null>(null)
  const [unmasked, setUnmasked] = useState(false)
  const [pi, react] = usePi(thinking ? 'think' : end === 'escaped' ? 'smug' : 'focus')
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const restart = () => {
    timers.current.forEach(clearTimeout); timers.current = []
    setLog([]); setSel([]); setThinking(false); setEnd(null); setClaimed(false); setMsg(''); setSay(null); setUnmasked(false)
  }
  useEffect(() => { restart(); return () => timers.current.forEach(clearTimeout) }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const nums = Array.from({ length: N }, (_, i) => i + 1)
  const alive = nums.filter(n => lives(n, log) > 0)
  const busy = thinking || !!end
  const pick = (next: number[]) => {
    if (busy) return
    setSel(next.filter(n => lives(n, log) > 0).sort((x, y) => x - y))
  }

  const ask = () => {
    if (busy || !sel.length) return
    if (sel.length === alive.length) { sfx.bump(); react('shrug'); setMsg('That’s every number left. Pi would just say yes. Leave some out!'); return }
    setThinking(true); setMsg(''); setSay(null); sfx.ponder()
    later(() => {
      const yes = piSays(N, log, sel), next = [...log, { set: sel, yes }]
      const hit = alive.filter(n => hitBy(n, next[next.length - 1])), out = hit.filter(n => lives(n, next) === 0)
      setThinking(false); setLog(next); setSel([]); setSay({ yes, n: next.length })
      sfx.hoot(3, yes); buzz(12)
      if (hit.length > out.length) later(() => crack(hit.length - out.length), 140)
      if (out.length) later(() => sfx.pop(out.length), 200)
      const [a, b] = tally(N, next)
      if (a + b === 1) {
        setEnd('caught'); buzz(30); react('oops')
        later(() => { setUnmasked(true); fib(); react('giggle') }, reduce ? 0 : 900)
        later(() => sfx.win(), reduce ? 700 : 1700)
      } else if (next.length === q) {
        setEnd('escaped'); later(() => sfx.piWins(), 300)
      }
    }, reduce ? 0 : 480)
  }
  const cant = () => {
    if (busy) return
    if (!can(N, 0, q)) { setEnd('proved'); sfx.win(); react('impressed'); return }
    setClaimed(true); sfx.wrong(); buzz(60); react('giggle'); setMsg('It can be done! Max 2 stars now.')
  }
  const secret = alive.length === 1 ? alive[0] : null
  const lie = secret === null ? -1 : log.findIndex(x => hitBy(secret, x))
  return { id, N, q, nums, log, sel, pick, thinking, end, claimed, msg, say, pi, alive, secret, lie, unmasked, ask, cant, restart, reduce, busy }
}
type Game = ReturnType<typeof useGame>

/** Drag or tap across elements marked data-n. The first one touched decides whether the drag picks or unpicks. */
function usePaint(g: Game) {
  const mode = useRef<boolean | null>(null)
  const at = (e: PointerEvent) => Number((document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-n]') as HTMLElement | null)?.dataset.n ?? 0)
  const set = (n: number, on: boolean) => {
    if (!n || g.sel.includes(n) === on || !lives(n, g.log)) return
    sfx.plink(on ? g.sel.length : 0); buzz(4)
    g.pick(on ? [...g.sel, n] : g.sel.filter(x => x !== n))
  }
  return {
    style: { touchAction: 'none' as const },
    onPointerDown: (e: PointerEvent) => { const n = at(e); if (!n || g.busy) return; mode.current = !g.sel.includes(n); set(n, mode.current) },
    onPointerMove: (e: PointerEvent) => { if (mode.current !== null && e.buttons) set(at(e), mode.current) },
    onPointerUp: () => { mode.current = null },
    onPointerCancel: () => { mode.current = null },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return
      const n = Number((e.target as HTMLElement).dataset.n ?? 0)
      if (n) { e.preventDefault(); set(n, !g.sel.includes(n)) }
    },
  }
}

// ---------- shared pieces ----------

const stateWord = (l: number) => (l === 2 ? 'no hits' : l === 1 ? 'hit once' : 'out')

/** The question counter: one lamp per question, showing Pi's answer once asked. The lie flips over at the end. */
function Lamps({ g }: { g: Game }) {
  return (
    <div className="flex flex-wrap justify-center gap-1.5" aria-label={`${g.log.length} of ${g.q} questions asked`}>
      {Array.from({ length: g.q }, (_, i) => {
        const x = g.log[i], isLie = g.unmasked && g.lie === i
        const [face, side, ink] = PALETTE[isLie ? 'coral' : x?.yes ? 'mint' : 'orange']
        return (
          <motion.div key={i} initial={false} animate={isLie ? { rotate: [0, -12, 10, -6, 0], scale: [1, 1.35, 1.15] } : { rotate: 0, scale: x ? [1.3, 1] : 1 }} transition={{ duration: 0.4 }}
            className={`grid h-9 min-w-9 place-items-center rounded-xl px-1.5 font-display text-sm font-bold ${x ? '' : 'border-2 border-dashed border-line text-muted'}`}
            style={x ? { background: face, color: ink, boxShadow: `0 3px 0 ${side}` } : undefined}>
            {isLie ? 'LIE!' : x ? (x.yes ? 'Yes' : 'No') : i + 1}
          </motion.div>
        )
      })}
    </div>
  )
}

function PiTalk({ g }: { g: Game }) {
  const { say, sel } = g
  const text = g.end === 'caught'
    ? !g.unmasked ? 'Gulp…' : g.lie >= 0 ? `It’s ${g.secret}! And I lied on question ${g.lie + 1}.` : `It’s ${g.secret}! I never even used my lie.`
    : g.end === 'escaped' ? `Got away! ${g.alive.length} numbers still fit.`
    : g.end === 'proved' ? 'You saw through it!'
    : g.thinking ? 'Hmm…'
    : g.msg ? g.msg
    : sel.length ? `Is it one of these ${sel.length}?`
    : say ? (say.yes ? 'Yes!' : 'No!')
    : `I’m thinking of a number from 1 to ${g.N}. I may lie once.`
  return (
    <div className="flex items-center gap-3">
      <Mascot {...g.pi} size={72} />
      <motion.p key={text} role="status" initial={{ scale: 0.85 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 560, damping: 18 }}
        className={`min-h-12 flex-1 rounded-2xl px-4 py-3 font-display font-bold shadow-[0_4px_0_var(--color-side)] ${text === 'Yes!' ? 'bg-mint-l text-2xl' : text === 'No!' ? 'bg-coral-l text-2xl' : 'bg-card text-base'}`}
        style={{ originX: 0 }}>{text}</motion.p>
    </div>
  )
}

/** A hint idea: how many answer sheets each answer would leave you to tell apart, against how many you'd still have. */
function Scale({ g }: { g: Game }) {
  const r = g.q - g.log.length - 1
  if (!g.sel.length || r < 0 || g.end) return null
  const room = 2 ** r
  const w = (yes: boolean) => { const [a, b] = tally(g.N, [...g.log, { set: g.sel, yes }]); return a * (r + 1) + b }
  return (
    <Card className="grid gap-2 !p-3">
      {[true, false].map(yes => {
        const v = w(yes), over = v > room
        return (
          <div key={String(yes)} className="grid grid-cols-[4.5rem_1fr_4rem] items-center gap-2 text-sm font-extrabold">
            <span>If {yes ? 'yes' : 'no'}</span>
            <div className="h-4 overflow-hidden rounded-full bg-soft"><motion.div className="h-full rounded-full" initial={false} animate={{ width: `${Math.min(100, (v / room) * 100)}%` }} transition={{ type: 'spring', stiffness: 400, damping: 30 }} style={{ background: over ? PALETTE.coral[0] : PALETTE.mint[0] }} /></div>
            <span className={`num text-right ${over ? 'text-bad' : ''}`}>{v}/{room}</span>
          </div>
        )
      })}
    </Card>
  )
}

const TONES: Tone[] = ['sky', 'sun', 'pink', 'mint', 'orange', 'lilac', 'lime', 'violet']
/**
 * Why a board is impossible (or how tight it was). With q questions there are 2^q
 * different strings of yes and no. Each number needs q + 1 of its own: the honest
 * one, and one for each place the lie could go.
 */
function Room({ N, q }: { N: number; q: number }) {
  const cells = 2 ** q, each = q + 1, fit = Math.floor(cells / each), over = N * each > cells
  const cols = q >= 7 ? 16 : 8
  const shown = Math.min(N, over ? fit + 1 : N)
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">{over ? 'There isn’t enough room' : 'Why it was possible'}</h2>
      <p className="mt-1 font-semibold leading-relaxed text-body">{q} questions give {cells} different strings of yes and no, one per square. Each number needs <b className="text-ink">{each}</b> of its own: the honest one, plus one for each question Pi could lie on.</p>
      <div className="mx-auto mt-3 grid max-w-80 gap-1" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {Array.from({ length: cells }, (_, i) => {
          const n = Math.floor(i / each), filled = n < shown && i < shown * each, half = filled && (n + 1) * each > cells
          const t = PALETTE[TONES[n % TONES.length]]
          return (
            <div key={i} className="relative grid aspect-square place-items-center rounded-md bg-soft">
              {filled && <motion.div className="absolute inset-0 grid place-items-center rounded-md font-display text-[10px] font-bold" style={{ background: half ? PALETTE.coral[0] : t[0], color: half ? '#fff' : t[2] }}
                initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 22, delay: n * Math.min(0.12, 1.2 / shown) }}>{i % each === 0 || cols === 8 ? n + 1 : ''}</motion.div>}
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-center font-display text-lg font-bold">{N} × {each} = <span className={over ? 'text-bad' : 'text-mint-d'}>{N * each}</span> {over ? '>' : '≤'} {cells}</p>
      <p className="mt-1 text-center font-semibold text-body">{over ? `Only ${fit} numbers fit, so two of the ${N} must share a string, and you couldn’t tell them apart.` : N * each === cells ? 'A perfect fit: not one square to spare, so every question had to split them exactly.' : `${cells - N * each} squares to spare.`}</p>
    </Card>
  )
}

/** Controls and end card, the same under every look. */
function Frame({ g, onNext, scale, children }: { g: Game; onNext: () => void; scale: boolean; children: ReactNode }) {
  const stars = g.claimed ? 2 : 3
  return (
    <div className="grid gap-4">
      <PiTalk g={g} />
      <Lamps g={g} />
      {children}
      {scale && <Scale g={g} />}
      {!g.end && (
        <div className="grid grid-cols-2 gap-3">
          <Btn tone="violet" className="col-span-2" silent onClick={g.ask} disabled={g.busy || !g.sel.length}>{g.sel.length ? 'Ask Pi' : 'Pick some numbers'}</Btn>
          <CantBtn onClick={g.cant} disabled={g.busy || g.claimed} />
          <Btn tone="white" onClick={g.restart} disabled={g.thinking}>Start over</Btn>
        </div>
      )}
      <AnimatePresence>
        {g.end === 'escaped' && (
          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="grid grid-cols-2 gap-3">
            <Btn tone="violet" className="col-span-2" onClick={g.restart}>Try again</Btn>
            <p className="col-span-2 text-center font-semibold text-muted">Out of questions, and {g.alive.length} numbers are left standing. Was there a better way, or was it never possible?</p>
          </motion.div>
        )}
        {(g.end === 'proved' || (g.end === 'caught' && g.unmasked)) && (
          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: g.reduce ? 0 : 0.5 }} className="grid gap-4">
            <div className="grid grid-cols-3 gap-3">
              <PopTile label="ASKED" tone="sun">{g.log.length}</PopTile>
              <PopTile label="PAR" tone="lilac">{g.end === 'proved' ? '–' : need(g.N, 0)}</PopTile>
              <PopTile label="STARS" tone="mint">{stars}/3</PopTile>
            </div>
            <Room N={g.N} q={g.q} />
            <Btn tone="mint" onClick={onNext}>Next number</Btn>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Little eyes, worried once a number is down to its last life. */
function Eyes({ l, happy }: { l: number; happy?: boolean }) {
  return (
    <svg viewBox="0 0 30 12" className="w-1/2" aria-hidden="true">
      <circle cx="8" cy="6" r="2.6" fill="#2a1f5c" /><circle cx="22" cy="6" r="2.6" fill="#2a1f5c" />
      {l === 1 && !happy && <g stroke="#2a1f5c" strokeWidth="1.8" strokeLinecap="round"><path d="M3 3 L9 1" /><path d="M27 3 L21 1" /></g>}
    </svg>
  )
}

// ---------- look A: Shields ----------

function Shields({ g }: { g: Game }) {
  const paint = usePaint(g)
  const cols = g.N <= 4 ? 4 : g.N <= 8 ? 4 : g.N <= 16 ? 4 : 7
  const small = cols === 7
  return (
    <div {...paint} className="grid rounded-3xl bg-card p-4 shadow-[0_6px_0_var(--color-side)]" style={{ ...paint.style, gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: small ? '13px 9px' : 14 }}>
      {g.nums.map(n => {
        const l = lives(n, g.log), on = g.sel.includes(n), won = g.secret === n
        const [face, side, ink] = PALETTE[won ? 'sun' : l === 2 ? 'sky' : 'orange']
        return (
          <div key={n} className="relative" style={{ aspectRatio: small ? '1 / 1.15' : '1 / 1' }}>
            <motion.button type="button" data-n={n} disabled={!l} aria-pressed={on} aria-label={`${n}, ${stateWord(l)}`} initial={false}
              animate={l ? { scale: won ? 1.1 : 1, y: on ? -5 : 0, rotate: l === 1 && !won ? -4 : 0 } : { scale: 0.62, y: 0, rotate: 12 }}
              transition={{ type: 'spring', stiffness: 600, damping: 18 }}
              className={`absolute inset-0 grid content-center justify-items-center font-display font-bold ${small ? 'rounded-xl text-base' : 'rounded-2xl text-2xl'}`}
              style={l ? { background: face, color: ink, boxShadow: on ? `0 0 0 ${small ? 1 : 4}px var(--color-card), 0 0 0 ${small ? 4 : 8}px ${PALETTE.violet[0]}, 0 ${small ? 7 : 12}px 0 ${side}` : `0 ${small ? 3 : 5}px 0 ${side}` } : { background: 'var(--color-soft)', color: 'var(--color-muted)' }}>
              {l > 0 && !small && <Eyes l={l} happy={won} />}
              <span className={l ? '' : 'line-through opacity-70'}>{n}</span>
            </motion.button>
            {/* The shell: a glassy ring that shatters on the first hit. */}
            <AnimatePresence initial={false}>
              {l === 2 && !won && <motion.div key="shell" className={`pointer-events-none absolute ${small ? '-inset-[3px] rounded-[15px] border-[3px]' : '-inset-[6px] rounded-[22px] border-4'}`}
                style={{ borderColor: PALETTE.lilac[1], y: on ? -5 : 0, opacity: on ? 0 : 1 }} exit={{ scale: 1.35, opacity: 0, rotate: 8 }} transition={{ duration: 0.25, ease: 'easeOut' }}>
                <span className="absolute left-1.5 top-1 h-1.5 w-3 rounded-full bg-white/70" />
              </motion.div>}
            </AnimatePresence>
            {l < 2 && <Burst key={l} color={l ? PALETTE.lilac[1] : PALETTE.orange[0]} r={small ? 26 : 42} n={7} />}
          </div>
        )
      })}
    </div>
  )
}

// ---------- look B: Shelves ----------

function Shelves({ g }: { g: Game }) {
  const paint = usePaint(g)
  const size = g.N > 16 ? 40 : g.N > 8 ? 46 : 58
  const shelf = (l: 2 | 1, title: string, tone: Tone) => {
    const [face, side, ink] = PALETTE[tone], here = g.nums.filter(n => lives(n, g.log) === l)
    return (
      <div>
        <div className="flex flex-wrap content-end gap-2.5 px-3 pt-3" style={{ minHeight: size + 16 }}>
          {here.map(n => {
            const on = g.sel.includes(n), won = g.secret === n
            return (
              <motion.button key={n} layoutId={`shelf-${n}`} type="button" data-n={n} aria-pressed={on} aria-label={`${n}, ${stateWord(l)}`}
                animate={{ y: on ? -8 : 0, scale: won ? 1.15 : 1 }} transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                className="grid content-center justify-items-center rounded-2xl font-display text-xl font-bold"
                style={{ width: size, height: size, background: won ? PALETTE.sun[0] : face, color: ink, boxShadow: on ? `0 0 0 4px ${PALETTE.violet[0]}, 0 8px 0 ${side}` : `0 4px 0 ${side}` }}>
                {size > 45 && <Eyes l={l} happy={won} />}{n}
              </motion.button>
            )
          })}
        </div>
        <div className="mt-1.5 rounded-xl px-3 py-1.5 text-sm font-extrabold" style={{ background: side, color: '#fff' }}>{title}</div>
      </div>
    )
  }
  const out = g.nums.filter(n => !lives(n, g.log))
  return (
    <div {...paint} className="grid gap-3 rounded-3xl bg-card p-3 shadow-[0_6px_0_var(--color-side)]">
      {shelf(2, 'Fits every answer', 'mint')}
      {shelf(1, 'Fits only if Pi lied', 'orange')}
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-2xl bg-soft px-3 py-2 text-sm font-extrabold text-muted">
        <Icon name="x" size={16} />Out
        {out.map(n => <motion.span key={n} layoutId={`shelf-${n}`} className="grid size-7 place-items-center rounded-lg bg-card font-display line-through">{n}</motion.span>)}
      </div>
    </div>
  )
}

// ---------- look C: Towers ----------

function Towers({ g }: { g: Game }) {
  const from = useRef<number | null>(null)
  const at = (e: PointerEvent) => Number((document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-n]') as HTMLElement | null)?.dataset.n ?? 0)
  const range = (a: number, b: number) => g.nums.filter(n => n >= Math.min(a, b) && n <= Math.max(a, b))
  const drag = (n: number) => { if (!n || g.busy || from.current === null) return; const next = range(from.current, n); if (next.length !== g.sel.length) sfx.plink(next.length); g.pick(next) }
  const lo = g.sel[0], hi = g.sel[g.sel.length - 1], rows = g.N > 16 ? 2 : 1, per = Math.ceil(g.N / rows)
  return (
    <div className="rounded-3xl bg-card p-3 shadow-[0_6px_0_var(--color-side)]" style={{ touchAction: 'none' }}
      onPointerDown={e => { const n = at(e); if (n) { from.current = n; drag(n) } }} onPointerMove={e => { if (e.buttons) drag(at(e)) }} onPointerUp={() => { from.current = null }}>
      <p className="mb-2 text-center font-display text-lg font-bold">{lo ? (lo === hi ? `Is it ${lo}?` : `Is it from ${lo} to ${hi}?`) : 'Drag across the towers'}</p>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="mb-1 flex">
          {g.nums.slice(r * per, (r + 1) * per).map(n => {
            const l = lives(n, g.log), on = lo !== undefined && n >= lo && n <= hi, won = g.secret === n
            return (
              <button key={n} type="button" data-n={n} aria-pressed={on} aria-label={`${n}, ${stateWord(l)}`} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); g.pick(e.shiftKey && lo ? range(lo, n) : [n]) } }}
                className={`relative flex min-w-0 flex-1 flex-col justify-end px-[2px] pt-3 transition-colors ${on ? 'bg-violet/25' : ''} ${on && n === lo ? 'rounded-l-xl' : ''} ${on && n === hi ? 'rounded-r-xl' : ''}`} style={{ height: rows === 2 ? 122 : 176 }}>
                <AnimatePresence initial={false}>
                  {[2, 1].filter(k => l >= k).map(k => (
                    <motion.span key={k} exit={{ x: k === 2 ? 26 : -26, y: -26, rotate: 50, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                      className="mb-1 block w-full rounded-lg" style={{ height: rows === 2 ? 34 : 56, background: PALETTE[won ? 'sun' : l === 2 ? 'sky' : 'orange'][0], boxShadow: `0 3px 0 ${PALETTE[won ? 'sun' : l === 2 ? 'sky' : 'orange'][1]}` }} />
                  ))}
                </AnimatePresence>
                <span className={`num mt-1 block text-center text-sm font-bold ${l ? '' : 'text-muted line-through opacity-60'}`}>{n}</span>
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

// ---------- page ----------

type Look = 'shields' | 'shelves' | 'towers'
const NOTE: Record<Look, string> = {
  shields: 'Every number wears a shell. Pi’s answer hits the numbers it rules out: first hit cracks the shell, second pops the number.',
  shelves: 'Pi’s answer drops the numbers it rules out by one shelf: from “fits every answer”, to “fits only if Pi lied”, to out.',
  towers: 'Two blocks per number, and a question is a range. Each answer knocks one block off everything it rules out.',
}

export default function OneLieProto() {
  const [look, setLook] = useState<Look>('shields')
  const [id, setId] = useState<BoardId>('easy')
  const [scale, setScale] = useState(false)
  const g = useGame(id)
  const ids = Object.keys(BOARDS) as BoardId[]
  const Board = look === 'shields' ? Shields : look === 'shelves' ? Shelves : Towers

  return (
    <div className="mx-auto max-w-xl select-none">
      <PageTitle title="One Lie" sub="Find Pi’s number. Pi may lie once." back="/lab" />
      <div className="mb-2 flex justify-center">
        <Segmented value={look} onChange={v => { setLook(v); g.restart() }} options={[{ v: 'shields', label: 'Shields' }, { v: 'shelves', label: 'Shelves' }, { v: 'towers', label: 'Towers' }]} />
      </div>
      <p className="mb-3 text-center text-sm font-semibold text-muted">{NOTE[look]}</p>
      <div className="mb-4 flex flex-wrap justify-center gap-2">
        {ids.map(b => <Chip key={b} on={b === id} tone="sky" onClick={() => setId(b)}>{BOARDS[b].label}</Chip>)}
      </div>

      <Frame g={g} scale={scale} onNext={() => { const next = ids[(ids.indexOf(id) + 1) % ids.length]; setId(next) }}>
        <Board key={`${look}${id}`} g={g} />
      </Frame>

      <div className="mt-6 rounded-3xl border-2 border-dashed border-line p-3">
        <div className="mb-2 text-xs font-extrabold tracking-wider text-muted">LAB CONTROLS</div>
        <div className="flex flex-wrap gap-2">
          <Chip on={scale} onClick={() => setScale(v => !v)}>Show the room bars (a late hint)</Chip>
          <Chip on={false} onClick={() => crack(4)}>Play crack</Chip>
          <Chip on={false} onClick={fib}>Play lie</Chip>
        </div>
        <p className="mt-2 text-xs font-semibold text-muted">“8 in 5” is the impossible one: press Can’t be done. The boards are fixed, but Pi really plays: it gives whichever answer keeps you asking longest.</p>
      </div>
    </div>
  )
}
