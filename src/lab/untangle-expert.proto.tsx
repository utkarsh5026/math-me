import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Mascot from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { MiniNet, Net, proofWords, type Face, type View } from '../components/UntanglePieces'
import { useGlide } from '../components/UntanglePictures'
import { generate, hops, meet, RULES, singHz, SIZE, stretch, tangles, type Board, type Pt } from '../lib/untangle'
import { buzz, sfx } from '../lib/sound'

/**
 * Three ways to fit Untangle's Expert (14 dots) and Master (18 dots) boards on
 * a phone. The boards are real ones; nothing is scored or saved.
 *
 * - Magnifier: the whole board stays on screen, and a lens over your finger
 *   shows what is under it.
 * - Pinch zoom: two fingers zoom and slide the board, with a little map. A dot
 *   dragged to the edge takes the board with it.
 * - Tall board: the board is a third taller, so dots are bigger and further apart.
 */

const FITS = ['Magnifier', 'Pinch zoom', 'Tall board'] as const
type Fit = (typeof FITS)[number]
const BIG = ['Expert', 'Master'] as const
type BigLevel = (typeof BIG)[number]

const ABOUT: Record<Fit, string> = {
  Magnifier: 'The whole network is always on screen. Drag a dot and a lens shows what is under your finger.',
  'Pinch zoom': 'Pinch with two fingers to zoom in, slide the empty board with one. The little map shows where you are.',
  'Tall board': 'A taller board: bigger dots with more room between them. You may have to scroll to reach the buttons.',
}

/** How tall the tall board is, and how much bigger its dots are. */
const TALL = 1350, TALL_DOT = 6
/** The closest the zoom goes, as board units across. */
const CLOSEST = 380

export default function UntangleExpertProto() {
  const [fit, setFit] = useState<Fit>('Magnifier')
  const [level, setLevel] = useState<BigLevel>('Expert')
  const [cant, setCant] = useState(false)
  const [round, setRound] = useState(0)
  const board = useMemo(() => generate(level, Math.random, cant), [level, cant, round])
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Untangle: big networks" sub="Prototype. Which way should 14 and 18 dots fit your phone?" back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={fit} onChange={setFit} options={FITS.map(v => ({ v, label: v }))} /></div>
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <Segmented value={level} onChange={setLevel} options={BIG.map(v => ({ v, label: `${v} · ${RULES[v].n}` }))} />
        <Segmented value={cant ? 'cant' : 'can'} onChange={v => setCant(v === 'cant')} options={[{ v: 'can', label: 'Can' }, { v: 'cant', label: "Can't" }]} />
      </div>
      <p className="mb-3 text-center text-sm font-bold text-muted">{ABOUT[fit]}</p>
      <Play key={`${fit}-${level}-${cant}-${round}`} fit={fit} board={board} onNew={() => setRound(r => r + 1)} />
    </div>
  )
}

