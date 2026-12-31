import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import confetti from 'canvas-confetti'
import type { Mood } from './Mascot'
import { BuddyFace } from './buddies/Buddy'
import WinStage from './buddies/WinStage'
import { Btn, BtnLink, CountUp } from './ui'
import { Icon, type IconName } from './icons'
import { SharedContext } from './shared'
import { chestAvailable, levelInfo, openChest, titleLine, type Badge, type Reward } from '../lib/game'
import { endingFor, winShowFor, type Ending, type EndingFacts } from '../lib/ending'
import { sfx } from '../lib/sound'
import { useData } from '../lib/storage'

const CONFETTI = ['#ffc83d', '#ff8fb8', '#6fd3ff', '#22c493', '#7b61ff', '#ffa76b']
export const blast = (power = 1) => {
  confetti({ particleCount: Math.round(120 * power), spread: 100, startVelocity: 45, origin: { y: 0.35 }, colors: CONFETTI, disableForReducedMotion: true })
  setTimeout(() => confetti({ particleCount: Math.round(60 * power), angle: 60, spread: 60, origin: { x: 0, y: 0.6 }, colors: CONFETTI, disableForReducedMotion: true }), 200)
  setTimeout(() => confetti({ particleCount: Math.round(60 * power), angle: 120, spread: 60, origin: { x: 1, y: 0.6 }, colors: CONFETTI, disableForReducedMotion: true }), 350)
}

/** Every star earned: gold stars shoot up from both sides and rain down, on top of the confetti. */
export const starRain = () => {
  for (const x of [0.15, 0.85]) confetti({ particleCount: 22, angle: x < 0.5 ? 70 : 110, spread: 50, startVelocity: 42, gravity: 0.7, ticks: 260, scalar: 1.5, shapes: ['star'], origin: { x, y: 0.45 }, colors: ['#ffc83d', '#ffe27a', '#ffb01f'], disableForReducedMotion: true })
}

/**
 * A small burst of sparks from the middle of its (relatively positioned) parent, for an
 * in-play "that landed" moment such as two pieces cancelling. Short (under 0.4s); with
 * reduced motion the sparks only fade where they are.
 */
export function Burst({ color, r = 34, n = 8 }: { color: string; r?: number; n?: number }) {
  return <>{Array.from({ length: n }, (_, i) => {
    const a = (i * 2 * Math.PI) / n
    return <motion.span key={i} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 size-2.5 rounded-full" style={{ background: color, marginLeft: -5, marginTop: -5 }}
      initial={{ x: 0, y: 0, opacity: 1, scale: 1 }} animate={{ x: Math.cos(a) * r, y: Math.sin(a) * r, opacity: 0, scale: 0.3 }} transition={{ duration: 0.38, ease: 'easeOut' }} />
  })}</>
}

export function BadgeIcon({ badge, size = 48, locked = false }: { badge: Badge; size?: number; locked?: boolean }) {
  return (
    <div className="grid shrink-0 place-items-center rounded-2xl" style={{ width: size, height: size, background: locked ? 'var(--color-soft)' : badge.color, boxShadow: `0 4px 0 ${locked ? 'var(--color-side)' : 'rgba(0,0,0,.18)'}` }}>
      <Icon name={locked ? 'lock' : (badge.icon as IconName)} size={size * 0.52} className={locked ? 'text-lilac-d' : 'text-deep'} />
    </div>
  )
}

/** XP bar that animates from where you were to where you are now. */
function XpBar({ reward, onFilled }: { reward: Reward; onFilled: () => void }) {
  const { before, after, leveledUp } = reward
  const start = (before.into / before.need) * 100
  const end = leveledUp ? 100 : (after.into / after.need) * 100
  return (
    <div className="rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
      <div className="flex items-baseline justify-between font-extrabold">
        <span>Level {before.level} · <span className="text-muted">{before.title}</span></span>
        <span className="num text-mint-d">+<CountUp to={reward.xpGained} /> XP</span>
      </div>
      <div className="mt-2 h-4 overflow-hidden rounded-full bg-line">
        <motion.div className="h-full rounded-full bg-sun" initial={{ width: `${start}%` }} animate={{ width: `${end}%` }}
          transition={{ delay: 0.5, duration: 1.1, ease: 'easeOut' }} onAnimationComplete={onFilled}
          style={{ boxShadow: 'inset 0 -4px 0 #d99a00, inset 0 3px 0 rgba(255,255,255,.45)' }} />
      </div>
      <div className="mt-1.5 text-sm font-bold text-muted">
        {leveledUp ? `Level up! You reached level ${after.level}` : `${after.need - after.into} XP to level ${after.level + 1}`}
        {reward.retry && !reward.xpGained && ' · no new XP for this retry'}
      </div>
    </div>
  )
}

