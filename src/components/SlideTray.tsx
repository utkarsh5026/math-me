import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useBuddies } from './buddies/useBuddies'
import SlideFlat, { labelOf, type BoardProps } from './SlideFlat'
import { mayPlay } from './show/stage'
import type { SlideShow, SlideView } from './slideShow'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import bin from './slideTray.bin?url'
import wood from './slide-wood.webp'
import grain from './slide-grain.webp'

/** The 3D tray's own code, models and wood, fetched with Pi the first time somebody plays. */
const tray = async () => {
  const [show, print] = await Promise.all([import('./slideShow'), import('./slidePrint'), import('./buddies/painter').then(p => Promise.all([p.loadModels(bin, true), p.loadPicture('wood', wood), p.loadPicture('grain', grain)]))])
  return { ...show, ...print }
}
/** How long the empty table is shown while the tray is fetched. After that you can play on the flat board until it comes. */
const WAIT_MS = 1500

/**
 * Slide's board on the page: the 3D toy tray (slideShow.ts), or the flat one
 * where 3D can't be shown, over the same game. Tap or drag a block in line
 * with the gap, or swipe. For keys and screen readers every block is also a
 * button. `held` stops the clock (How to play is open on top).
 */
export default function SlideTray({ held, onLive, ...p }: BoardProps & { held: boolean; /** The 3D tray is showing, or not. */ onLive: (on: boolean) => void }) {
  const { game: g, fx, solved, newBest, peek, onMove, onSwipe, onOver } = p, dark = useTheme() === 'dark', maths = g.set === 'maths', [late, setLate] = useState(false)
  const view: SlideView = { id: g.id, n: g.n, board: g.board, moves: g.moves, tells: !maths || peek, sums: maths, newBest }
  const { canvas, show, live, failed } = useBuddies((_, m) => { const s = new m.SlideShow(view); return Object.assign(s, { print: m.printSums }) }, { now: true, dark, held, also: tray })
  const flat = !live && (failed || late)
  useEffect(() => { if (held) return; const t = window.setTimeout(() => { setLate(true) }, WAIT_MS); return () => { clearTimeout(t) } }, [held])
  useEffect(() => { onLive(live); return () => { onLive(false) } })
  // The sums are printed first, so a block never shows the last game's.
  const { id, n, sums } = g
  useEffect(() => {
    if (!show || !maths) return
    let on = true
    void show.print(n, sums, peek, () => !on).then(() => { if (on) show.wake() })
    return () => { on = false }
  }, [show, maths, id, n, sums, peek])
  useEffect(() => { show?.show(view) })
  useEffect(() => { if (show && fx.shake) show.refuse(fx.shake) }, [show, fx])
  useEffect(() => {
    if (!show) return
    show.onTry = pos => { onMove(pos) }; show.onOver = onOver
  })
  useEffect(() => {
    if (!show) return
    let last = 0
    show.on = (what, tone, k) => {
      if (!mayPlay()) return
      // Dealing drops a lot of blocks at once: one sound for every few is plenty.
      if (what === 'land') { const now = performance.now(); if (now - last < 40) return; last = now; sfx.slideTock(tone, k * 0.5, 0.8) }
      else if (what === 'knock') { sfx.slideTock(tone, k); if (k > 0.25) buzz(6) }
      else if (what === 'home') { sfx.slideHome(tone); buzz(10) }
      else if (what === 'hop') sfx.slideHop(tone); else if (what === 'scrape') sfx.slideScrape(); else sfx.slidePi(what === 'peep')
    }
    return () => { show.on = undefined }
  }, [show])

  const at = (e: PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const }
  return (
    <div role="group" aria-label={`Puzzle board, ${n} by ${n}. Tap or drag a block in line with the gap, use the arrow keys, or swipe.`} className="relative">
      {flat && <SlideFlat {...p} />}
      {/* The canvas stays put under the flat board, unseen, so the tray can take over whenever it comes. */}
      {!failed && (
        <div className={`w-full overflow-hidden rounded-2xl ${flat ? 'pointer-events-none absolute inset-0 opacity-0' : 'relative aspect-[12/13] max-h-[62dvh] min-h-64'}`} style={{ background: dark ? 'linear-gradient(#57407a, #6b5591)' : 'linear-gradient(#d5f3e8, #bfe9dc)' }}>
          <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full cursor-pointer touch-none ${live ? '' : 'opacity-0'}`}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); show?.press(...at(e), e.timeStamp) }}
            onPointerMove={e => { show?.drag(...at(e), e.timeStamp) }}
            onPointerUp={e => { const dir = show?.drop(...at(e)); if (dir) onSwipe(dir) }} onPointerCancel={() => { show?.cancel() }} />
          {live && show && !solved && <Keys show={show} g={g} onMove={onMove} />}
        </div>
      )}
    </div>
  )
}

/** Every block as a button lying over its picture, for a keyboard or a screen reader. Fingers go through to the canvas. */
function Keys({ show, g, onMove }: { show: SlideShow; g: BoardProps['game']; onMove: (pos: number) => void }) {
  const box = useRef<HTMLDivElement>(null), [aspect, setAspect] = useState(1)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => { if (el.clientHeight) setAspect(el.clientWidth / el.clientHeight) }); ro.observe(el)
    return () => { ro.disconnect() }
  }, [])
  return (
    <div ref={box} className="pointer-events-none absolute inset-0">
      {Array.from({ length: g.n * g.n - 1 }, (_, i) => i + 1).map(v => {
        const at = g.board.indexOf(v), [l, t, r, b] = show.boxOf(at, aspect).map(q => `${(q * 100).toFixed(2)}%`)
        return <button key={v} type="button" data-pos={at} aria-label={labelOf(g, v, at)} onClick={() => { onMove(at) }} className="absolute rounded-xl" style={{ left: l, top: t, width: `calc(${r} - ${l})`, height: `calc(${b} - ${t})` }} />
      })}
    </div>
  )
}
