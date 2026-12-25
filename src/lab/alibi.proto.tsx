import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { Btn, Card, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { blast } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Alibi prototype (ROADMAP puzzle row 4). Nothing is saved, no XP.
 *
 * Each guest came to the party once and says who they met. One visit is one
 * unbroken bar on the evening's timeline, and two guests met exactly when
 * their bars overlap. Two stories disagree: Ana says she met Cy, Cy says they
 * never saw Ana. Slide and stretch the bars to fit the stories, and accuse the
 * guest whose story can't fit.
 *
 * The maths: if Ana never met Cy, then Ana, Ben, Cy and Dee meet only around a
 * ring (Ana–Ben–Cy–Dee–Ana) with nobody crossing it, and no set of unbroken
 * bars can draw a ring like that. With the Ana–Cy meeting the ring has a
 * crossing and the bars fit. So Cy is lying. `CASE_OK` checks both halves in
 * code; the real mode moves the exact interval check into src/lib/alibi.ts
 * with tests against brute force.
 *
 * Three looks: Candy (chunky candy bars on a bright card), Dance floor (glow
 * sticks on a dark party floor) and Doorbell cam (a camera's scrub bar, with a
 * room view of who is inside at the playhead).
 */

// ---------- the case (moves to src/lib/alibi.ts with a generator and solver) ----------

const SLOTS = 12 // half hours from 6 PM to midnight
const GUESTS: { name: string; tone: Tone }[] = [
  { name: 'Ana', tone: 'pink' },
  { name: 'Ben', tone: 'sky' },
  { name: 'Cy', tone: 'mint' },
  { name: 'Dee', tone: 'sun' },
  { name: 'Eli', tone: 'orange' },
]
const N = GUESTS.length
/** Meetings everyone agrees on. */
const AGREED: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4]]
/** Ana says she met Cy. Cy says they never saw Ana. */
const DISPUTE = { says: 0, denies: 2 }
const LIAR = DISPUTE.denies
/** One timeline that fits every story but the liar's. */
const SOLUTION: Bar[] = [[0, 5], [2, 3], [1, 8], [4, 9], [8, 11]]
const START: Bar[] = [[7, 9], [0, 2], [4, 6], [9, 12], [1, 3]]

type Bar = [number, number] // [start, end) in half-hour slots
const overlap = (a: Bar, b: Bar) => a[0] < b[1] && b[0] < a[1]
const key = (i: number, j: number) => (i < j ? `${i}-${j}` : `${j}-${i}`)
const AGREED_SET = new Set(AGREED.map(([i, j]) => key(i, j)))
const DISPUTED = key(DISPUTE.says, DISPUTE.denies)
const PAIRS: [number, number][] = []
for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) PAIRS.push([i, j])
const metIn = (edges: Set<string>, i: number, j: number) => edges.has(key(i, j))

/** True when a set of bars draws exactly this guest graph. */
const draws = (bars: Bar[], edges: Set<string>) => PAIRS.every(([i, j]) => overlap(bars[i], bars[j]) === metIn(edges, i, j))
/** A ring of four with no crossing (an induced 4-cycle): no timeline can draw it. */
function hasRing(edges: Set<string>) {
  for (const a of range(N)) for (const b of range(N)) for (const c of range(N)) for (const d of range(N)) {
    if (new Set([a, b, c, d]).size < 4) continue
    const e = (x: number, y: number) => metIn(edges, x, y)
    if (e(a, b) && e(b, c) && e(c, d) && e(d, a) && !e(a, c) && !e(b, d)) return true
  }
  return false
}
function range(n: number) { return Array.from({ length: n }, (_, i) => i) }
const TRUE_STORY = new Set([...AGREED_SET, DISPUTED])
/** The case is fair: Ana's version draws, Cy's version holds a ring. */
const CASE_OK = draws(SOLUTION, TRUE_STORY) && hasRing(AGREED_SET) && !hasRing(TRUE_STORY)

