import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Mascot from '../components/Mascot'
import { Critter, TiltIcon, PATH_LABEL } from '../components/BalancePieces'
import {
  coachPlace, coinCount, LEVEL, LEVELS, OUTS, piPick, sides, splitOf, startHyps,
  type Hyp, type Level, type Out, type Place,
} from '../lib/balance'
import { seeded } from '../lib/rng'
import { sfx } from '../lib/sound'

/**
 * Prototype for hooks item balance-3, "Your plan as a tree": after a win, a
 * tree fills in with every branch the player's weighings handled, whatever Pi
 * did, each ending in one coin. Branches the player didn't play are filled
 * with the coach's plan and labelled as such.
 *
 * Three looks: Branches (a top-down tree), Rings (a sunburst from the middle
 * out) and Steps (your weighings as cards, with "if" chips for the paths not
 * taken). Fake game: a player who follows the coach while Pi picks its usual
 * worst result. Nothing here writes to storage or awards anything.
 */

type Look = 'branches' | 'rings' | 'steps'
type Play = { place: Place; out: Out }
/** One node of the plan: the cases still alive, and the weighing made there (null at a leaf). */
interface Node { id: string; hyps: Hyp[]; depth: number; place: Place | null; mine: boolean; kids: Record<Out, Node> | null }

const VIOLET = '#7b61ff', LILAC = '#c9b8ff'

/** A fake game: follow the coach, Pi picks the result that keeps the most cases. */
function fakeGame(level: Level, seed: number): Play[] {
  const total = coinCount(level), rng = seeded(seed)
  let hyps = startHyps(level)
  const plays: Play[] = []
  for (let w = LEVEL[level].weighs; w > 0 && hyps.length > 1; w--) {
    const place = coachPlace(hyps, total, w)!
    const out = piPick(hyps, place, rng)
    plays.push({ place, out })
    hyps = splitOf(hyps, place)[out]
  }
  return plays
}

/** The whole plan: the player's weighings on their path, the coach's everywhere else. */
function planTree(level: Level, plays: readonly Play[]): Node {
  const total = coinCount(level)
  const grow = (hyps: Hyp[], w: number, depth: number, mine: boolean, id: string): Node => {
    if (hyps.length <= 1 || w === 0) return { id, hyps, depth, place: null, mine, kids: null }
    const place = mine && plays[depth] ? plays[depth].place : coachPlace(hyps, total, w)
    if (!place) return { id, hyps, depth, place: null, mine, kids: null }
    const g = splitOf(hyps, place)
    const kids = {} as Record<Out, Node>
    for (const o of OUTS) kids[o] = grow(g[o], w - 1, depth + 1, mine && plays[depth]?.out === o, `${id}${o === 1 ? 'L' : o === 0 ? 'E' : 'R'}`)
    return { id, hyps, depth, place, mine, kids }
  }
  return grow(startHyps(level), LEVEL[level].weighs, 0, true, 'n')
}

const tag = (level: Level) => (c: number) => (c >= LEVEL[level].suspects ? 'R' : `${c + 1}`)
const weighText = (level: Level, place: Place) => { const { L, R } = sides(place); return `${L.map(tag(level)).join(' ')} v ${R.map(tag(level)).join(' ')}` }
const leafText = (n: Node, either: boolean) => (n.hyps.length === 0 ? 'no coin' : `coin ${n.hyps[0].c + 1}${either ? (n.hyps[0].d === 1 ? ', heavy' : ', light') : ''}`)
const nodesAt = (root: Node, depth: number): Node[] => (depth === 0 ? [root] : root.kids ? OUTS.flatMap(o => nodesAt(root.kids![o], depth - 1)) : [])
const minePath = (root: Node): Node[] => { const out = [root]; let n = root; while (n.kids) { n = OUTS.map(o => n.kids![o]).find(k => k.mine)!; out.push(n) } return out }

