import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { motion, useAnimationControls } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { CELL, centre, ParStrip, R, Stamp, TargetCard } from '../components/SumTrailPieces'
import { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { hits, N, neighbours, pickTarget, randomBoard, RANGE, solve, starsFor, step, type Solution } from '../lib/sumtrail'
import { int } from '../lib/rng'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Prototype: Sum Trail with gravity and pops (docs/hooks/sumtrail.md,
 * sumtrail-1). Lift on the target and the trail clears, some numbers next to
 * it pop, then every number above a gap falls and new numbers drop in from the
 * top. Three pop rules to compare:
 *
 * - Twins: numbers touching the trail that equal a number in it pop.
 * - Halo: a trail of 5 or more pops every number touching it (the hook's first idea).
 * - Tail: the numbers touching the trail's last number pop.
 *
 * Playable on real boards with the real target picker and solver. The pop and
 * fall logic is local to this file; it moves into src/lib/sumtrail.ts once a
 * rule is picked. Nothing here writes to storage or awards XP.
 */

type Rule = 'twins' | 'halo' | 'tail'
const RULES: { v: Rule; label: string }[] = [{ v: 'twins', label: 'Twins' }, { v: 'halo', label: 'Halo' }, { v: 'tail', label: 'Tail' }]
const HALO_MIN = 5

const RULE_TEXT: Record<Rule, { line: string; why: string }> = {
  twins: { line: 'Numbers touching your line that **match** a number in it pop too. Same number, same colour.', why: 'About 2 or 3 pop per clear, so the board shifts but stays yours to read.' },
  halo: { line: 'A line of **5 or more** pops every number touching it.', why: 'Par is 5 or more on almost every target, so this pops nearly the whole board each time.' },
  tail: { line: 'The number you **end on** pops every number touching it. Pick which end to finish on.', why: 'About 3 pop per clear, and drawing the same line the other way can pop more.' },
}

/** What pops when `trail` clears under `rule`: cells outside the trail, never the trail itself. */
function pops(board: readonly number[], trail: readonly number[], rule: Rule): number[] {
  if (trail.length < 2) return []
  const inTrail = new Set(trail)
  const around = (cells: readonly number[]) => {
    const out = new Set<number>()
    for (const c of cells) for (const j of neighbours(c)) if (!inTrail.has(j)) out.add(j)
    return [...out].sort((a, b) => a - b)
  }
  if (rule === 'halo') return trail.length >= HALO_MIN ? around(trail) : []
  if (rule === 'tail') return around([trail[trail.length - 1]])
  const vals = new Set(trail.map(c => board[c]))
  return around(trail).filter(j => vals.has(board[j]))
}

let nextId = 0
const freshIds = (n: number) => Array.from({ length: n }, () => ++nextId)

/**
 * Gravity: the cells in `gone` empty, the numbers above them fall down their
 * column in the same order, and new numbers fill the top. `from` says, for each
 * new bubble's id, how many rows above its place it starts (so it drops in).
 */
function collapse(board: readonly number[], ids: readonly number[], gone: ReadonlySet<number>) {
  const nb = [...board], ni = [...ids], from = new Map<number, number>()
  for (let col = 0; col < N; col++) {
    const keep: { v: number; id: number }[] = []
    for (let row = N - 1; row >= 0; row--) {
      const i = row * N + col
      if (!gone.has(i)) keep.push({ v: board[i], id: ids[i] })
    }
    const fresh = N - keep.length
    for (let row = N - 1, k = 0; row >= 0; row--, k++) {
      const i = row * N + col
      if (k < keep.length) { nb[i] = keep[k].v; ni[i] = keep[k].id }
      else { nb[i] = int(Math.random, RANGE[0], RANGE[1]); ni[i] = ++nextId; from.set(ni[i], fresh) }
    }
  }
  return { board: nb, ids: ni, from }
}

// ---------------------------------------------------------------------------
// Proposed sounds, local until the rule is picked (then they move into sfx).
// ---------------------------------------------------------------------------
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  try { if (!getData().sound) return } catch { return }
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
/** One pop per popped number: a short sine blip gliding up, each a whole tone above the last. */
const popSound = (count: number) => {
  for (let k = 0; k < Math.min(count, 10); k++) { const f = 660 * Math.pow(2, (k * 2) / 12); tone(f, k * 0.045, 0.07, 'sine', 0.12, f * 1.8) }
}
/** The fall lands: a soft low thud gliding down. */
const landSound = () => tone(180, 0, 0.09, 'sine', 0.14, 90)

// ---------------------------------------------------------------------------

const BUBBLE_TONES: Tone[] = ['sky', 'pink', 'sun', 'mint', 'lilac', 'orange', 'lime', 'sky', 'pink']
const toneFor = (v: number) => BUBBLE_TONES[(v - 1) % BUBBLE_TONES.length]
const SIZE = N * CELL, VIOLET = '#7b61ff', CORAL = '#ff6b6b', GOLD = '#ffc83d'
/** How long the clear and the pops take before gravity starts. */
const BURST_MS = 300

interface Deal extends Solution { board: number[]; ids: number[]; target: number; k: number }
function deal(k: number, board: number[], ids: number[]): Deal {
  const { target } = pickTarget(Math.random, board, k % 9)
  return { board, ids, target, k, ...solve(Math.random, board, target) }
}

interface Burst { key: number; clear: number[]; pop: number[]; board: number[] }

export default function SumTrailGravityProto() {
  const [rule, setRule] = useState<Rule>('twins')
  const [preview, setPreview] = useState(true)
  const [t, setT] = useState<Deal>(() => { const b = randomBoard(Math.random); return deal(0, b, freshIds(b.length)) })
  const [from, setFrom] = useState<Map<number, number>>(new Map())
  const [chain, setChainState] = useState<number[]>([])
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const [over, setOver] = useState(false)
  const [burst, setBurst] = useState<Burst | null>(null)
  const [sparks, setSparks] = useState<Burst | null>(null)
  const [stamp, setStamp] = useState<{ len: number; par: number; stars: number } | null>(null)
  const [total, setTotal] = useState(0)
  const [last, setLast] = useState<{ trail: number; popped: number; value: number } | null>(null)
  const [pi, react] = usePi('focus')

  const svg = useRef<SVGSVGElement>(null)
  const chainRef = useRef<number[]>([])
  const active = useRef<number | null>(null)
  const busy = useRef(false)
  const timers = useRef<number[]>([])
  const shake = useAnimationControls()
  const card = useAnimationControls()
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)) }

  const setChain = (c: number[]) => { chainRef.current = c; setChainState(c) }
  const sum = chain.reduce((a, i) => a + t.board[i], 0)
  const wouldPop = preview && !burst && !over ? pops(t.board, chain, rule) : []

  const newBoard = () => {
    timers.current.forEach(clearTimeout); timers.current = []
    busy.current = false; active.current = null
    const b = randomBoard(Math.random)
    setFrom(new Map()); setBurst(null); setSparks(null); setChain([]); setTip(null); setLast(null); setTotal(0)
    setT(deal(0, b, freshIds(b.length)))
  }

  /** A clear: stamp, pops, then gravity and the next target on the settled board. */
  const land = (cells: number[]) => {
    busy.current = true
    const got = starsFor(cells.length, t.par)
    setStamp({ len: cells.length, par: t.par, stars: got }); later(1000, () => setStamp(null))
    const popped = pops(t.board, cells, rule)
    const value = popped.reduce((a, i) => a + t.board[i], 0)
    if (got === 3) sfx.par(); else sfx.correct(got)
    if (popped.length) { later(90, () => popSound(popped.length)); react(popped.length >= 4 ? 'cheer' : 'correct') } else react('correct')
    card.start({ scale: [1, 1.04, 1], transition: { duration: 0.25 } })
    const b: Burst = { key: ++nextId, clear: cells, pop: popped, board: t.board }
    setBurst(b); setSparks(b); later(700, () => setSparks(s => (s?.key === b.key ? null : s)))
    setTotal(x => x + value)
    setLast({ trail: cells.length, popped: popped.length, value })
    later(BURST_MS, () => {
      const c = collapse(t.board, t.ids, new Set([...cells, ...popped]))
      setFrom(c.from); setBurst(null)
      setT(deal(t.k + 1, c.board, c.ids))
      busy.current = false
      later(260, landSound)
    })
  }

  const overshoot = () => {
    sfx.wrong(); buzz(); react('oops'); setOver(true)
    shake.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } })
    later(420, () => { setOver(false); setChain([]); setTip(null) })
  }

  /** Draws a longest trail for you, a number at a time, then lifts. */
  const watch = () => {
    if (busy.current || active.current !== null) return
    busy.current = true
    const trail = t.trail
    trail.forEach((_, k) => later(k * 150, () => { setChain(trail.slice(0, k + 1)); sfx.plink(k) }))
    later(trail.length * 150 + 250, () => { setChain([]); busy.current = false; land(trail) })
  }

  const toBoard = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE }
  }
  const hit = (p: { x: number; y: number }) => t.board.findIndex((_, i) => { const c = centre(i); return Math.hypot(c.x - p.x, c.y - p.y) < R * 0.8 })

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (active.current !== null || over || busy.current) return
    const p = toBoard(e), i = hit(p)
    if (i < 0) return
    e.preventDefault()
    active.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    setChain([i]); setTip(p); sfx.plink(0)
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current || over) return
    const p = toBoard(e)
    setTip(p)
    const i = hit(p)
    if (i < 0) return
    const r = step(t.board, chainRef.current, i, t.target)
    if (r.kind === 'ignore') return
    setChain(r.chain)
    if (r.kind === 'over') { active.current = null; overshoot(); return }
    sfx.plink(r.chain.length - 1)
  }
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current) return
    active.current = null
    const c = chainRef.current
    setChain([]); setTip(null)
    if (hits(t.board, c, t.target)) land(c)
    else if (c.length) sfx.retract()
  }

  const line = [...chain.map(i => centre(i)), ...(tip && !over ? [tip] : [])].map(p => `${p.x},${p.y}`).join(' ')
  const gone = burst ? new Set([...burst.clear, ...burst.pop]) : null
  const rt = RULE_TEXT[rule]

  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Sum Trail: gravity and pops" sub="Prototype. Three pop rules to compare." back="/lab" />
      <div className="mb-4 flex justify-center"><Segmented value={rule} onChange={setRule} options={RULES} /></div>

      {/* How to play, kept on the page so the rules read at a glance */}
      <Card className="space-y-2">
        <div className="font-display text-lg font-semibold">How to play</div>
        <RuleLine n={1} tone="violet">Draw one line through touching numbers that adds up to the target. Use as many numbers as you can for par.</RuleLine>
        <RuleLine n={2} tone="pink">{rt.line}</RuleLine>
        <RuleLine n={3} tone="sky">Then gravity: numbers fall into the gaps, and new ones drop in from the top.</RuleLine>
        <p className="pl-9 text-xs font-bold text-muted">{rt.why}</p>
      </Card>

      <TargetCard pi={pi} sum={sum} target={t.target} targetKey={`${t.target}-${t.k}`} parts={chain.map(i => t.board[i])} over={over} card={card} floaters={[]}>
        <Stamp s={stamp} />
      </TargetCard>
      <ParStrip parWays={t.parWays} par={t.par} len={chain.length} pop={`${t.target}-${t.k}`} />

      <motion.div animate={shake} className="relative mt-5 rounded-[28px] bg-soft p-2 shadow-[inset_0_3px_0_var(--color-side)]">
        <svg ref={svg} viewBox={`0 0 ${SIZE} ${SIZE}`} className="block w-full cursor-crosshair touch-none overflow-hidden"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          role="img" aria-label={`Number grid, 4 by 4. Make ${t.target}; par is ${t.par}. Numbers row by row: ${t.board.join(', ')}.`}>
          {chain.length > 0 && <polyline points={line} fill="none" stroke={over ? CORAL : VIOLET} strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />}
          {t.board.map((v, i) => {
            const c = centre(i), [face, side, text] = PALETTE[toneFor(v)], id = t.ids[i], inChain = chain.includes(i)
            const drop = from.get(id)
            const col = i % N
            const leaving = gone?.has(i) ?? false
            const popping = burst?.pop.includes(i) ?? false
            const order = popping ? burst!.pop.indexOf(i) : burst?.clear.indexOf(i) ?? 0
            return (
              <motion.g key={id}
                initial={drop !== undefined ? { x: c.x, y: c.y - drop * CELL - 20, scale: 1, opacity: 1 } : { x: c.x, y: c.y, scale: 1, opacity: 1 }}
                animate={leaving
                  ? { x: c.x, y: c.y, scale: popping ? [1, 1.35, 0] : [1.12, 0], opacity: popping ? [1, 1, 0] : [1, 0] }
                  : { x: c.x, y: c.y, scale: inChain ? 1.12 : 1, opacity: 1 }}
                transition={leaving
                  ? { duration: popping ? 0.26 : 0.18, delay: popping ? 0.06 + order * 0.035 : order * 0.015, ease: 'easeOut' }
                  : { type: 'spring', stiffness: 420, damping: 22, delay: drop !== undefined ? col * 0.03 : 0 }}>
                <circle cx={0} cy={5} r={R} fill={side} />
                <circle cx={0} cy={0} r={R} fill={face} stroke={inChain ? (over ? CORAL : VIOLET) : 'none'} strokeWidth={6} />
                <text x={0} y={13} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={38} fill={text} style={{ pointerEvents: 'none' }}>{v}</text>
              </motion.g>
            )
          })}
          {/* Pop preview: dashed rings on what would pop if you lifted now */}
          {wouldPop.map(i => {
            const c = centre(i)
            return (
              <motion.circle key={`pv${i}`} cx={c.x} cy={c.y} r={R + 8} fill="none" stroke={GOLD} strokeWidth={5} strokeDasharray="9 7" pointerEvents="none"
                initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: [1, 1.08, 1] }} transition={{ scale: { duration: 0.8, repeat: Infinity }, opacity: { duration: 0.12 } }}
                style={{ originX: `${c.x}px`, originY: `${c.y}px` }} />
            )
          })}
          {sparks && <Sparks b={sparks} />}
        </svg>
      </motion.div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <motion.div key={total} initial={{ scale: 1.3 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
          className="flex items-center gap-1 rounded-full bg-pink px-3 py-1 text-sm font-extrabold text-deep shadow-[0_3px_0_var(--color-side)]">
          <Icon name="bubble" size={15} />POPS <span className="num">{total}</span>
        </motion.div>
        <span className="text-right text-xs font-bold text-muted" aria-live="polite">
          {last ? `Last clear: ${last.trail} in the line, ${last.popped} popped (+${last.value}). ${last.trail + last.popped} of 16 fell.` : 'Clear a target to see the pops.'}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Btn tone="mint" depth={4} className="px-3 py-2 text-sm" onClick={watch}>Draw a par trail for me</Btn>
        <Btn tone="white" depth={4} className="px-3 py-2 text-sm" onClick={newBoard}>New board</Btn>
        <Btn tone={preview ? 'sun' : 'white'} depth={4} className="px-3 py-2 text-sm" onClick={() => setPreview(p => !p)}>Pop preview: {preview ? 'on' : 'off'}</Btn>
      </div>
      <div className="mt-3 flex justify-center gap-2">
        <Btn tone="white" depth={3} className="px-3 py-1.5 text-xs" onClick={() => popSound(4)}>Play pop sound</Btn>
        <Btn tone="white" depth={3} className="px-3 py-1.5 text-xs" onClick={landSound}>Play landing sound</Btn>
      </div>
    </div>
  )
}

