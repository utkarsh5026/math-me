import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { BuddyFace } from './buddies/Buddy'
import type { Feel } from './buddies/body'
import { useBuddies } from './buddies/useBuddies'
import { Icon } from './icons'
import { BoardView, type Bubble, type Mood } from './WrapPieces'
import { Place, type Arrow } from './wrapPlace'
import { loops, type Axis, type Move } from '../lib/wrap'
import type { WrapRun } from '../lib/wrapRun'
import { useTheme } from '../lib/theme'
import bin from './wrapBurrows.bin?url'

/** The oasis's own code, models and prints, fetched the first time somebody plays. */
const oasis = async () => { const [m] = await Promise.all([import('./wrapBurrows').then(async m => { await m.prints(); return m }), import('./buddies/painter').then(p => p.loadModels(bin, true))]); return m }
/** How long bare sand is shown while it is fetched. After that you can play on the flat board until it comes. */
const WAIT_MS = 1500
const NONE: Readonly<Record<number, Mood>> = {}, WAY = { row: { '1': 'right', '-1': 'left' }, col: { '1': 'down', '-1': 'up' } } as const
/** What an arrow does, in words. */
const words = (axis: Axis, index: number, k: 1 | -1) => `${axis === 'row' ? 'row' : 'column'} ${index + 1} ${WAY[axis][k]}`

/**
 * Wrap's board: the oasis in 3D (wrapBurrows.ts), or a flat one (WrapPieces.tsx)
 * where 3D can't be shown and while it is on its way, with a real button at
 * every burrow and what the gumdrops say over it. It hands every tap and drag to
 * the run, and keeps the run's clock. The page and How to play both use it.
 */
