import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import { Btn, Card, Chip, PageTitle } from '../components/ui'
import { PiWay, useRetry } from '../components/PuzzleKit'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import GateRunnerHowTo from '../components/GateRunnerHowTo'
import { GATE_TONE, kindOf, Track, type Floater, type Kind, type WallState } from '../components/GateRunnerPieces'
import {
  begin, bestFrom, choiceLabel, finished, generate, greedy, label, LEVELS, levelTag, nextLevel, par as parOf, runMiss, split, starsFor,
  SUGGEST_AFTER, tap, taps, xpFor, solve, type Board, type Choice, type Level, type Stars, type State,
} from '../lib/gateRunner'
import { CAPPED_STARS } from '../lib/puzzle'
import type { Reward } from '../lib/game'
import { completeOther } from '../lib/play'
import { getData, setBest } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

/**
 * Gate Runner's short tracks, the game it began as (Stampede in GateRunner.tsx
 * is the main one now): lead a crowd of Pis up a track of gates, one row at
 * a time, and break the wall at the top. Stay in your lane or step one lane
 * sideways; from Medium up the bigger gate now is often the wrong one. Rules,
 * boards, par and the reveal live in src/lib/gateRunner.ts; the pieces in
 * src/components/GateRunnerPieces.tsx.
 */

const LEVEL_KEY = 'mathme:gates:level'
const BLURB: Record<Level, string> = {
  Easy: 'Two lanes, + and ×. Learn when × beats +.',
  Medium: 'Three lanes, one step sideways. The bigger gate isn’t always best.',
  Hard: 'Traps: − and ÷ shrink the crowd, n² can make it explode.',
  Expert: 'Pick-two rows: you take two gates, and the order matters.',
}
/** "Par in reach" shows during play on these levels; on the others only the results say where par slipped. */
const LIVE_PAR: readonly Level[] = ['Easy', 'Medium']

