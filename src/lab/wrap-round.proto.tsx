import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { BoardView, FAMILY, Goal } from '../components/WrapPieces'
import { Icon } from '../components/icons'
import { useBuddies } from '../components/buddies/useBuddies'
import { generate, LEVELS, swapsNeeded, type Axis, type Level } from '../lib/wrap'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { almostRow, almostWon, WrapRun, type Deal } from './blender/wrapRun'
import { loadWrap, WORLDS, type World } from './blender/wrapShow'

/**
 * Wrap's way round, in two worlds and as it is today. Real boards, real par,
 * real rules. Nothing is saved, and there's no XP.
 */
type Way = World | 'today'
type Act = (r: WrapRun) => void
const SAY = { ride: ['Wheee!', 'Round I go!', 'Under we go!', 'Peekaboo!'], home: ['Home!', 'My spot!', 'Cozy!'] }
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
function impossible(): Deal { for (;;) { const b = generate('Easy'); if (b.par === null) return b } }
const MOMENTS: { label: string; deal: () => Deal; act: Act }[] = [
  { label: 'Round the back', deal: () => generate('Learn'), act: r => { r.push('row', 1, 1) } },
  { label: 'A family is home', deal: almostRow, act: r => { r.push('row', 1, -1) } },
  { label: 'Solved in par', deal: () => almostWon(4), act: r => { r.push('row', 1, -1) } },
  { label: 'Solved, over par', deal: () => almostWon(4), act: r => { r.push('row', 1, 1); r.push('row', 1, -1); r.push('row', 1, -1) } },
  { label: 'Wrong “can’t be done”', deal: () => generate('Learn'), act: r => { r.claim() } },
  { label: 'Right “can’t be done”', deal: impossible, act: r => { r.claim() } },
]

export default function WrapRound() {
  const [way, setWay] = useState<Way>('jelly'), [level, setLevel] = useState<Level>('Learn'), [go, setGo] = useState<{ n: number; deal: Deal; act: Act | null }>(() => ({ n: 0, deal: generate('Learn'), act: null }))
  useImmersive(true)
  const start = (deal: Deal, act: Act | null = null) => { setGo(g => ({ n: g.n + 1, deal, act })) }
  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Wrap" back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={way} onChange={setWay} options={[{ v: 'jelly', label: 'Jelly works' }, { v: 'burrow', label: 'Burrows' }, { v: 'today', label: 'Today' }]} /></div>
      <Play key={`${way}${go.n}`} way={way} deal={go.deal} act={go.act} onNext={() => { start(generate(level)) }} onAgain={() => { start(go.deal) }} />
      <Card className="mt-5">
        <p className="mb-2 font-bold text-muted">Level</p>
        <Segmented value={level} onChange={l => { setLevel(l); start(generate(l)) }} options={LEVELS.map(l => ({ v: l, label: l }))} />
        <p className="mb-2 mt-4 font-bold text-muted">Jump to a moment</p>
        <div className="flex flex-wrap gap-2">{MOMENTS.map(m => <Btn key={m.label} tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={() => { start(m.deal(), m.act) }}>{m.label}</Btn>)}</div>
      </Card>
    </div>
  )
}