export default function WrapStage({ run, moods = NONE, bubbles = [], feel = 'wait', arrows = false, ring = null, held = false, aim, onSkip, className = '' }: {
  run: WrapRun; moods?: Readonly<Record<number, Mood>>; bubbles?: readonly Bubble[]; /** How Pi feels. */ feel?: Feel
  /** Everybody points at their own place. */
  arrows?: boolean; /** The arrow a hint rings. */ ring?: Move | null; held?: boolean
  aim?: (key: string) => (el: HTMLElement | null) => void; /** A tap on the board once everybody is home. */ onSkip?: () => void; className?: string
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', { n, line, end } = run, [late, setLate] = useState(false), [, redraw] = useState(0)
  const { canvas, show, live, failed } = useBuddies((_, m) => new m.WrapBurrows(run), { now: true, dark, held, also: oasis }), flat = !live && (failed || late), isFlat = useRef(flat)
  useLayoutEffect(() => { isFlat.current = flat; run.calm = calm })
  useEffect(() => show?.listen(), [show])
  useEffect(() => { show?.set(moods, arrows, feel) }, [show, moods, arrows, feel])
  useEffect(() => { if (held) return; const t = window.setTimeout(() => { setLate(true) }, WAIT_MS); return () => { clearTimeout(t) } }, [held])

  // The run's own clock, which goes only while a line moves. It doesn't wait for the picture, so a win counts even with the board off the screen.
  const [shine, setShine] = useState<{ k: number; lines: string[] }>({ k: 0, lines: [] }), [shake, setShake] = useState(0), [told, setTold] = useState('')
  useEffect(() => {
    let raf = 0, last = 0
    const tick = (t: number) => { run.update(last ? Math.min(0.05, (t - last) / 1000) : 1 / 60); last = t; raf = run.line && !run.line.held ? requestAnimationFrame(tick) : 0; if (isFlat.current) redraw(k => k + 1) }
    const wake = () => { if (!raf && run.line && !run.line.held) { last = 0; raf = requestAnimationFrame(tick) } }
    const off = run.on(e => {
      if (e.k === 'land' && e.lines.length) setShine(s => ({ k: s.k + 1, lines: e.lines.map(l => l.axis + l.index) }))
      if (e.k === 'claim' && !e.right) setShake(x => x + 1)
      if (e.k === 'push') { const m = run.hist[run.hist.length - 1]; if (e.undo) setTold(`Taken back. Board: ${read(run)}`); else if (m) setTold(`${words(m.axis, m.index, m.k)}: ${run.of(m.axis, m.index).map(t => t + 1).join(', ')}. ${run.tiles.filter((t, i) => t === i).length} of ${run.n * run.n} home.`) }
      redraw(k => k + 1); wake()
    })
    wake(); return () => { off(); cancelAnimationFrame(raf) }
  }, [run])

  // Where everything is on the picture, worked out without waiting for it.
  const box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), place = useMemo(() => new Place(n), [n]), ends = useMemo<Arrow[]>(() => (size.h ? place.ends(size.w / size.h) : []), [place, size])
  useLayoutEffect(() => { const el = box.current!, see = () => { setSize({ w: el.clientWidth, h: el.clientHeight }) }, o = new ResizeObserver(see); see(); o.observe(el); return () => { o.disconnect() } }, [])

  // One finger: press a gumdrop and pull along its row or column.
  const hand = useRef<{ id: number; x: number; y: number; row: number; col: number; axis: Axis | null } | null>(null)
  const where = (e: PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height; return flat ? { col: x * n, row: y * n } : place.spot(x, y) }
  const down = (e: PointerEvent<HTMLElement>) => {
    if (end) { if (end === 'won') onSkip?.(); return }
    if (hand.current || e.button > 0) return
    const p = where(e); if (p.row < 0 || p.col < 0 || p.row >= n || p.col >= n) return
    hand.current = { id: e.pointerId, x: e.clientX, y: e.clientY, ...p, axis: null }; e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLElement>) => {
    const s = hand.current; if (!s || s.id !== e.pointerId) return
    const p = where(e), dx = p.col - s.col, dy = p.row - s.row
    if (!s.axis) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8) return; s.axis = Math.abs(dx) > Math.abs(dy) ? 'row' : 'col' }
    run.drag(s.axis, Math.floor(s.axis === 'row' ? s.row : s.col), s.axis === 'row' ? dx : dy); if (flat) redraw(k => k + 1)
  }
  const up = (e: PointerEvent<HTMLElement>) => { if (hand.current?.id === e.pointerId) { hand.current = null; run.drop() } }

  const label = `Wrap board, ${n} by ${n}. Drag a row or column, or use the arrows at its ends. Whoever leaves one edge comes back on the other. Now: ${read(run)}`, side = Math.min(size.w, size.h, 460)
  const faces = end === 'won' && !line ? Object.fromEntries(run.tiles.map(t => [t, 'cheer' as Mood])) : moods
  return (
    <div className={`relative w-full select-none ${className}`}>
      <div ref={box} className="absolute inset-0 overflow-hidden rounded-[28px] shadow-[0_6px_0_var(--color-side)]" style={{ background: dark ? '#b8704f' : '#f3c48f' }}>
        {/* The canvas stays put under the flat one, unseen, so the oasis can take over whenever it comes. */}
        {!failed && <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full ${live ? '' : 'opacity-0'}`} />}
        {flat ? <>
          <div className="absolute inset-0 m-auto" style={{ width: side, height: side }}>
            <BoardView n={n} tiles={run.tiles} drag={line} moods={faces} bubbles={bubbles} shake={shake} shine={shine} loopsShown={arrows ? loops(run.tiles) : null} ring={ring} disabled={!!end} reduce={calm}
              onDown={down} onMove={move} onUp={up} onNub={(a, i, k) => { run.push(a, i, k) }} nubRef={aim && ((a, i, k) => aim(`${a}${i}${k > 0 ? '+' : '-'}`))} />
          </div>
          <BuddyFace who="pi" feel={feel} size={40} className="pointer-events-none !absolute left-0 top-0" />
        </> : <div role="group" aria-label={label} className="absolute inset-0 touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {ends.map(a => {
            const ringed = ring?.axis === a.axis && ring.index === a.index && ring.k === a.k
            return (
              <button key={a.key} ref={aim?.(a.key)} type="button" disabled={!!end} aria-label={`Slide ${words(a.axis, a.index, a.k)}`} onPointerDown={e => { if (!end) e.stopPropagation() }} onClick={() => { run.push(a.axis, a.index, a.k) }}
                className="group absolute grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full outline-none transition-opacity disabled:pointer-events-none disabled:opacity-0" style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%` }}>
                {ringed && <motion.span aria-hidden="true" className="absolute inset-0 rounded-full border-4 border-violet" animate={calm ? undefined : { scale: [1, 1.18, 1], opacity: [1, 0.55, 1] }} transition={{ duration: 0.9, repeat: Infinity }} />}
                <span className="grid size-6 place-items-center rounded-full bg-white/90 text-deep shadow transition-transform group-active:scale-75 group-focus-visible:ring-4 group-focus-visible:ring-violet" style={{ rotate: `${a.turn + Math.PI}rad` }}><Icon name="back" size={14} /></span>
              </button>
            )
          })}
          <AnimatePresence>
            {size.h > 0 && bubbles.map(b => {
              const p = place.head(run.tiles.indexOf(b.tile))
              return <motion.p key={b.id} aria-live="polite" initial={calm ? { opacity: 0 } : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 600, damping: 22 }}
                className="pointer-events-none absolute z-10 w-max rounded-xl bg-white px-2 py-1 font-display text-[13px] font-semibold leading-tight text-[#2a1f5c] shadow-[0_3px_0_#0003]"
                // Near a side it slides along, so it never leaves the picture.
                style={{ left: `${p.x * 100}%`, top: `${Math.max(9, p.y * 100)}%`, translate: `${-p.x * 100}% -100%`, transformOrigin: `${p.x * 100}% 100%` }}><span className="sr-only">Gumdrop {b.tile + 1}: </span>{b.text}</motion.p>
            })}
          </AnimatePresence>
        </div>}
      </div>
      <p className="sr-only" aria-live="polite">{told}</p>
    </div>
  )
}
const read = (r: WrapRun) => Array.from({ length: r.n }, (_, i) => `row ${i + 1}: ${r.of('row', i).map(t => t + 1).join(', ')}`).join('; ')
