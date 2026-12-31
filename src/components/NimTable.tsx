import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { LayoutGroup, useReducedMotion } from 'motion/react'
import { BuddyFace } from './buddies/Buddy'
import { FACES } from './buddies/faces'
import { useBuddies } from './buddies/useBuddies'
import { Bowl, Tower, towerHeight } from './NimPieces'
import { mayPlay } from './show/stage'
import { LEVEL } from '../lib/nim'
import type { NimDuel, Pick } from '../lib/nimDuel'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import bin from './nimTable.bin?url'

/** The 3D table's own code and models, fetched with Pi and Ip the first time somebody plays. */
const table = () => Promise.all([import('./nimShow'), import('./buddies/painter').then(m => m.loadModels(bin, true))]).then(([m]) => m)
/** How long the empty table is shown while the 3D one is fetched. After that you can play on the flat one until it comes. */
const WAIT_MS = 1500

/**
 * A duel of Nim on the page: the 3D table (nimShow.ts), or the flat one where
 * 3D can't be shown, over the same duel. Press a macaron and it lifts with
 * everything above it; slide to change your mind, let go to take them. For
 * keys and screen readers every macaron is also a button. `held` stops the
 * clock (How to play is open on top).
 */
export default function NimTable({ duel, held, onTap }: { duel: NimDuel; held: boolean; onTap?: () => void }) {
  const dark = useTheme() === 'dark', calm = !!useReducedMotion(), [, redraw] = useState(0), [late, setLate] = useState(false)
  const { canvas, show, live, failed } = useBuddies((_, m) => new m.NimShow(duel), { now: true, dark, held, also: table })
  useEffect(() => { duel.calm = calm }, [duel, calm])
  useEffect(() => duel.on(() => { redraw(n => n + 1) }), [duel])
  useEffect(() => { if (held) return; const t = window.setTimeout(() => { setLate(true) }, WAIT_MS); return () => { clearTimeout(t) } }, [held])
  // The duel keeps its own time, whichever table shows it.
  useEffect(() => {
    if (held) return
    let raf = 0, last = 0
    const tick = (t: number) => { raf = requestAnimationFrame(tick); duel.update(last ? Math.min(0.05, (t - last) / 1000) : 0); last = t }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf) }
  }, [duel, held])
  useEffect(() => {
    if (!show) return
    let last = 0
    // A handful landing at once is a rattle, not a wall of noise.
    show.on = (what, n) => {
      if (!mayPlay()) return
      if (what === 'clack') { const now = performance.now(); if (now - last < 45) return; last = now; sfx.nimClack(n) }
      else if (what === 'hop') sfx.nimHop(); else if (what === 'squish') sfx.squish(); else { sfx.nimClack(2); buzz(12) }
    }
    return () => { show.on = undefined; show.close() }
  }, [show])

  const flat = !live && (failed || late), over = duel.phase === 'won' || duel.phase === 'lost'
  const at = (e: PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width / r.height] as const }
  return (
    <div className="relative" onClick={over ? onTap : undefined}>
      {flat && <Flat duel={duel} />}
      {/* The canvas stays put under the flat table, unseen, so the 3D one can take over whenever it comes. */}
      {!failed && (
        <div className={`w-full overflow-hidden rounded-[28px] ${flat ? 'pointer-events-none absolute inset-0 opacity-0' : 'relative h-[min(56dvh,30rem)] min-h-72'}`} style={{ background: dark ? 'linear-gradient(#4b3a72, #a37196)' : 'linear-gradient(#cfeaff, #ffe9ee)' }}>
          <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full cursor-pointer touch-none ${live ? '' : 'opacity-0'}`}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); show?.down(...at(e)) }}
            onPointerMove={e => { if (e.pointerType === 'mouse' && !e.buttons) show?.hover(...at(e)); else show?.move(...at(e)) }}
            onPointerUp={() => show?.up()} onPointerCancel={() => show?.cancel()} onPointerLeave={() => show?.leave()} />
          <p className={`pointer-events-none absolute top-3 max-w-[37%] rounded-2xl bg-white px-3 py-2 font-display font-bold leading-tight text-deep shadow-lg ${show?.left ? 'right-3 rounded-bl-md' : 'left-3 rounded-br-md'}`} aria-hidden>{duel.say}</p>
        </div>
      )}
      {duel.tip && <p role="status" className={`pointer-events-none rounded-2xl rounded-tl-md bg-violet px-3 py-2 font-display font-bold leading-tight text-white shadow-lg ${flat ? 'mt-3' : 'absolute bottom-3 left-3 max-w-[48%]'}`}>{duel.tip}</p>}
      <Keys duel={duel} />
      <p className="sr-only" aria-live="polite">{duel.note || duel.say}</p>
    </div>
  )
}

/** Every macaron as a button, for a keyboard or a screen reader. Tab gets you in; the arrow keys walk the towers. */
function Keys({ duel }: { duel: NimDuel }) {
  const refs = useRef(new Map<string, HTMLButtonElement>()), [at, setAt] = useState<Pick>({ heap: 0, from: 0 }), { heaps } = duel, yours = duel.phase === 'you'
  // One of them takes the Tab key: where you were, or the nearest that is left.
  const heap = heaps[at.heap] ? at.heap : heaps.findIndex(n => n > 0), stop: Pick = { heap, from: Math.min(at.from, (heaps[heap] ?? 1) - 1) }
  const key = (e: KeyboardEvent, p: Pick) => {
    const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Partial<Record<string, readonly [number, number]>>)[e.key]
    if (e.key === 'Escape') { duel.point(null); return }
    if (!step) return
    e.preventDefault()
    const live = heaps.flatMap((n, i) => (n ? [i] : [])), to = live[(live.indexOf(p.heap) + step[0] + live.length) % live.length], from = Math.max(0, Math.min(heaps[to] - 1, p.from + step[1]))
    refs.current.get(`${to}-${from}`)?.focus()
  }
  return (
    <div className="sr-only" role="group" aria-label={`Heaps: ${heaps.join(', ')}. Arrow keys move, Enter takes.`}>
      {heaps.flatMap((n, h) => Array.from({ length: n }, (_, i) => (
        <button key={`${h}-${i}`} type="button" ref={el => { if (el) refs.current.set(`${h}-${i}`, el); else refs.current.delete(`${h}-${i}`) }} tabIndex={stop.heap === h && stop.from === i ? 0 : -1} aria-disabled={!yours}
          onFocus={() => { setAt({ heap: h, from: i }); duel.point({ heap: h, from: i }) }} onBlur={() => { duel.point(null) }} onKeyDown={e => { key(e, { heap: h, from: i }) }} onClick={() => { duel.play({ heap: h, from: i }) }}>
          {`Heap ${h + 1}: take ${n - i} ${n - i === 1 ? 'macaron' : 'macarons'}, leaving ${i}`}
        </button>
      )))}
    </div>
  )
}

/** The same duel without 3D. */
function Flat({ duel }: { duel: NimDuel }) {
  const { heaps, aim, hint, bowls, batch } = duel, size = heaps.length > 3 ? 50 : 66, face = FACES.find(f => f === duel.ip) ?? (duel.ip === 'fume' ? 'cross' : 'wait'), moved = batch.length ? Number(batch[0].split('-')[0]) : -1
  return (
    <div className="rounded-[28px] bg-card p-4">
      <LayoutGroup>
        <div className="flex items-center gap-3">
          <BuddyFace who="ip" feel={face} size={84} />
          <div className="flex-1 rounded-2xl bg-soft px-3 py-2 font-bold" aria-hidden>{duel.say}</div>
        </div>
        <div className="ml-auto mt-3 w-1/2"><Bowl ids={bowls[1]} label="Ip's bowl" batch={batch} size={size} /></div>
        <div className={`mt-4 flex items-end justify-center ${heaps.length > 3 ? 'gap-4' : 'gap-7'}`}>
          {heaps.map((n, h) => (
            <Tower key={h} heap={h} ids={Array.from({ length: n }, (_, i) => `${h}-${i}`)} size={size} height={towerHeight(LEVEL[duel.level].max, size)} disabled={duel.phase !== 'you'} popped={moved === h} deaf
              lit={i => aim?.heap === h && i >= aim.from} taker={aim ? (aim.who ? 'pi' : 'you') : null} coach={!aim && hint?.heap === h ? hint.from : null}
              onLeave={() => { duel.point(null) }} onHover={i => { duel.point({ heap: h, from: i }) }} onTap={i => { duel.play({ heap: h, from: i }) }} />
          ))}
        </div>
        <div className="mt-3 w-1/2"><Bowl ids={bowls[0]} label="Your bowl" batch={batch} size={size} /></div>
      </LayoutGroup>
    </div>
  )
}
