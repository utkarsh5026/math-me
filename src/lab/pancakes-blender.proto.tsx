import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { useBuddies } from '../components/buddies/useBuddies'
import { loadModels, loadPicture } from '../components/buddies/painter'
import PancakeStage, { play } from '../components/PancakeStage'
import { PancakeShow, type Aids, type Tell } from '../components/pancakeShow'
import { useTheme } from '../lib/theme'
import { flip, gapListFor, generate, generateOrder, LEVELS, settledFor, solveFor, starsFor, topNeighbours } from '../lib/pancakes'
import { cakeShape, CakesShow, type CakeLook } from './blender/cakesShow'
import models from './blender/cakesLab.bin?url'
import crumb from './blender/cakes-crumb.webp'
import gingham from './blender/cakes-gingham.webp'

/** Lab: Pancakes made in Blender, two looks beside today's, playable on its real rules. Nothing here is saved. Delete it once one is built. */
type Look = CakeLook | 'now'
const LOOKS: { v: Look; label: string; says: string }[] = [
  { v: 'toss', label: 'Breakfast', says: 'The game you know, for real: soft pancakes, a cloth, and Pi on top of the whole lot as it goes over.' },
  { v: 'slip', label: 'Flying spatula', says: 'Pi flies the spatula. The lot goes up and slips off the top one by one, so you see why the order turns round.' },
  { v: 'now', label: 'Today', says: 'What is in the app now.' },
]
const PICKS = [...LEVELS, 'Orders'] as const
type Pick = (typeof PICKS)[number]
interface Board { stack: readonly number[]; goal: readonly number[]; par: number }
const sorted = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const deal = (l: Pick): Board => { if (l === 'Orders') { const b = generateOrder(); return { stack: b.stack, goal: b.ticket, par: b.par } } const b = generate(l); return { stack: b.stack, goal: sorted(b.stack.length), par: b.par } }
const need = () => Promise.all([loadModels(models, true), loadPicture('crumb', crumb), loadPicture('gingham', gingham)])

interface StageProps { board: Board; quick: boolean; aids: Aids | null; stars: (f: number) => number; onTell: (e: Tell) => void; show: RefObject<PancakeShow | null> }
function Stage3D({ look, board, quick, aids, stars, onTell, show: out }: StageProps & { look: CakeLook }) {
  const dark = useTheme() === 'dark', tell = useRef(onTell), n = board.stack.length, pressed = useRef(false)
  useEffect(() => { tell.current = onTell })
  const { canvas, show, live, failed } = useBuddies(() => new CakesShow(look, new PancakeShow({ stack: board.stack, goal: board.goal, par: board.par, quick, stars, tell: e => { play(e); tell.current(e) } })), { dark, now: true, also: need })
  useEffect(() => { if (!show) return; out.current = show.e; return () => { out.current = null } }, [show, out])
  useEffect(() => { show?.e.setAids(aids); show?.poke() }, [show, aids])
  const row = (e: PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return show?.rowAt(e.clientX - r.left, e.clientY - r.top) ?? null }
  if (failed) return <p className="py-20 text-center font-semibold">This browser can’t draw it.</p>
  return (
    <canvas ref={canvas} role="img" aria-label={`Stack of ${n} pancakes`} className={`mx-auto block w-full max-w-[min(460px,60svh)] cursor-pointer touch-none select-none rounded-3xl shadow-[0_6px_0_var(--color-side)] transition-opacity ${live ? '' : 'opacity-0'}`} style={{ aspectRatio: `1 / ${cakeShape(look, n)}` }}
      onPointerDown={e => { const k = row(e); if (k === null) return; pressed.current = true; e.currentTarget.setPointerCapture(e.pointerId); show?.e.lift(k) }}
      onPointerMove={e => { if (pressed.current || e.pointerType === 'mouse') show?.e.lift(row(e)) }}
      onPointerUp={e => { if (!pressed.current) return; pressed.current = false; const k = row(e); if (k === null) show?.e.lift(null); else show?.e.go(k) }}
      onPointerCancel={() => { pressed.current = false; show?.e.lift(null) }} onPointerLeave={() => { if (!pressed.current) show?.e.lift(null) }} />
  )
}