function Play({ fit, board, onNew }: { fit: Fit; board: Board; onNew: () => void }) {
  const reduce = !!useReducedMotion()
  const tall = fit === 'Tall board', H = tall ? TALL : SIZE, r = RULES[board.level].r + (tall ? TALL_DOT : 0)
  const lift = (p: Pt): Pt => ({ x: p.x, y: Math.round((p.y * H) / SIZE) })
  const { edges, n, proof } = board
  const [pos, setPos] = useState<Pt[]>(() => board.start.map(lift))
  const [held, setHeld] = useState<number | null>(null)
  const [twang, setTwang] = useState<{ v: number; n: number } | null>(null)
  const [pops, setPops] = useState<{ id: number; at: Pt }[]>([])
  const [won, setWon] = useState<number | null>(null)
  const [counted, setCounted] = useState<number | null>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, w: SIZE, h: H })
  const glide = useGlide()
  const popId = useRef(0), cleared = useRef(0)
  const shown = glide.pos ?? pos
  const t = useMemo(() => tangles(edges, shown.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })), r), [edges, shown, r])
  useEffect(() => () => sfx.untangleHush(), [])

  const clamp = (p: Pt): Pt => ({ x: Math.max(r + 8, Math.min(SIZE - r - 8, Math.round(p.x))), y: Math.max(r + 8, Math.min(H - r - 8, Math.round(p.y))) })
  const move = (p: Pt) => {
    if (held === null || won !== null || counted !== null) return
    const next = pos.map((q, v) => (v === held ? clamp(p) : q)), nt = tangles(edges, next, r)
    sfx.untangleSing(singHz(stretch(edges, next, held)), 0.3 + Math.hypot(next[held].x - pos[held].x, next[held].y - pos[held].y) / 40)
    if (nt.count < t.count) { sfx.untangleClear(cleared.current++); buzz(6) }
    if (!reduce) {
      const keep = new Set(nt.pairs.map(String))
      const gone = t.pairs.filter(x => !keep.has(String(x))).slice(0, 4).map(([i, j]) => ({ id: popId.current++, at: meet(pos[edges[i][0]], pos[edges[i][1]], pos[edges[j][0]], pos[edges[j][1]]) }))
      if (gone.length) { setPops(ps => [...ps, ...gone].slice(-10)); window.setTimeout(() => setPops(ps => ps.filter(x => !gone.includes(x))), 600) }
    }
    setPos(next)
  }
  const cheer = (v: number) => { setWon(v); sfx.untangleSolve(); buzz(40); blast(0.8) }
  const drop = () => {
    if (held === null) return
    const v = held
    setHeld(null); setTwang(x => ({ v, n: (x?.n ?? 0) + 1 })); sfx.untangleHush(); sfx.untangleTwang(singHz(stretch(edges, pos, v)))
    if (t.count === 0) cheer(v)
  }
  const solve = () => {
    if (!board.solution) return
    const to = board.solution.map(lift)
    setView({ x: 0, y: 0, w: SIZE, h: H })
    glide.start(pos, to, reduce)
  }
  useEffect(() => { if (glide.done) cheer(0) }, [glide.done])
  // The count of the hidden pattern, one line at a time.
  useEffect(() => {
    if (counted === null || !proof || counted >= proof.lines) return
    const id = window.setTimeout(() => { sfx.untangleCount(counted, counted >= proof.limit); setCounted(counted + 1) }, counted === 0 ? 700 : 230)
    return () => clearTimeout(id)
  }, [counted, proof])

  // ------------------------------------------------------------ pinch, slide and the edge
  const box = useRef<HTMLDivElement>(null)
  const fingers = useRef(new Map<number, Pt>())
  const grip = useRef<{ view: View; gap: number; mid: Pt } | null>(null)
  const zoomable = fit === 'Pinch zoom'
  const settle = (v: View): View => {
    const w = Math.max(CLOSEST, Math.min(SIZE, v.w))
    return { w, h: w, x: Math.max(0, Math.min(SIZE - w, v.x)), y: Math.max(0, Math.min(SIZE - w, v.y)) }
  }
  const zoom = (by: number) => setView(v => { const w = Math.max(CLOSEST, Math.min(SIZE, v.w / by)); return settle({ w, h: w, x: v.x + (v.w - w) / 2, y: v.y + (v.h - w) / 2 }) })
  const start = () => {
    const [a, b = a] = [...fingers.current.values()]
    grip.current = { view, gap: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  }
  const down = (e: PointerEvent) => {
    if (!zoomable) return
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    // A second finger always means a pinch: put the dot down and don't pick up another.
    if (fingers.current.size === 2) { drop(); e.stopPropagation(); start() }
  }
  /** Reached only when no dot was picked up: slide the board. */
  const empty = (e: PointerEvent) => {
    if (!zoomable || fingers.current.size !== 1) return
    e.currentTarget.setPointerCapture?.(e.pointerId); start()
  }
  const drag = (e: PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = grip.current
    if (!g || !box.current) return
    e.stopPropagation()
    const [a, b = a] = [...fingers.current.values()], px = box.current.getBoundingClientRect()
    const gap = Math.hypot(a.x - b.x, a.y - b.y), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const w = Math.max(CLOSEST, Math.min(SIZE, g.gap ? (g.view.w * g.gap) / gap : g.view.w))
    // Keep the spot that was under the fingers under them.
    const at = { x: g.view.x + ((g.mid.x - px.left) / px.width) * g.view.w, y: g.view.y + ((g.mid.y - px.top) / px.height) * g.view.h }
    setView(settle({ w, h: w, x: at.x - ((mid.x - px.left) / px.width) * w, y: at.y - ((mid.y - px.top) / px.height) * w }))
  }
  const up = (e: PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return
    if (grip.current && fingers.current.size) start()
    else grip.current = null
  }
  // A dot held near the edge of a zoomed board takes the board along.
  const latest = useRef({ held, pos, view, move })
  latest.current = { held, pos, view, move }
  useEffect(() => {
    if (!zoomable || held === null) return
    let id = 0
    const step = () => {
      const { held: v, pos: at, view: w, move: go } = latest.current
      if (v !== null && w.w < SIZE) {
        const p = at[v], rim = w.w * 0.14, k = w.w * 0.02
        const dx = p.x < w.x + rim ? -k : p.x > w.x + w.w - rim ? k : 0, dy = p.y < w.y + rim ? -k : p.y > w.y + w.h - rim ? k : 0
        const to = settle({ ...w, x: w.x + dx, y: w.y + dy })
        if (to.x !== w.x || to.y !== w.y) { setView(to); go({ x: p.x + to.x - w.x, y: p.y + to.y - w.y }) }
      }
      id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [zoomable, held])

  const faces = Array.from({ length: n }, (_, v): Face => (won !== null ? 'happy' : counted !== null ? 'sheepish' : held === v ? 'held' : t.upset.has(v) ? 'worried' : 'calm'))
  const knots = held !== null || view.w < SIZE ? t.pairs.map(([i, j]) => meet(shown[edges[i][0]], shown[edges[i][1]], shown[edges[j][0]], shown[edges[j][1]])) : []
  const done = !!proof && counted !== null && counted >= proof.lines

  return <>
    <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 text-sm font-extrabold text-muted shadow-[0_5px_0_var(--color-side)]">
      <span>Crossings <b className={`num font-display text-lg ${t.count ? 'text-coral' : 'text-mint-d'}`}>{t.count}</b></span>
      <span>Lines <b className="num font-display text-lg text-ink">{edges.length}</b></span>
      {zoomable && <span className="flex gap-1.5">
        {[['−', () => zoom(1 / 1.5)], ['+', () => zoom(1.5)]].map(([label, go]) => (
          <button key={label as string} type="button" aria-label={label === '+' ? 'Zoom in' : 'Zoom out'} onClick={go as () => void} className="size-9 rounded-xl bg-soft font-display text-xl font-bold text-ink">{label as string}</button>
        ))}
      </span>}
    </div>
    <div ref={box} className="relative mt-3 touch-none rounded-3xl bg-card p-2 shadow-[0_5px_0_var(--color-side)]"
      onPointerDownCapture={down} onPointerDown={empty} onPointerMoveCapture={drag} onPointerUpCapture={up} onPointerCancelCapture={up}>
      <Net edges={edges} pos={shown} r={r} view={view} faces={faces} deal
        bad={won === null && counted === null ? t.bad : undefined} pairs={won === null && counted === null ? t.pairs : []} over={new Set(t.over.map(([w]) => w))}
        held={held} twang={twang} pops={pops} won={won !== null ? { from: won, hops: hops(n, edges, won) } : null}
        count={counted !== null && proof ? { n: counted, limit: proof.limit, teams: proof.kind === 'teams' ? proof.teams : null, part: proof.part } : null}
        onGrab={v => { if (won === null && counted === null) { cleared.current = 0; setHeld(v); sfx.untangleGrab(); buzz(8) } }} onMove={move} onDrop={drop}>
        {fit === 'Magnifier' && held !== null && <Lens at={shown[held]}><MiniNet edges={edges} pos={shown} r={r} bad={t.bad} held={held} knots={knots} className="size-full"
          view={{ x: shown[held].x - LENS_W / 2, y: shown[held].y - LENS_W / 2, w: LENS_W, h: LENS_W }} /></Lens>}
      </Net>
      {zoomable && view.w < SIZE && (
        <div className="pointer-events-none absolute right-3 top-3 size-20 overflow-hidden rounded-xl bg-card/90 shadow-[0_0_0_3px_var(--color-line)]">
          <MiniNet edges={edges} pos={shown} r={r * 1.3} bad={t.bad} className="size-full">
            <rect x={view.x} y={view.y} width={view.w} height={view.h} rx={40} fill="none" stroke="#7b5cff" strokeWidth={28} />
          </MiniNet>
        </div>
      )}
    </div>
    <div className="mt-3 flex items-center gap-3">
      <Mascot mood={won !== null ? 'party' : done ? 'proud' : counted !== null ? 'aha' : 'think'} size={60} />
      <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
        {won !== null ? 'Untangled! Everyone can breathe.' : done && proof ? proofWords(proof.lines, proof.part?.dots.length ?? n, proof.limit, proof.kind === 'teams', !!proof.part)
          : counted !== null ? 'The knot is hiding in these dots. Count their lines with me…' : 'Drag a dot. Get every line uncrossed.'}
      </p>
    </div>
    <div className="mt-4 grid grid-cols-2 gap-3">
      {board.solution
        ? <Btn tone="mint" depth={5} className="px-2 text-base" disabled={won !== null || glide.pos !== null} onClick={solve}>Untangle it for me</Btn>
        : <Btn tone="coral" depth={5} className="px-2 text-base" disabled={counted !== null} onClick={() => setCounted(0)}>Show the hidden knot</Btn>}
      <Btn tone="white" depth={5} className="px-2 text-base" onClick={onNew}>New network</Btn>
    </div>
    <Card className="mt-4 text-sm font-semibold text-body">Expert is {RULES.Expert.n} dots and {RULES.Expert.lines.join(' to ')} lines, Master {RULES.Master.n} dots and {RULES.Master.lines.join(' to ')}. One in four can't be done: the "Can't" switch deals one.</Card>
  </>
}

/** How much of the board the lens shows, in board units, and how wide it is, in px: about twice life size on a phone. */
const LENS_W = 210, LENS_PX = 132

/** A round lens above the finger (beside it near the top of the board), so the finger never hides what matters. */
function Lens({ at, children }: { at: Pt; children: ReactNode }) {
  const high = at.y < 420, side = at.x < SIZE / 2 ? 1 : -1
  const dx = high ? side * 118 : 0, dy = high ? 0 : -112
  return (
    <div className="pointer-events-none absolute z-10" style={{ left: `${(at.x / SIZE) * 100}%`, top: `${(at.y / SIZE) * 100}%` }}>
      <motion.div className="absolute overflow-hidden rounded-full bg-card" style={{ width: LENS_PX, height: LENS_PX, left: -LENS_PX / 2, top: -LENS_PX / 2, boxShadow: '0 0 0 5px #fff, 0 0 0 9px #7b5cff, 0 10px 22px rgb(42 31 92 / .35)' }}
        initial={{ scale: 0.2, opacity: 0, x: 0, y: 0 }} animate={{ scale: 1, opacity: 1, x: dx, y: dy }} transition={{ type: 'spring', stiffness: 500, damping: 28 }}>
        {children}
      </motion.div>
    </div>
  )
}