/** A leaf coin: the one case left, an arrow for heavy or light, or a dash for a result that can't happen. */
function Leaf({ n, either, size = 24, glow }: { n: Node; either: boolean; size?: number; glow?: boolean }) {
  if (n.hyps.length === 0) return <span className="grid place-items-center font-black text-muted" style={{ width: size, height: size }} aria-label="no coin">–</span>
  const h = n.hyps[0]
  return (
    <span className="relative inline-block" aria-label={`coin ${h.c + 1}${either ? (h.d === 1 ? ' heavy' : ' light') : ''}`}>
      <Critter label={h.c + 1} size={size} ring={glow ? VIOLET : undefined} />
      {either && <span className="pointer-events-none absolute -right-1 -top-1.5 text-[11px] font-black" style={{ color: h.d === 1 ? '#d6702e' : '#2b8fd6' }}>{h.d === 1 ? '↑' : '↓'}</span>}
    </span>
  )
}

function Legend() {
  return (
    <div className="mt-2 flex flex-wrap justify-center gap-3 text-[11px] font-extrabold text-muted">
      <span className="flex items-center gap-1"><span className="h-1 w-5 rounded-full" style={{ background: VIOLET }} />Your weighings</span>
      <span className="flex items-center gap-1"><span className="h-0.5 w-5 border-t-2 border-dashed" style={{ borderColor: LILAC }} />Coach's plan</span>
    </div>
  )
}

/** One clink per row as it fills in, then a boing as your coin pops. Silent with reduced motion. */
function useFillSound(rows: number, run: number, step: number, first: number) {
  const reduce = useReducedMotion()
  useEffect(() => {
    if (reduce) return
    const ts = Array.from({ length: rows + 1 }, (_, d) => window.setTimeout(() => sfx.clink(), (first + d * step) * 1000))
    ts.push(window.setTimeout(() => sfx.boing(), (first + rows * step + 0.5) * 1000))
    return () => ts.forEach(clearTimeout)
  }, [rows, run, step, first, reduce])
}

