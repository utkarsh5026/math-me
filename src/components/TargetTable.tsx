import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { Face } from './buddies/faces'
import { useBuddies } from './buddies/useBuddies'
import { mayPlay } from './show/stage'
import { FlatTable, Past, Ways } from './TargetPieces'
import type { Noise } from './targetShow'
import { lumpText, said, TypedSum, type Choice, type TargetHand } from '../lib/targetHand'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import bin from './targetDough.bin?url'

/** The baker's table: its own code and models, fetched with Pi the first time somebody plays. */
const table = () => Promise.all([import('./targetShow'), import('./buddies/painter').then(m => m.loadModels(bin, true))]).then(([m]) => m)
/** How long the empty table is shown while the 3D one is fetched. After that you can play on the flat one until it comes. */
const WAIT_MS = 1500
/** How long the scale takes: flat, and the longest the 3D one may take before the page goes on without it. */
const FLAT_MS = 1100, LONGEST_MS = 4000

const NOISE: Record<Noise, (n: number) => void> = {
  plop: n => { sfx.doughPlop(n) }, lift: () => { sfx.doughLift() }, touch: () => { sfx.doughTouch(); buzz(10) }, squash: () => { sfx.doughSquash(); buzz(15) }, stamp: () => { sfx.doughStamp(); buzz(25) }, part: () => { sfx.doughPart() },
  leap: n => { sfx.doughLeap(n > 0) }, pan: n => { sfx.doughPan(n > 0); buzz(n ? 45 : 15) }, bell: () => { sfx.doughBell(); buzz([40, 370, 30, 380, 60]) }, miss: () => { sfx.doughMiss() }, nod: () => { sfx.doughNod() }, spin: () => { sfx.doughSpin() }, proved: () => { sfx.doughProved() }, poke: () => { sfx.squish() },
}
const hear = (what: Noise, n = 0) => { if (mayPlay()) NOISE[what](n) }

/**
 * One hand of Make 24 on the page: the 3D table (targetShow.ts), or the flat
 * one where 3D can't be shown, over the same hand, and under it what you can do
 * with the two numbers you're holding. `locked` while Pi is showing how, `held`
 * while How to play is open on top. `aside` is shown while no two numbers are
 * held together. `onWeighed` says the scale has settled.
 */