const clock = (s: number) => { const m = 18 * 60 + s * 30, h = Math.floor(m / 60) % 12 || 12; return `${h}:${String(m % 60).padStart(2, '0')}` }
const HOURS = [0, 2, 4, 6, 8, 10, 12]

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
type Look = 'candy' | 'dance' | 'cam'
const SOUNDS: Record<Look, { step: (s: number) => void; link: () => void; unlink: () => void; reveal: () => void }> = {
  candy: {
    /** A soft wooden tick per half hour, higher later in the evening. */
    step: s => note(520 * 2 ** (s / 24), 0, 0.05, 'triangle', 0.06),
    /** Two guests meet: a little two-note "hello" (G5 then C6). */
    link: () => { note(784, 0, 0.09, 'sine', 0.08); note(1047, 0.07, 0.12, 'sine', 0.08) },
    /** A meeting comes apart: the same two notes, falling. */
    unlink: () => { note(1047, 0, 0.08, 'sine', 0.05); note(784, 0.06, 0.1, 'sine', 0.05) },
    /** The timeline snaps together: a bright C major roll. */
    reveal: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.07, 0.35, 'triangle', 0.08)),
  },
  dance: {
    /** A bass blip per half hour, on the beat. */
    step: s => note(110 * 2 ** ((s % 5) * 2 / 12), 0, 0.07, 'square', 0.04),
    /** Two glow sticks cross: a rising zing. */
    link: () => note(660, 0, 0.14, 'sawtooth', 0.035, 1320),
    unlink: () => note(1320, 0, 0.14, 'sawtooth', 0.03, 520),
    /** The lights drop: a quick disco arpeggio over a bass hit. */
    reveal: () => { note(82, 0, 0.4, 'square', 0.06); [659, 784, 988, 1319, 1568].forEach((f, i) => note(f, 0.05 + i * 0.06, 0.18, 'square', 0.035)) },
  },
  cam: {
    /** A camera's dial click per half hour. */
    step: () => note(2600, 0, 0.018, 'square', 0.025),
    /** Caught together on camera: a short record beep. */
    link: () => note(1760, 0, 0.08, 'sine', 0.07),
    unlink: () => note(880, 0, 0.08, 'sine', 0.05),
    /** The tape rewinds and plays: a whirring sweep then a beep. */
    reveal: () => { note(300, 0, 0.45, 'sawtooth', 0.025, 2400); note(1760, 0.5, 0.1, 'sine', 0.08); note(1760, 0.65, 0.1, 'sine', 0.08) },
  },
}

// ---------- one game, shared by the three looks ----------

type Grip = 'move' | 'left' | 'right'
type Pair = { i: number; j: number; claim: 'met' | 'apart' | 'disputed'; ok: boolean }