// ---------------------------------------------------------------------------
// A: Branches. Rows fill in from the top; edges draw down; your path is solid
// violet, the coach's dashed lilac; leaves drop in as coins.
// ---------------------------------------------------------------------------
function Branches({ root, level, run, onPick }: { root: Node; level: Level; run: number; onPick: (n: Node) => void }) {
  const reduce = useReducedMotion()
  const { weighs, either } = LEVEL[level]
  const W = 340, rowH = weighs === 3 ? 66 : 80
  const leafRow = weighs
  const H = rowH * leafRow + (weighs === 3 ? 100 : 40)
  // x of a node: spread each row evenly; leaves of the last weighing row stack under their parent.
  const xOf = (n: Node) => {
    const row = nodesAt(root, n.depth)
    const i = row.findIndex(x => x.id === n.id)
    if (weighs === 3 && n.depth === 3) { const parentRow = nodesAt(root, 2), pi = parentRow.findIndex(p => n.id.startsWith(p.id)); return ((pi + 0.5) / parentRow.length) * W }
    return ((i + 0.5) / row.length) * W
  }
  const yOf = (n: Node) => (weighs === 3 && n.depth === 3 ? rowH * 2 + 44 + 26 * (n.id.endsWith('L') ? 0 : n.id.endsWith('E') ? 1 : 2) : 20 + n.depth * rowH)
  const all: Node[] = Array.from({ length: weighs + 1 }, (_, d) => nodesAt(root, d)).flat()
  const delay = (d: number) => (reduce ? 0 : 0.15 + d * 0.45)
  useFillSound(weighs, run, 0.45, 0.15)
  return (
    <div className="relative mx-auto" style={{ width: W, maxWidth: '100%', height: H }} key={run}>
      <svg className="absolute inset-0" width={W} height={H} aria-hidden="true">
        {all.filter(n => n.kids).flatMap(n => OUTS.map(o => {
          const k = n.kids![o]
          const bend = weighs === 3 && k.depth === 3
          const x1 = xOf(n), y1 = yOf(n) + 12, x2 = xOf(k), y2 = bend ? rowH * 2 + 40 : yOf(k) - 12
          return (
            <motion.path key={k.id} d={bend ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`}
              fill="none" stroke={k.mine ? VIOLET : LILAC} strokeWidth={k.mine ? 4 : 2} strokeLinecap="round" strokeDasharray={k.mine ? undefined : '4 5'}
              initial={reduce ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: k.hyps.length ? 1 : 0.35 }}
              transition={{ delay: delay(n.depth) + 0.1, duration: 0.4 }} />
          )
        }))}
      </svg>
      {all.map(n => n.kids
        ? (
          <motion.button key={n.id} type="button" onClick={() => onPick(n)}
            initial={reduce ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: delay(n.depth), type: 'spring', stiffness: 500, damping: 20 }}
            className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-xl px-1.5 py-1 shadow-[0_3px_0_var(--color-side)]"
            style={{ left: xOf(n), top: yOf(n), background: n.mine ? VIOLET : 'var(--color-card)', color: n.mine ? '#fff' : 'var(--color-violet)', outline: n.mine ? undefined : `2px dashed ${LILAC}` }}
            aria-label={`${n.mine ? 'Your weighing' : "Coach's weighing"}: ${weighText(level, n.place!)}`}>
            <TiltIcon out={0} size={n.depth === 0 ? 30 : 22} />
          </motion.button>
        )
        : (
          <motion.div key={n.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: xOf(n), top: yOf(n) }}
            initial={reduce ? false : { y: -14, opacity: 0, scale: 0.4 }} animate={{ y: 0, opacity: 1, scale: n.mine ? [1, 1.3, 1] : 1 }}
            transition={{ delay: delay(n.depth) + (n.mine ? 0.5 : 0), type: 'spring', stiffness: 520, damping: 16 }}
>
            <Leaf n={n} either={either} size={weighs === 3 ? 22 : 28} glow={n.mine} />
          </motion.div>
        ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// B: Rings. The first weighing in the middle; each ring out is one more
// weighing, cut in three; the coins sit round the edge. Your path is filled
// violet from the middle out.
// ---------------------------------------------------------------------------
function Rings({ root, level, run, onPick }: { root: Node; level: Level; run: number; onPick: (n: Node) => void }) {
  const reduce = useReducedMotion()
  const { weighs, either } = LEVEL[level]
  const S = 330, c = S / 2
  const band = weighs === 3 ? [30, 62, 96, 126] : [34, 78, 122]
  const arc = (r0: number, r1: number, a0: number, a1: number) => {
    const p = (r: number, a: number) => `${(c + r * Math.sin(a)).toFixed(1)} ${(c - r * Math.cos(a)).toFixed(1)}`
    const big = a1 - a0 > Math.PI ? 1 : 0
    return `M${p(r0, a0)}L${p(r1, a0)}A${r1} ${r1} 0 ${big} 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 ${big} 0 ${p(r0, a0)}z`
  }
  const wedges: { n: Node; a0: number; a1: number; out: Out }[] = []
  const leaves: { n: Node; a: number }[] = []
  const walk = (n: Node, a0: number, a1: number) => {
    if (!n.kids) { leaves.push({ n, a: (a0 + a1) / 2 }); return }
    OUTS.forEach((o, i) => {
      const k = n.kids![o], b0 = a0 + ((a1 - a0) * i) / 3, b1 = a0 + ((a1 - a0) * (i + 1)) / 3
      if (k.kids) wedges.push({ n: k, a0: b0, a1: b1, out: o })
      walk(k, b0, b1)
    })
  }
  walk(root, -Math.PI / 3, (Math.PI * 5) / 3)
  const delay = (d: number) => (reduce ? 0 : 0.1 + d * 0.5)
  useFillSound(weighs, run, 0.5, 0.1)
  return (
    <div className="relative mx-auto" style={{ width: S, height: S, maxWidth: '100%' }} key={run}>
      <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`}>
        {wedges.map(({ n, a0, a1 }) => (
          <motion.path key={n.id} d={arc(band[n.depth - 1] + 2, band[n.depth], a0 + 0.02, a1 - 0.02)} onClick={() => onPick(n)} style={{ cursor: 'pointer', transformOrigin: `${c}px ${c}px` }}
            fill={n.mine ? VIOLET : 'var(--color-card)'} stroke={n.mine ? VIOLET : LILAC} strokeWidth={2} strokeDasharray={n.mine ? undefined : '4 4'}
            initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: delay(n.depth), type: 'spring', stiffness: 300, damping: 20 }} />
        ))}
        <motion.circle cx={c} cy={c} r={band[0]} fill={VIOLET} onClick={() => onPick(root)} style={{ cursor: 'pointer' }}
          initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 16 }} />
        <text x={c} y={c + 5} textAnchor="middle" className="font-display" fontSize="15" fontWeight="700" fill="#fff">1st</text>
      </svg>
      {leaves.map(({ n, a }) => {
        const r = band[band.length - 1] + 18
        return (
          <motion.div key={n.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: c + r * Math.sin(a), top: c - r * Math.cos(a) }}
            initial={reduce ? false : { opacity: 0, scale: 0.3 }} animate={{ opacity: 1, scale: n.mine ? [1, 1.35, 1] : 1 }}
            transition={{ delay: delay(weighs) + (n.mine ? 0.4 : 0), type: 'spring', stiffness: 500, damping: 16 }}
>
            <Leaf n={n} either={either} size={weighs === 3 ? 22 : 28} glow={n.mine} />
          </motion.div>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// C: Steps. Your weighings as a column of cards. Under each, the two results
// Pi didn't show, each opening the coach's plan for that branch.
// ---------------------------------------------------------------------------
function Sub({ n, level, out }: { n: Node; level: Level; out: Out }) {
  const { either } = LEVEL[level]
  const [open, setOpen] = useState(false)
  const head = <span className="flex items-center gap-1 text-violet"><TiltIcon out={out} size={20} /><span className="text-[11px] font-extrabold text-muted">If {PATH_LABEL[out]}</span></span>
  if (!n.kids) return <div className="flex items-center gap-2 rounded-xl border-2 border-dashed px-2 py-1" style={{ borderColor: LILAC }}>{head}<Leaf n={n} either={either} size={22} /></div>
  return (
    <div className="rounded-xl border-2 border-dashed px-2 py-1" style={{ borderColor: LILAC }}>
      <button type="button" className="flex w-full items-center justify-between gap-2" onClick={() => { setOpen(o => !o); sfx.tap() }} aria-expanded={open}>
        {head}<span className="num font-display text-sm font-bold">{weighText(level, n.place!)}</span><span className="text-xs font-black text-muted">{open ? '▴' : '▾'}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-1 grid gap-1 pl-3">{OUTS.map(o => <Sub key={o} n={n.kids![o]} level={level} out={o} />)}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Steps({ root, level, run }: { root: Node; level: Level; run: number }) {
  const reduce = useReducedMotion()
  const { either } = LEVEL[level]
  const path = minePath(root)
  return (
    <div className="grid gap-2" key={run}>
      {path.map((n, i) => {
        const next = path[i + 1]
        const out = n.kids ? OUTS.find(o => n.kids![o] === next)! : null
        return (
          <motion.div key={n.id} initial={reduce ? false : { x: -24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: reduce ? 0 : i * 0.35, type: 'spring', stiffness: 420, damping: 24 }}
            className="rounded-2xl bg-soft p-2.5">
            {n.kids ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold tracking-wider text-muted">WEIGHING {i + 1}</span>
                  <span className="num rounded-full px-2.5 py-0.5 font-display text-sm font-bold text-white" style={{ background: VIOLET }}>{weighText(level, n.place!)}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-sm font-extrabold"><span className="text-violet"><TiltIcon out={out!} size={22} /></span>Pi showed {PATH_LABEL[out!]}</div>
                <div className="mt-1.5 grid gap-1">{OUTS.filter(o => o !== out).map(o => <Sub key={o} n={n.kids![o]} level={level} out={o} />)}</div>
              </>
            ) : (
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold tracking-wider text-muted">CAUGHT</span>
                <span className="flex items-center gap-2 font-display font-bold"><Leaf n={n} either={either} size={30} glow />{leafText(n, either)}</span>
              </div>
            )}
          </motion.div>
        )
      })}
      <p className="text-center text-[11px] font-extrabold text-muted">Dashed paths are the coach's plan for results Pi didn't show.</p>
    </div>
  )
}

// ---------------------------------------------------------------------------

function Frame({ children, sub }: { children: ReactNode; sub: string }) {
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Mascot mood="dizzy" size={56} />
        <div>
          <div className="text-xs font-extrabold tracking-widest text-lilac-d">YOUR PLAN, WHATEVER PI DID</div>
          <div className="text-sm font-bold text-body">{sub}</div>
        </div>
      </div>
      <div className="mt-3">{children}</div>
    </Card>
  )
}

export default function BalanceTreeProto() {
  const [look, setLook] = useState<Look>('branches')
  const [level, setLevel] = useState<Level>('Medium')
  const [run, setRun] = useState(0)
  const [seed, setSeed] = useState(3)
  const [picked, setPicked] = useState<Node | null>(null)
  const plays = useMemo(() => fakeGame(level, seed), [level, seed])
  const root = useMemo(() => planTree(level, plays), [level, plays])
  const { either } = LEVEL[level]
  const leaves = (n: Node): Node[] => (n.kids ? OUTS.flatMap(o => leaves(n.kids![o])) : [n])
  const coins = leaves(root).filter(l => l.hyps.length === 1).length
  useEffect(() => setPicked(null), [look, level, seed])
  const replay = () => { setRun(r => r + 1); setPicked(null) }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Balance: plan tree" sub="balance-3 prototype. Shown under the win screen's tiles." back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={look} onChange={l => { setLook(l); replay() }} options={[{ v: 'branches', label: 'Branches' }, { v: 'rings', label: 'Rings' }, { v: 'steps', label: 'Steps' }]} /></div>
      <div className="mb-3 flex justify-center"><Segmented value={level} onChange={l => { setLevel(l); replay() }} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>

      <Frame sub={`${coins} ending${coins === 1 ? '' : 's'}, each pinned to one coin${either ? ' and a direction' : ''}.`}>
        {look === 'branches' && <Branches root={root} level={level} run={run} onPick={setPicked} />}
        {look === 'rings' && <Rings root={root} level={level} run={run} onPick={setPicked} />}
        {look === 'steps' && <Steps root={root} level={level} run={run} />}
        {look !== 'steps' && (
          <>
            <Legend />
            <div className="mt-2 min-h-12 rounded-2xl bg-soft px-3 py-2 text-center text-sm font-bold" aria-live="polite">
              {picked?.place
                ? <>{picked.mine ? 'Your weighing' : "Coach's weighing"}: <span className="num font-display">{weighText(level, picked.place)}</span>. {picked.hyps.length} {either ? 'possibilities' : 'suspects'} here.</>
                : <span className="text-muted">Tap a weighing to see which coins went on each end.</span>}
            </div>
          </>
        )}
      </Frame>

      <div className="mt-4 flex justify-center gap-3">
        <Btn tone="white" depth={4} className="px-4 text-sm" onClick={replay}>Replay fill-in</Btn>
        <Btn tone="sky" depth={4} className="px-4 text-sm" onClick={() => { setSeed(s => s + 1); replay() }}>Another game</Btn>
      </div>
    </div>
  )
}