export default function PancakesBlender() {
  const [look, setLook] = useState<Look>('toss'), [level, setLevel] = useState<Pick>('Easy'), [{ board, id, quick }, setGame] = useState(() => ({ board: deal('Easy'), id: 0, quick: false }))
  const show = useRef<PancakeShow | null>(null), [now, setNow] = useState<readonly number[]>(board.stack), [flips, setFlips] = useState(0), [hint, setHint] = useState(0), [done, setDone] = useState(false)
  const start = (b: Board, q = false) => { setGame(g => ({ board: b, id: g.id + 1, quick: q })); setNow(b.stack); setFlips(0); setDone(false); setHint(0) }
  const stars = useCallback((f: number) => starsFor(f, board.par, false), [board])
  const tell = (e: Tell) => { const s = show.current; if (s && e.k === 'throw') { setNow([...s.stack]); setFlips(s.hist.length) } else if (e.k === 'sorted') setDone(true) }
  const aids = useMemo<Aids>(() => ({ gaps: new Set(hint ? gapListFor(now, board.goal) : []), homes: new Set(hint === 2 ? topNeighbours(now, board.goal).at : []), ring: hint === 3 ? solveFor(now, board.goal)[0] ?? null : null, settled: level === 'Orders' ? settledFor(now, board.goal) : 0 }), [hint, now, board, level])
  const best = () => { const k = solveFor(show.current?.stack ?? now, board.goal)[0]; if (k !== undefined) show.current?.go(k) }
  /** A stack one flip from done, which is on par or, with `sloppy`, well over it. */
  const nearly = (sloppy: boolean) => { const n = board.stack.length; start({ stack: flip(board.goal, n - 2), goal: board.goal, par: sloppy ? -5 : 1 }, true) }
  const props = { board, quick, aids, stars, onTell: tell, show }
  return (
    <div className="mx-auto max-w-xl space-y-3 pb-24">
      <PageTitle title="Pancakes in Blender" sub={LOOKS.find(l => l.v === look)!.says} back="/lab" />
      <Segmented value={look} onChange={v => { setLook(v); start(board) }} options={LOOKS} />
      <Segmented value={level} onChange={v => { setLevel(v); start(deal(v)) }} options={PICKS.map(v => ({ v, label: v }))} />
      <p className="flex justify-between px-2 text-sm font-extrabold text-muted"><span>Flips {flips}{done ? ' · served!' : ''}</span>{level === 'Orders' && <span>Ticket, top first: {board.goal.join(' ')}</span>}<span>Par {Math.max(1, board.par)}</span></p>
      {look === 'now'
        ? <PancakeStage key={`now${id}`} show={show} start={board.stack} goal={board.goal} par={board.par} stack={now} quick={quick} held={false} aids={aids} stars={stars} onTell={tell} onLift={k => show.current?.lift(k)} onFlip={k => show.current?.go(k)} onDone={() => undefined} />
        : <Stage3D key={`${look}${id}`} look={look} {...props} />}
      <div className="flex flex-wrap gap-2">
        <Btn className="!px-4 !py-2 text-base" onClick={() => start(deal(level))}>New stack</Btn>
        <Btn className="!px-4 !py-2 text-base" tone="white" onClick={() => show.current?.undo()}>Undo</Btn>
        <Btn className="!px-4 !py-2 text-base" tone="white" onClick={() => setHint(h => (h + 1) % 4)}>Hint {hint}/3</Btn>
        <Btn className="!px-4 !py-2 text-base" tone="mint" onClick={best}>Best flip</Btn>
        <Btn className="!px-4 !py-2 text-base" tone="sky" onClick={() => show.current?.go(now.length - 1)}>Flip them all</Btn>
        <Btn className="!px-4 !py-2 text-base" tone="sky" onClick={() => show.current?.go(1)}>Flip two</Btn>
        <Btn className="!px-4 !py-2 text-base" tone="sky" onClick={() => show.current?.go(0)}>Only the top one</Btn>
        <Btn className="!px-4 !py-2 text-base" tone="sun" onClick={() => nearly(false)}>One flip from perfect</Btn>
        <Btn className="!px-4 !py-2 text-base" tone="sun" onClick={() => nearly(true)}>One flip from over par</Btn>
      </div>
    </div>
  )
}
