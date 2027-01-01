import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, animate, motion } from 'motion/react'
import { PALETTE } from './ui'
import { Icon } from './icons'
import type { Axis, Move } from '../lib/wrap'

/**
 * Wrap drawn flat: the gumdrop critters and their hats, the board with its
 * belts and arrows, the small goal grid and the loop arrows of the reveal.
 * WrapStage.tsx shows this board where its 3D oasis can't be shown.
 */

export type Mood = 'idle' | 'home' | 'wow' | 'dizzy' | 'sleepy' | 'worried' | 'cheer'
/** What a gumdrop is saying. */
export interface Bubble { id: number; tile: number; text: string }
/** A line on the move, `off` squares further along than it really is. */
export interface Drag { axis: Axis; index: number; off: number }

export const NUB = 26
export const LOOP_COLOURS = ['#ff6b6b', '#7b61ff', '#22c493', '#d99a00', '#2a9fd6', '#d65a8a']
export const mod = (a: number, m: number) => ((a % m) + m) % m

/** The families, one per row: colour, hat and lines. Row 1 is sky, as in Slide. */
export const FAMILY = [
  { tone: PALETTE.sky, name: 'the Blubs', hat: 'bobble', row: 'Blubs, all home!' },
  { tone: PALETTE.pink, name: 'the Pinkies', hat: 'bow', row: 'Pinkies in a row!' },
  { tone: PALETTE.sun, name: 'the Sunnies', hat: 'sprout', row: 'Sunny side up!' },
  { tone: PALETTE.mint, name: 'the Minties', hat: 'cap', row: 'Fresh row, done!' },
  { tone: PALETTE.lilac, name: 'the Lilos', hat: 'curl', row: 'Lilos lined up!' },
] as const

/** The goal, small: rows in their family colours, numbered in reading order. */
export function Goal({ n }: { n: number }) {
  return (
    <span className="flex items-center gap-2 text-sm font-extrabold text-muted" aria-label={`Goal: gumdrops 1 to ${n * n} in reading order, one colour per row`}>
      Goal
      <span className="grid gap-[2px] rounded-md bg-soft p-[3px]" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} aria-hidden="true">
        {Array.from({ length: n * n }, (_, t) => (
          <i key={t} className="num grid place-items-center rounded-[3px] font-bold not-italic leading-none text-deep"
            style={{ width: n > 4 ? 8 : 11, height: n > 4 ? 8 : 11, fontSize: 7, background: FAMILY[Math.floor(t / n)].tone[0] }}>{n === 3 ? t + 1 : ''}</i>
        ))}
      </span>
    </span>
  )
}

export interface BoardProps {
  n: number; tiles: readonly number[]; drag: Drag | null; moods: Readonly<Record<number, Mood>>
  bubbles: readonly Bubble[]; shake: number; shine: { k: number; lines: string[] }
  loopsShown: number[][] | null; ring: Move | null; disabled: boolean; reduce: boolean;
  onDown?: (e: PointerEvent<HTMLDivElement>) => void; onMove?: (e: PointerEvent<HTMLDivElement>) => void; onUp?: (e: PointerEvent<HTMLDivElement>) => void
  onNub?: (axis: Axis, index: number, k: 1 | -1) => void
  /** Marks one arrow for something to point at (How to play's ghost hand). */
  nubRef?: (axis: Axis, index: number, k: 1 | -1) => ((el: HTMLButtonElement | null) => void) | undefined
}

/**
 * The board. Gumdrops sit at their cells; the dragged line is drawn three
 * times over, so a gumdrop sliding off one edge is already sliding in at the
 * other, and the board clips the rest. Chevrons at both ends of every line.
 */
