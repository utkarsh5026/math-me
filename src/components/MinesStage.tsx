import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type Ref } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useBuddies } from './buddies/useBuddies'
import { Glow, HOLD_MS, keyNav, ProofNum, usePress } from './MinesPieces'
import { MinesDrawn } from './minesDrawn'
import { ASPECT, rectOf, type Heard, type MinesShow } from './minesShow'
import { useShow } from './show/stage'
import { useTilt } from './show/tilt'
import type { Seen, SeenCell } from '../lib/minesDig'
import type { Tell } from '../lib/minesRound'
import { sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'

/** The garden's own code and models, fetched the first time somebody plays. */
const garden = async () => { const m = await import('./minesGarden'); await m.loadGarden(); return m }
/** How long an empty lawn is shown while it is fetched. After that you can play the flat garden until it comes. */
const WAIT_MS = 1500

/** What the page rings a cell with: the hint and the proof, flags that break the twist, and the "?" of a lucky guess. */
export interface Marks { role?: ReadonlyMap<number, 'why' | 'safe' | 'mine'>; proof?: ReadonlyMap<number, number>; bad?: ReadonlySet<number>; lucky?: number | null; /** Drawn as pressed and held: How to play's ghost hand. */ held?: number | null }
export interface MinesActs { tap(i: number): void; long(i: number): void; flagKey(i: number): void; chord(i: number): void }
/** The page plays by the rules first, and then tells the garden what happened. */
export interface MinesHandle { play(seen: Seen, tell: Tell): void; /** Another board, or another moment of this one. */ reset(seen: Seen): void }

const nameOf = (c: SeenCell) => (c.s === 'open' ? (c.n ? `${c.n}${c.done ? ', done' : ''}` : 'empty') : c.s === 'flag' ? 'flagged' : c.s === 'boom' || c.s === 'mine' ? 'mine' : c.s === 'candy' ? 'candy' : 'hidden')
const NONE: Marks = {}

/**
 * The board of Mines: a mole's garden in 3D (minesGarden.ts), or a flat one
 * (minesDrawn.ts) where 3D can't be shown and while it is on its way, with a
 * real button over every cell. The page and How to play both use it.
 */
export default function MinesStage({ seen, ref, marks = NONE, acts, onHear, held = false, aim, label, className = '' }: {
  seen: Seen; ref?: Ref<MinesHandle>; marks?: Marks
  /** Without them there is nothing to press: How to play. */
  acts?: MinesActs; onHear?: (h: Heard) => void; held?: boolean; aim?: (i: number) => (el: HTMLElement | null) => void; label: string; className?: string
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', now = useRef(seen), still = useRef(held), hear = useRef(onHear), [late, setLate] = useState(false)
  const { canvas, show: deep, live, failed } = useBuddies((_, m) => new m.MinesGarden(now.current), { now: true, dark, held, also: garden })
  const flat = !live && (failed || late), [drawn] = useState(() => new MinesDrawn(seen)), stand = useRef<MinesDrawn | null>(null), plain = useShow(stand, still)
  /** The one you see. Only that one is told what happens, and only that one is heard. */
  const show: MinesShow = live && deep ? deep : drawn, on = useRef(show)
  useLayoutEffect(() => { still.current = held; hear.current = onHear; stand.current = flat ? drawn : null; drawn.dark = dark; drawn.calm = calm })
  useEffect(() => {
    // The other garden takes over: the same board, as it is now.
    if (on.current !== show) { show.reset(now.current); on.current = show }
    show.on(h => { hear.current?.(h) })
    return () => { show.on(() => {}) }
  }, [show])
  useImperativeHandle(ref, () => ({ play(s, t) { now.current = s; on.current.play(s, t) }, reset(s) { now.current = s; on.current.reset(s) } }), [])
  useEffect(() => { if (held) return; const t = window.setTimeout(() => { setLate(true) }, WAIT_MS); return () => { clearTimeout(t) } }, [held])
  const lean = (x: number, y: number) => { if (!calm) deep?.lean(x, y) }, tilt = useTilt(at => { lean(at?.x ?? 0, at?.y ?? 0) }, calm || !acts), box = useRef<HTMLDivElement>(null)
  const { w, h } = seen, r = rectOf(w, h)
  return (
    <div className={`relative mx-auto w-full select-none ${className}`}>
      <div ref={box} className="relative overflow-hidden rounded-[28px] shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: ASPECT, background: dark ? '#62854a' : '#a6d870' }}
        onPointerMove={acts && (e => { const b = box.current?.getBoundingClientRect(); if (b && e.pointerType === 'mouse') lean(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2) })} onPointerLeave={acts && (e => { if (e.pointerType === 'mouse') lean(0, 0) })}>
        {/* The canvas stays put under the flat one, unseen, so the 3D garden can take over whenever it comes. */}
        {!failed && <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full ${live ? '' : 'opacity-0'}`} />}
        {flat && <canvas ref={plain} aria-hidden className="absolute inset-0 size-full" />}
        <div role={acts ? 'grid' : 'img'} aria-label={label} className="absolute" style={{ left: `${r.left}%`, top: `${r.top}%`, width: `${r.width}%`, height: `${r.height}%` }}>
          {seen.cells.map((c, i) => {
            const at = { left: `${((i % w) / w) * 100}%`, top: `${(Math.floor(i / w) / h) * 100}%`, width: `${100 / w}%`, height: `${100 / h}%` }
            return acts
              // Nobody can tap a board that isn't there yet.
              ? <Spot key={i} i={i} w={w} h={h} c={c} style={{ ...at, pointerEvents: live || flat ? undefined : 'none' }} marks={marks} acts={acts} onTouch={d => { on.current.touch(d ? i : -1) }} onPoint={o => { on.current.point(o ? i : -1) }} />
              : <span key={i} ref={aim?.(i)} className="pointer-events-none absolute" style={at}><Over i={i} marks={marks} ring={marks.held === i} /></span>
          })}
        </div>
      </div>
      {acts && tilt.can && <button type="button" aria-pressed={tilt.on} onClick={() => { sfx.tap(); void tilt.toggle() }} className={`absolute -bottom-3 right-2 z-10 min-h-9 rounded-full border-2 border-line px-3 font-display text-sm font-bold shadow-[0_3px_0_var(--color-side)] ${tilt.on ? 'bg-violet text-white' : 'bg-card text-ink'}`}><span role="status">{tilt.refused ? 'Your phone said no' : 'Tilt'}</span></button>}
    </div>
  )
}

/** What the page says over a cell. Everything here comes from the player's own moves, or from a hint they asked for. */
function Over({ i, marks, ring }: { i: number; marks: Marks; ring: boolean }) {
  const calm = !!useReducedMotion()
  return (
    <span aria-hidden className="pointer-events-none absolute inset-[5%]">
      {marks.bad?.has(i) && <motion.span className="absolute inset-0 rounded-xl" style={{ boxShadow: 'inset 0 0 0 3px #ff6b6b' }} animate={calm ? {} : { rotate: [0, -5, 5, -3, 0] }} transition={{ repeat: Infinity, duration: 0.5, repeatDelay: 0.6 }} />}
      {ring && <svg viewBox="0 0 40 40" className="absolute inset-0 size-full -rotate-90">
        <circle cx={20} cy={20} r={15} fill="none" stroke="#2a1f5c" strokeOpacity={0.25} strokeWidth={5.5} />
        <motion.circle cx={20} cy={20} r={15} fill="none" stroke="#fff" strokeWidth={3.5} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: HOLD_MS / 1000, ease: 'linear' }} />
      </svg>}
      <AnimatePresence>{marks.lucky === i && <motion.span key="q" className="absolute left-1/2 top-0 z-30 grid size-7 -translate-x-1/2 place-items-center rounded-full bg-sun font-display text-base font-bold text-deep shadow-[0_3px_0_#d99a00]"
        initial={calm ? { opacity: 0 } : { y: 6, scale: 0 }} animate={calm ? { opacity: 1 } : { y: -16, scale: 1, rotate: [0, -12, 12, 0] }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 14, delay: 0.25, rotate: { duration: 0.5, delay: 0.3 } }}>?</motion.span>}</AnimatePresence>
      <Glow role={marks.role?.get(i) ?? null} /><ProofNum n={marks.proof?.get(i) ?? null} />
    </span>
  )
}

/** One real button over each cell. It looks and feels the same wherever the bombs are, because it is only told what you can see. */
function Spot({ i, w, h, c, style, marks, acts, onTouch, onPoint }: { i: number; w: number; h: number; c: SeenCell; style: CSSProperties; marks: Marks; acts: MinesActs; onTouch: (down: boolean) => void; onPoint: (on: boolean) => void }) {
  const shut = c.s === 'closed' || c.s === 'flag', { holding, handlers } = usePress(() => { if (c.s === 'open') acts.chord(i); else acts.tap(i) }, () => { acts.long(i) }, shut)
  const onKeyDown = (e: KeyboardEvent) => { keyNav(e, i, w, h, () => { acts.flagKey(i) }) }
  return (
    <button type="button" data-mine-cell={i} aria-label={nameOf(c)} style={style} onClick={handlers.onClick} onContextMenu={handlers.onContextMenu} onKeyDown={onKeyDown}
      onPointerDown={e => { handlers.onPointerDown(e); if (e.button === 0) onTouch(true) }} onPointerUp={() => { handlers.onPointerUp(); onTouch(false) }} onPointerCancel={() => { handlers.onPointerCancel(); onTouch(false) }}
      onPointerEnter={e => { if (e.pointerType === 'mouse') onPoint(true) }} onPointerLeave={() => { handlers.onPointerLeave(); onTouch(false); onPoint(false) }} onFocus={() => { onPoint(true) }} onBlur={() => { onPoint(false) }}
      className="absolute touch-manipulation rounded-xl outline-none focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-violet">
      <Over i={i} marks={marks} ring={holding && shut} />
    </button>
  )
}
