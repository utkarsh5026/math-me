import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { BuddyFace } from './buddies/Buddy'
import type { Face } from './buddies/faces'
import { useBuddies } from './buddies/useBuddies'
import { cardX, CardRow, Spotlight, type Verdict } from './CurtainPieces'
import { gapAt, STEP, sideOf } from './curtainPlace'
import type { Act, Scene } from './curtainScene'
import { sayMs, talk, type Line, type Moment, type Seen, type Who } from '../lib/curtainTalk'
import { sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import bin from './curtainTheatre.bin?url'
import wood from './slide-wood.webp'

/** The theatre's own code, models and picture, fetched with Pi and Ip the first time somebody plays. */
const theatre = async () => {
  const [m] = await Promise.all([import('./curtainTheatre'), import('./buddies/painter').then(p => Promise.all([p.loadModels(bin, true), p.loadPicture('wood', wood)]))])
  return m
}
/** How long the shut curtain is shown while the theatre is fetched. After that you can play the flat one until it comes. */
const WAIT_MS = 1500
/** The flat theatre's faces. */
const IP: Record<Act, Face> = { study: 'wait', trick: 'cheeky', blind: 'wait', peek: 'cross', roll: 'gloat', ok: 'cross', bad: 'gloat', replay: 'think' }
const PI: Record<Act, Face> = { study: 'wait', trick: 'wait', blind: 'wait', peek: 'wait', roll: 'wait', ok: 'party', bad: 'sad', replay: 'think' }

/** A line that is up now. `loud` is Ip calling a move of the trick: bigger, and in yellow. */
export type Said = Line & { id: number; loud: boolean }
/**
 * Who is talking now. `say` starts a moment's lines, one after another, and
 * drops whatever was still being said, so talk never holds up the game. `tell`
 * has Ip call a move, until something else is said.
 */
export function useTalk() {
  const [said, setSaid] = useState<Said | null>(null), timers = useRef<number[]>([]), heard = useRef<string[]>([]), id = useRef(0)
  const hush = useCallback(() => { timers.current.forEach(clearTimeout); timers.current = []; setSaid(null) }, [])
  useEffect(() => () => { timers.current.forEach(clearTimeout) }, [])
  const speak = useCallback((l: Line, quiet = false) => { setSaid({ ...l, id: ++id.current, loud: quiet }); if (!quiet) sfx.curtainSay(l.who, l.text.length, l.feel) }, [])
  const tell = useCallback((l: Line) => { hush(); speak(l, true) }, [hush, speak])
  const say = useCallback((m: Moment, seen: Seen, wait = 0) => {
    hush(); let at = wait
    for (const l of talk(m, seen, Math.random, heard.current)) {
      heard.current = [...heard.current, l.text].slice(-12); const from = at; at += sayMs(l.text)
      timers.current.push(window.setTimeout(() => { speak(l) }, from), window.setTimeout(() => { setSaid(null) }, at)); at += 180
    }
  }, [hush, speak])
  return { said, say, tell, hush }
}

/**
 * Curtain's stage: the theatre in 3D (curtainTheatre.ts), or a flat one where
 * 3D can't be shown and while it is on its way, with what Ip and Pi say over it
 * and a ⇄ under each gap in the row. The page and How to play both use it.
 */
export default function CurtainStage({ scene, said = null, label, held = false, onSwap, onHover, open = false, aim, onPoke, className = '', children }: {
  scene: Scene; said?: Said | null
  label: string; held?: boolean
  /** Shows the ⇄ buttons, which work while `open`. Without it, `children` stand in their place. */
  onSwap?: (i: number) => void; onHover?: (i: number | null) => void; open?: boolean; aim?: (i: number) => (el: HTMLElement | null) => void
  onPoke?: (who: Who | null) => void; className?: string; children?: ReactNode
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', now = useRef(scene), [late, setLate] = useState(false), n = scene.row.length, { act } = scene
  const { canvas, show, live, failed } = useBuddies((_, m) => new m.CurtainTheatre(now.current), { now: true, dark, held, also: theatre })
  useEffect(() => { now.current = scene; show?.play(scene) }, [show, scene])
  useEffect(() => { show?.say(said?.who ?? null, said?.feel) }, [show, said])
  useEffect(() => { if (held) return; const t = window.setTimeout(() => { setLate(true) }, WAIT_MS); return () => { clearTimeout(t) } }, [held])
  const flat = !live && (failed || late), won = act === 'ok', verdict: Verdict = won ? 'ok' : act === 'bad' ? 'bad' : null
  const tap = (e: MouseEvent) => { const r = e.currentTarget.getBoundingClientRect(), who = show?.whoAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height) ?? null; if (who) show?.poke(who); onPoke?.(who) }
  const spot = scene.spot ?? null
  return (
    <div className={`mx-auto w-full ${className || 'max-w-[min(480px,max(min(40svh,282px),calc(100svh-500px)))]'}`}>
      <div className="@container relative aspect-square overflow-hidden rounded-[28px] shadow-[0_6px_0_var(--color-side)]" style={{ background: 'repeating-linear-gradient(90deg,#8e0f2b 0 5%,#c41a3c 7% 9%,#7a0b24 12%)' }}>
        {flat && (
          <div className="absolute inset-0 flex flex-col items-center justify-end gap-2 bg-[#1c0813]/80 px-1 pb-3">
            <BuddyFace who="ip" feel={IP[act]} size="38%" className="aspect-square h-auto!" />
            <div className="relative w-full">
              <CardRow row={scene.row} down={act === 'trick' || act === 'blind' || (act === 'roll' && !scene.up)} wave={act === 'trick' ? 'down' : act === 'roll' ? 'reveal' : 'quick'} verdict={verdict} hover={act === 'blind' ? scene.hover ?? null : null} />
              <Spotlight on={act === 'trick'} at={spot} n={n} />
            </div>
            <BuddyFace who="pi" feel={said?.feel ?? PI[act]} size="22%" className="aspect-square h-auto! mr-[46%]" />
          </div>
        )}
        {/* The canvas stays put under the flat one, unseen, so the theatre can take over whenever it comes. */}
        {!failed && <canvas ref={canvas} role="img" aria-label={label} onClick={tap} className={`absolute inset-0 size-full ${live ? '' : 'pointer-events-none opacity-0'}`} />}
        <AnimatePresence>
          {said && <Bubble key={said.id} {...said} up={said.who === 'pi' && won} calm={calm} />}
        </AnimatePresence>
      </div>
      <p className="sr-only" aria-live="polite">{said ? `${said.who === 'ip' ? 'Ip' : 'Pi'}: ${said.text}` : ''}</p>
      {flat && <p className="sr-only">{label}</p>}
      {(onSwap || children) && <div className="relative mt-3 h-11">
        {onSwap ? Array.from({ length: n - 1 }, (_, i) => (
          <motion.button key={i} ref={aim?.(i)} type="button" aria-label={`Swap places ${i + 1} and ${i + 2}`} disabled={!open} onClick={() => { onSwap(i) }} whileTap={{ scale: 0.85 }}
            onPointerEnter={e => { if (e.pointerType === 'mouse') onHover?.(i) }} onPointerLeave={() => onHover?.(null)} onFocus={e => { if (e.currentTarget.matches(':focus-visible')) onHover?.(i) }} onBlur={() => onHover?.(null)}
            className="absolute top-0 grid h-11 place-items-center rounded-full bg-card font-display text-base font-bold text-violet shadow-[0_3px_0_var(--color-side)] disabled:opacity-50"
            style={{ width: `min(40px, ${(50 * STEP) / sideOf(n) - 0.6}%)`, x: '-50%', left: flat ? `calc(50% + ${(cardX(n, i) + cardX(n, i + 1)) / 2}px)` : `${gapAt(i, n) * 100}%` }}>⇄</motion.button>
        )) : <div className="grid h-full items-center text-center text-[15px] font-bold leading-tight">{children}</div>}
      </div>}
    </div>
  )
}

/** What somebody says. It never lies over a card: Ip's is in the air beside it, Pi's down in the stalls, or up above it once it flies. */
function Bubble({ who, text, loud, up, calm }: Line & { loud: boolean; up: boolean; calm: boolean }) {
  const ip = who === 'ip'
  return (
    <motion.p aria-hidden initial={calm ? { opacity: 0 } : { scale: 0.3, opacity: 0, rotate: ip ? 5 : -5 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 480, damping: 19 }}
      className={`pointer-events-none absolute z-10 w-max rounded-2xl px-3 py-1.5 font-display font-bold leading-tight shadow-[0_3px_0_#0004] ${loud ? 'whitespace-nowrap bg-sun text-[clamp(12px,5.4cqw,24px)] text-deep' : `text-[clamp(12px,4.3cqw,19px)] ${ip ? 'bg-[#6a4596] text-white' : 'bg-white text-[#2a1f5c]'}`} ${ip ? `${loud ? 'right-[2%]' : 'left-[65%] max-w-[33%]'} top-[15%] origin-bottom-left rounded-bl-sm` : up ? 'left-[3%] top-[4%] max-w-[44%] origin-bottom rounded-bl-sm' : 'bottom-[2%] left-[40%] max-w-[57%] origin-left rounded-bl-sm'}`}>
      {text}
    </motion.p>
  )
}