function Play({ way, deal, act, onNext, onAgain }: { way: Way; deal: Deal; act: Act | null; onNext: () => void; onAgain: () => void }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', [run] = useState(() => new WrapRun(deal, calm)), [, redraw] = useState(0), [note, setNote] = useState(''), [bubble, setBubble] = useState<{ n: number; x: number; y: number; text: string } | null>(null)
  const flat = way === 'today', make = useCallback(() => new WORLDS[flat ? 'jelly' : way](run), [run, way, flat]), { canvas, show, live, failed } = useBuddies(make, { now: true, dark, also: loadWrap }), ready = flat || live || failed
  const stage = useRef<HTMLDivElement>(null), [box, setBox] = useState({ w: 0, h: 0 }), ids = useRef(0)
  useEffect(() => { const el = stage.current; if (!el) return; const o = new ResizeObserver(() => { setBox({ w: el.clientWidth, h: el.clientHeight }) }); o.observe(el); return () => { o.disconnect() } }, [])
  useEffect(() => { if (!show) return; if (import.meta.env.DEV) (window as unknown as { wrap: unknown }).wrap = { show, run }; return () => { show.close() } }, [show, run])
  useEffect(() => run.on(e => {
    const row = (t: number) => Math.floor(t / run.n), say = (t: number, text: string) => { if (flat || !show) return; const p = show.head(t); setBubble({ n: ++ids.current, x: Math.max(0.14, Math.min(0.86, p.x)), y: Math.max(0.08, p.y), text }) }
    if (e.k === 'push') { sfx.slide(run.n); buzz(10); setNote('') } else if (e.k === 'grab') sfx.tap()
    else if (e.k === 'ride') sfx.wheee(row(e.tile))
    else if (e.k === 'dud') sfx.tap()
    else if (e.k === 'claim') { if (e.right) { sfx.correct(4); setNote(`These need ${swapsNeeded(run.tiles)} swaps, an odd number. One slide is always ${run.n - 1} swaps, an even number. So odd stays odd, and it can never reach 0.`) } else { sfx.wrong(); buzz(60); setNote('There is a way. Keep going!') } }
    else if (e.won) { sfx.solved(deal.par !== null && run.moves <= deal.par && !run.claimed); buzz([30, 50, 60]) }
    else if (e.lines.length) { sfx.combo(); buzz(30); const l = e.lines[0], who = run.of(l.axis, l.index)[run.n >> 1]; say(who, l.axis === 'row' ? FAMILY[l.index].row : 'Column, done!') }
    else if (e.home.length) { sfx.plink(Math.round((run.tiles.filter((t, i) => t === i).length / run.tiles.length) * 12)); say(e.home[0], pick(SAY.home)) }
    redraw(k => k + 1)
  }), [run, show, flat, deal])
  useEffect(() => { if (!bubble) return; const id = setTimeout(() => { setBubble(null) }, 1300); return () => { clearTimeout(id) } }, [bubble])
  useEffect(() => { if (!act || !ready) return; const id = setTimeout(() => { act(run) }, 900); return () => { clearTimeout(id) } }, [act, ready, run])
  // Today's board has no show of its own to move the line.
  useEffect(() => { if (!flat) return; let raf = 0, last = performance.now(); const f = (t: number) => { raf = requestAnimationFrame(f); if (run.line) { run.update(Math.min(0.05, (t - last) / 1000)); redraw(k => k + 1) } last = t }; raf = requestAnimationFrame(f); return () => { cancelAnimationFrame(raf) } }, [flat, run])
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'z' && !e.metaKey && !e.ctrlKey) run.undo() }; window.addEventListener('keydown', onKey); return () => { window.removeEventListener('keydown', onKey) } }, [run])

  const hand = useRef<{ id: number; x: number; y: number; row: number; col: number; axis: Axis | null } | null>(null), cell = useRef(60)
  const where = (e: PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height; return flat ? { col: x * run.n, row: y * run.n } : show!.spot(x, y) }
  const down = (e: PointerEvent<HTMLElement>) => { if (run.end || hand.current || (!flat && !show)) return; const p = where(e); if (p.row < 0 || p.col < 0 || p.row >= run.n || p.col >= run.n) return; hand.current = { id: e.pointerId, x: e.clientX, y: e.clientY, ...p, axis: null }; e.currentTarget.setPointerCapture(e.pointerId) }
  const move = (e: PointerEvent<HTMLElement>) => { const s = hand.current; if (!s || s.id !== e.pointerId) return; const p = where(e), dx = p.col - s.col, dy = p.row - s.row; if (!s.axis) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8) return; s.axis = Math.abs(dx) > Math.abs(dy) ? 'row' : 'col' } run.drag(s.axis, Math.floor(s.axis === 'row' ? s.row : s.col), s.axis === 'row' ? dx : dy) }
  const up = (e: PointerEvent<HTMLElement>) => { if (hand.current?.id === e.pointerId) { hand.current = null; run.drop() } }
  const ends = useMemo(() => (show && box.w && !flat ? show.ends(box.w, box.h) : []), [show, box, flat])
  const { end, line } = run, par = deal.par !== null && run.moves <= deal.par && !run.claimed
  return (
    <div>
      <div className="mb-2 flex items-center justify-between"><Goal n={run.n} /><span className="num font-bold text-muted">{run.moves} {run.moves === 1 ? 'move' : 'moves'}{end === 'won' ? ` · par ${deal.par}` : ''}</span></div>
      {flat ? <BoardView n={run.n} tiles={run.tiles} drag={line && { axis: line.axis, index: line.index, off: line.off * cell.current }} moods={{}} blink={null} bubbles={[]} shake={+run.claimed} shine={{ k: 0, lines: [] }} loopsShown={null} ring={null} disabled={!!end} reduce={calm} cellRef={c => { cell.current = c }} onDown={down} onMove={move} onUp={up} onNub={(a, i, k) => { run.push(a, i, k) }} />
        : <div ref={stage} role="group" aria-label={`Wrap board, ${run.n} by ${run.n}. Drag a line, or use the arrows at its ends.`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          className="relative h-[min(58dvh,30rem)] min-h-80 w-full touch-none overflow-hidden rounded-[28px]" style={{ background: way === 'jelly' ? '#1c4a3c' : '#f3c48f' }}>
          <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full ${live ? '' : 'opacity-0'}`} />
          {failed && <p className="p-4 font-semibold" role="status">This browser can't show the 3D part.</p>}
          {live && ends.map(a => (
            <button key={a.key} type="button" disabled={!!end} aria-label={`Slide ${a.axis === 'row' ? 'row' : 'column'} ${a.index + 1} ${a.axis === 'row' ? (a.k > 0 ? 'right' : 'left') : a.k > 0 ? 'down' : 'up'}`} onPointerDown={e => { e.stopPropagation() }} onClick={() => { run.push(a.axis, a.index, a.k) }}
              className="absolute grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full disabled:opacity-0" style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%` }}>
              <span className="grid size-6 place-items-center rounded-full bg-white/90 text-deep shadow" style={{ rotate: `${a.turn + Math.PI}rad` }}><Icon name="back" size={14} /></span></button>
          ))}
          {bubble && <span key={bubble.n} className="pointer-events-none absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xl bg-card px-2 py-1 font-display text-[13px] font-semibold text-ink shadow" style={{ left: `${bubble.x * 100}%`, top: `${bubble.y * 100}%` }}>{bubble.text}</span>}
        </div>}
      <p className="min-h-12 py-2 text-center font-semibold text-ink" role="status">{end === 'won' ? (par ? 'Perfect! All home in par.' : `All home. Par was ${deal.par}.`) : note}</p>
      {end ? <div className="grid grid-cols-2 gap-3"><Btn tone="white" onClick={onAgain}>Again</Btn><Btn tone="mint" onClick={onNext}>Next</Btn></div>
        : <div className="grid grid-cols-2 gap-3"><Btn tone="white" disabled={!run.moves} onClick={() => { run.undo() }}>Undo</Btn><Btn tone="white" onClick={() => { run.claim() }}>Can’t be done</Btn></div>}
    </div>
  )
}