function useAlibi(look: Look) {
  const reduce = !!useReducedMotion()
  const [bars, setBars] = useState<Bar[]>(START)
  const [wrong, setWrong] = useState(0)
  const [shake, setShake] = useState({ at: -1, n: 0 })
  const [solved, setSolved] = useState(false)
  const [accusing, setAccusing] = useState(false)
  const [snap, setSnap] = useState(0)
  const [pi, react] = usePi('think')
  const drag = useRef<{ i: number; grip: Grip; x: number; from: Bar; w: number; last: Bar } | null>(null)

  const pairs: Pair[] = PAIRS.map(([i, j]) => {
    const k = key(i, j), met = overlap(bars[i], bars[j])
    const claim = k === DISPUTED ? 'disputed' : AGREED_SET.has(k) ? 'met' : 'apart'
    return { i, j, claim, ok: claim === 'disputed' ? true : claim === 'met' ? met : !met }
  })
  const fits = pairs.every(p => p.ok)
  const disputedMet = overlap(bars[DISPUTE.says], bars[DISPUTE.denies])
  /** Once the agreed stories fit, the bars name whose story they break. */
  const breaks = fits ? (disputedMet ? DISPUTE.denies : DISPUTE.says) : -1
  const stars = wrong === 0 ? 3 : wrong === 1 ? 2 : 1

  const start = (i: number, grip: Grip, e: RPointerEvent, track: HTMLElement | null) => {
    if (solved || !track) return
    e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { i, grip, x: e.clientX, from: bars[i], w: track.getBoundingClientRect().width, last: bars[i] }
  }
  const move = (e: RPointerEvent) => {
    const d = drag.current
    if (!d) return
    const ds = Math.round((e.clientX - d.x) / (d.w / SLOTS))
    let [s, t] = d.from
    if (d.grip === 'move') { const len = t - s; s = Math.min(Math.max(0, s + ds), SLOTS - len); t = s + len }
    else if (d.grip === 'left') s = Math.min(Math.max(0, s + ds), t - 1)
    else t = Math.max(Math.min(SLOTS, t + ds), s + 1)
    if (s === d.last[0] && t === d.last[1]) return
    const next = bars.map((b, k) => (k === d.i ? [s, t] as Bar : b))
    const before = PAIRS.filter(([a, b]) => metIn(TRUE_STORY, a, b) && overlap(bars[a], bars[b])).length
    const after = PAIRS.filter(([a, b]) => metIn(TRUE_STORY, a, b) && overlap(next[a], next[b])).length
    if (after > before) SOUNDS[look].link(); else if (after < before) SOUNDS[look].unlink(); else SOUNDS[look].step(d.grip === 'left' ? s : t)
    d.last = [s, t]; setBars(next)
  }
  const end = () => { drag.current = null }

  const accuse = (i: number) => {
    if (solved) return
    setAccusing(false)
    if (i !== LIAR) {
      sfx.wrong(); buzz(60); react('oops'); setWrong(w => w + 1); setShake(s => ({ at: i, n: s.n + 1 }))
      return
    }
    setSolved(true); setBars(SOLUTION); setSnap(n => n + 1); react('aha'); buzz(30)
    SOUNDS[look].reveal()
    window.setTimeout(() => { sfx.win(); blast(0.7); react('party') }, reduce ? 0 : 650)
  }
  const reset = () => { setBars(START); setWrong(0); setSolved(false); setAccusing(false); setShake({ at: -1, n: 0 }) }
  const fitNow = () => { setBars(SOLUTION); SOUNDS[look].link() }

  return { bars, pairs, fits, breaks, stars, wrong, shake, solved, accusing, setAccusing, snap, pi, start, move, end, accuse, reset, fitNow, reduce }
}
type Game = ReturnType<typeof useAlibi>

// ---------- shared bits ----------

function Face({ i, size = 34, dim, ring }: { i: number; size?: number; dim?: boolean; ring?: string }) {
  const [face, side, text] = PALETTE[GUESTS[i].tone]
  return (
    <span className="grid shrink-0 place-items-center rounded-full font-display font-bold transition-opacity"
      style={{ width: size, height: size, background: face, color: text, boxShadow: `0 3px 0 ${side}${ring ? `, 0 0 0 3px ${ring}` : ''}`, opacity: dim ? 0.35 : 1, fontSize: size * 0.42 }}>
      {GUESTS[i].name[0]}
    </span>
  )
}

/** Each guest's own story, with every name marked once the bars agree with it. */
function Stories({ g, dark }: { g: Game; dark?: boolean }) {
  const chip = (ok: boolean, label: ReactNode, k: string) => (
    <span key={k} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${ok ? (dark ? 'bg-[#2d6b4f] text-white' : 'bg-mint-l text-[#0b3d2e]') : dark ? 'bg-white/10 text-white/70' : 'bg-soft text-muted'}`}>
      {ok && <Icon name="check" size={12} />}{label}
    </span>
  )
  return (
    <div className="grid gap-2">
      {GUESTS.map((guest, i) => {
        const mine = g.pairs.filter(p => p.i === i || p.j === i)
        const met = mine.filter(p => p.claim === 'met' || (p.claim === 'disputed' && i === DISPUTE.says))
        const denied = mine.filter(p => p.claim === 'disputed' && i === DISPUTE.denies)
        const other = (p: Pair) => (p.i === i ? p.j : p.i)
        const broken = g.breaks === i
        return (
          <motion.div key={g.shake.at === i ? `s${i}-${g.shake.n}` : `s${i}`} animate={g.shake.at === i && !g.reduce ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.35 }}
            className={`flex items-start gap-2 rounded-2xl p-2 ${dark ? 'bg-white/5' : 'bg-soft'} ${broken ? (dark ? 'ring-2 ring-[#ff6b6b]' : 'ring-2 ring-coral') : ''}`}>
            <Face i={i} size={28} />
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-bold ${dark ? 'text-white' : 'text-ink'}`}>
                {guest.name}: “I met {met.map(p => GUESTS[other(p)].name).join(', ')}{denied.length ? `. I never saw ${GUESTS[other(denied[0])].name}` : ''}.”
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {met.map(p => chip(p.claim === 'disputed' ? overlap(g.bars[p.i], g.bars[p.j]) : p.ok, GUESTS[other(p)].name, `m${other(p)}`))}
                {denied.map(p => chip(!overlap(g.bars[p.i], g.bars[p.j]), <>not {GUESTS[other(p)].name}</>, `d${other(p)}`))}
              </div>
            </div>
            {g.accusing && <Btn tone="coral" depth={3} className="!px-3 !py-1.5 !text-sm" onClick={() => g.accuse(i)}>Accuse</Btn>}
          </motion.div>
        )
      })}
    </div>
  )
}

