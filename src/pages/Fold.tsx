import { useEffect, useMemo, useRef, useState, type PointerEvent as Press, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import { BoxStage, hear, Parade, sayBlunder, StickerSvg, Wanted } from '../components/FoldPieces'
import { PALS, type PalLook } from '../components/FoldPals'
import { PiSays } from '../components/KeysPieces'
import FoldHowTo from '../components/FoldHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { usePi } from '../components/Mascot'
import { allOn, blunder, deal, levelKey, LEVELS, makeRound, peel, reopen, RUN, starsFor, stick, tally, wrongSquares, xpForRun, type Desk, type From, type Level, type Part } from '../lib/fold'
import { shuffle } from '../lib/rng'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Fold: box pals. A pal is asleep on a flat net, its face printed on one
 * square. Stick its ears, paws, tail and feet on (drag them, or tap one and
 * then a square) and fold it up. Everything in the right place, and it wakes
 * up and joins the parade; anything else, and it folds anyway and comes out
 * silly. What was right stays on for the next try.
 *
 * Where each square ends up, and what belongs there, is worked out in
 * src/lib/fold.ts. The folding is drawn in src/components/FoldPieces.tsx and
 * the pals in src/components/FoldPals.tsx.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:fold:level'
const INFO: Record<Level, string> = {
  Learn: '2 stickers',
  Easy: '3 stickers',
  Normal: '5 stickers · any net',
  Hard: 'Twisty nets · which side?',
}
/** How long a silly box stands there before it flops open by itself. */
const SILLY_MS = 2600
/** How long a pal takes to hop up into the parade. */
const LEAVE_MS = 320
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function Fold() {
  const [level, setLevel] = useState<Level>(() => loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS))
  const [run, setRun] = useState(1)
  const help = useHowTo('fold')
  const start = (l: Level) => { savePref(LEVEL_KEY, l); setLevel(l); setRun(r => r + 1) }

  return <>
    <Game key={`${level}:${run}`} level={level} onHelp={help.show} onAgain={() => start(level)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={start} newLabel="New run" tone="violet"
        onNew={() => { markTried('fold'); start(level) }}
        info={<span className="whitespace-nowrap">{INFO[level]}</span>} />} />
    <AnimatePresence>{help.open && <FoldHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

/** A sticker being dragged: where it came from and where the finger is. */
type Carry = { from: From; part: Part; turn: number; x: number; y: number; moved: boolean }

/** The square under a carried sticker. The sticker floats a little above the finger, and a near miss still counts. */
function squareAt(x: number, y: number): number | null {
  const near = [0, 1, 2, 3, 4, 5, 6, 7].map(k => [x + Math.cos(k * Math.PI / 4) * 26, y - 18 + Math.sin(k * Math.PI / 4) * 26])
  for (const [a, b] of [[x, y - 18], [x, y], ...near]) {
    const at = document.elementFromPoint(a, b)?.closest('[data-sq]')?.getAttribute('data-sq')
    if (at) return Number(at)
  }
  return null
}

function Game({ level, onAgain, onHelp, picker }: { level: Level; onAgain: () => void; onHelp: () => void; picker: ReactNode }) {
  const still = !!useReducedMotion()
  const cast = useMemo(() => shuffle(Math.random, [...PALS]).slice(0, RUN), [])
  const [k, setK] = useState(0)
  const [round, setRound] = useState(() => makeRound(level))
  const [desk, setDesk] = useState<Desk>(() => deal(round))
  /** The sticker picked up with a tap, waiting for a square. */
  const [hand, setHand] = useState<number | null>(null)
  const [carry, setCarry] = useState<Carry | null>(null)
  const [hot, setHot] = useState<number | null>(null)
  const [bumped, setBumped] = useState<readonly [number, number] | null>(null)
  const [phase, setPhase] = useState<'make' | 'fold' | 'awake' | 'silly' | 'leave'>('make')
  const [parade, setParade] = useState<PalLook[]>([])
  const [sillies, setSillies] = useState(0)
  const [clean, setClean] = useState(true)
  const [said, setSaid] = useState<ReactNode>(null)
  const [secs, setSecs] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi(won ? 'idle' : 'think')
  useImmersive(!celebrate)

  const timers = useRef<number[]>([])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const startedAt = useRef(Date.now())
  useEffect(() => { if (won) return; const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t) }, [won])

  const pal = cast[Math.min(k, RUN - 1)], { net } = round
  const wrong = useMemo(() => wrongSquares(round, desk), [round, desk])
  const make = phase === 'make'

  /* ---- Sticking ---- */

  const put = (from: From, to: number): boolean => {
    if (!make) return false
    if ('square' in from && from.square === to) return true
    const next = stick(round, desk, from, to)
    if (!next) return false
    setDesk(next); setHand(null); setSaid(null); setBumped([to, (bumped?.[1] ?? 0) + 1]); sfx.foldStick(); buzz(12)
    return true
  }
  const takeOff = (i: number) => { const next = peel(round, desk, i); if (next) { setDesk(next); setSaid(null); sfx.foldPeel() } }
  const tapSquare = (i: number) => {
    if (!make || carry?.moved) return
    if (hand !== null && desk.tray[hand]) { if (!put({ tray: hand }, i)) { sfx.bump(); setSaid('That one is printed on. Try another square.') } return }
    if (!desk.on[i]) setSaid('Pick a sticker first, then tap a square. Or drag it there.')
    else if (round.printed[i]) { sfx.bump(); setSaid('That one is printed on, so it stays put.') } else takeOff(i)
  }

  // Dragging: follow the finger anywhere on the page until it lets go.
  const live = useRef({ carry, put, takeOff })
  live.current = { carry, put, takeOff }
  const grab = (from: From, part: Part, turn: number, e: Press) => setCarry({ from, part, turn, x: e.clientX, y: e.clientY, moved: false })
  // A finger dragging a sticker off the paper mustn't scroll the page. (touch-action can't say so for one square inside a drawing.)
  useEffect(() => {
    const hold = (e: TouchEvent) => { if (live.current.carry && e.cancelable) e.preventDefault() }
    window.addEventListener('touchmove', hold, { passive: false })
    return () => window.removeEventListener('touchmove', hold)
  }, [])
  const held = carry !== null
  useEffect(() => {
    if (!held) return
    const move = (e: PointerEvent) => {
      const c = live.current.carry
      if (!c || (!c.moved && Math.hypot(e.clientX - c.x, e.clientY - c.y) < 8)) return
      e.preventDefault(); setHand(null); setCarry({ ...c, x: e.clientX, y: e.clientY, moved: true }); setHot(squareAt(e.clientX, e.clientY))
    }
    const drop = (e: PointerEvent) => {
      const c = live.current.carry
      if (c?.moved && e.type === 'pointerup') {
        const to = squareAt(e.clientX, e.clientY)
        // Let go anywhere else, and one lifted off the paper goes back to the tray.
        if (to === null && 'square' in c.from) live.current.takeOff(c.from.square)
        else if (to === null || !live.current.put(c.from, to)) sfx.retract()
      }
      setHot(null)
      // The click that follows a drag still sees that there was one.
      window.setTimeout(() => setCarry(null), 0)
    }
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', drop); window.addEventListener('pointercancel', drop)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', drop); window.removeEventListener('pointercancel', drop) }
  }, [held])

  /* ---- Folding ---- */

  const fold = () => { setPhase('fold'); setHand(null); setSaid('Folding…') }
  const settled = () => {
    if (wrong.length === 0) {
      setPhase('awake'); react('party')
      setSaid(<><b className="text-ink">{pal.name} is awake!</b> {k === 0 ? 'Turn it round with a drag, or give it a poke.' : clean ? 'First try, too.' : 'Got there!'}</>)
      return
    }
    setPhase('silly'); react('giggle'); setSaid(sayBlunder(pal, blunder(round, desk)!)); setSillies(s => s + 1); setClean(false); markTried('fold')
    later(open, SILLY_MS)
  }
  /** The silly box flops open. What was right stays on. */
  const open = () => {
    timers.current.forEach(clearTimeout); timers.current = []
    const next = reopen(round, desk)
    setPhase('make'); setDesk(next)
    setSaid(next.tray.filter(Boolean).length < round.tray.length ? 'What was right has stayed on. Where do these go?' : 'None of those were right. Fold it in your head from the face, one square at a time.')
  }

  const finish = () => {
    const stars = starsFor(sillies)
    const reward = completeOther('fold', { ...tally(sillies), durationMs: Date.now() - startedAt.current, score: stars, xp: xpForRun(level, stars), tag: levelKey(level), stars, helped: false })
    setWon({ reward, stars }); react('party')
    later(() => { sfx.tada(); blast(sillies === 0 ? 0.9 : 0.5) }, 250)
    later(() => setCelebrate(true), 1300)
  }
  const next = () => {
    setPhase('leave'); sfx.swish(true)
    later(() => {
      setParade(p => [...p, pal]); sfx.squish(k)
      if (k + 1 >= RUN) { finish(); return }
      const r = makeRound(level, Math.random, round)
      setK(k + 1); setRound(r); setDesk(deal(r)); setPhase('make'); setClean(true); setSaid(null); setBumped(null)
    }, still ? 0 : LEAVE_MS)
  }

  if (won && celebrate) return (
    <Celebrate stars={won.stars} rang perfect={won.stars === 3} reward={won.reward} kicker={`${level.toUpperCase()} · FOLD`} mood={won.stars === 3 ? 'starstruck' : 'party'}
      headline={sillies === 0 ? 'A perfect parade!' : 'What a parade!'}
      sub={sillies === 0 ? `All ${RUN} pals woke up first try` : `${sillies} silly ${sillies === 1 ? 'fold' : 'folds'} on the way. None at all gets 3 stars.`}
      onAgain={onAgain} againLabel="Five more pals"
      tiles={<>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
        <PopTile label="SILLY" tone="sun">{sillies}</PopTile>
        <PopTile label="TIME" tone="sky">{mmss(secs)}</PopTile>
      </>}>
      <Parade pals={parade} slots={RUN} dance />
    </Celebrate>
  )

  const ask = round.hold ? <>Make <b className="text-ink">{pal.name}</b> like the picture. Which {pal.words.side} holds the {pal.words.hold}?</>
    : <><b className="text-ink">{pal.name}</b> is asleep on the paper. Stick the rest on so it folds up like the picture.</>

  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Fold" sub="Stick the parts on, fold it up, wake it up." action={<HowToBtn onClick={onHelp} />} />
      {picker}

      <Parade pals={parade} slots={RUN} dance={!!won} />
      <div className="mt-3 flex items-stretch gap-2">
        <div className="min-w-0 flex-1"><PiSays pi={pi}>{said ?? ask}</PiSays></div>
        <Wanted pal={pal} hold={round.hold} />
      </div>

      <div className="mt-3 rounded-3xl bg-soft shadow-[inset_0_0_0_2px_var(--color-line)]">
        <motion.div key={k} animate={phase === 'leave' || won ? { y: -260, scale: 0.14, opacity: 0 } : { y: 0, scale: 1, opacity: 1 }} transition={{ duration: LEAVE_MS / 1000, ease: 'easeIn' }}>
          <BoxStage pal={pal} net={net} on={desk.on} folded={!make} wrong={wrong} hot={hot} ghost={carry?.moved && 'square' in carry.from ? carry.from.square : null} bumped={bumped}
            onSquare={tapSquare} onGrab={(i, e) => { const part = desk.on[i]; if (make && part && !round.printed[i]) grab({ square: i }, part, net.up[i], e) }}
            onEvent={(e, n) => hear(e, n, pal)} onSettled={settled} />
        </motion.div>
      </div>

      <div className="mt-3 flex min-h-20 items-center justify-center gap-2">
        {phase === 'awake' ? <Btn tone="mint" className="w-full text-xl" onClick={next}>{k + 1 >= RUN ? 'Finish the parade' : 'Next pal'}</Btn>
          : phase === 'silly' ? <Btn tone="sun" className="w-full text-xl" onClick={open}>Open it up</Btn>
            : !make ? null
              : allOn(desk) ? (
                <motion.div className="w-full" initial={still ? false : { scale: 0.8 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 14 }}>
                  <Btn tone="violet" className="w-full text-xl" onClick={fold}>Fold it up!</Btn>
                </motion.div>
              ) : desk.tray.map((part, i) => (
                <div key={`${k}:${i}`} className="aspect-square w-1/5 max-w-17">
                  <AnimatePresence>
                    {part && (
                      <motion.button key={part} type="button" aria-label={`Sticker: ${pal.words[part]}`} aria-pressed={hand === i} className="block w-full touch-none cursor-grab"
                        initial={still ? false : { scale: 0, rotate: -25 }} exit={{ scale: 0 }}
                        animate={{ scale: hand === i ? 1.14 : 1, rotate: hand === i ? 5 : 0, y: hand === i ? -6 : 0, opacity: carry?.moved && 'tray' in carry.from && carry.from.tray === i ? 0.25 : 1 }}
                        transition={{ type: 'spring', stiffness: 480, damping: 18 }}
                        onPointerDown={e => grab({ tray: i }, part, 0, e)}
                        onClick={() => { if (!carry?.moved) { setHand(hand === i ? null : i); sfx.tap() } }}>
                        <StickerSvg pal={pal} part={part} className="drop-shadow-[0_4px_0_rgb(42_31_92/.18)]" />
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>
              ))}
      </div>

      {carry?.moved && (
        <div className="pointer-events-none fixed z-50 w-20" style={{ left: carry.x - 40, top: carry.y - 58, transform: 'rotate(-6deg)' }}>
          <StickerSvg pal={pal} part={carry.part} turn={carry.turn} className="drop-shadow-[0_12px_6px_rgb(42_31_92/.3)]" />
        </div>
      )}

      <Strategy mode="fold">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start from the face. The squares touching it fold back to become the head, the bottom and the two sides. Go two squares in a straight line from the face and you're always at the <b>back</b>: opposite sides of a box never touch on the paper.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">When the net turns a corner, carry one square at a time and ask which edge it shares. And if the face is printed sideways, its top is still its top: turn your head, not the pal.</p>
      </Strategy>
    </div>
  )
}
