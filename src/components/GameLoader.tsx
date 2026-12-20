import { Component, useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { motion } from 'motion/react'
import { ALL_PUZZLES, TRAINING, type Game } from './games'
import { Icon } from './icons'
import Mascot from './Mascot'
import { Btn, BtnLink, PALETTE, type Tone } from './ui'
import { useImmersive } from '../lib/immersive'
import { loaderHidden, loaderShown, SHOW_AFTER } from '../lib/pageLoad'

/**
 * What shows while a screen's code is still downloading (the Suspense fallback
 * for every lazy route). It stays invisible for SHOW_AFTER ms so a fast load
 * shows nothing, then the game's own banner tile springs in, in its colour and
 * icon, with three pieces hopping under it, so the tap on Home visibly
 * "landed" and the player knows which game is on its way. The tab bar hides at
 * once for a game, as it will in play, so the screen doesn't jump when the game
 * arrives.
 */

const GAMES: Game[] = [...ALL_PUZZLES, ...TRAINING]
const gameAt = (path: string) => GAMES.find(g => g.to === path)

export default function GameLoader() {
  const { pathname } = useLocation()
  const game = gameAt(pathname)
  const isPuzzle = ALL_PUZZLES.some(g => g.to === pathname)
  useImmersive(!!game && game.to !== '/tricks')
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => { loaderShown(); setShown(true) }, SHOW_AFTER)
    return () => { clearTimeout(t); loaderHidden() }
  }, [])

  const tone: Tone = game?.tone ?? 'violet'
  const [face, side, text] = PALETTE[tone]
  const label = game ? `Loading ${game.title}` : 'Loading'

  return (
    <div role="status" aria-live="polite" aria-label={label} className="grid min-h-[70dvh] place-items-center">
      {shown && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }} className="flex flex-col items-center">
          {game && (<>
            <motion.div initial={{ scale: 0.5, rotate: -8, y: 20 }} animate={{ scale: 1, rotate: 0, y: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 16 }}
              className="grid size-24 place-items-center rounded-[28px]" style={{ background: face, color: text, boxShadow: `0 7px 0 ${side}` }}>
              <motion.span animate={{ y: [0, -4, 0] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}>
                <Icon name={game.icon} size={56} />
              </motion.span>
            </motion.div>
            <motion.p initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.08, type: 'spring', stiffness: 300, damping: 22 }}
              className="mt-5 font-display text-3xl font-bold">{game.title}</motion.p>
          </>)}
          <div aria-hidden="true" className="mt-4 flex gap-2">
            {[0, 1, 2].map(i => (
              <motion.span key={i} className="size-3.5 rounded-[5px]" style={{ background: face, boxShadow: `0 3px 0 ${side}` }}
                animate={{ y: [0, -9, 0] }} transition={{ duration: 0.6, repeat: Infinity, ease: 'easeInOut', delay: i * 0.12, repeatDelay: 0.25 }} />
            ))}
          </div>
          <p className="mt-3 text-sm font-bold text-muted">{isPuzzle ? 'Setting up the board…' : game ? 'Warming up…' : 'Loading…'}</p>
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