/** The one line under the board: what the bars say right now. */
function Verdict({ g, dark }: { g: Game; dark?: boolean }) {
  const strangers = g.pairs.filter(p => p.claim === 'apart' && !p.ok)
  const missing = g.pairs.filter(p => p.claim === 'met' && !p.ok)
  const text = g.solved
    ? `Cy lied. Ana met Cy, so the bars fit. Without that meeting, Ana, Ben, Cy and Dee would meet only in a ring, and no timeline can draw a ring.`
    : g.fits ? `Everyone's story fits but ${GUESTS[g.breaks].name}'s.`
      : strangers.length ? `${GUESTS[strangers[0].i].name} and ${GUESTS[strangers[0].j].name} overlap, but neither says they met.`
        : `${missing.length} meeting${missing.length === 1 ? '' : 's'} still to fit.`
  return <p className={`min-h-[3rem] text-center text-sm font-bold ${dark ? 'text-white' : 'text-body'}`}>{text}</p>
}

function Stars({ n, dark }: { n: number; dark?: boolean }) {
  return <div className="flex gap-1">{[0, 1, 2].map(k => <Icon key={k} name="star" size={20} className={k < n ? 'text-sun' : dark ? 'text-white/20' : 'text-line'} />)}</div>
}

function Controls({ g, dark }: { g: Game; dark?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Stars n={g.stars} dark={dark} />
      <div className="flex-1" />
      {!g.solved && <Btn tone={g.accusing ? 'white' : 'coral'} depth={4} className="!px-4 !py-2 !text-base" onClick={() => g.setAccusing(!g.accusing)}>{g.accusing ? 'Cancel' : 'Accuse…'}</Btn>}
      <Btn tone="white" depth={4} className="!px-3 !py-2 !text-base" onClick={g.reset} aria-label="Reset"><Icon name="refresh" size={18} /></Btn>
    </div>
  )
}

// ---------- look 1: Candy ----------