export function LevelUp({ level, onClose }: { level: number; onClose: () => void }) {
  useEffect(() => { sfx.levelUp(); blast(1.4) }, [])
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-deep/60 p-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Level up to ${level}`}>
      <motion.div initial={{ scale: 0.4, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }}
        className="relative w-full max-w-sm overflow-hidden rounded-[32px] bg-violet px-6 pt-8 pb-6 text-center text-white shadow-[0_8px_0_#4a2fc4]">
        <motion.div className="absolute -top-40 left-1/2 size-[480px] -translate-x-1/2 opacity-25" animate={{ rotate: 360 }} transition={{ duration: 16, repeat: Infinity, ease: 'linear' }} aria-hidden="true"
          style={{ background: 'repeating-conic-gradient(#ffc83d 0 10deg, transparent 10deg 30deg)' }} />
        <div className="relative">
          <div className="flex justify-center"><BuddyFace who="pi" feel="party" size={120} /></div>
          <div className="font-display text-xl font-bold tracking-wider text-sun">LEVEL UP!</div>
          <motion.div initial={{ scale: 0 }} animate={{ scale: [0, 1.3, 1] }} transition={{ delay: 0.25, duration: 0.6 }}
            className="mx-auto mt-3 grid size-32 place-items-center rounded-full bg-sun font-display text-6xl font-bold text-[#4a2c00] shadow-[0_6px_0_#d99a00]">{level}</motion.div>
          <div className="mt-4 font-display text-2xl font-bold">{levelInfo(levelXp(level)).title}</div>
          <p className="mt-1 font-semibold text-[#e4dcff]">{titleLine(levelInfo(levelXp(level)).title)}</p>
          <Btn tone="sun" className="mt-6 w-full" onClick={onClose} autoFocus>Awesome!</Btn>
        </div>
      </motion.div>
    </motion.div>
  )
}
/** Total XP at the start of a level (for looking up its title). */
function levelXp(level: number) { let x = 0; for (let l = 1; l < level; l++) x += 100 + 60 * (l - 1); return x }

export function Chest() {
  const d = useData()
  const [opened, setOpened] = useState<null | { gems: number; freeze: boolean }>(null)
  const [shown] = useState(() => chestAvailable(d))
  if (!shown) return null
  const open = () => { if (opened) return; const r = openChest(); setOpened(r); sfx.chest(); blast(0.7) }
  return (
    <motion.button type="button" onClick={open} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.9 }}
      whileTap={{ scale: 0.97 }} className="flex w-full items-center gap-4 rounded-3xl bg-card p-4 text-left shadow-[0_5px_0_var(--color-side)]" aria-label={opened ? 'Chest opened' : 'Open your daily chest'}>
      <motion.svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" animate={opened ? {} : { rotate: [0, -8, 8, -5, 5, 0] }} transition={{ duration: 1.2, repeat: opened ? 0 : Infinity, repeatDelay: 0.6 }}>
        <rect x="8" y="28" width="48" height="28" rx="6" fill="#ffa76b" />
        <motion.g animate={opened ? { y: -14, rotate: -18 } : { y: 0 }} style={{ originX: '8px', originY: '28px' }}>
          <path d="M6 22a6 6 0 0 1 6-6h40a6 6 0 0 1 6 6v8H6z" fill="#ff8a3d" />
        </motion.g>
        <rect x="28" y="24" width="8" height="12" rx="2" fill="#ffc83d" />
        <path d="M8 42h48" stroke="#d6702e" strokeWidth="3" />
        {opened && <motion.g initial={{ scale: 0, y: 10 }} animate={{ scale: 1, y: -6 }}><path d="M32 10l6 8-6 8-6-8z" fill="#6fd3ff" /></motion.g>}
      </motion.svg>
      <div className="flex-1">
        <div className="font-display text-xl font-bold">{opened ? (opened.freeze ? 'A streak freeze!' : <>+<CountUp to={opened.gems} /> gems!</>) : 'Daily chest unlocked!'}</div>
        <div className="font-semibold text-muted">{opened ? (opened.freeze ? 'It protects your streak if you miss a day.' : 'Spend gems on streak freezes.') : 'You hit your daily goal. Tap to open.'}</div>
      </div>
    </motion.button>
  )
}

/** What each ending sounds like, unless the game has a voice of its own for it. */
const ENDINGS = { best: sfx.newBest, perfect: sfx.perfect, solved: sfx.win, over: sfx.roundOver }

export interface CelebrateProps extends Omit<EndingFacts, 'party'> {
  reward: Reward; mood?: Mood
  /** Stars earned out of three, in a game that gives them: Pi knocks them alight one by one. */
  stars?: number
  /** Ip was the opponent and lost, so it's there too. */
  beatIp?: boolean
  /** Confetti and an ending sound. On by default when Pi parties or is starstruck; when Pi itself was beaten (dizzy) the party is still on. */
  party?: boolean
  kicker: string; headline: ReactNode; sub?: ReactNode; tiles: ReactNode; children?: ReactNode
  onAgain: () => void; againLabel?: string; home?: string
  /** Another go at the board just finished, offered right under the score while it could earn more stars. R does it from the keyboard. */
  onRetry?: () => void; retryLabel?: string
  /** Par matched on a retry: a bigger party than a first solve. */
  nailed?: boolean
  /** The game's own sounds for some of the endings, in place of the shared ones. */
  voice?: Partial<Record<Ending, () => void>>
}

/**
 * The end-of-game screen shared by every mode: Pi's little show, headline, stat tiles,
 * animated XP bar, level-up overlay, new badges and the daily chest. After a
 * shared board (the Daily Puzzle or a challenge) the score sits on its stamped
 * calendar page, with the challenge card under it.
 */
export default function Celebrate({ stars, beatIp, reward, mood = 'party', party = mood === 'party' || mood === 'starstruck' || mood === 'cheer', kicker, headline, sub, tiles, children, onAgain, againLabel = 'Play again', onRetry, retryLabel = 'Retry this board', nailed = false, best, perfect, rang, over, voice, home = '/' }: CelebrateProps) {
  const shared = useContext(SharedContext)
  const [levelUp, setLevelUp] = useState(false), [filled, setFilled] = useState(false)
  const full = (stars ?? 0) >= 3, kind = winShowFor({ stars, best, party, beatIp, mood })
  // The sound and the confetti come when the last star is caught. The score and the buttons never wait.
  const [finale, setFinale] = useState(false), done = useCallback(() => setFinale(true), [])
  useEffect(() => {
    if (!finale || !party) return
    blast(nailed ? 1.6 : 0.8)
    if (full) starRain()
  }, [finale, party, nailed, full])
  // A new level waits for the stars too: its popup would cover Pi in mid-air.
  const rise = finale && filled && reward.leveledUp
  useEffect(() => { if (!rise) return; const t = setTimeout(() => setLevelUp(true), 700); return () => clearTimeout(t) }, [rise])
  const ending = endingFor({ party, best, perfect, rang, over })
  const played = useRef(false)
  useEffect(() => {
    if (!finale || played.current) return
    played.current = true
    if (ending) (voice?.[ending] ?? ENDINGS[ending])()
  }, [finale, ending, voice])
  // The keys as they are now, in a ref: a page that re-renders behind this screen must not restart the wait below.
  const keys = useRef({ onAgain, onRetry, levelUp })
  keys.current = { onAgain, onRetry, levelUp }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current
      if (k.levelUp || e.metaKey || e.ctrlKey || e.altKey) return
      // Enter on a focused button is that button's own click.
      if (e.key === 'Enter' && !(e.target as Element).closest?.('button, a')) k.onAgain()
      else if (k.onRetry && e.key.toLowerCase() === 'r') k.onRetry()
    }
    // A short wait, so a key still held from the last move can't skip the screen.
    const id = setTimeout(() => window.addEventListener('keydown', onKey), 600)
    return () => { clearTimeout(id); window.removeEventListener('keydown', onKey) }
  }, [])

  const score = (
    <>
      <WinStage kind={kind} stars={stars} held={levelUp} onDone={done} />
      <div className="text-center">
        <div className="mt-4 text-sm font-extrabold tracking-widest text-lilac-d">{kicker}</div>
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.15, type: 'spring', stiffness: 300, damping: 15 }}
          className="font-display text-5xl font-bold leading-tight text-violet-d">{headline}</motion.div>
        {sub && <div className="mt-1 font-bold text-muted">{sub}</div>}
      </div>
      <motion.div initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.08, delayChildren: 0.25 } } }} className="mt-5 grid grid-cols-3 gap-2.5">
        {tiles}
      </motion.div>
    </>
  )
  return (
    <div className="mx-auto max-w-md">
      {shared ? shared.page(score) : score}
      {/* Right under the score, on screen without scrolling: the near miss is when a retry pulls. */}
      {onRetry && <Btn tone="sun" onClick={onRetry} className="mt-5 w-full text-xl"><Icon name="refresh" size={20} className="mr-1.5 inline" />{retryLabel}</Btn>}
      <div className="mt-4 space-y-3">
        {shared?.after}
        <XpBar reward={reward} onFilled={() => setFilled(true)} />
        {reward.badges.map((b, i) => (
          <motion.div key={b.id} initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 1 + i * 0.25, duration: 0.5 }}
            className="flex items-center gap-3 rounded-3xl bg-violet p-4 text-white shadow-[0_5px_0_#4a2fc4]">
            <BadgeIcon badge={b} />
            <div><div className="text-xs font-extrabold tracking-widest text-sun">BADGE UNLOCKED</div><div className="font-display text-xl font-bold">{b.title}</div><div className="text-sm font-semibold text-[#e4dcff]">{b.desc}</div></div>
          </motion.div>
        ))}
        <Chest />
        {children}
      </div>
      <div className="mt-6 flex flex-col gap-3">
        <Btn tone="mint" onClick={onAgain} className="w-full text-xl">{shared?.moreLabel ?? againLabel}</Btn>
        <BtnLink to={home} tone="white">Back home</BtnLink>
      </div>
      <AnimatePresence>{levelUp && <LevelUp level={reward.after.level} onClose={() => setLevelUp(false)} />}</AnimatePresence>
    </div>
  )
}

/** A stat tile that pops in as part of Celebrate's staggered row. */
export function PopTile({ label, tone, children }: { label: string; tone: 'sun' | 'mint' | 'sky' | 'pink' | 'orange' | 'lilac'; children: ReactNode }) {
  const map = { sun: ['#ffc83d', '#d99a00', '#5c3d00', '#b87400'], mint: ['#22c493', '#138a66', '#0b3d2e', '#138a66'], sky: ['#6fd3ff', '#2a9fd6', '#063a52', '#1a7aa8'], pink: ['#ff8fb8', '#d65a8a', '#5c0f30', '#b8336b'], orange: ['#ffa76b', '#d6702e', '#5c2400', '#b8560f'], lilac: ['#c9b8ff', '#9a85e6', '#2a1f5c', '#5a3fe0'] }[tone]
  return (
    <motion.div variants={{ h: { y: 20, opacity: 0, scale: 0.8 }, s: { y: 0, opacity: 1, scale: 1 } }} transition={{ type: 'spring', stiffness: 400, damping: 18 }}
      className="overflow-hidden rounded-2xl text-center" style={{ background: map[0], boxShadow: `0 5px 0 ${map[1]}` }}>
      <div className="px-1 py-1.5 text-[11px] font-extrabold tracking-wider" style={{ color: map[2] }}>{label}</div>
      <div className="num mx-1 mb-1 rounded-xl bg-card py-2.5 text-2xl font-bold" style={{ color: `light-dark(${map[3]}, ${map[0]})` }}>{children}</div>
    </motion.div>
  )
}
