import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useBuddies } from './buddies/useBuddies'
import { CAST, fmt } from './DollarPieces'
import { DollarDrawn } from './dollarDrawn'
import { BOOK_CAM } from './dollarPlace'
import type { Tell, Village, VillageScene } from './dollarVillage'
import { useShow } from './show/stage'
import { useTilt } from './show/tilt'
import { useSpeech } from './useSpeech'
import { sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import bin from './dollarBook.bin?url'

/** The book's own code and models, fetched the first time somebody plays. */
const book = async () => { const [m] = await Promise.all([import('./dollarBook'), import('./buddies/painter').then(p => p.loadModels(bin, true))]); return m }
/** How long the closed book is shown while it is fetched. After that you can play the flat village until it comes. */
const WAIT_MS = 1500

/** A line that is up now: who says it, and whether they are glad. */
export interface Line { v: number; text: string; glad: boolean }
export type Said = Line & { id: number }
const voice = (l: Line) => { sfx.villager(l.v, l.glad) }
const sayMs = (text: string) => 900 + text.length * 40
/** One villager talks at a time. `say` drops whatever was still being said, so talk never holds up the game; `chat` waits for a gap instead, and says nothing when there is none. */
export function useTalk() {
  const { said, run, hush } = useSpeech<Line>(voice, sayMs), busy = useRef(0)
  const say = useCallback((v: number, text: string, glad = true, wait = 0) => { busy.current = Date.now() + wait + sayMs(text); run([{ v, text, glad }], wait) }, [run])
  const chat = useCallback((v: number, text: string, glad = true) => { if (Date.now() > busy.current) say(v, text, glad) }, [say])
  return { said, say, chat, hush }
}

/**
 * The Dollar Game's board: the village as a pop-up book in 3D (dollarBook.ts),
 * or a flat one (dollarDrawn.ts) where 3D can't be shown and while the book is
 * on its way, with a real button over every house and what a villager says over
 * it. The page and How to play both use it.
 */
export default function DollarStage({ scene, said = null, label, held = false, onPress, onTell, aim, className = '', children }: {
  scene: VillageScene; said?: Said | null; label: string; held?: boolean
  /** Without it there is nothing to press: How to play. */
  onPress?: (v: number) => void; onTell?: (e: Tell) => void; aim?: (v: number) => (el: HTMLElement | null) => void; className?: string; children?: ReactNode
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', now = useRef(scene), still = useRef(held), tell = useRef(onTell), [late, setLate] = useState(false)
  const { canvas, show: pop, live, failed } = useBuddies((_, m) => new m.DollarBook(now.current), { now: true, dark, held, also: book })
  const flat = !live && (failed || late), [drawn] = useState(() => new DollarDrawn(scene)), stand = useRef<DollarDrawn | null>(null), plain = useShow(stand, still), show: Village = live && pop ? pop : drawn
  useLayoutEffect(() => { now.current = scene; still.current = held; tell.current = onTell; stand.current = flat ? drawn : null; drawn.dark = dark; drawn.pi.calm = calm })
  // Only the one you see is heard.
  useEffect(() => { show.tell = e => { tell.current?.(e) }; return () => { show.tell = () => {} } }, [show])
  useEffect(() => { drawn.play(scene); pop?.play(scene) }, [drawn, pop, scene])
  useEffect(() => { if (held) return; const t = window.setTimeout(() => { setLate(true) }, WAIT_MS); return () => { clearTimeout(t) } }, [held])
  const tilt = useTilt(at => { drawn.tilt = at; if (pop) pop.tilt = at }, calm || !onPress), over = !!scene.end
  const head = said && said.v < show.n ? show.head(said.v) : null
  return (
    <div className={`relative mx-auto w-full select-none ${className}`}>
      <div className="relative overflow-hidden rounded-[28px] shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: BOOK_CAM.aspect, background: flat ? '#bfe6a4' : 'linear-gradient(#7db6ac 30%,#fdf7ea 31% 94%,#e8604f 95%)', touchAction: 'manipulation' }}>
        {/* The canvas stays put under the flat one, unseen, so the book can take over whenever it comes. */}
        {!failed && <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full ${live ? '' : 'opacity-0'}`} />}
        {flat && <canvas ref={plain} aria-hidden className="absolute inset-0 size-full" />}
        <div role={onPress ? 'group' : 'img'} aria-label={label}>
          {scene.money.map((m, v) => {
            const s = show.door(v), at = { left: `${s.x * 100 - 12}%`, top: `${s.y * 100 - 12}%`, width: '24%', height: '24%' }
            if (!onPress) return <span key={v} ref={aim?.(v)} className="pointer-events-none absolute" style={at} />
            return <button key={v} type="button" aria-label={`${CAST[v].name}: ${m < 0 ? `owes ${fmt(-m)}` : `has ${fmt(m)}`}${scene.rests === v ? ', can sit out' : ''}`} aria-disabled={over}
              // At once on touch, and only once: a click that came from a finger or a mouse is not another tap.
              onPointerDown={e => { if (e.button === 0) onPress(v) }} onClick={e => { if (e.detail === 0) onPress(v) }}
              className="absolute cursor-pointer rounded-3xl outline-none focus-visible:ring-4 focus-visible:ring-violet" style={at} />
          })}
        </div>
        <AnimatePresence>
          {said && head && (
            <motion.p key={said.id} aria-hidden initial={calm ? { opacity: 0 } : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 480, damping: 20 }}
              className="pointer-events-none absolute z-10 w-max rounded-2xl bg-white px-2.5 py-1 font-display text-[15px] font-bold leading-tight text-[#2a1f5c] shadow-[0_3px_0_#0003]"
              // Near a side it slides along, so it never leaves the picture.
              style={{ left: `${head.x * 100}%`, top: `${Math.max(8, head.y * 100)}%`, translate: `${-head.x * 100}% -100%`, transformOrigin: `${head.x * 100}% 100%` }}>{said.text}</motion.p>
          )}
        </AnimatePresence>
        {children}
      </div>
      <p className="sr-only" aria-live="polite">{said ? `${CAST[said.v].name}: ${said.text}` : ''}</p>
      {onPress && tilt.can && <button type="button" aria-pressed={tilt.on} onClick={() => { sfx.tap(); void tilt.toggle() }} className={`absolute -bottom-3 right-2 z-10 min-h-9 rounded-full border-2 border-line px-3 font-display text-sm font-bold shadow-[0_3px_0_var(--color-side)] ${tilt.on ? 'bg-violet text-white' : 'bg-card text-ink'}`}><span role="status">{tilt.refused ? 'Your phone said no' : 'Tilt'}</span></button>}
    </div>
  )
}
