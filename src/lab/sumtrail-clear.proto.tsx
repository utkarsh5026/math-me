import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import {
  CLEAR_TIERS, clearLevel, clearSolver, clearStars, fullMask, layout, touchingAt, twinsAt, type ClearLevel, type ClearRules, type Shape,
} from '../lib/sumtrailClear'

/**
 * Prototype for sumtrail-4, Clear the board (docs/hooks/sumtrail.md).
 *
 * A calm level on a 3×3 or 4×3 board: every line must make the target, and the
 * level is done when the board is empty. Par is the fewest lines, from the
 * exact solver in src/lib/sumtrailClear.ts.
 *
 * Three rule sets to compare:
 * - Fall: twins pop, then the numbers above fall. No new numbers come in.
 * - Still: twins pop, nothing moves; cleared places stay empty.
 * - Split: no twins, nothing moves; cut the board into lines.
 *
 * Lab only: no storage, no XP.
 */

const CELL = 100, R = 38
const TONES: Tone[] = ['sky', 'pink', 'sun', 'mint', 'lilac', 'orange', 'lime', 'sky', 'pink']
const toneFor = (v: number) => TONES[(v - 1) % TONES.length]
const VIOLET = '#7b61ff', CORAL = '#ff6b6b', GOLD = '#ffc83d', MINT = '#22c493'

const VARIANTS: { v: ClearRules; label: string; blurb: string }[] = [
  { v: 'fall', label: 'Fall', blurb: 'Twins pop, then the numbers above fall down. No new numbers come in.' },
  { v: 'still', label: 'Still', blurb: 'Twins pop, but nothing moves. Cleared places stay empty.' },
  { v: 'split', label: 'Split', blurb: 'No twins. Cut the whole board into lines that each make the target.' },
]

const maskOf = (cells: readonly number[]) => cells.reduce((m, c) => m | (1 << c), 0)
const cellsOf = (m: number) => { const out: number[] = []; for (let k = 0; m >> k; k++) if (m & (1 << k)) out.push(k); return out }

export default function SumTrailClearProto() {
  const [rules, setRules] = useState<ClearRules>('fall')
  const [tier, setTier] = useState(0)
  const [deal, setDeal] = useState(0)
  const level = useMemo(() => clearLevel(Math.random, CLEAR_TIERS[tier], rules), [rules, tier, deal])
  const v = VARIANTS.find(x => x.v === rules)!

  return (
    <div>
      <PageTitle title="Sum Trail · Clear the board" sub="Prototype: three rule sets for sumtrail-4. Every line makes the target. Empty the board in the fewest lines." back="/lab" />
      <div className="grid gap-3">
        <Segmented value={rules} onChange={setRules} options={VARIANTS.map(x => ({ v: x.v, label: x.label }))} />
        <p className="text-sm font-semibold text-muted">{v.blurb}</p>
        <Segmented value={tier} onChange={setTier} options={CLEAR_TIERS.map((t, k) => ({ v: k, label: t.label }))} />
      </div>
      <Play key={`${rules}:${tier}:${deal}`} level={level} onNext={() => { if (tier < CLEAR_TIERS.length - 1) setTier(tier + 1); else setDeal(d => d + 1) }} onNew={() => setDeal(d => d + 1)} />
    </div>
  )
}

