import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion, useAnimate } from 'motion/react'
import { Btn, Card, Chip, PALETTE, PageTitle, Ring, Segmented } from '../components/ui'
import { PopTile, blast } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

/**
 * PROTOTYPE, round 2: Dots (Projective Set). Throwaway fake state for comparing looks only:
 * nothing is stored, scored or awarded. Every direction plays on a candy "board" with glossy,
 * bouncy pieces. They differ in what a card is and how "which colours are still odd" shows:
 *   A Prism:    cards are polygon tiles cut into colour wedges; picked tiles stack onto a big prism
 *               whose wedges flip on and off. Clear the prism.
 *   B Gumballs: cards are candy packs; picking one pours its gumballs into a glass jar, and two of a
 *               colour bump and pop. Empty the jar.
 *   C Plate:    round 1's tray, made bold: big glossy cards that tilt up, a big plate, pops with sparks.
 */

// ---------- colours: one per colour slot, from PALETTE ----------
const DOT = (['coral', 'orange', 'sun', 'mint', 'sky', 'violet'] as const).map(t => ({ tone: t, face: PALETTE[t][0], side: PALETTE[t][1] }))
const BOARD = { face: PALETTE.violet[0], side: PALETTE.violet[1] }
const ON_BOARD_SIDE = 'rgba(28, 16, 80, 0.45)'

type LevelId = 'learn' | 'medium' | 'hard'
const LEVELS: Record<LevelId, { label: string; k: number; n: number }> = {
  learn: { label: 'Learn', k: 4, n: 5 },
  medium: { label: 'Medium', k: 5, n: 6 },
  hard: { label: 'Hard', k: 6, n: 7 },
}
type Dir = 'A' | 'B' | 'C'
type Screen = 'setup' | 'play' | 'results'

const bits = (k: number) => Array.from({ length: k }, (_, i) => i)
const has = (m: number, c: number) => ((m >> c) & 1) === 1
const fmt = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const ROWS: Record<number, number[]> = { 7: [4, 3], 6: [3, 3], 5: [3, 2], 4: [2, 2], 3: [3], 2: [2], 1: [1] }

/** All valid groups on the table (slot lists), by brute force over subsets: fine for a prototype. */
function groups(table: (number | null)[]): number[][] {
  const slots = table.flatMap((c, i) => (c === null ? [] : [i]))
  const out: number[][] = []
  for (let s = 1; s < 1 << slots.length; s++) {
    let x = 0; const g: number[] = []
    slots.forEach((slot, j) => { if (has(s, j)) { x ^= table[slot]!; g.push(slot) } })
    if (x === 0) out.push(g)
  }
  return out.sort((a, b) => a.length - b.length)
}

// ---------- proposed new sounds (local; they move into sfx only when the mode is built) ----------
let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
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
  o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
const proto = {
  /** Two of a colour cancel: a bright pop falling an octave, pitched by colour so a double cancel is a chord. */
  cancel(c = 0) { const p = Math.pow(2, c / 12); note(1320 * p, 0, 0.07, 'sine', 0.09, 660 * p); note(2640 * p, 0, 0.03, 'triangle', 0.03) },
  /** A colour turns odd (a piece lands): a soft rising blip, with a little bounce. */
  odd(c = 0) { const p = Math.pow(2, c / 12); note(520 * p, 0, 0.05, 'triangle', 0.06, 780 * p); note(780 * p, 0.07, 0.03, 'triangle', 0.03) },
  /** Deck empty: everything left on the table is one group. A shimmering rise. */
  allLeft() { [659, 880, 1109, 1319].forEach((f, i) => note(f, i * 0.07, 0.2, 'sine', 0.1)) },
}

// ---------- shared pieces ----------

/** A glossy candy ball: highlight on top, darker side underneath. */
function Ball({ c, size, style }: { c: number; size: number; style?: CSSProperties }) {
  return <span className="block rounded-full" style={{
    width: size, height: size,
    background: `radial-gradient(circle at 34% 28%, rgba(255,255,255,0.9) 0 ${size > 30 ? 10 : 14}%, rgba(255,255,255,0) ${size > 30 ? 22 : 26}%), ${DOT[c].face}`,
    boxShadow: `inset 0 -${Math.max(2, size / 7)}px 0 ${DOT[c].side}, 0 ${Math.max(1, size / 14)}px 0 rgba(0,0,0,0.12)`, ...style,
  }} />
}