function CandyLook({ g }: { g: Game }) {
  const track = useRef<HTMLDivElement>(null)
  return (
    <div className="grid gap-4">
      <Card className="!p-4">
        <div className="mb-1 flex items-center gap-2"><Mascot {...g.pi} size={52} /><p className="text-sm font-bold text-body">Slide and stretch each visit. Overlapping bars met.</p></div>
        <div className="relative ml-10 mt-2 flex justify-between text-[11px] font-bold text-muted">
          {HOURS.map(h => <span key={h} className="num w-0 text-center" style={{ transform: 'translateX(-50%)' }}>{clock(h).replace(':00', '')}</span>)}
        </div>
        <div className="mt-1 grid gap-2">
          {GUESTS.map((guest, i) => {
            const [face, side] = PALETTE[guest.tone]
            const [s, t] = g.bars[i]
            return (
              <div key={i} className="flex items-center gap-2">
                <Face i={i} size={32} ring={g.breaks === i ? PALETTE.coral[0] : undefined} />
                <div ref={i === 0 ? track : undefined} className="relative h-10 flex-1 rounded-2xl bg-soft" style={{ backgroundImage: 'repeating-linear-gradient(90deg, transparent 0 calc(100%/6 - 1px), var(--color-line) calc(100%/6 - 1px) calc(100%/6))' }}>
                  <motion.div layout={!g.reduce} key={`${i}-${g.snap}`} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                    onPointerDown={e => g.start(i, 'move', e, track.current)} onPointerMove={g.move} onPointerUp={g.end} onPointerCancel={g.end}
                    className="absolute inset-y-1 flex touch-none cursor-grab items-center justify-between rounded-xl active:cursor-grabbing"
                    style={{ left: `${(s / SLOTS) * 100}%`, width: `${((t - s) / SLOTS) * 100}%`, background: face, boxShadow: `0 4px 0 ${side}` }}>
                    <span onPointerDown={e => { e.stopPropagation(); g.start(i, 'left', e, track.current) }} onPointerMove={g.move} onPointerUp={g.end} className="ml-1 h-5 w-2 cursor-ew-resize touch-none rounded-full bg-white/80" />
                    <span className="num truncate px-1 text-[10px] font-bold text-deep">{t - s > 2 ? `${clock(s)}–${clock(t)}` : ''}</span>
                    <span onPointerDown={e => { e.stopPropagation(); g.start(i, 'right', e, track.current) }} onPointerMove={g.move} onPointerUp={g.end} className="mr-1 h-5 w-2 cursor-ew-resize touch-none rounded-full bg-white/80" />
                  </motion.div>
                </div>
              </div>
            )
          })}
        </div>
        <div className="mt-3"><Verdict g={g} /></div>
        <Controls g={g} />
      </Card>
      <Stories g={g} />
    </div>
  )
}

// ---------- look 2: Dance floor ----------