const fmtTime = (ms: number) => { const t = Math.floor(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` }
const timeKey = (l: Level) => `gates:${l}:time`
const streakKey = (l: Level) => `gates:${l}:streak`

interface End { path: Choice[]; final: number; ms: number }

/** Room for the track: the window less the HUD and the hint line. */
function useTrackRoom() {
  const get = () => (typeof window === 'undefined' ? 800 : window.innerHeight) - 150
  const [h, setH] = useState(get)
  useEffect(() => { const f = () => setH(get()); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f) }, [])
  return h
}

function Play({ board, watch, onEnd, onQuit }: { board: Board; watch?: Choice[]; onEnd: (e: End) => void; onQuit: () => void }) {
  const par = useRef(parOf(board)).current
  const [s, setS] = useState<State>(() => begin(board))
  const [fx, setFx] = useState<{ kind: Kind; pulse: number; floater: Floater | null }>({ kind: null, pulse: 0, floater: null })
  const [alive, setAlive] = useState(true)
  const [wall, setWall] = useState<WallState>('up')
  const [pi, react] = usePi('focus')
  const [now, setNow] = useState(0)
  const live = LIVE_PAR.includes(board.level)
  const room = useTrackRoom()
  const sRef = useRef(s)
  const t0 = useRef(performance.now())
  const busy = useRef(false)
  const timers = useRef<number[]>([])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => { const id = setInterval(() => !busy.current && setNow(performance.now() - t0.current), 250); return () => clearInterval(id) }, [])

  const press = useCallback((j: number) => {
    if (busy.current) return
    const cur = sRef.current
    const next = tap(board, cur, j)
    if (!next) { sfx.bump(); return }
    sRef.current = next
    setS(next)
    const g = board.rows[cur.r].gates[j]
    const kind = kindOf(cur.x, next.x, g)
    setFx(f => ({ kind, pulse: f.pulse + 1, floater: { id: f.pulse + 1, text: `${label(g)} → ${next.x.toLocaleString()}`, tone: GATE_TONE[g[0]] } }))
    if (kind === 'square') { sfx.square(); react('impressed') }
    else if (kind === 'grow') sfx.grow(g[0] === 'x')
    else if (kind === 'shrink') { sfx.shrink(); buzz(40) }
    // Par still in reach? Shown (and Pi shrugs) only on the levels that show it live.
    if (alive && bestFrom(board, next) < par) {
      setAlive(false)
      if (live && !watch) { sfx.bump(); react('shrug') }
    }
    if (finished(board, next)) {
      busy.current = true
      const ms = performance.now() - t0.current
      setNow(ms)
      // A crowd wiped out half way through a pick-two row: finish that row's choice so the route reads whole.
      const path = next.r < board.rows.length && next.first !== null ? [...next.path, [next.first, (next.first + 1) % 3] as const] : next.path
      const cleared = next.x >= board.wall
      later(() => {
        setWall(cleared ? 'broken' : 'held')
        if (cleared) {
          sfx.crumble(); later(() => sfx.solved(next.x >= par), 260); react(next.x >= par ? 'party' : 'cheer')
          confetti({ particleCount: next.x >= par ? 140 : 70, spread: 80, origin: { y: 0.25 }, disableForReducedMotion: true })
        } else { sfx.wrong(); buzz(120); react('oops') }
      }, 450)
      later(() => onEnd({ path, final: next.x, ms }), 1800)
    }
  }, [board, par, alive, live, watch, react, onEnd])

  // Watch Pi's way: the best route, one tap every 650 ms.
  useEffect(() => {
    if (!watch) return
    taps(watch).forEach((j, i) => later(() => press(j), 700 + i * 650))
    // Runs once: press reads the state from a ref.
  }, [])

  // Keys: ← ↑ → step left, straight on, right; on a pick-two row they (and 1 2 3) pick the left, middle and right gate.
  useEffect(() => {
    if (watch) return
    const k = (e: KeyboardEvent) => {
      const cur = sRef.current, row = board.rows[cur.r]
      if (!row) return
      const num = ['1', '2', '3'].indexOf(e.key)
      const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' ? 0 : null
      if (d === null && num < 0) return
      e.preventDefault()
      if (row.pick2) press(num >= 0 ? num : d! + 1)
      else if (num >= 0) press(num)
      else if (board.lanes === 2) press(d === 0 ? cur.lane : d! < 0 ? 0 : 1)
      else press(Math.max(0, Math.min(2, cur.lane + d!)))
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [board, press, watch])

  // Swipe left or right on the track to step a lane.
  const swipe = useRef<number | null>(null)
  const row = board.rows[s.r]

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-3 flex items-center gap-2">
        <button type="button" onClick={() => { sfx.tap(); onQuit() }} aria-label="Quit" className="grid size-10 place-items-center rounded-2xl bg-card text-muted shadow-[0_3px_0_var(--color-side)]"><Icon name="x" size={20} /></button>
        <div className="flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 font-extrabold text-ink shadow-[0_3px_0_var(--color-side)]"><Icon name="clock" size={18} /><span className="num">{fmtTime(now)}</span></div>
        {live && !watch && (
          <motion.div key={String(alive)} initial={{ scale: alive ? 1 : 1.15 }} animate={{ scale: 1 }} title={alive ? 'Par is still in reach' : 'Par is out of reach on this run'}
            className="flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 font-extrabold shadow-[0_3px_0_var(--color-side)]" style={{ color: alive ? 'var(--color-sun-d)' : 'var(--color-muted)' }}>
            <Icon name="star" size={18} fill={alive ? 'currentColor' : 'none'} /><span className="text-sm">{alive ? 'Par in reach' : 'Off par'}</span>
          </motion.div>
        )}
        <span className="ml-auto rounded-full bg-mint px-3 py-1.5 text-sm font-extrabold text-deep">{watch ? 'Pi’s way' : board.level}</span>
      </div>
      <div className="touch-pan-y"
        onPointerDown={e => { swipe.current = e.clientX }}
        onPointerUp={e => {
          if (swipe.current === null || watch) return
          const dx = e.clientX - swipe.current; swipe.current = null
          const cur = sRef.current, r = board.rows[cur.r]
          if (Math.abs(dx) < 40 || !r || r.pick2) return
          press(board.lanes === 2 ? (dx < 0 ? 0 : 1) : Math.max(0, Math.min(2, cur.lane + (dx < 0 ? -1 : 1))))
        }}>
        <Track board={board} s={s} wall={wall} kind={fx.kind} pulse={fx.pulse} floater={fx.floater} maxH={room}
          onTap={watch ? undefined : press} pi={<Mascot {...pi} size={50} />} label={`Gate Runner track, ${board.rows.length} rows, wall ${board.wall}`} />
      </div>
      <p className="mt-2 text-center text-sm font-bold text-muted" aria-live="polite">
        {finished(board, s) ? (s.x >= board.wall ? 'Through!' : s.x <= 0 ? 'Everyone’s gone!' : 'Not enough to break the wall') :
          watch ? 'Pi takes the best route' :
          row?.pick2 ? (s.first === null ? 'Pick two: tap the first gate' : 'Now the second gate') : 'Tap a gate or swipe. ← ↑ → on a keyboard'}
      </p>
    </div>
  )
}

function StarRow({ n }: { n: Stars }) {
  return (
    <span className="inline-flex gap-1 text-sun-d" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map(i => (
        <motion.span key={i} initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 15, delay: 0.3 + i * 0.15 }}>
          <Icon name="star" size={44} fill={i < n ? 'currentColor' : 'none'} className={i < n ? '' : 'text-line'} />
        </motion.span>
      ))}
    </span>
  )
}

export default function GateTracks({ onBack }: { onBack: () => void }) {
  const help = useHowTo('gates')
  const [level, setLevelState] = useState<Level>(() => loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS))
  const [phase, setPhase] = useState<'setup' | 'play' | 'watch' | 'done'>('setup')
  const [board, setBoard] = useState<Board>(() => generate(level))
  const [runKey, setRunKey] = useState(0)
  const [streak, setStreak] = useState(0)
  const [out, setOut] = useState<{ end: End; stars: Stars; par: number; reward: Reward; record: boolean } | null>(null)
  useImmersive(phase !== 'setup')
  const [looked, setLooked] = useState(false)
  /** The same track again. Once Pi's choices have been seen, stars cap at 2. */
  const retry = useRetry(board, () => { setRunKey(k => k + 1); setLooked(false); setPhase('play') })
  const { paid, seen, stars: before } = retry

  const setLevel = (l: Level) => { setLevelState(l); savePref(LEVEL_KEY, l); setStreak(0) }
  const start = (l = level) => { setBoard(generate(l)); setLooked(false); setRunKey(k => k + 1); setPhase('play') }
  const end = useCallback((e: End) => {
    const par = parOf(board)
    const got = starsFor(board, e.final, par)
    const stars = seen ? Math.min(got, CAPPED_STARS) as Stars : got
    const atPar = stars === 3
    // A streak and the fastest par are for tracks met fresh.
    const fresh = paid === undefined
    const nextStreak = atPar && fresh ? streak + 1 : 0
    setStreak(nextStreak)
    const record = atPar && fresh && setBest(timeKey(board.level), Math.round(e.ms), true)
    if (nextStreak > 0) setBest(streakKey(board.level), nextStreak)
    const reward = completeOther('gates', {
      paid,
      correct: stars > 0 ? 1 : 0, attempted: 1, durationMs: Math.round(e.ms), score: e.final, xp: xpFor(board.level, stars),
      tag: levelTag(board.level), par: atPar, ...(stars > 0 ? { stars } : {}), bestCombo: nextStreak,
    })
    setOut({ end: e, stars, par, reward, record })
    setPhase('done')
  }, [board, streak, paid, seen])
  const watched = useCallback(() => setPhase('done'), [])

  if (phase === 'play') return <Play key={runKey} board={board} onEnd={end} onQuit={() => setPhase('setup')} />
  if (phase === 'watch') return <Play key={`w${runKey}`} board={board} watch={solve(board).path} onEnd={watched} onQuit={watched} />

  if (phase === 'done' && out) {
    const { end: e, stars, par } = out
    const sp = stars === 3 ? null : split(board, e.path)
    const g = greedy(board).x
    const miss = runMiss(board, e.final, par), open = looked || seen
    const canRetry = Math.max(stars, before ?? 0) < (open ? CAPPED_STARS : 3), nailed = stars === 3 && before !== null
    const up = nextLevel(board.level)
    return (
      <Celebrate stars={stars} rang={stars > 0} best={out.record} reward={out.reward} mood={stars === 3 ? 'party' : stars > 0 ? 'cheer' : 'encourage'} party={stars === 3}
        kicker={out.record ? 'NEW FASTEST PAR!' : stars === 3 ? 'PAR!' : stars > 0 ? 'WALL SMASHED' : e.final <= 0 ? 'EVERYONE’S GONE' : 'THE WALL HELD'}
        headline={<><StarRow n={stars} />{(miss || nailed) && <div className="mt-1 text-4xl">{miss ?? 'Nailed it!'}</div>}</>} nailed={nailed}
        onRetry={canRetry ? () => retry.again({ stars, xp: xpFor(board.level, stars), seen: looked }) : undefined} retryLabel="Retry this track"
        sub={streak > 1 ? `${streak} par runs in a row` : `${board.level} · wall ${board.wall.toLocaleString()}`}
        onAgain={() => start()} againLabel="Next run"
        tiles={<>
          <PopTile label="CROWD" tone="pink">{e.final.toLocaleString()}</PopTile>
          <PopTile label="PAR" tone="sun">{par.toLocaleString()}</PopTile>
          <PopTile label="TIME" tone="sky">{fmtTime(e.ms)}</PopTile>
        </>}>
        {up && streak >= SUGGEST_AFTER && (
          <Card tone="lilac" className="flex items-center gap-3">
            <Mascot mood="proud" size={60} />
            <div className="flex-1">
              <div className="font-display text-lg font-bold">{streak} at par in a row!</div>
              <div className="text-sm font-bold">Ready for {up}? {BLURB[up]}</div>
            </div>
            <Btn tone="white" depth={4} className="!px-3 !py-2 !text-base" onClick={() => { setLevel(up); start(up) }}>Try {up}</Btn>
          </Card>
        )}
        {sp && (
          <PiWay hidden={canRetry && !open} onShow={() => { sfx.tap(); setLooked(true) }} label="Where did par slip away?">
          <Card>
            <div className="text-[11px] font-extrabold tracking-widest text-mint-d">WHERE PAR SLIPPED AWAY</div>
            <p className="mt-1 font-semibold text-body">
              Row {sp.row + 1}, with {sp.before.toLocaleString()}: you took <b>{choiceLabel(board, sp.row, sp.mine)}</b> ({sp.mineX.toLocaleString()}).{' '}
              {typeof sp.best !== 'number'
                ? <>Pi ran <b>{choiceLabel(board, sp.row, sp.best)}</b> ({sp.bestX.toLocaleString()}). Same kind of choice, a better order.</>
                : sp.bestX < sp.mineX
                  ? <>Pi took the smaller <b>{choiceLabel(board, sp.row, sp.best)}</b> ({sp.bestX.toLocaleString()}), because of where that lane leads.</>
                  : <>Pi took <b>{choiceLabel(board, sp.row, sp.best)}</b> ({sp.bestX.toLocaleString()}).</>}
              {' '}After that, the best you could reach was {sp.kept.toLocaleString()}.
            </p>
          </Card>
          </PiWay>
        )}
        <p className="text-center text-sm font-bold text-muted">
          {board.level === 'Easy' ? 'On Easy the bigger gate is always right. From Medium up, it isn’t.'
            : `Picking the bigger gate every time reaches ${g.toLocaleString()}: not enough for the wall.`}
        </p>
        {stars < 3 && !(canRetry && !open) && <Btn tone="white" className="w-full" onClick={() => { setLooked(true); setPhase('watch') }}>Watch Pi’s way</Btn>}
      </Celebrate>
    )
  }

  const best = getData().best
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Short tracks" sub="Grow your crowd and smash the wall. Practises order of operations and planning ahead." action={<HowToBtn onClick={help.show} />} />
      <div className="flex flex-wrap gap-2">
        {LEVELS.map(l => <Chip key={l} tone="mint" on={l === level} onClick={() => setLevel(l)}>{l}</Chip>)}
      </div>
      <Card className="mt-4 flex items-center gap-3">
        <Mascot mood="think" size={64} />
        <div>
          <div className="font-display text-lg font-bold">{level}</div>
          <p className="text-sm font-semibold text-body">{BLURB[level]}</p>
        </div>
      </Card>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Fastest par: {best[timeKey(level)] ? fmtTime(best[timeKey(level)]) : '—'}</span>
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Best par streak: {best[streakKey(level)] ?? '—'}</span>
      </div>
      <Btn tone="mint" onClick={() => start()} className="mt-5 w-full py-4 text-2xl" autoFocus>START</Btn>
      <button type="button" onClick={() => { sfx.tap(); onBack() }} className="mt-6 w-full text-center text-sm font-extrabold text-muted underline decoration-2 underline-offset-4">Back to the stampede</button>
      <AnimatePresence>{help.open && <GateRunnerHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}