function Play({ level, onNext, onNew }: { level: ClearLevel; onNext: () => void; onNew: () => void }) {
  const shape: Shape = { w: level.w, h: level.h }
  const { board, target, par, rules } = level
  const solver = useMemo(() => clearSolver(board, target, shape, rules), [board, target, shape.w, shape.h, rules]) // eslint-disable-line react-hooks/exhaustive-deps
  const [history, setHistory] = useState<number[]>([fullMask(shape)])
  const left = history[history.length - 1]
  const trails = history.length - 1
  const at = layout(left, shape, rules)
  const toGo = solver.left(left)
  const won = left === 0
  const stuck = !won && toGo === Infinity
  const inReach = !won && !stuck && trails + toGo <= par

  const [chain, setChain] = useState<number[]>([])
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const [over, setOver] = useState(false)
  const [leaving, setLeaving] = useState<{ trail: number[]; pop: number[] } | null>(null)
  const [peek, setPeek] = useState<number[] | null>(null)
  const [shake, setShake] = useState(0)
  const [pi, react] = usePi(stuck ? 'worried' : 'focus')
  const svg = useRef<SVGSVGElement>(null)
  const active = useRef<number | null>(null)
  const chainRef = useRef<number[]>([])
  const put = (c: number[]) => { chainRef.current = c; setChain(c) }
  useEffect(() => { if (won) { sfx.win(); react(trails <= par ? 'party' : 'proud') } }, [won]) // eslint-disable-line react-hooks/exhaustive-deps

  const W = shape.w * CELL, H = shape.h * CELL
  const centre = (p: number) => ({ x: (p % shape.w) * CELL + CELL / 2, y: Math.floor(p / shape.w) * CELL + CELL / 2 })
  const sum = chain.reduce((s, p) => s + board[at[p]], 0)
  const hitNow = !over && chain.length >= 2 && sum === target
  const wouldPop = hitNow ? cellsOf(twinsAt(board, at, maskOf(chain), shape, rules)) : []

  const toBoard = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }
  const hit = (p: { x: number; y: number }) => at.findIndex((c, i) => { if (c < 0) return false; const o = centre(i); return Math.hypot(o.x - p.x, o.y - p.y) < R * 0.8 })
  const locked = () => !!leaving || won

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (active.current !== null || locked()) return
    const p = toBoard(e), i = hit(p)
    if (i < 0) return
    e.preventDefault()
    active.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    setPeek(null); setOver(false)
    put([i]); setTip(p); sfx.plink(0)
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current || over) return
    const p = toBoard(e)
    setTip(p)
    const i = hit(p), c = chainRef.current, last = c[c.length - 1]
    if (i < 0 || i === last) return
    if (c.length > 1 && i === c[c.length - 2]) { put(c.slice(0, -1)); sfx.retract(); return }
    if (c.includes(i) || !touchingAt(last, i, shape.w)) return
    const next = [...c, i], s = next.reduce((a, q) => a + board[at[q]], 0)
    put(next)
    if (s > target) { setOver(true); sfx.wrong(); buzz(40); setShake(k => k + 1); react('oops'); return }
    s === target ? sfx.reach() : sfx.plink(next.length - 1)
  }
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current) return
    active.current = null
    const c = chainRef.current
    setTip(null)
    if (over) { window.setTimeout(() => { put([]); setOver(false) }, 260); return }
    if (c.length >= 2 && c.reduce((a, q) => a + board[at[q]], 0) === target) {
      const trailMask = maskOf(c), pop = twinsAt(board, at, trailMask, shape, rules)
      let gone = 0
      for (const q of [...c, ...cellsOf(pop)]) gone |= 1 << at[q]
      setLeaving({ trail: c, pop: cellsOf(pop) })
      put([])
      sfx.correct(trails)
      if (pop) window.setTimeout(() => sfx.twins(cellsOf(pop).length), 80)
      buzz(25)
      const after = left & ~gone
      window.setTimeout(() => {
        setLeaving(null)
        setHistory(h => [...h, after])
        if (rules === 'fall' && after) window.setTimeout(() => sfx.fall(), 120)
        const rest = solver.left(after)
        if (after && rest === Infinity) react('shrug')
        else if (after && trails + 1 + rest <= par) react('correct')
      }, 320)
      return
    }
    if (c.length >= 2) sfx.retract()
    put([])
  }

  const undo = () => { if (history.length > 1 && !leaving) { setHistory(h => h.slice(0, -1)); setPeek(null); sfx.retract() } }
  const restart = () => { if (!leaving) { setHistory([fullMask(shape)]); setPeek(null); sfx.tap() } }
  const showPeek = () => { const b = solver.best(left)[0]; if (b) setPeek(cellsOf(b.trail)) }

  const line = [...chain.map(centre), ...(tip && !over ? [tip] : [])].map(p => `${p.x},${p.y}`).join(' ')
  const stars = won ? clearStars(trails, par) : 0

  return (
    <div className="mt-4">
      {/* The MAKE card: target, the line's sum, and the trails used against par. */}
      <div className="relative mt-6">
        <div className="absolute -top-8 -left-3 z-10"><Mascot {...pi} size={64} /></div>
        <div className="flex items-center gap-4 rounded-[28px] bg-card px-5 py-4 shadow-[0_6px_0_var(--color-side)]">
          <div className="min-w-0 flex-1 pl-10">
            <div className="text-xs font-extrabold tracking-widest text-lilac-d">EVERY LINE MAKES</div>
            <div className="num text-5xl font-bold leading-none" data-testid="target">{target}</div>
            <div className={`num mt-1 h-5 truncate text-sm font-bold ${over ? 'text-bad' : 'text-muted'}`}>
              {chain.length ? `${chain.map(p => board[at[p]]).join(' + ')} = ${sum}` : ' '}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs font-extrabold tracking-widest text-lilac-d">LINES · PAR {par}</div>
            <div className="mt-1 flex justify-end gap-1.5">
              {Array.from({ length: Math.max(par, trails) }, (_, k) => (
                <motion.span key={k} initial={false} animate={{ scale: k < trails ? [1.3, 1] : 1 }}
                  className="inline-block h-4 w-4 rounded-full"
                  style={{ background: k < trails ? (k < par ? VIOLET : CORAL) : 'var(--color-line)' }} />
              ))}
            </div>
            <div className="mt-1 text-xs font-bold" style={{ color: won ? MINT : stuck ? CORAL : inReach ? MINT : GOLD }}>
              {won ? 'Cleared' : stuck ? "Can't clear from here" : inReach ? 'Par still in reach' : 'Par is out of reach'}
            </div>
          </div>
        </div>
      </div>

      <motion.div key={`shake${shake}`} animate={shake ? { x: [0, -12, 12, -8, 8, -3, 0], transition: { duration: 0.4 } } : undefined}
        className="relative mx-auto mt-5 rounded-[28px] bg-soft p-2 shadow-[inset_0_3px_0_var(--color-side)]"
        style={{ maxWidth: shape.w === 3 ? 360 : 440 }}>
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="block w-full cursor-crosshair touch-none overflow-visible"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="img"
          aria-label={`Board of ${shape.w} by ${shape.h}. Every line must make ${target}.`}>
          {at.map((c, p) => c < 0 && (() => { const o = centre(p); return <circle key={`hole${p}`} cx={o.x} cy={o.y} r={10} fill="var(--color-line)" /> })())}
          {chain.length > 0 && <polyline points={line} fill="none" stroke={over ? CORAL : hitNow ? MINT : VIOLET} strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />}
          <AnimatePresence initial={false}>
            {at.map((c, p) => {
              if (c < 0) return null
              const o = centre(p), val = board[c], [face, side, text] = PALETTE[toneFor(val)]
              const inChain = chain.includes(p)
              const popping = !!leaving?.pop.includes(p), going = popping || !!leaving?.trail.includes(p)
              return (
                <motion.g key={c}
                  initial={{ x: o.x, y: o.y - 40, opacity: 0 }}
                  animate={going
                    ? { x: o.x, y: o.y, scale: popping ? [1, 1.35, 0] : [1.12, 0], opacity: popping ? [1, 1, 0] : [1, 0] }
                    : { x: o.x, y: o.y, opacity: 1, scale: inChain ? 1.12 : 1 }}
                  exit={{ opacity: 0, scale: 0, transition: { duration: 0.12 } }}
                  transition={going
                    ? { duration: popping ? 0.28 : 0.2, delay: popping ? 0.08 + leaving!.pop.indexOf(p) * 0.04 : 0, ease: 'easeOut' }
                    : { type: 'spring', stiffness: 380, damping: 22 }}>
                  <circle cx={0} cy={5} r={R} fill={side} />
                  <circle cx={0} cy={0} r={R} fill={face} stroke={inChain ? (over ? CORAL : hitNow ? MINT : VIOLET) : 'none'} strokeWidth={6} />
                  <text x={0} y={13} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={38} fill={text} style={{ pointerEvents: 'none' }}>{val}</text>
                </motion.g>
              )
            })}
          </AnimatePresence>
          {[...wouldPop.map(p => ({ p, kind: 'pop' })), ...(peek ?? []).map(p => ({ p, kind: 'peek' }))].map(({ p, kind }) => {
            const o = centre(p)
            return (
              <motion.circle key={`${kind}${p}`} cx={o.x} cy={o.y} r={R + 8} fill="none" stroke={kind === 'pop' ? GOLD : VIOLET} strokeWidth={5}
                strokeDasharray="9 7" pointerEvents="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
            )
          })}
        </svg>
      </motion.div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Btn tone="sky" depth={4} onClick={undo} disabled={history.length < 2 || won}>Undo</Btn>
        <Btn tone="sun" depth={4} onClick={restart} disabled={history.length < 2}>Restart</Btn>
        <Btn tone="lilac" depth={4} onClick={showPeek} disabled={won || stuck}>Peek</Btn>
      </div>

      <AnimatePresence>
        {won && (
          <motion.div initial={{ y: 20, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 22 }}>
            <Card className="mt-4 text-center">
              <div className="text-3xl">{'★'.repeat(stars)}<span className="opacity-25">{'★'.repeat(3 - stars)}</span></div>
              <div className="mt-1 font-display text-xl font-bold">Cleared in {trails} {trails === 1 ? 'line' : 'lines'}</div>
              <div className="text-sm font-semibold text-muted">{trails <= par ? 'That’s par, the fewest possible.' : `Par is ${par}. Twins can save you lines.`}</div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Btn tone="sun" depth={4} onClick={restart}>Try again</Btn>
                <Btn tone="violet" depth={4} onClick={onNext}>Next level</Btn>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="mt-4 text-xs font-semibold text-muted">
        Lab notes: par from the exact solver. The line under the target turns green when it makes the target; gold dashed rings show what would pop.
        Peek rings a line that keeps par (for testing). <button className="underline" onClick={onNew}>New board</button>
      </p>
    </div>
  )
}