/** One line of How to play: a numbered candy dot and the rule, with **bold** for the key word. */
function RuleLine({ n, tone, children }: { n: number; tone: Tone; children: string }) {
  const [face, side, ink] = PALETTE[tone]
  return (
    <div className="flex items-start gap-3">
      <span className="num grid size-6 shrink-0 place-items-center rounded-full text-sm font-bold" style={{ background: face, color: ink, boxShadow: `0 2px 0 ${side}` }}>{n}</span>
      <p className="text-sm font-semibold leading-snug text-body">
        {children.split('**').map((part, k) => (k % 2 ? <strong key={k} className="text-ink">{part}</strong> : <span key={k}>{part}</span>))}
      </p>
    </div>
  )
}

/** The burst: a ring of little dots flying out of each popped number, and its value floating up. */
function Sparks({ b }: { b: Burst }) {
  return (
    <g pointerEvents="none" aria-hidden="true">
      {b.pop.map((i, k) => {
        const c = centre(i), [face] = PALETTE[toneFor(b.board[i])]
        return (
          <g key={`${b.key}-${i}`}>
            {Array.from({ length: 7 }, (_, s) => {
              const a = (s / 7) * Math.PI * 2 + k
              return (
                <motion.circle key={s} cx={c.x} cy={c.y} r={7} fill={face}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }} animate={{ x: Math.cos(a) * 62, y: Math.sin(a) * 62, opacity: 0, scale: 0.4 }}
                  transition={{ duration: 0.45, delay: 0.1 + k * 0.035, ease: 'easeOut' }} />
              )
            })}
            <motion.text x={c.x} y={c.y} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={34} fill="#ff4f9a" stroke="white" strokeWidth={6} paintOrder="stroke"
              initial={{ y: 0, opacity: 0 }} animate={{ y: -46, opacity: [0, 1, 1, 0] }} transition={{ duration: 0.65, delay: 0.1 + k * 0.035 }}>+{b.board[i]}</motion.text>
          </g>
        )
      })}
    </g>
  )
}