function DanceLook({ g }: { g: Game }) {
  const track = useRef<HTMLDivElement>(null)
  const sparks = g.pairs.filter(p => (p.claim === 'met' || p.claim === 'disputed') && overlap(g.bars[p.i], g.bars[p.j]))
  return (
    <div className="grid gap-4 rounded-3xl p-4" style={{ background: 'linear-gradient(180deg, #1b1340, #2a1659)', boxShadow: '0 5px 0 #0e0926' }}>
      <div className="flex items-center gap-2"><Mascot {...g.pi} size={52} /><p className="text-sm font-bold text-white">Every guest danced once. Glow sticks that cross were on the floor together.</p></div>
      <div className="relative">
        <AnimatePresence>{g.solved && !g.reduce && (
          <motion.div key={g.snap} initial={{ x: '-30%', opacity: 0.9 }} animate={{ x: '130%', opacity: 0 }} transition={{ duration: 0.9, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-y-0 z-10 w-1/3" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,200,61,.45), rgba(255,143,184,.45), transparent)' }} />
        )}</AnimatePresence>
        <div className="ml-10 flex justify-between text-[11px] font-bold text-white/60">
          {HOURS.map(h => <span key={h} className="num w-0 text-center" style={{ transform: 'translateX(-50%)' }}>{clock(h).replace(':00', '')}</span>)}
        </div>
        <div className="mt-1 grid gap-3">
          {GUESTS.map((guest, i) => {
            const [face] = PALETTE[guest.tone]
            const [s, t] = g.bars[i]
            const lit = sparks.filter(p => p.i === i || p.j === i).length
            return (
              <div key={i} className="flex items-center gap-2">
                <Face i={i} size={32} ring={g.breaks === i ? '#ff6b6b' : undefined} />
                <div ref={i === 0 ? track : undefined} className="relative h-8 flex-1 rounded-full" style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,.06) 0 calc(100%/12 - 2px), rgba(255,255,255,.14) calc(100%/12 - 2px) calc(100%/12))' }}>
                  <motion.div layout={!g.reduce} key={`${i}-${g.snap}`} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                    onPointerDown={e => g.start(i, 'move', e, track.current)} onPointerMove={g.move} onPointerUp={g.end} onPointerCancel={g.end}
                    animate={g.breaks === i && g.solved && !g.reduce ? { opacity: [1, 0.2, 1, 0.2, 0.6] } : { opacity: 1 }}
                    className="absolute inset-y-1.5 flex touch-none cursor-grab items-center justify-between rounded-full"
                    style={{ left: `${(s / SLOTS) * 100}%`, width: `${((t - s) / SLOTS) * 100}%`, background: face, boxShadow: `0 0 ${8 + lit * 6}px ${face}, 0 0 2px #fff inset` }}>
                    <span onPointerDown={e => { e.stopPropagation(); g.start(i, 'left', e, track.current) }} onPointerMove={g.move} onPointerUp={g.end} className="ml-0.5 h-4 w-4 cursor-ew-resize touch-none rounded-full bg-white" />
                    <span onPointerDown={e => { e.stopPropagation(); g.start(i, 'right', e, track.current) }} onPointerMove={g.move} onPointerUp={g.end} className="mr-0.5 h-4 w-4 cursor-ew-resize touch-none rounded-full bg-white" />
                  </motion.div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <Verdict g={g} dark />
      <Controls g={g} dark />
      <Stories g={g} dark />
    </div>
  )
}

// ---------- look 3: Doorbell cam ----------

function CamLook({ g }: { g: Game }) {
  const track = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(4.5)
  const inside = range(N).filter(i => g.bars[i][0] <= at && at < g.bars[i][1])
  const ts = Math.floor(at)
  useEffect(() => { if (g.solved) setAt(4.5) }, [g.solved])
  return (
    <div className="grid gap-4">
      <Card className="!p-4">
        <div className="relative overflow-hidden rounded-2xl p-3" style={{ background: '#16122e' }}>
          <div className="flex items-center justify-between text-xs font-bold text-white/80">
            <span className="flex items-center gap-1.5"><motion.span animate={g.reduce ? undefined : { opacity: [1, 0.2, 1] }} transition={{ repeat: Infinity, duration: 1.2 }} className="h-2.5 w-2.5 rounded-full bg-[#ff6b6b]" />DOOR CAM</span>
            <span className="num text-base text-white">{clock(ts)} PM</span>
          </div>
          <div className="mt-3 flex min-h-[64px] flex-wrap items-end justify-center gap-3">
            <AnimatePresence mode="popLayout">
              {inside.length === 0
                ? <motion.span key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm font-bold text-white/50">Nobody here yet</motion.span>
                : inside.map(i => (
                  <motion.div key={i} layout={!g.reduce} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="grid justify-items-center gap-1">
                    <Face i={i} size={40} ring={g.solved && i === LIAR ? '#ff6b6b' : undefined} />
                    <span className="text-[11px] font-bold text-white/80">{GUESTS[i].name}</span>
                  </motion.div>
                ))}
            </AnimatePresence>
          </div>
          <AnimatePresence>{g.solved && !g.reduce && (
            <motion.div key={g.snap} initial={{ y: '-100%' }} animate={{ y: '120%' }} transition={{ duration: 0.8, ease: 'linear' }}
              className="pointer-events-none absolute inset-x-0 top-0 h-8" style={{ background: 'linear-gradient(180deg, transparent, rgba(111,211,255,.5), transparent)' }} />
          )}</AnimatePresence>
        </div>
        <div className="relative mt-3">
          <input type="range" min={0} max={SLOTS - 0.5} step={0.5} value={at} onChange={e => { const v = Number(e.target.value); if (Math.floor(v) !== ts) SOUNDS.cam.step(v); setAt(v) }}
            aria-label="Camera time" className="absolute -top-1 left-10 right-0 z-20 h-4 w-[calc(100%-2.5rem)] cursor-pointer opacity-0" />
          <div className="ml-10 flex justify-between text-[11px] font-bold text-muted">
            {HOURS.map(h => <span key={h} className="num w-0 text-center" style={{ transform: 'translateX(-50%)' }}>{clock(h).replace(':00', '')}</span>)}
          </div>
          <div className="pointer-events-none absolute bottom-0 top-4 z-10 w-0.5 bg-coral" style={{ left: `calc(2.5rem + (100% - 2.5rem) * ${at / SLOTS})` }}>
            <span className="absolute -left-1.5 -top-1 h-3.5 w-3.5 rounded-full bg-coral" />
          </div>
          <div className="mt-1 grid gap-2">
            {GUESTS.map((guest, i) => {
              const [face, side] = PALETTE[guest.tone]
              const [s, t] = g.bars[i]
              return (
                <div key={i} className="flex items-center gap-2">
                  <Face i={i} size={32} ring={g.breaks === i ? PALETTE.coral[0] : undefined} />
                  <div ref={i === 0 ? track : undefined} className="relative h-9 flex-1 rounded-lg bg-soft">
                    <motion.div layout={!g.reduce} key={`${i}-${g.snap}`} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                      onPointerDown={e => g.start(i, 'move', e, track.current)} onPointerMove={g.move} onPointerUp={g.end} onPointerCancel={g.end}
                      className="absolute inset-y-0.5 flex touch-none cursor-grab items-center justify-between rounded-md"
                      style={{ left: `${(s / SLOTS) * 100}%`, width: `${((t - s) / SLOTS) * 100}%`, background: `repeating-linear-gradient(90deg, ${face} 0 10px, ${side} 10px 12px)`, boxShadow: `0 3px 0 ${side}`, borderTop: '4px dotted rgba(255,255,255,.7)', borderBottom: '4px dotted rgba(255,255,255,.7)' }}>
                      <span onPointerDown={e => { e.stopPropagation(); g.start(i, 'left', e, track.current) }} onPointerMove={g.move} onPointerUp={g.end} className="h-full w-3 cursor-ew-resize touch-none rounded-l-md bg-black/25" />
                      <span onPointerDown={e => { e.stopPropagation(); g.start(i, 'right', e, track.current) }} onPointerMove={g.move} onPointerUp={g.end} className="h-full w-3 cursor-ew-resize touch-none rounded-r-md bg-black/25" />
                    </motion.div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2"><Mascot {...g.pi} size={44} /><div className="flex-1"><Verdict g={g} /></div></div>
        <Controls g={g} />
      </Card>
      <Stories g={g} />
    </div>
  )
}

// ---------- the page ----------

export default function AlibiProto() {
  const [look, setLook] = useState<Look>('candy')
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Alibi" sub="Lab prototype: find the liar from the times alone." back="/lab" />
      {!CASE_OK && <Card tone="coral" className="mb-3 !p-3 text-sm font-bold">This case doesn't check out.</Card>}
      <div className="mb-4"><Segmented value={look} onChange={setLook} options={[{ v: 'candy', label: 'Candy' }, { v: 'dance', label: 'Dance floor' }, { v: 'cam', label: 'Door cam' }]} /></div>
      <Board key={look} look={look} />
    </div>
  )
}

function Board({ look }: { look: Look }) {
  const g = useAlibi(look)
  const S = SOUNDS[look]
  return (
    <div className="grid gap-4">
      {look === 'candy' ? <CandyLook g={g} /> : look === 'dance' ? <DanceLook g={g} /> : <CamLook g={g} />}
      <Card className="!p-4">
        <p className="mb-2 font-display text-sm font-bold text-muted">Try each moment</p>
        <div className="flex flex-wrap gap-2">
          <Btn tone="mint" depth={4} className="!px-3 !py-2 !text-sm" silent onClick={g.fitNow}>Fit the bars</Btn>
          <Btn tone="coral" depth={4} className="!px-3 !py-2 !text-sm" silent onClick={() => g.accuse(DISPUTE.says)}>Wrong accusation</Btn>
          <Btn tone="sun" depth={4} className="!px-3 !py-2 !text-sm" silent onClick={() => g.accuse(LIAR)}>Catch the liar</Btn>
          <Btn tone="white" depth={4} className="!px-3 !py-2 !text-sm" silent onClick={g.reset}>Reset</Btn>
        </div>
        <p className="mb-2 mt-3 font-display text-sm font-bold text-muted">New sounds</p>
        <div className="flex flex-wrap gap-2">
          <Btn tone="white" depth={3} className="!px-3 !py-1.5 !text-sm" silent onClick={() => S.step(6)}>Slide step</Btn>
          <Btn tone="white" depth={3} className="!px-3 !py-1.5 !text-sm" silent onClick={S.link}>Meet</Btn>
          <Btn tone="white" depth={3} className="!px-3 !py-1.5 !text-sm" silent onClick={S.unlink}>Part</Btn>
          <Btn tone="white" depth={3} className="!px-3 !py-1.5 !text-sm" silent onClick={S.reveal}>Reveal</Btn>
        </div>
      </Card>
    </div>
  )
}