export function BoardView({ n, tiles, drag, moods, bubbles, shake, shine, loopsShown, ring, disabled, reduce, onDown, onMove, onUp, onNub, nubRef }: BoardProps) {
  const [w, setW] = useState(0)
  const boardEl = useRef<HTMLDivElement>(null)
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const set = () => setW(el.clientWidth)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const cell = w / n, N = w
  // Now and then somebody blinks.
  const [blink, setBlink] = useState<number | null>(null)
  useEffect(() => {
    if (reduce) return
    let t = 0; const id = window.setInterval(() => { setBlink(Math.floor(Math.random() * n * n)); t = window.setTimeout(() => setBlink(null), 140) }, 1300)
    return () => { clearInterval(id); clearTimeout(t) }
  }, [n, reduce])
  useEffect(() => {
    if (!shake || !boardEl.current || reduce) return
    animate(boardEl.current, { x: [0, -9, 9, -6, 6, 0] }, { duration: 0.4 })
  }, [shake, reduce])

  const pieces: { key: string; tile: number; x: number; y: number; moving: boolean }[] = []
  if (w > 0) {
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (drag && (drag.axis === 'row' ? r === drag.index : c === drag.index)) continue
      const t = tiles[r * n + c]
      pieces.push({ key: `t${t}`, tile: t, x: c * cell, y: r * cell, moving: false })
    }
    if (drag) {
      const off = mod(drag.off * cell, N)
      for (let k = -n - 1; k <= 2 * n; k++) {
        const along = k * cell + off - N
        if (along < -cell || along > w) continue
        const i = mod(k - n, n), t = drag.axis === 'row' ? tiles[drag.index * n + i] : tiles[i * n + drag.index]
        pieces.push({ key: `d${k}`, tile: t, x: drag.axis === 'row' ? along : drag.index * cell, y: drag.axis === 'row' ? drag.index * cell : along, moving: true })
      }
    }
  }
  const dir = drag ? Math.sign(drag.off) : 0
  const look = drag ? (drag.axis === 'row' ? { x: dir, y: 0 } : { x: 0, y: dir }) : null
  const at = (tile: number) => tiles.indexOf(tile)

  return (
    <div className="relative mx-auto w-full max-w-[460px]" style={{ padding: NUB + 4 }}>
      {onNub && w > 0 && Array.from({ length: n }, (_, i) => (['row', 'col'] as const).flatMap(axis => ([-1, 1] as const).map(k => {
        const along = NUB + 4 + i * cell + cell * 0.2, len = cell * 0.6
        const style = axis === 'row'
          ? { top: along, height: len, width: NUB, [k < 0 ? 'left' : 'right']: 0 }
          : { left: along, width: len, height: NUB, [k < 0 ? 'top' : 'bottom']: 0 }
        const word = axis === 'row' ? (k < 0 ? 'left' : 'right') : (k < 0 ? 'up' : 'down')
        const rot = axis === 'row' ? (k < 0 ? '' : 'rotate-180') : (k < 0 ? 'rotate-90' : '-rotate-90')
        const ringed = ring?.axis === axis && ring.index === i && ring.k === k
        return (
          <motion.button key={`${axis}${i}${k}`} ref={nubRef?.(axis, i, k)} type="button" disabled={disabled} aria-label={`Slide ${axis === 'row' ? 'row' : 'column'} ${i + 1} ${word}`}
            onClick={() => onNub(axis, i, k)} whileTap={{ scale: 0.85 }}
            className="absolute grid place-items-center rounded-full bg-card text-muted shadow-[0_3px_0_var(--color-side)] hover:text-ink disabled:opacity-40" style={style}>
            {ringed && <motion.span aria-hidden="true" className="absolute -inset-1.5 rounded-full border-[3px] border-sun" animate={reduce ? undefined : { scale: [1, 1.18, 1], opacity: [1, 0.55, 1] }} transition={{ duration: 0.9, repeat: Infinity }} />}
            <Icon name="back" size={16} className={rot} />
          </motion.button>
        )
      })))}

      <div ref={boardEl} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        role="group" aria-label={`Wrap board, ${n} by ${n}. Drag a row or column, or use the arrow buttons at its ends. Gumdrops that leave one edge come back on the other.`}
        className="relative aspect-square w-full touch-none select-none overflow-hidden rounded-3xl bg-soft shadow-[inset_0_3px_0_var(--color-side)]">
        <div ref={measure} className="absolute inset-0">
          {/* the belts the gumdrops ride on */}
          {w > 0 && Array.from({ length: n }, (_, i) => (
            <div key={i} className="absolute left-1.5 right-1.5 rounded-full bg-line/70" style={{ top: i * cell + cell * 0.76, height: Math.max(4, cell * 0.11) }} />
          ))}
          {pieces.map(p => {
            const t = p.tile, home = !p.moving && tiles[t] === t
            const cur = at(t), hr = Math.floor(t / n), hc = t % n, r = Math.floor(cur / n), c = cur % n
            const m: Mood = moods[t] ?? (home ? 'home' : 'idle')
            const gaze = p.moving && look ? look : { x: Math.sign(hc - c), y: Math.sign(hr - r) }
            return (
              <div key={p.key} className="absolute left-0 top-0" style={{ width: cell, height: cell, transform: `translate(${p.x}px, ${p.y}px)` }}>
                <Gum tile={t} n={n} size={cell} mood={p.moving ? (m === 'idle' || m === 'home' ? 'wow' : m) : m} gaze={gaze} blink={blink === t}
                  lean={p.moving ? -dir : 0} breathe={home && !reduce} hops={m === 'cheer' && !p.moving && !reduce} />
              </div>
            )
          })}
          {/* a row or column clicking into place: a shine sweeps along it */}
          {shine.lines.map(l => {
            const row = l.startsWith('row'), i = Number(l.slice(3))
            return (
              <div key={`${shine.k}-${l}`} aria-hidden="true" className="pointer-events-none absolute z-20 overflow-hidden rounded-2xl"
                style={row ? { top: i * cell, left: 0, width: N, height: cell } : { left: i * cell, top: 0, width: cell, height: N }}>
                <motion.div className={row ? 'h-full w-1/2' : 'h-1/2 w-full'} style={{ background: `linear-gradient(${row ? 100 : 190}deg, transparent, rgba(255,255,255,.85), transparent)` }}
                  initial={row ? { x: '-100%' } : { y: '-100%' }} animate={row ? { x: '220%' } : { y: '220%' }} transition={{ duration: 0.6, delay: 0.1, ease: 'easeOut' }} />
              </div>
            )
          })}
          {loopsShown && w > 0 && <LoopArrows loops={loopsShown} tiles={tiles} n={n} cell={cell} />}
        </div>
      </div>

      {/* speech bubbles sit outside the clipped board so they can poke over its edge */}
      <div aria-live="polite" className="pointer-events-none absolute z-30" style={{ inset: NUB + 4 }}>
        <AnimatePresence>
          {w > 0 && bubbles.map(bb => {
            const p = at(bb.tile), r = Math.floor(p / n), c = p % n, below = r === 0
            const x = c === 0 ? '0%' : c === n - 1 ? '-100%' : '-50%'
            return (
              <motion.span key={bb.id} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
                transition={{ type: 'spring', stiffness: 600, damping: 22 }}
                className="absolute whitespace-nowrap rounded-xl bg-card px-2 py-1 font-display text-[13px] font-semibold text-ink shadow-[0_3px_0_var(--color-side)]"
                style={{ left: c === 0 ? c * cell + 4 : c === n - 1 ? (c + 1) * cell - 4 : (c + 0.5) * cell, top: below ? (r + 1) * cell - 4 : r * cell + 2, translate: `${x} ${below ? '0' : '-100%'}`, transformOrigin: below ? 'top' : 'bottom' }}>
                <span className="sr-only">Gumdrop {bb.tile + 1}: </span>{bb.text}
              </motion.span>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}

/**
 * One gumdrop: a squishy drop in its family colour with a hat, a face and its
 * number on its belly. Its eyes look towards home (or the way it's riding);
 * at home it smiles with happy eyes and gently breathes.
 */
export function Gum({ tile, n, size, mood, gaze, blink, lean, breathe, hops }: {
  tile: number; n: number; size: number; mood: Mood; gaze: { x: number; y: number }; blink: boolean; lean: number; breathe: boolean
  /** Jumping for joy, one after another along the line. */
  hops: boolean
}) {
  const fam = FAMILY[Math.floor(tile / n) % FAMILY.length], [face, side, ink] = fam.tone
  const len = Math.hypot(gaze.x, gaze.y) || 1, px = (gaze.x / len) * 4, py = (gaze.y / len) * 4
  const ln = { fill: 'none', stroke: ink, strokeWidth: 4.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const closed = blink || mood === 'sleepy'
  return (
    <motion.div className="relative h-full w-full" style={{ padding: size * 0.05 }} animate={{ y: hops ? [0, size * -0.26, 0, size * -0.06, 0] : 0 }} transition={hops ? { duration: 0.42, delay: (Math.floor(tile / n) + (tile % n)) * 0.07, ease: 'easeOut' } : { duration: 0 }}>
      <motion.div className="relative h-full w-full" style={{ transformOrigin: '50% 90%' }}
        animate={{ rotate: lean * 8, scale: breathe ? [1, 1.035, 1] : 1 }}
        transition={breathe ? { scale: { duration: 2.2, repeat: Infinity, delay: (tile % 7) * 0.3 }, rotate: { type: 'spring', stiffness: 400, damping: 18 } } : { type: 'spring', stiffness: 400, damping: 18 }}>
        <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden="true">
          <Hat kind={fam.hat} side={side} />
          <path d="M14 88 Q8 30 50 12 Q92 30 86 88 Q50 98 14 88z" fill={side} transform="translate(0 5)" />
          <path d="M14 88 Q8 30 50 12 Q92 30 86 88 Q50 98 14 88z" fill={face} />
          <ellipse cx="35" cy="30" rx="10" ry="6" fill="#fff" opacity=".45" />
          {(mood === 'home' || mood === 'cheer') && <><ellipse cx="25" cy="62" rx="7" ry="4" fill="#ff6b8b" opacity=".35" /><ellipse cx="75" cy="62" rx="7" ry="4" fill="#ff6b8b" opacity=".35" /></>}
          {/* eyes */}
          {mood === 'home' || mood === 'cheer' ? <path d="M27 51 q8 -9 16 0M57 51 q8 -9 16 0" {...ln} />
            : mood === 'dizzy' ? <path d="M29 44l12 12M41 44l-12 12M59 44l12 12M71 44l-12 12" {...ln} />
            : closed ? <path d="M27 50h16M57 50h16" {...ln} />
            : <>
              <circle cx="35" cy="50" r={mood === 'wow' ? 11 : 9.5} fill="#fff" /><circle cx="65" cy="50" r={mood === 'wow' ? 11 : 9.5} fill="#fff" />
              <circle cx={35 + px} cy={50 + py} r="4.8" fill={ink} /><circle cx={65 + px} cy={50 + py} r="4.8" fill={ink} />
              <circle cx={36.5 + px} cy={48 + py} r="1.5" fill="#fff" /><circle cx={66.5 + px} cy={48 + py} r="1.5" fill="#fff" />
            </>}
          {mood === 'worried' && <path d="M26 37l13 4M74 37l-13 4" {...ln} />}
          {/* mouth */}
          {mood === 'cheer' ? <path d="M38 63h24q-2 13 -12 13t-12 -13z" fill={ink} />
            : mood === 'wow' ? <ellipse cx="50" cy="68" rx="5" ry="6" fill={ink} />
            : mood === 'worried' ? <path d="M42 70q8 -6 16 0" {...ln} />
            : mood === 'dizzy' ? <path d="M38 68q3 -3 6 0t6 0t6 0t6 0" {...ln} />
            : mood === 'sleepy' ? <ellipse cx="50" cy="68" rx="3" ry="2.5" fill={ink} />
            : mood === 'home' ? <path d="M40 64q10 10 20 0" {...ln} />
            : <path d="M43 66q7 5 14 0" {...ln} />}
        </svg>
        {size > 40 && <span className="num absolute bottom-[7%] left-1/2 -translate-x-1/2 rounded-full bg-white/85 px-1.5 font-bold leading-4 text-deep" style={{ fontSize: size > 70 ? 13 : 11 }}>{tile + 1}</span>}
      </motion.div>
    </motion.div>
  )
}

/** Each family's hat, so rows can be told apart without colour too. */
export function Hat({ kind, side }: { kind: string; side: string }) {
  switch (kind) {
    case 'bobble': return <><path d="M50 14 V3" stroke={side} strokeWidth="4" strokeLinecap="round" /><circle cx="50" cy="3" r="6" fill={side} /></>
    case 'bow': return <path d="M50 15 L36 6 L36 22 Z M50 15 L64 6 L64 22 Z" fill={side} stroke={side} strokeWidth="3" strokeLinejoin="round" />
    case 'sprout': return <><path d="M50 15 V6" stroke="#138a66" strokeWidth="4" strokeLinecap="round" /><path d="M50 7 q-12 -8 -16 2 q10 4 16 -2z M50 7 q12 -8 16 2 q-10 4 -16 -2z" fill="#22c493" /></>
    case 'cap': return <><path d="M30 22 Q50 2 70 22 Z" fill={side} /><path d="M64 20 h18" stroke={side} strokeWidth="5" strokeLinecap="round" /></>
    default: return <path d="M50 15 q-10 -10 0 -12 q8 2 2 8" fill="none" stroke={side} strokeWidth="4" strokeLinecap="round" />
  }
}

/** Arrows from each gumdrop not at home to its home cell, coloured by loop. */
export function LoopArrows({ loops: ls, tiles, n, cell }: { loops: number[][]; tiles: readonly number[]; n: number; cell: number }) {
  const c = (p: number) => [(p % n) * cell + cell / 2, Math.floor(p / n) * cell + cell / 2]
  return (
    <svg className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible" aria-hidden="true">
      <defs>{LOOP_COLOURS.map((col, i) => (
        <marker key={i} id={`wrap-arrow-${i}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill={col} /></marker>
      ))}</defs>
      {ls.map((loop, li) => loop.map((from, k) => {
        const [x1, y1] = c(from), [x2, y2] = c(tiles[from])
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1
        const bend = 0.18 * len, mx = (x1 + x2) / 2 - (dy / len) * bend, my = (y1 + y2) / 2 + (dx / len) * bend
        const s = cell * 0.28, col = LOOP_COLOURS[li % LOOP_COLOURS.length]
        return (
          <motion.path key={`${li}-${k}`} d={`M${x1 + (dx / len) * s} ${y1 + (dy / len) * s} Q${mx} ${my} ${x2 - (dx / len) * s} ${y2 - (dy / len) * s}`}
            fill="none" stroke={col} strokeWidth={Math.max(3, cell * 0.06)} strokeLinecap="round" markerEnd={`url(#wrap-arrow-${li % LOOP_COLOURS.length})`}
            initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ delay: 0.2 + li * 0.5 + k * 0.08, duration: 0.35 }}
            style={{ filter: 'drop-shadow(0 1.5px 0 rgba(255,255,255,.9))' }} />
        )
      }))}
    </svg>
  )
}
