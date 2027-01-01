import { useEffect, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { XyloStage, type KeyHit, type Said } from './BeatPieces'
import { buddies } from './buddies/load'
import { useBuddies } from './buddies/useBuddies'
import type { BeatRun } from '../lib/beatRun'
import { useTheme } from '../lib/theme'
import bin from './beatPier.bin?url'
import sky from './beatSky.webp?url'

/** The pier's own code, models and sky. Nothing is fetched where 3D can't be shown. */
const pier = async () => {
  if (!await buddies()) return null
  const [m] = await Promise.all([import('./beatShow'), import('./buddies/painter').then(p => Promise.all([p.loadModels(bin, true), p.loadPicture('beatSky', sky)]))])
  return m
}
/** Fetches the pier while somebody is still picking a track, so the song needn't wait for it. */
export const fetchPier = () => { void pier().catch(() => {}) }
/** How long a song waits for the pier. After that it's played on the flat lanes to the end: the picture never changes under your fingers. */
const WAIT_MS = 2500

export type Way = 'pier' | 'flat'
interface Props {
  run: BeatRun; keys: KeyHit[]; said: Said | null
  onTap: (lane: number) => void
  /** Called once, when it is settled which picture this song gets. The clock can start then. */
  onReady?: (way: Way) => void
  aim?: (lane: number) => (el: HTMLElement | null) => void
  /** The height in pixels, and a Tailwind one for the pier where it can have more. */
  height: number; tall?: string; children?: ReactNode
}

/**
 * Beat Tables' stage: the pier in 3D (beatShow.ts), or three flat lanes where
 * 3D can't be shown, when it is too slow to arrive and with reduced motion.
 * Both show the same run. The page and How to play both use it.
 */
export default function BeatStage(p: Props) {
  const calm = !!useReducedMotion(), [way, setWay] = useState<Way | null>(calm ? 'flat' : null), ready = useRef(p.onReady)
  const settle = (w: Way) => { setWay(v => v ?? w) }
  useLayoutEffect(() => { ready.current = p.onReady })
  useEffect(() => { if (way) { ready.current?.(way); return } const t = window.setTimeout(() => { settle('flat') }, WAIT_MS); return () => { clearTimeout(t) } }, [way])
  return <div className="relative select-none">{way === 'flat' ? <Flat {...p} calm={calm} /> : <Pier {...p} onLive={() => { settle('pier') }} onFail={() => { settle('flat') }} />}{p.children}</div>
}

function Flat({ run, keys, said, onTap, aim, height, calm }: Props & { calm: boolean }) {
  const [, tick] = useReducer((n: number) => n + 1, 0)
  useEffect(() => { let id = 0; const go = () => { tick(); id = requestAnimationFrame(go) }; id = requestAnimationFrame(go); return () => { cancelAnimationFrame(id) } }, [])
  const rows = run.rows.map((r, i) => ({ i, y: run.along(i), opts: r.opts, lane: r.lane, mark: run.marks[i], hitLane: run.lanes[i] })).filter(r => r.y > -0.15 && r.y < 1.3)
  return <XyloStage rows={rows} keys={keys} said={said} onTap={onTap} reduce={calm} height={height} aim={aim} />
}

function Pier({ run, said, onTap, aim, height, tall = '', onLive, onFail }: Props & { onLive: () => void; onFail: () => void }) {
  const dark = useTheme() === 'dark', { canvas, show, live, failed } = useBuddies((_, m) => m ? new m.BeatShow(run) : null!, { now: true, dark, also: pier })
  useEffect(() => show ? run.on(e => { show.hear(e) }) : undefined, [show, run])
  useEffect(() => { if (live) onLive(); else if (failed) onFail() }, [live, failed])
  const next = run.rows[run.next]?.opts
  return (
    <div className={`relative w-full overflow-hidden rounded-[28px] shadow-[0_5px_0_var(--color-side)] ${tall}`} style={{ height: tall ? undefined : height, background: dark ? 'linear-gradient(#153b52, #c0697a)' : 'linear-gradient(#f0846e, #ffd9a0)' }}>
      <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full transition-opacity ${live ? '' : 'opacity-0'}`} />
      {[0, 1, 2].map(l => (
        <button key={l} type="button" aria-label={`Lane ${l + 1}${next ? `: ${next[l]}` : ''}`} style={{ left: `${l * 100 / 3}%`, width: '33.4%' }}
          // At once on touch, and only once: a click that came from a finger or a mouse is not another tap.
          onPointerDown={e => { e.preventDefault(); onTap(l) }} onClick={e => { if (e.detail === 0) onTap(l) }}
          className="absolute bottom-0 h-3/5 touch-none rounded-3xl outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-violet">
          <span ref={aim?.(l)} className="pointer-events-none absolute inset-x-0 bottom-[20%] mx-auto block size-6" />
          <AnimatePresence>{said?.lane === l && !run.over && (
            <motion.span key={said.n} aria-hidden initial={{ y: 8, scale: 0.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ type: 'spring', stiffness: 600, damping: 24 }}
              className={`pointer-events-none absolute inset-x-0 bottom-1 mx-auto w-fit rounded-full bg-white/90 px-2.5 py-0.5 font-display text-sm font-bold ${said.good ? 'text-deep' : 'text-[#c2264f]'}`}>{said.text}</motion.span>
          )}</AnimatePresence>
        </button>
      ))}
    </div>
  )
}
