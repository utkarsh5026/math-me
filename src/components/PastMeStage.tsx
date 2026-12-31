import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useBuddies } from './buddies/useBuddies'
import { useSpeech } from './useSpeech'
import { FlatGarden } from './PastMePieces'
import { across, along, ASPECT, cellUnder, see, seeCell, viewOf } from './pastMePlace'
import type { GardenScene } from './pastMeGarden'
import { sayMs, talk, type Line, type Moment } from '../lib/pastmeTalk'
import { sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import bin from './pastMeGarden.bin?url'

/** The garden's own code and models, fetched with Pi the first time somebody plays. */
const garden = async () => { const [m] = await Promise.all([import('./pastMeGarden'), import('./buddies/painter').then(p => p.loadModels(bin, true))]); return m }
/** How long the empty snow is shown while the garden is fetched. After that you can play the flat one until it comes. */
const WAIT_MS = 1500
/** Where the top of a self's head is from the middle of its square: up, and back, as they lean. */
const HEAD = [0.98, 0.42] as const

/** A line that is up now, and which self says it, counting from 0. */
export type Said = Line & { id: number; self: number }
const voice = (l: Line) => { sfx.pastSay(l.who === 'past', l.text.length, l.feel) }
/** `say` has you (`me`) and an earlier self (`past`) say a moment's lines. It drops whatever was still being said. */
export function useTalk() {
  const { said, run, hush } = useSpeech<Line & { self: number }>(voice, sayMs), heard = useRef<string[]>([])
  const say = useCallback((m: Moment, me: number, past = me - 1, wait = 0) => {
    const lines = talk(m, Math.random, heard.current).flatMap(l => { const self = l.who === 'me' ? me : past; return self < 0 ? [] : [{ ...l, self }] })
    heard.current = [...heard.current, ...lines.map(l => l.text)].slice(-12); run(lines, wait)
  }, [run])
  return { said, say, hush }
}

/**
 * Past Me's board: the snowy garden in 3D (pastMeGarden.ts), or a flat one where
 * 3D can't be shown and while it is on its way, with what the selves say over
 * it. The page and How to play both use it. `children` lies over the board.
 */
export default function PastMeStage({ scene, said = null, label, held = false, onStep, onTap, className = '', children }: {
  scene: GardenScene; said?: Said | null; label: string; held?: boolean
  /** A swipe (0 up, 1 right, 2 down, 3 left), or a tap on a square. */
  onStep?: (dir: number) => void; onTap?: (cell: number) => void; className?: string; children?: ReactNode
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', now = useRef(scene), [late, setLate] = useState(false), { room, act, trails, bump } = scene, n = room.n
  const { canvas, show, live, failed } = useBuddies((_, m) => new m.PastMeGarden(now.current), { now: true, dark, held, also: garden })
  useEffect(() => { now.current = scene; show?.play(scene) }, [show, scene])
  useEffect(() => { show?.say(said?.self ?? null, said?.feel) }, [show, said])
  useEffect(() => { if (held) return; const t = window.setTimeout(() => { setLate(true) }, WAIT_MS); return () => { clearTimeout(t) } }, [held])
  const flat = !live && (failed || late), spots = trails.map(w => w[w.length - 1])
  const down = useRef<{ x: number; y: number } | null>(null)
  const up = (e: PointerEvent<HTMLElement>) => {
    const d = down.current; down.current = null; if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y, r = e.currentTarget.getBoundingClientRect()
    if (Math.hypot(dx, dy) > 24) { onStep?.(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0); return }
    const c = cellUnder((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, n); if (c !== null) onTap?.(c)
  }
  // The bubble goes with whoever speaks. In the top row there is no room above a head, so it goes under the feet.
  const at = said && said.self < spots.length && act !== 'cant' ? spots[said.self] : null, view = viewOf(n, room.exit, act === 'final' || act === 'out' ? 1 : 0)
  const head = at === null ? null : see(view, across(at, n), HEAD[0], along(at, n) - HEAD[1]), below = !!head && head.y < 0.1, foot = at === null ? null : seeCell(at + n, n, 0.35, view)
  return (
    <div className={`relative mx-auto w-full overflow-hidden rounded-[28px] shadow-[0_6px_0_var(--color-side)] ${className}`} style={{ aspectRatio: ASPECT, background: '#b9a3df' }}>
      {flat && <FlatGarden room={room} now={spots} open={scene.open} out={act === 'out'} burst={act === 'won'} rounds={scene.rounds} stuck={scene.stuck} ring={scene.ring} arrow={scene.arrow}
        rattle={bump && bump.gate >= 0 ? { cell: room.gates[bump.gate].door, id: bump.id } : null} hideSelves={act === 'cant'} reduce={calm} label={label} onTap={onTap} onSwipe={onStep} />}
      {/* The canvas stays put under the flat one, unseen, so the garden can take over whenever it comes. */}
      {!failed && <canvas ref={canvas} role="img" aria-label={label} className={`absolute inset-0 size-full select-none ${onTap ? 'touch-none' : ''} ${live ? '' : 'pointer-events-none opacity-0'}`}
        onPointerDown={e => { down.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerUp={up} onPointerCancel={() => { down.current = null }} />}
      <AnimatePresence>
        {said && head && foot && !flat && (
          <motion.p key={said.id} aria-hidden initial={calm ? { opacity: 0 } : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 480, damping: 20 }}
            className={`pointer-events-none absolute z-10 w-max rounded-2xl px-2.5 py-1 font-display text-[15px] font-bold leading-tight text-[#2a1f5c] shadow-[0_3px_0_#0003] transition-[left,top,translate] duration-150 ${said.who === 'past' ? 'bg-[#dff1ff]' : 'bg-white'}`}
            // Near a side it slides along, so it never leaves the picture.
            style={{ left: `${head.x * 100}%`, top: `${(below ? foot.y : head.y) * 100}%`, translate: `${-head.x * 100}% ${below ? '0' : '-100%'}`, transformOrigin: `${head.x * 100}% ${below ? 0 : 100}%` }}>{said.text}</motion.p>
        )}
      </AnimatePresence>
      <p className="sr-only" aria-live="polite">{said ? `${said.who === 'me' ? 'Pi' : `Pi from take ${said.self + 1}`}: ${said.text}` : ''}</p>
      {children}
    </div>
  )
}
