import { Component, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { AnimatePresence, motion, useAnimate, useReducedMotion } from 'motion/react'
import { ALL_PUZZLES, TRAINING, type Game } from './games'
import { Icon } from './icons'
import Mascot from './Mascot'
import MiniArt, { hasArt } from './MiniArt'
import { buildArt, scatterArt, waveArt } from './artMotion'
import { Btn, BtnLink, PALETTE, type Tone } from './ui'
import { useImmersive } from '../lib/immersive'
import { loadFact } from '../lib/loadFacts'
import { FACT_AT, loaderHidden, loaderShown, loaderStage, SHOW_AFTER, tapStep, type LoaderStage } from '../lib/pageLoad'
import { buzz, sfx } from '../lib/sound'

/**
 * What shows while a screen's code is still downloading (the Suspense fallback
 * for every lazy route). Nothing for SHOW_AFTER ms, so a fast load shows
 * nothing at all. Then, as the wait grows:
 *
 * - **At once:** the game's Home picture, big on its candy card, builds itself
 *   piece by piece (Slide's tiles, Pour's jugs), then hops gently while it
 *   waits. It is a toy: a tap squishes the card, knocks the pieces loose and
 *   boings, higher with each quick tap.
 * - **At FACT_AT:** one true line about the game's math (src/lib/loadFacts.ts).
 * - **At THINK_AT:** Pi pops in beside the card, thinking; **at SLEEP_AT** Pi
 *   dozes off. Tapping Pi makes it giggle.
 *
 * Nothing here holds the game back: the moment its code arrives it replaces
 * all of this. The tab bar hides at once for a game, as it will in play.
 * Under reduced motion the pieces just appear, taps don't move them, and Pi
 * keeps still (Mascot handles that itself).
 */

const GAMES: Game[] = [...ALL_PUZZLES, ...TRAINING]
const gameAt = (path: string) => GAMES.find(g => g.to === path)

const PI_LINE: Record<Exclude<LoaderStage, 'build'>, string> = {
  think: 'The internet is taking the scenic route…',
  sleepy: 'Still on its way. Pi is resting its eyes.',
}

/** Milliseconds since the loader mounted (the moment of the tap), ticking a few times a second. */
function useWait() {
  const [start] = useState(() => performance.now())
  const [now, setNow] = useState(start)
  useEffect(() => { const t = setInterval(() => setNow(performance.now()), 250); return () => clearInterval(t) }, [])
  return now - start
}

/** The game's Home picture on its candy card: builds itself, hops while waiting, and squishes when tapped. */
function ArtToy({ g }: { g: Game }) {
  const reduce = !!useReducedMotion()
  const art = useRef<HTMLSpanElement>(null)
  const [card, animate] = useAnimate<HTMLSpanElement>()
  const run = useRef<{ step: number; at: number } | null>(null)
  const [face, side, text] = PALETTE[g.tone]
  const piece = () => art.current?.firstElementChild?.firstElementChild ?? null

  useLayoutEffect(() => { const a = piece(); if (a && !reduce) buildArt(a) }, [reduce])
  useEffect(() => {
    if (reduce) return
    const t = setInterval(() => { const a = piece(); if (a) waveArt(a) }, 1800)
    return () => clearInterval(t)
  }, [reduce])

  const tap = () => {
    const now = performance.now()
    const step = tapStep(run.current, now)
    run.current = { step, at: now }
    sfx.squish(step)
    buzz(15)
    if (reduce) return
    void animate(card.current, { scaleX: [1.14, 0.96, 1], scaleY: [0.84, 1.05, 1], y: [6, -3, 0] }, { duration: 0.42, ease: 'easeOut' })
    const a = piece()
    if (a) scatterArt(a, 1 + Math.min(step, 4) * 0.3)
  }

  return (
    <button type="button" onClick={tap} aria-label={`Squish ${g.title} while it loads`} className="touch-manipulation rounded-[36px]">
      <span ref={card} className="grid size-44 place-items-center rounded-[36px]" style={{ background: face, color: text, boxShadow: `0 8px 0 ${side}` }}>
        {hasArt(g.to)
          ? <span ref={art} className="scale-[2.3]"><MiniArt to={g.to} /></span>
          : <Icon name={g.icon} size={96} />}
      </span>
    </button>
  )
}

export default function GameLoader() {
  const { pathname } = useLocation()
  const game = gameAt(pathname)
  const isPuzzle = ALL_PUZZLES.some(g => g.to === pathname)
  useImmersive(!!game && game.to !== '/tricks')
  const ms = useWait()
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => { loaderShown(); setShown(true) }, SHOW_AFTER)
    return () => { clearTimeout(t); loaderHidden() }
  }, [])

  const stage = loaderStage(ms)
  const fact = game && ms >= FACT_AT ? loadFact(game.to) : undefined
  const tone: Tone = game?.tone ?? 'violet'
  const [face, side] = PALETTE[tone]
  const status = stage !== 'build' ? PI_LINE[stage] : isPuzzle ? 'Setting up the board…' : game ? 'Warming up…' : 'Loading…'

  return (
    <div role="status" aria-live="polite" aria-label={game ? `Loading ${game.title}` : 'Loading'} className="grid min-h-[70dvh] place-items-center">
      {shown && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }} className="flex flex-col items-center">
          {game ? (<>
            <div className="relative">
              <motion.div initial={{ scale: 0.6, rotate: -6, y: 16 }} animate={{ scale: 1, rotate: 0, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}>
                <ArtToy g={game} />
              </motion.div>
              <AnimatePresence>{stage !== 'build' && (
                <motion.div initial={{ x: 50, y: 20, opacity: 0, rotate: 20 }} animate={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 16 }} className="absolute -top-12 -right-12">
                  <Mascot key={stage} mood={stage} rest={stage} size={88} tappable />
                </motion.div>
              )}</AnimatePresence>
            </div>
            <motion.p initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.08, type: 'spring', stiffness: 300, damping: 22 }}
              className="mt-6 font-display text-3xl font-bold">{game.title}</motion.p>
          </>) : (
            <div aria-hidden="true" className="flex gap-2">
              {[0, 1, 2].map(i => (
                <motion.span key={i} className="size-3.5 rounded-[5px]" style={{ background: face, boxShadow: `0 3px 0 ${side}` }}
                  animate={{ y: [0, -9, 0] }} transition={{ duration: 0.6, repeat: Infinity, ease: 'easeInOut', delay: i * 0.12, repeatDelay: 0.25 }} />
              ))}
            </div>
          )}
          <AnimatePresence mode="wait">
            <motion.p key={stage} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -6, opacity: 0 }} transition={{ duration: 0.2 }}
              className="mt-2 text-sm font-bold text-muted">{status}</motion.p>
          </AnimatePresence>
          <div className="mt-4 min-h-14 max-w-xs px-2 text-center">
            <AnimatePresence>{fact && (
              <motion.p initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                className="text-sm font-bold text-muted"><span className="font-extrabold text-violet-d">Did you know? </span>{fact}</motion.p>
            )}</AnimatePresence>
          </div>
        </motion.div>
      )}
    </div>
  )
}

/**
 * If a screen's code can't be fetched even after the retry in lib/pageLoad.ts
 * (offline, or a reload already tried), say so plainly and offer a way on,
 * instead of a blank page.
 */
export class LoadError extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="grid min-h-[70dvh] place-items-center text-center">
        <div className="flex max-w-xs flex-col items-center gap-3">
          <Mascot mood="worried" size={96} />
          <p className="font-display text-2xl font-bold">Couldn't load this game</p>
          <p className="text-sm font-bold text-muted">Check your connection and try again. Your progress is safe.</p>
          <Btn tone="violet" className="mt-2 w-full" onClick={() => location.reload()}>Try again</Btn>
          <div className="w-full"><BtnLink to="/" tone="white">Back home</BtnLink></div>
        </div>
      </div>
    )
  }
}