/** Sparks flying out when a pair cancels. */
function Burst({ color, r = 34 }: { color: string; r?: number }) {
  return <>{Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4
    return <motion.span key={i} className="pointer-events-none absolute left-1/2 top-1/2 size-2.5 rounded-full" style={{ background: color, marginLeft: -5, marginTop: -5 }}
      initial={{ x: 0, y: 0, opacity: 1, scale: 1 }} animate={{ x: Math.cos(a) * r, y: Math.sin(a) * r, opacity: 0, scale: 0.3 }} transition={{ duration: 0.38, ease: 'easeOut' }} />
  })}</>
}

/** The violet play board, with a faint candy-dot pattern. */
function Board({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative rounded-[32px] p-4 pb-5 text-white ${className}`}
      style={{ background: BOARD.face, boxShadow: `0 8px 0 ${BOARD.side}`, backgroundImage: 'radial-gradient(rgba(255,255,255,0.13) 1.6px, transparent 1.8px)', backgroundSize: '18px 18px' }}>
      {children}
    </div>
  )
}

/** The new Home icon, in the icons.tsx stroke style: six dots in a card. */
function DotsIcon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
      <rect x="4" y="2.5" width="16" height="19" rx="3.5" />
      {[[9, 7.5], [15, 7.5], [9, 12], [15, 12], [9, 16.5], [15, 16.5]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === 1 || i === 4 ? 0.6 : 1.4} fill="currentColor" />)}
    </svg>
  )
}

/** A regular k-gon, pointy side up, radius r around (0,0). */
const poly = (k: number, r: number) => Array.from({ length: k }, (_, i) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / k; return [r * Math.cos(a), r * Math.sin(a)] as const })
const pts = (v: readonly (readonly [number, number])[], dy = 0) => v.map(([x, y]) => `${x.toFixed(2)},${(y + dy).toFixed(2)}`).join(' ')
const wedge = (v: readonly (readonly [number, number])[], i: number) => { const a = v[i], b = v[(i + 1) % v.length]; return `M0 0 L${a[0].toFixed(2)} ${a[1].toFixed(2)} L${b[0].toFixed(2)} ${b[1].toFixed(2)} Z` }

/** A: a prism tile. One wedge per colour, filled when the card has it. */
function Prism({ k, mask, size, ring, animated, side = ON_BOARD_SIDE }: { k: number; mask: number; size: number; ring?: string; animated?: boolean; side?: string }) {
  const v = poly(k, 44)
  return (
    <svg viewBox="-50 -50 100 108" width={size} height={size * 1.08} aria-hidden="true" className="overflow-visible">
      <polygon points={pts(v, 7)} style={{ fill: side }} strokeLinejoin="round" stroke={side} strokeWidth={8} />
      <polygon points={pts(v)} style={{ fill: 'var(--color-card)', stroke: ring ?? 'var(--color-card)' }} strokeWidth={ring ? 9 : 8} strokeLinejoin="round" />
      {bits(k).map(c => <path key={`s${c}`} d={wedge(v, c)} style={{ fill: 'var(--color-soft)', stroke: 'var(--color-card)' }} strokeWidth={4} strokeLinejoin="round" />)}
      {bits(k).map(c => animated
        ? <motion.path key={c} d={wedge(v, c)} style={{ fill: DOT[c].face, stroke: 'var(--color-card)' }} strokeWidth={4} strokeLinejoin="round"
            initial={false} animate={{ scale: has(mask, c) ? 1 : 0, opacity: has(mask, c) ? 1 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 20 }} />
        : has(mask, c) && <path key={c} d={wedge(v, c)} style={{ fill: DOT[c].face, stroke: 'var(--color-card)' }} strokeWidth={4} strokeLinejoin="round" />)}
    </svg>
  )
}

/** B and C: a glossy card with balls on a fixed 2-column grid (position backs up colour). */
function BallCard({ k, mask, pack, small, faded }: { k: number; mask: number; pack?: boolean; small?: boolean; faded?: boolean }) {
  const d = small ? 15 : 20
  return (
    <div className="relative grid aspect-[3/4] w-full place-content-center overflow-hidden rounded-[20px] bg-card">
      {pack && <div className="absolute inset-x-0 top-0 h-3" style={{ background: `repeating-linear-gradient(90deg, ${PALETTE.lilac[0]} 0 8px, ${PALETTE.pink[0]} 8px 16px)` }} />}
      <div className="grid grid-cols-2" style={{ gap: small ? 5 : 7, marginTop: pack ? 6 : 0 }}>
        {bits(k).map(c => (
          <span key={c} className="grid place-items-center" style={{ width: d, height: d }}>
            {has(mask, c)
              ? <motion.span animate={{ opacity: faded ? 0.4 : 1, scale: faded ? 0.85 : 1 }}><Ball c={c} size={d} /></motion.span>
              : <span className="block rounded-full bg-soft" style={{ width: d * 0.45, height: d * 0.45 }} />}
          </span>
        ))}
      </div>
    </div>
  )
}

// ---------- play state (fake, local) ----------

interface G { level: LevelId; deck: number[]; table: (number | null)[]; sel: number[]; groups: number; combo: number; best: number; hints: number; step: 0 | 1 | 2 | 3; t0: number; penalty: number }
function deal(level: LevelId): G {
  const { k, n } = LEVELS[level]
  const deck = Array.from({ length: (1 << k) - 1 }, (_, i) => i + 1)
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]] }
  return { level, deck: deck.slice(n), table: deck.slice(0, n), sel: [], groups: 0, combo: 0, best: 0, hints: 0, step: 0, t0: performance.now(), penalty: 0 }
}
interface Pop { id: number; c: number }
interface Result { level: LevelId; ms: number; groups: number; hints: number; best: number }

function useDots(level: LevelId, onFinish: (r: Result) => void) {
  const { k } = LEVELS[level]
  const [g, setG] = useState(() => deal(level))
  const [now, setNow] = useState(() => performance.now())
  const [pi, react] = usePi('focus')
  const [pops, setPops] = useState<Pop[]>([])
  const [float, setFloat] = useState<{ id: number; text: string; tone: 'good' | 'bad' } | null>(null)
  const [banner, setBanner] = useState<string | null>(null)
  const [shake, animate] = useAnimate()
  const gRef = useRef(g); gRef.current = g
  const id = useRef(0)

  useEffect(() => { const t = setInterval(() => setNow(performance.now()), 250); return () => clearInterval(t) }, [])
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(null), 2200); return () => clearTimeout(t) }, [banner])
  const say = (text: string, tone: 'good' | 'bad') => { const i = ++id.current; setFloat({ id: i, text, tone }); setTimeout(() => setFloat(f => (f?.id === i ? null : f)), 900) }

  const clear = useCallback((cur: G) => {
    const combo = cur.combo + 1
    const big = cur.sel.length >= 4
    sfx.correct(combo); buzz(30)
    if (combo % 3 === 0) { setTimeout(() => sfx.combo(), 120); react('cheer'); blast(0.35) } else react(big ? 'impressed' : 'correct')
    say(big ? `${cur.sel.length} cards!` : combo >= 2 ? `×${combo}` : 'Group!', 'good')
    const deck = [...cur.deck]
    const table = cur.table.map((c, i) => (cur.sel.includes(i) ? deck.shift() ?? null : c))
    const refilled = cur.sel.filter(i => table[i] !== null).length
    if (refilled) setTimeout(() => sfx.slide(refilled), 220)
    if (deck.length === 0 && cur.deck.length > 0 && table.some(c => c !== null)) setTimeout(() => { proto.allLeft(); react('aha'); setBanner('Deck empty! Everything left is one group.') }, 380)
    const next: G = { ...cur, deck, table, sel: [], groups: cur.groups + 1, combo, best: Math.max(cur.best, combo), step: 0 }
    setG(next)
    if (table.every(c => c === null)) setTimeout(() => onFinish({ level, ms: performance.now() - cur.t0 + cur.penalty, groups: next.groups, hints: cur.hints, best: next.best }), 600)
  }, [level, onFinish, react])

  const tap = (slot: number) => {
    const cur = gRef.current
    const card = cur.table[slot]
    if (card === null) return
    if (cur.sel.includes(slot)) {
      sfx.tap()
      if (cur.combo > 0) { sfx.bump(); react('oops'); say('combo lost', 'bad'); if (shake.current) animate(shake.current, { x: [0, -8, 8, -5, 5, 0] }, { duration: 0.3 }) }
      setG({ ...cur, sel: cur.sel.filter(s => s !== slot), combo: 0 })
      return
    }
    sfx.tap(); buzz(10)
    const before = cur.sel.reduce((a, s) => a ^ cur.table[s]!, 0)
    const after = before ^ card
    const cancelled = bits(k).filter(c => has(card, c) && !has(after, c))
    bits(k).filter(c => has(card, c)).forEach((c, j) => setTimeout(() => (has(after, c) ? proto.odd(c) : proto.cancel(c)), 70 + j * 30))
    if (cancelled.length) {
      const fresh = cancelled.map(c => ({ id: ++id.current, c }))
      setTimeout(() => setPops(p => [...p, ...fresh]), 120)
      setTimeout(() => setPops(p => p.filter(x => !fresh.includes(x))), 600)
    }
    const next = { ...cur, sel: [...cur.sel, slot] }
    setG(next)
    if (after === 0) setTimeout(() => clear(next), 320)
  }

  const hint = () => {
    const cur = gRef.current
    sfx.aim(); react('encourage'); say('+5s', 'bad')
    setG({ ...cur, step: Math.min(3, cur.step + 1) as 1 | 2 | 3, hints: cur.hints + 1, penalty: cur.penalty + 5000, combo: 0 })
  }
  const solve = (extraCombo = 0) => {
    const target = groups(gRef.current.table)[0]
    if (!target) return
    setG(c => ({ ...c, sel: [], combo: c.combo + extraCombo }))
    target.forEach((s, i) => setTimeout(() => tap(s), 100 + i * 230))
  }
  const breakCombo = () => {
    const s = gRef.current.table.findIndex(c => c !== null)
    if (s < 0) return
    setG(c => ({ ...c, combo: Math.max(2, c.combo), sel: [s] }))
    setTimeout(() => tap(s), 300)
  }
  const emptyDeck = () => {
    const cur = gRef.current
    const keep = groups(cur.table).at(-1) ?? []
    setG({ ...cur, deck: [], table: cur.table.map((c, i) => (keep.includes(i) ? c : null)), sel: [] })
    setTimeout(() => { proto.allLeft(); react('aha'); setBanner('Deck empty! Everything left is one group.') }, 200)
  }
  const finish = () => onFinish({ level, ms: now - g.t0 + g.penalty, groups: g.groups + 9, hints: g.hints, best: Math.max(g.best, 4) })

  const x = g.sel.reduce((a, s) => a ^ (g.table[s] ?? 0), 0)
  const all = useMemo(() => groups(g.table), [g.table])
  const inSome = new Set(all.flat())
  const dimSlot = g.step >= 2 ? g.table.findIndex((c, i) => c !== null && !inSome.has(i)) : -1
  const glowSlot = g.step >= 3 ? all[0]?.find(s => !g.sel.includes(s)) ?? -1 : -1
  const lonely = bits(k).some(c => g.table.filter(m => m !== null && has(m, c)).length === 1)
  const hintText = g.step === 1 ? (lonely ? 'A colour on just ONE card can never pair up. That card is out.' : 'A colour on exactly two cards? Take both, or neither.')
    : g.step === 2 ? (dimSlot >= 0 ? "The faded card can't be in any group." : 'Every card is in some group here. Start anywhere!')
    : g.step === 3 ? 'The glowing card is in a group. Build from it.' : null
  const deckSize = (1 << k) - 1
  const left = g.deck.length + g.table.filter(c => c !== null).length

  return { g, k, n: LEVELS[level].n, x, tap, hint, solve, breakCombo, emptyDeck, finish, pi, pops, float, banner, shake, dimSlot, glowSlot, hintText,
    elapsed: now - g.t0 + g.penalty, progress: 1 - left / deckSize, left }
}
type Dots = ReturnType<typeof useDots>

// ---------- shared play chrome ----------

function Hud({ d, onBack }: { d: Dots; onBack: () => void }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <button onClick={onBack} aria-label="Quit" className="grid size-10 place-items-center rounded-full bg-card text-muted shadow-[0_3px_0_var(--color-side)]"><Icon name="x" size={18} /></button>
      <span className="num rounded-full bg-card px-3.5 py-1.5 text-lg font-bold shadow-[0_3px_0_var(--color-side)]">{fmt(d.elapsed)}</span>
      <AnimatePresence>
        {d.g.combo >= 2 && <motion.span key={d.g.combo} initial={{ scale: 0.3, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 14 }} className="flex items-center gap-1 rounded-full bg-orange px-3 py-1.5 font-display text-lg font-bold text-deep shadow-[0_3px_0_#d6702e]">
          <Icon name="flame" size={18} />×{d.g.combo}</motion.span>}
      </AnimatePresence>
      <div className="ml-auto flex items-center gap-2">
        <motion.button whileTap={{ y: 3 }} onClick={d.hint} aria-label="Hint" className="grid size-11 place-items-center rounded-full bg-sun text-deep shadow-[0_4px_0_#d99a00]"><Icon name="lightbulb" size={22} /></motion.button>
        <Ring value={d.progress} size={62} stroke={6} color={PALETTE.lime[0]} track="rgba(123,97,255,0.2)"><Mascot {...d.pi} size={42} /></Ring>
      </div>
    </div>
  )
}

function HintBubble({ text }: { text: string | null }) {
  return (
    <AnimatePresence mode="wait">
      {text && <motion.div key={text} initial={{ opacity: 0, y: -6, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
        className="relative mb-3 rounded-2xl bg-card px-4 py-2.5 text-sm font-bold text-body shadow-[0_3px_0_var(--color-side)]">
        <span className="absolute -top-1.5 right-8 size-3 rotate-45 bg-card" />{text}
      </motion.div>}
    </AnimatePresence>
  )
}

function Overlays({ d }: { d: Dots }) {
  return <>
    <div className="pointer-events-none absolute inset-x-0 top-1/3 z-10 flex justify-center">
      <AnimatePresence>
        {d.float && <motion.span key={d.float.id} initial={{ y: 10, opacity: 0, scale: 0.6 }} animate={{ y: -30, opacity: [0, 1, 1, 0], scale: 1.15 }} transition={{ duration: 0.85 }}
          className="absolute font-display text-4xl font-bold" style={{ color: d.float.tone === 'good' ? '#fff' : '#ffe1e1', textShadow: `0 3px 0 ${d.float.tone === 'good' ? PALETTE.mint[1] : PALETTE.coral[1]}` }}>{d.float.text}</motion.span>}
      </AnimatePresence>
    </div>
    <AnimatePresence>
      {d.banner && <motion.div initial={{ y: 20, opacity: 0, scale: 0.85 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }}
        className="absolute inset-x-6 top-1/3 z-20 rounded-3xl bg-sun p-4 text-center font-display text-xl font-bold text-deep shadow-[0_6px_0_#d99a00]">{d.banner}</motion.div>}
    </AnimatePresence>
  </>
}

/** Cards in centred rows; each slot animates its card in and out. */
function Table({ d, width, render }: { d: Dots; width: string; render: (mask: number, slot: number) => ReactNode }) {
  const slots = Array.from({ length: d.n }, (_, i) => i)
  const rows = (ROWS[d.n] ?? [d.n]).reduce<number[][]>((acc, len) => { const s = acc.flat().length; acc.push(slots.slice(s, s + len)); return acc }, [])
  return (
    <div className="flex flex-col items-center gap-3">
      {rows.map((row, r) => (
        <div key={r} className="flex w-full justify-center gap-2.5">
          {row.map(slot => {
            const m = d.g.table[slot], sel = d.g.sel.includes(slot)
            return (
              <div key={slot} style={{ width }} className="relative">
                <AnimatePresence mode="popLayout">
                  {m !== null && (
                    <motion.button key={m} type="button" onClick={() => d.tap(slot)} aria-pressed={sel} className="block w-full"
                      aria-label={`Card: ${bits(d.k).filter(c => has(m, c)).map(c => DOT[c].tone).join(', ')}`}
                      initial={{ y: -60, opacity: 0, scale: 0.6, rotate: -10 }}
                      animate={{ y: sel ? -12 : 0, opacity: slot === d.dimSlot ? 0.3 : 1, scale: sel ? 1.06 : 1, rotate: sel ? (slot % 2 ? 4 : -4) : 0 }}
                      exit={{ y: -90, opacity: 0, scale: 0.4, rotate: 20, transition: { duration: 0.25 } }}
                      transition={{ type: 'spring', stiffness: 520, damping: 22 }} whileTap={{ scale: 0.93 }}>
                      {render(m, slot)}
                    </motion.button>
                  )}
                </AnimatePresence>
                {m === null && <div className="aspect-[3/4] w-full rounded-[20px] border-2 border-dashed border-white/30" />}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** The frame a ball-card sits in: side shadow, lift and the sun ring when picked or hinted. */
function CardFrame({ sel, glow, children }: { sel: boolean; glow: boolean; children: ReactNode }) {
  return (
    <div className="relative rounded-[20px]" style={{ boxShadow: sel ? `0 9px 0 ${PALETTE.sun[1]}, 0 0 0 4px ${PALETTE.sun[0]}` : `0 6px 0 ${ON_BOARD_SIDE}` }}>
      {children}
      {glow && <motion.span className="pointer-events-none absolute -inset-1 rounded-[24px] ring-4 ring-sun" animate={{ opacity: [1, 0.15, 1] }} transition={{ repeat: Infinity, duration: 0.9 }} />}
    </div>
  )
}

// ---------- A: Prism ----------

function PrismPlay({ d }: { d: Dots }) {
  const [big, animate] = useAnimate()
  const last = useRef(d.g.groups)
  useEffect(() => {
    if (d.g.groups === last.current) return
    last.current = d.g.groups
    if (big.current) animate(big.current, { rotate: [0, 360], scale: [1, 1.12, 1] }, { duration: 0.55, ease: 'easeOut' })
  }, [d.g.groups, animate, big])
  const v = poly(d.k, 44)
  const centre = (c: number) => { const a = v[c], b = v[(c + 1) % d.k]; return [(a[0] + b[0]) / 3, (a[1] + b[1]) / 3] }
  return (
    <Board>
      <div className="relative mx-auto -mt-1 mb-2 grid w-fit place-items-center">
        <div ref={big}><Prism k={d.k} mask={d.x} size={170} animated side={BOARD.side} /></div>
        {d.pops.map(p => { const [cx, cy] = centre(p.c); return (
          <span key={p.id} className="absolute" style={{ left: `${50 + cx}%`, top: `${48 + cy * 0.92}%` }}><Burst color={DOT[p.c].face} r={40} /></span>
        ) })}
      </div>
      <p className="mb-3 text-center font-display text-lg font-bold">{d.g.sel.length ? (d.x ? 'Clear the prism' : 'Clear!') : 'Stack tiles to clear the prism'}</p>
      <Table d={d} width="22%" render={(m, slot) => (
        <div className="relative grid place-items-center">
          <Prism k={d.k} mask={m} size={78} ring={d.g.sel.includes(slot) ? PALETTE.sun[0] : undefined} />
          {slot === d.glowSlot && <motion.span className="pointer-events-none absolute inset-0 rounded-full" style={{ boxShadow: `0 0 0 4px ${PALETTE.sun[0]}` }} animate={{ opacity: [1, 0.1, 1] }} transition={{ repeat: Infinity, duration: 0.9 }} />}
        </div>
      )} />
    </Board>
  )
}

// ---------- B: Gumballs ----------

const JAR_SPOTS = [[30, 30], [70, 24], [24, 62], [72, 58], [36, 88], [68, 90]] as const

function GumballPlay({ d }: { d: Dots }) {
  return (
    <Board>
      <div className="relative mx-auto mb-4 w-48">
        {/* lid */}
        <div className="mx-auto h-5 w-32 rounded-t-xl" style={{ background: PALETTE.coral[0], boxShadow: `inset 0 -4px 0 ${PALETTE.coral[1]}` }} />
        <div className="mx-auto h-3 w-28" style={{ background: 'rgba(255,255,255,0.35)' }} />
        {/* glass */}
        <div className="relative h-44 overflow-hidden rounded-b-[56px] rounded-t-[30px] border-4 border-white/70" style={{ background: 'rgba(255,255,255,0.22)' }}>
          <span className="absolute left-3 top-4 h-28 w-3 rounded-full bg-white/50" />
          {bits(d.k).map(c => (
            <div key={c} className="absolute" style={{ left: `${JAR_SPOTS[c][0]}%`, top: `${JAR_SPOTS[c][1]}%`, transform: 'translate(-50%,-50%)' }}>
              <AnimatePresence>
                {has(d.x, c) && <motion.div key="b" initial={{ y: -160, rotate: -90 }} animate={{ y: 0, rotate: 0 }} exit={{ scale: 1.8, opacity: 0, transition: { duration: 0.16 } }}
                  transition={{ type: 'spring', stiffness: 380, damping: 11 }}><Ball c={c} size={44} /></motion.div>}
              </AnimatePresence>
              {d.pops.filter(p => p.c === c).map(p => <Burst key={p.id} color={DOT[c].face} r={44} />)}
            </div>
          ))}
        </div>
      </div>
      <p className="mb-3 text-center font-display text-lg font-bold">{d.g.sel.length ? (d.x ? 'Two of a colour pop' : 'Empty!') : 'Pour packs in. Empty the jar.'}</p>
      <Table d={d} width="22%" render={(m, slot) => (
        <CardFrame sel={d.g.sel.includes(slot)} glow={slot === d.glowSlot}><BallCard k={d.k} mask={m} pack small faded={d.g.sel.includes(slot)} /></CardFrame>
      )} />
    </Board>
  )
}

// ---------- C: Plate ----------

function PlatePlay({ d }: { d: Dots }) {
  return (
    <Board>
      <div className="relative mx-auto mb-4 grid size-52 place-items-center rounded-full bg-card" style={{ boxShadow: `0 8px 0 ${ON_BOARD_SIDE}, inset 0 0 0 10px var(--color-soft)` }}>
        <div className="grid grid-cols-2 gap-x-5 gap-y-2">
          {bits(d.k).map(c => (
            <span key={c} className="relative grid size-12 place-items-center">
              <span className="absolute size-5 rounded-full bg-soft" />
              <AnimatePresence>
                {has(d.x, c) && <motion.span key="b" className="absolute" initial={{ scale: 0, y: 40 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 1.8, opacity: 0, transition: { duration: 0.16 } }}
                  transition={{ type: 'spring', stiffness: 520, damping: 14 }}><Ball c={c} size={42} /></motion.span>}
              </AnimatePresence>
              {d.pops.filter(p => p.c === c).map(p => <Burst key={p.id} color={DOT[c].face} r={38} />)}
            </span>
          ))}
        </div>
      </div>
      <p className="mb-3 text-center font-display text-lg font-bold">{d.g.sel.length ? (d.x ? 'Clean the plate' : 'Clean!') : 'Pairs of a colour cancel. Clean the plate.'}</p>
      <Table d={d} width="22%" render={(m, slot) => (
        <CardFrame sel={d.g.sel.includes(slot)} glow={slot === d.glowSlot}><BallCard k={d.k} mask={m} faded={d.g.sel.includes(slot)} /></CardFrame>
      )} />
    </Board>
  )
}

// ---------- play screen ----------

function Play({ dir, level, onFinish, onBack }: { dir: Dir; level: LevelId; onFinish: (r: Result) => void; onBack: () => void }) {
  const d = useDots(level, onFinish)
  const [demo, setDemo] = useState(false)
  return (
    <div className="mx-auto max-w-md select-none">
      <Hud d={d} onBack={onBack} />
      <HintBubble text={d.hintText} />
      <div ref={d.shake} className="relative">
        {dir === 'A' && <PrismPlay d={d} />}
        {dir === 'B' && <GumballPlay d={d} />}
        {dir === 'C' && <PlatePlay d={d} />}
        <Overlays d={d} />
      </div>
      <div className="mt-6 text-center">
        <button onClick={() => setDemo(o => !o)} className="text-xs font-extrabold tracking-widest text-muted">{demo ? '▾' : '▸'} PROTOTYPE CONTROLS</button>
        {demo && <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Chip on={false} onClick={() => d.solve()}>Correct</Chip>
          <Chip on={false} onClick={() => d.solve(2)}>Combo ×3</Chip>
          <Chip on={false} onClick={d.breakCombo}>Untap</Chip>
          <Chip on={false} onClick={d.hint}>Hint</Chip>
          <Chip on={false} onClick={d.emptyDeck}>Deck empty</Chip>
          <Chip on={false} onClick={d.finish}>Finish</Chip>
          <Chip on={false} onClick={() => proto.cancel(2)}>♪ cancel</Chip>
          <Chip on={false} onClick={() => proto.odd(2)}>♪ odd</Chip>
          <Chip on={false} onClick={() => proto.allLeft()}>♪ all left</Chip>
        </div>}
      </div>
    </div>
  )
}

// ---------- setup and results ----------

function Preview({ dir, k, mask, small }: { dir: Dir; k: number; mask: number; small?: boolean }) {
  return dir === 'A'
    ? <Prism k={k} mask={mask} size={small ? 54 : 76} />
    : <div className="rounded-[20px]" style={{ boxShadow: `0 5px 0 ${ON_BOARD_SIDE}` }}><BallCard k={k} mask={mask} pack={dir === 'B'} small={small} /></div>
}

function Setup({ dir, level, setLevel, onStart }: { dir: Dir; level: LevelId; setLevel: (l: LevelId) => void; onStart: () => void }) {
  const [face, side, text] = PALETTE.lime
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Dots" sub="Make every colour even." back="/lab" />
      <Board className="mb-5">
        <div className="text-center font-display text-xl font-bold">These three make a group</div>
        <div className="mt-3 flex items-end justify-center gap-3">
          {[0b0101, 0b0110, 0b0011].map((m, i) => (
            <motion.div key={m} className="w-[24%]" initial={{ y: -30, opacity: 0, rotate: -8 }} animate={{ y: 0, opacity: 1, rotate: [-4, 0, 4][i] }} transition={{ delay: 0.1 * i, type: 'spring', stiffness: 400, damping: 14 }}>
              <Preview dir={dir} k={4} mask={m} />
            </motion.div>
          ))}
        </div>
        <p className="mt-4 text-center font-bold text-white/90">Red, orange and yellow each show up <b className="text-sun">twice</b>. There's always a group on the table: find it!</p>
      </Board>
      <div className="grid grid-cols-3 gap-2.5">
        {(Object.keys(LEVELS) as LevelId[]).map(id => {
          const L = LEVELS[id], on = level === id
          return (
            <motion.button key={id} whileTap={{ y: 4 }} onClick={() => { sfx.tap(); setLevel(id) }} aria-pressed={on}
              className={`rounded-3xl p-3 text-center ${on ? 'text-deep' : 'bg-card'}`} style={on ? { background: face, boxShadow: `0 5px 0 ${side}` } : { boxShadow: '0 5px 0 var(--color-side)' }}>
              <div className="font-display text-lg font-bold">{L.label}</div>
              <div className="mx-auto my-2 flex w-fit justify-center gap-0.5">{bits(L.k).map(c => <Ball key={c} c={c} size={11} />)}</div>
              <div className="text-xs font-bold opacity-80"><span className="num">{(1 << L.k) - 1}</span> cards</div>
            </motion.button>
          )
        })}
      </div>
      <Btn tone="mint" onClick={onStart} className="mt-5 w-full py-4 text-2xl">PLAY</Btn>
      <div className="mt-8 text-xs font-extrabold tracking-widest text-muted">PROPOSED HOME CARD</div>
      <div className="mt-2 flex aspect-square w-40 flex-col justify-between rounded-3xl p-4" style={{ background: face, color: text, boxShadow: `0 6px 0 ${side}` }}>
        <DotsIcon />
        <div><div className="font-display text-xl font-bold leading-tight">Dots</div><div className="text-sm font-bold opacity-80">Make every colour even</div></div>
      </div>
    </div>
  )
}

function Results({ r, onAgain }: { r: Result; onAgain: () => void }) {
  const [newBest, setNewBest] = useState(true)
  useEffect(() => { sfx.win(); blast(0.8) }, [])
  return (
    <div className="mx-auto max-w-md">
      <div className="text-center">
        <motion.div initial={{ scale: 0.3, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="inline-block">
          <Mascot mood={newBest ? 'starstruck' : r.hints ? 'proud' : 'party'} loop size={120} />
        </motion.div>
        <div className="mt-1 text-sm font-extrabold tracking-widest text-lilac-d">{newBest ? 'NEW BEST TIME!' : `${LEVELS[r.level].label.toUpperCase()} · DECK CLEARED`}</div>
        <div className="num font-display text-6xl font-bold text-violet-d">{fmt(r.ms)}</div>
        <div className="mt-1 font-bold text-muted">{r.hints ? `${r.hints} hint${r.hints > 1 ? 's' : ''} (+${r.hints * 5}s)` : 'No hints: pure deduction'}</div>
      </div>
      <motion.div initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.08, delayChildren: 0.25 } } }} className="mt-5 grid grid-cols-3 gap-2.5">
        <PopTile label="GROUPS" tone="mint">{r.groups}</PopTile>
        <PopTile label="BEST RUN" tone="orange">×{r.best}</PopTile>
        <PopTile label="HINTS" tone="sky">{r.hints}</PopTile>
      </motion.div>
      <Card className="mt-5">
        <h2 className="font-display text-xl font-bold">Why was there always a group?</h2>
        <p className="mt-2 font-semibold leading-relaxed text-body">Each colour is just <b>odd or even</b>, so 6 colours make only <b className="num">2⁶ = 64</b> patterns. But 7 cards can be picked in <b className="num">2⁷ = 128</b> ways. Two different picks must share a pattern: put them together, drop the cards they share, and every colour is even.</p>
        <div className="mt-3 flex items-center justify-center gap-3 font-display text-lg font-bold">
          <span className="rounded-2xl bg-violet px-3 py-2 text-white shadow-[0_4px_0_#4a2fc4]">128 picks</span><span className="text-muted">→</span>
          <span className="rounded-2xl bg-sun px-3 py-2 text-deep shadow-[0_4px_0_#d99a00]">64 patterns</span>
        </div>
      </Card>
      <Btn tone="mint" onClick={onAgain} className="mt-6 w-full text-xl">Play again</Btn>
      <div className="mt-4 text-center"><Chip on={newBest} onClick={() => setNewBest(b => !b)}>Demo: new best</Chip></div>
    </div>
  )
}

// ---------- page ----------

export default function DotsProto() {
  const [dir, setDir] = useState<Dir>('A')
  const [screen, setScreen] = useState<Screen>('setup')
  const [level, setLevel] = useState<LevelId>('learn')
  const [result, setResult] = useState<Result>({ level: 'learn', ms: 83_000, groups: 6, hints: 1, best: 3 })
  const [run, setRun] = useState(0)
  useImmersive(screen === 'play')
  const finish = useCallback((r: Result) => { setResult(r); setScreen('results') }, [])

  return (
    <div>
      <div className="mx-auto mb-5 flex max-w-md flex-col items-center gap-2">
        <Segmented value={dir} onChange={setDir} options={[{ v: 'A', label: 'A · Prism' }, { v: 'B', label: 'B · Gumballs' }, { v: 'C', label: 'C · Plate' }]} />
        <Segmented value={screen} onChange={setScreen} options={[{ v: 'setup', label: 'Setup' }, { v: 'play', label: 'Play' }, { v: 'results', label: 'Results' }]} />
      </div>
      {screen === 'setup' && <Setup dir={dir} level={level} setLevel={setLevel} onStart={() => { setRun(r => r + 1); setScreen('play') }} />}
      {screen === 'play' && <Play key={`${run}-${dir}-${level}`} dir={dir} level={level} onFinish={finish} onBack={() => setScreen('setup')} />}
      {screen === 'results' && <Results r={result} onAgain={() => setScreen('setup')} />}
    </div>
  )
}