export default function TargetTable({ hand, held, locked, aside, onWeighed, onTap }: { hand: TargetHand; held: boolean; locked: boolean; aside?: ReactNode; onWeighed: () => void; onTap?: () => void }) {
  const dark = useTheme() === 'dark', calm = !!useReducedMotion(), [, redraw] = useState(0), [late, setLate] = useState(false), [weighed, setWeighed] = useState<number | null>(null), [typing] = useState(() => new TypedSum(hand))
  const { canvas, show, live, failed } = useBuddies((_, m) => new m.TargetShow(hand), { now: true, dark, held, also: table })
  const flat = !live && (failed || late), { ask, last, proved } = hand, result = proved ? -1 : last?.id ?? null, settled = result !== null && weighed === result
  const box = useRef<HTMLDivElement>(null), byKey = useRef(false)

  useEffect(() => { if (held) return; const t = window.setTimeout(() => { setLate(true) }, WAIT_MS); return () => { clearTimeout(t) } }, [held])
  useEffect(() => hand.on(e => {
    redraw(n => n + 1)
    if (live) return
    if (e.kind === 'pick') { if (hand.picked !== null) hear('lift') } else if (e.kind === 'ask') hear('touch'); else if (e.kind === 'join') hear('squash'); else if (e.kind === 'undo') hear('part'); else if (e.kind === 'proved') hear('spin')
  }), [hand, live])

  const settle = useRef(() => {})
  useEffect(() => { settle.current = () => { if (result === null || settled) return; setWeighed(result); if (!live) hear(hand.watching ? 'nod' : proved ? 'proved' : hand.hit ? 'bell' : 'miss'); onWeighed() } })
  useEffect(() => {
    if (!show) return
    show.on = hear; show.onWeighed = () => { settle.current() }
    return () => { show.on = undefined; show.onWeighed = undefined; show.close() }
  }, [show])
  // The flat scale, and a way on should the 3D one be off the screen.
  useEffect(() => { if (result === null || held) return; const t = window.setTimeout(() => { settle.current() }, live ? LONGEST_MS : FLAT_MS); return () => { clearTimeout(t) } }, [result, live, held])

  useEffect(() => {
    if (held || locked) return
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return
      if (typing.press(e.key)) { e.preventDefault(); redraw(n => n + 1) }
    }
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('keydown', key) }
  }, [held, locked, typing])

  // Keys carry on where they were: from two numbers to the ways they can go, and on to the number that makes.
  const askId = ask ? `${ask.a.id}-${ask.b.id}` : ''
  useEffect(() => { if (!byKey.current) return; byKey.current = false; box.current?.querySelector<HTMLElement>(askId ? '[data-ways] button' : '[data-new]')?.focus() }, [askId])
  const pick = (c: Choice) => { hand.join(c.op, c.first.id) }
  const at = (e: PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width / r.height] as const }

  const off = last ? Math.abs(last.value[0] / last.value[1] - 24) : 0, feel: Face = !settled ? (result !== null || ask ? 'think' : 'wait') : proved ? 'proud' : hand.watching ? 'happy' : hand.hit ? 'party' : off <= 2 ? 'oops' : 'dizzy'
  const say = result !== null
    ? !settled ? 'And it weighs…' : proved ? `The closest they get is ${lumpText(proved)}.` : hand.hit ? (hand.watching ? 'That makes 24.' : 'It rings! 24!') : `${lumpText(last!.value)}${off <= 2 ? '. So close!' : ', not 24.'} Undo and try another way.`
    : hand.watching ? 'Watch how it goes together.' : ask ? 'How do they go together?' : typing.text || (hand.picked !== null ? 'Now tap another one.' : 'Drop one number on another.')
  return (
    <div ref={box} onClick={onTap}>
      <div className="relative h-[min(40dvh,30rem)] min-h-60 w-full">
        {flat && <FlatTable hand={hand} feel={feel} still={calm} onTap={id => { if (!locked) hand.tap(id) }} onDrop={locked ? undefined : (id, on) => { if (on === null) hand.pick(null); else hand.touch(id, on) }} />}
        {/* The canvas stays put under the flat table, unseen, so the 3D one can take over whenever it comes. */}
        {!failed && (
          <div className={`absolute inset-0 overflow-hidden rounded-[28px] ${flat ? 'pointer-events-none opacity-0' : ''}`} style={{ background: dark ? 'linear-gradient(#4b3a72, #a37196)' : 'linear-gradient(#cfeaff, #fff0e2)' }}>
            <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full cursor-pointer touch-none ${live ? '' : 'opacity-0'}`}
              onPointerDown={e => { if (locked) return; e.currentTarget.setPointerCapture(e.pointerId); show?.down(...at(e)) }}
              onPointerMove={e => { if (e.pointerType === 'mouse' && !e.buttons) show?.hover(at(e)[0]); else show?.move(...at(e)) }}
              onPointerUp={() => show?.up()} onPointerCancel={() => show?.cancel()} />
          </div>
        )}
      </div>
      <p className="mt-2 min-h-7 text-center font-display text-lg font-bold" aria-live="polite">{say}</p>
      {/* Every number as a button, for a keyboard or a screen reader. */}
      {result === null && !locked && (
        <div className="sr-only" role="group" aria-label="Your numbers. Pick one, then another.">
          {[...hand.lumps].sort((a, b) => a.slot - b.slot).map(l => <button key={l.id} type="button" data-new={hand.past.at(-1)?.made === l ? '' : undefined} aria-pressed={hand.picked === l.id}
            onFocus={() => { hand.look(l.id) }} onBlur={() => { hand.look(null) }} onClick={() => { byKey.current = hand.picked !== null && hand.picked !== l.id; hand.tap(l.id) }}>{lumpText(l.value)}</button>)}
        </div>
      )}
      {/* The ways always sit here, under your thumb, so nothing on the page jumps. */}
      <div className="mt-2 h-[6.75rem]" data-ways onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') byKey.current = true }}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={askId || 'past'} initial={calm ? false : { y: askId ? 16 : 0, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ type: 'spring', stiffness: 520, damping: 26 }}>
            {ask ? <Ways choices={hand.choices(ask)} onPick={pick} /> : aside ?? <Past lines={hand.past.map(said)} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
