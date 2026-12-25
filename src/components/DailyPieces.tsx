import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PALETTE, type Tone } from './ui'
import { Icon } from './icons'
import MiniArt from './MiniArt'
import Mascot from './Mascot'
import { Pal } from './Pal'
import { ALL_PUZZLES } from './games'
import { clock, compareSolves, dateLabel, lastWeek, planFor, puzzleNumber, shareLine, starText, versusLine, type DailyMode, type DayResult, type Solve } from '../lib/dailyPuzzle'
import { useData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'
import { preloadPage } from '../routes'

/**
 * The Daily Puzzle's pieces, in the Tear-off look: a calendar page that tears
 * away to show the board, and comes back stamped once it is solved. A friend's
 * challenge is a page from the same calendar.
 */

export const gameOf = (mode: DailyMode) => ALL_PUZZLES.find(g => g.mode === mode)!

/** A page of the calendar: a coral header with two punched holes. */
export function CalendarPage({ left, right, children }: { left: string; right: string; children: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-card shadow-[0_6px_0_var(--color-side)]">
      <div className="flex items-center justify-between bg-coral px-5 pt-4 pb-2 font-display font-bold text-deep"><span>{left}</span><span className="num">{right}</span></div>
      <span className="absolute top-1.5 left-1/2 flex -translate-x-1/2 gap-10" aria-hidden="true">{[0, 1].map(i => <span key={i} className="h-3 w-2 rounded-full bg-deep/40" />)}</span>
      {children}
    </div>
  )
}

function Stars({ n, size }: { n: number; size: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map(i => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7-6.2-3.6-6.2 3.6 1.4-7L2 9.3l7-.8z" fill={i < n ? '#ffc83d' : 'rgba(120,100,190,.22)'} stroke={i < n ? '#d99a00' : 'transparent'} strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  )
}

/** The stamp on a solved page. `land`: it thumps down now, with its sound; otherwise it is already there. With reduced motion it only fades in. */
export function Stamp({ r, land = false, className = '' }: { r: Solve; land?: boolean; className?: string }) {
  const still = useReducedMotion()
  useEffect(() => {
    if (!land) return
    const t = setTimeout(() => { sfx.stamp(); buzz(25) }, 330)
    return () => clearTimeout(t)
  }, [land])
  return (
    <motion.div initial={!land ? false : still ? { opacity: 0, rotate: -11 } : { scale: 2.2, rotate: -30, opacity: 0 }} animate={{ scale: 1, rotate: -11, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 24, delay: 0.25 }}
      className={`rounded-2xl border-4 border-[#138a66] bg-white/95 px-3 py-1.5 text-center text-[#138a66] ${className}`}>
      <div className="font-display text-xl font-bold leading-none tracking-wide">{r.proved ? 'PROVED' : r.stars < 3 ? 'SOLVED' : r.moves !== undefined ? 'PAR!' : 'PERFECT'}</div>
      <Stars n={r.stars} size={20} />
    </motion.div>
  )
}

/** The last seven days: gold for 3 stars, mint for a solve, hollow for a day not played. Nothing is ever crossed out. */
export function Week({ today }: { today: string }) {
  const d = useData(), days = lastWeek(d.dailyPuzzle, today)
  return (
    <div className="flex justify-between gap-1" role="img" aria-label={`Last 7 days: ${days.filter(x => x.stars).length} solved`}>
      {days.map(({ day, letter, stars }) => {
        const now = day === today, tone: Tone | null = stars === 3 ? 'sun' : stars ? 'mint' : null
        return (
          <span key={day} className="flex flex-col items-center gap-1">
            <motion.span initial={now && tone ? { scale: 0 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 16, delay: 0.5 }}
              className="grid size-7 place-items-center rounded-full text-deep"
              style={tone ? { background: PALETTE[tone][0], boxShadow: `0 2px 0 ${PALETTE[tone][1]}` } : { border: `2px ${now ? 'solid var(--color-violet)' : 'dashed var(--color-line)'}` }}>
              {tone && <Icon name={stars === 3 ? 'star' : 'check'} size={14} weight={3} />}
            </motion.span>
            <span className={`text-[11px] font-extrabold ${now ? 'text-ink' : 'text-muted'}`}>{now ? 'Today' : letter}</span>
          </span>
        )
      })}
    </div>
  )
}

/** How a solve went, in words: "6 moves in 1:24". */
export const solveText = (r: Solve) => (r.proved ? `Proved impossible in ${clock(r.ms)}` : r.moves !== undefined ? `${r.moves} ${r.moves === 1 ? 'move' : 'moves'} in ${clock(r.ms)}` : `Solved in ${clock(r.ms)}`)

/** Home's card. Not played: tap and the page tears off, then the board opens. Played: stamped, and it opens the day's result. */
export function DailyCard({ today }: { today: string }) {
  const d = useData(), nav = useNavigate(), still = useReducedMotion()
  const done = d.dailyPuzzle[today] as DayResult | undefined
  const { mode, level } = planFor(today), g = gameOf(mode)
  const [torn, setTorn] = useState(false)
  useEffect(() => { if (!torn) return; const t = setTimeout(() => nav('/today'), still ? 150 : 420); return () => clearTimeout(t) }, [torn, nav, still])
  const warm = () => { preloadPage('/today'); preloadPage(g.to) }
  const open = () => { if (torn) return; warm(); sfx.tear(); buzz(15); setTorn(true) }
  const face = [PALETTE[g.tone][0], PALETTE[g.tone][2]]
  return (
    <section className="relative" aria-label="Daily Puzzle">
      <div className="absolute inset-x-2 -bottom-1.5 h-16 rounded-3xl bg-card shadow-[0_6px_0_var(--color-side)]" aria-hidden="true" />
      <motion.div style={{ transformOrigin: '0% 0%' }} className="relative" animate={!torn ? { opacity: 1 } : still ? { opacity: 0 } : { rotate: 16, y: 260, x: 30, opacity: 0 }} transition={{ duration: 0.38, ease: [0.5, 0, 0.8, 0.4] }}>
        <CalendarPage left={dateLabel(today)} right={`DAILY #${puzzleNumber(today)}`}>
          <div className="p-5 pb-4">
            <div className="flex items-center gap-4">
              <span className="grid size-24 shrink-0 place-items-center rounded-3xl" style={{ background: face[0], color: face[1] }}><span className="scale-125"><MiniArt to={g.to} /></span></span>
              <div>
                <div className="font-display text-3xl font-bold leading-none">{g.title}</div>
                <p className="mt-1.5 font-semibold text-muted">{done ? solveText(done) : level === 'Hard' ? `${g.sub}. Sunday's is a hard one!` : g.sub}</p>
              </div>
            </div>
            {done && <Stamp r={done} className="absolute top-14 right-3" />}
            {done ? <Btn tone="white" depth={4} className="mt-4 w-full text-base" onClick={() => nav('/today')}>See today's page</Btn>
              : <Btn className="mt-4 w-full" silent onClick={open} onPointerEnter={warm} onFocus={warm}>Play today's board</Btn>}
            <div className="mt-5"><Week today={today} /></div>
          </div>
        </CalendarPage>
      </motion.div>
    </section>
  )
}

/** A friend is always the same little robot: links carry a score, never a name. */
export const Friend = ({ size }: { size: number }) => <Pal to="/robots" tone="orange" icon="robot" size={size} />

/** Your solve beside your friend's. Move counts show only here, once both have finished. */
export function Versus({ you, friend }: { you: Solve; friend: Solve }) {
  const c = compareSolves(you, friend)
  const row = (who: string, face: ReactNode, r: Solve, top: boolean) => (
    <div className="flex items-center gap-3 rounded-2xl p-2.5" style={{ background: top ? 'var(--color-mint-l)' : 'var(--color-soft)' }}>
      <span className="grid size-11 shrink-0 place-items-center">{face}</span>
      <span className="flex-1 font-display text-lg font-bold">{who}</span>
      <span className="text-right"><Stars n={r.stars} size={18} /><span className="num block text-sm font-bold text-muted">{r.moves !== undefined && !r.proved ? `${r.moves} ${r.moves === 1 ? 'move' : 'moves'} · ` : ''}{clock(r.ms)}</span></span>
    </div>
  )
  return (
    <Card>
      <h2 className="mb-3 font-display text-xl font-bold">{versusLine(you, friend)}</h2>
      <div className="grid gap-2">{row('You', <Mascot mood={c >= 0 ? 'proud' : 'think'} size={44} />, you, c >= 0)}{row('Your friend', <Friend size={40} />, friend, c <= 0)}</div>
    </Card>
  )
}

/** The challenge card: the line and the link, sent with the phone's own share sheet or copied. */
export function ShareBox({ mode, r, day, link }: { mode: DailyMode; r: Solve; day: string | null; link: string }) {
  const [note, setNote] = useState('')
  const url = `${location.origin}${import.meta.env.BASE_URL}c/${link}`, line = shareLine(mode, r, day)
  const share = async () => {
    const text = `${line}\nCan you do better?`
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ text, url }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
    }
    try { await navigator.clipboard.writeText(`${text} ${url}`); setNote('Copied. Paste it to a friend!') }
    catch { setNote('Copying is blocked here. Select the link above instead.') }
  }
  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Challenge a friend</h2>
      <div className="mt-2 rounded-2xl bg-soft p-3 text-[15px] font-bold">
        <div>{line}</div>
        <div className="text-violet-d">Can you do better?</div>
        <div className="truncate text-sm text-muted select-all">{url}</div>
      </div>
      <Btn className="mt-3 w-full" onClick={share}>Share this board</Btn>
      <p className="mt-2 min-h-6 text-center text-sm font-bold text-muted" aria-live="polite">{note || 'Opens this exact board. No moves given away.'}</p>
    </Card>
  )
}

/** The line over a shared board, where a game's level picker usually is. */
export function Strip({ label, friend }: { label: string; friend: Solve | null }) {
  return (
    <div className="mb-3 flex min-h-8 items-center justify-between text-sm font-extrabold text-muted">
      <span>{label}</span>
      {friend && <span className="flex items-center gap-2"><Friend size={28} /><span role="img" aria-label={`Your friend got ${friend.stars} of 3 stars`}>{starText(friend.stars)}</span></span>}
    </div>
  )
}
