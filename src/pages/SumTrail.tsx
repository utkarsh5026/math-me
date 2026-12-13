import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import confetti from 'canvas-confetti'
import { Btn, Card, PageTitle, PALETTE, Ring, Segmented, type Tone } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { bestKey, hits, N, pickTarget, randomBoard, refill, step, xpForTrail, type Level, type Seconds } from '../lib/sumtrail'
import { comboMult, toNextMult, type Reward } from '../lib/game'
import { getData, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

interface Settings { level: Level; seconds: Seconds }
const KEY = 'mathme:sumtrail'
const DEFAULTS: Settings = { level: 'small', seconds: 60 }
const loadSettings = (): Settings => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return DEFAULTS } }

interface Result { trails: number; misses: number; longest: number; xp: number; bestCombo: number; durationMs: number }

export default function SumTrail() {
  const [s, setS] = useState<Settings>(loadSettings)
  const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup')
  const [run, setRun] = useState(0)
  const [out, setOut] = useState<{ r: Result; reward: Reward; isNew: boolean; prev?: number } | null>(null)
  useImmersive(phase === 'play')

  const save = (n: Settings) => { setS(n); localStorage.setItem(KEY, JSON.stringify(n)) }
  const key = bestKey(s.level, s.seconds)
  const start = () => { setRun(r => r + 1); setPhase('play') }
  const done = useCallback((r: Result) => {
    const prev = getData().best[key]
    const isNew = r.trails > 0 && setBest(key, r.trails)
    const reward = completeOther('sumtrail', { correct: r.trails, attempted: r.trails + r.misses, durationMs: r.durationMs, score: r.trails, xp: r.xp, bestCombo: r.bestCombo, tag: key })
    setOut({ r, reward, isNew, prev })
    setPhase('done')
  }, [key])

  if (phase === 'play') return <Board key={run} level={s.level} seconds={s.seconds} onDone={done} />
  if (phase === 'done' && out) return (
    <Celebrate reward={out.reward} mood={out.isNew ? 'starstruck' : 'party'} kicker={out.isNew ? 'NEW BEST!' : 'SUM TRAIL'} headline={`${out.r.trails} ${out.r.trails === 1 ? 'trail' : 'trails'}!`}
      sub={out.isNew ? (out.prev !== undefined ? `Beat your old best of ${out.prev}` : 'First score with these settings') : `Best: ${getData().best[key] ?? out.r.trails}`}
      onAgain={start}
      tiles={<>
        <PopTile label="TRAILS" tone="mint">{out.r.trails}</PopTile>
        <PopTile label="LONGEST" tone="sky">{out.r.longest}</PopTile>
        <PopTile label="BEST" tone="sun">{getData().best[key] ?? out.r.trails}</PopTile>
      </>} />
  )

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Sum Trail" sub="Draw one line through touching numbers that add up to the target." />
      <Card className="space-y-5">
        <div>
          <div className="mb-2 font-display text-lg font-semibold">Numbers</div>
          <Segmented value={s.level} onChange={v => save({ ...s, level: v })} options={[{ v: 'small', label: '1 to 9' }, { v: 'big', label: 'Up to 20' }]} />
        </div>
        <div>
          <div className="mb-2 font-display text-lg font-semibold">Time</div>
          <Segmented value={s.seconds} onChange={v => save({ ...s, seconds: v })} options={[{ v: 60, label: '60s' }, { v: 90, label: '90s' }, { v: 0, label: 'Calm' }]} />
        </div>
        <p className="text-sm font-semibold text-muted">Touching includes diagonals. Go past the target and the line snaps. Longer trails score more, and the target changes after every clear.</p>
      </Card>
      <div className="mt-3 text-center font-bold text-muted">Best with these settings: <span className="num text-ink">{getData().best[key] ?? '—'}</span></div>
      <Btn tone="mint" onClick={start} className="mt-4 w-full py-4 text-2xl" autoFocus>START</Btn>
      <Card className="mt-4">
        <h2 className="font-display text-xl font-bold">How to think about it</h2>
        <p className="mt-2 font-semibold leading-relaxed text-body">Start from a big number and ask what it still needs. For 17, a 9 needs 8 more, so look around the 9 for an 8, or for two neighbours like 5 and 3. Working out the gap is quicker than adding up guesses.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Long trails pay more, so once you see a short one, try stretching it: swap a 7 for a 4 and a 3 that sit side by side. Every target has at least one trail on the board.</p>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// The board: one game, from START to time up (or End game in Calm).
// ---------------------------------------------------------------------------
const CELL = 100, R = 38
const SIZE = N * CELL
/** Bubble colour follows its number, so equal numbers look alike. */
const BUBBLE_TONES: Tone[] = ['sky', 'pink', 'sun', 'mint', 'lilac', 'orange', 'lime', 'sky', 'pink']
const toneFor = (v: number) => BUBBLE_TONES[(v - 1) % BUBBLE_TONES.length]
const centre = (i: number) => ({ x: (i % N) * CELL + CELL / 2, y: Math.floor(i / N) * CELL + CELL / 2 })
const VIOLET = '#7b61ff', CORAL = '#ff6b6b'

interface Play { board: number[]; ids: number[]; target: number }
let nextId = 0
function freshPlay(level: Level): Play {
  const board = randomBoard(Math.random, level)
  return { board, ids: board.map(() => ++nextId), target: pickTarget(Math.random, board, level).target }
}

interface Floater { id: number; text: string; color: string }

function Board({ level, seconds, onDone }: { level: Level; seconds: Seconds; onDone: (r: Result) => void }) {
  const [play, setPlay] = useState<Play>(() => freshPlay(level))
  const [chain, setChainState] = useState<number[]>([])
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const [over, setOver] = useState(false)
  const [run, setRun] = useState(0)
  const [xp, setXp] = useState(0)
  const [trails, setTrails] = useState(0)
  const [left, setLeft] = useState(seconds * 1000)
  const [pi, react] = usePi(seconds && left < 10000 ? 'nervous' : 'focus')
  const [burst, setBurst] = useState<number | null>(null)
  const [floaters, setFloaters] = useState<Floater[]>([])
  const [done, setDone] = useState(false)

  const svg = useRef<SVGSVGElement>(null)
  const chainRef = useRef<number[]>([])
  const active = useRef<number | null>(null)
  const penSeen = useRef(false)
  const card = useAnimationControls()
  const board = useAnimationControls()
  const startedAt = useRef(performance.now())
  const finished = useRef(false)
  const floaterId = useRef(0)
  const stats = useRef({ trails: 0, misses: 0, longest: 0, xp: 0, run: 0, bestCombo: 0 })
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  const setChain = (c: number[]) => { chainRef.current = c; setChainState(c) }
  const sum = chain.reduce((a, i) => a + play.board[i], 0)

  const finish = useCallback(() => {
    if (finished.current) return
    finished.current = true
    setDone(true)
    const st = stats.current
    onDoneRef.current({ trails: st.trails, misses: st.misses, longest: st.longest, xp: st.xp, bestCombo: st.bestCombo, durationMs: performance.now() - startedAt.current })
  }, [])

  useEffect(() => {
    if (!seconds) return
    const end = startedAt.current + seconds * 1000
    const id = setInterval(() => {
      const ms = end - performance.now()
      setLeft(Math.max(0, ms))
      if (ms <= 0) { clearInterval(id); finish() }
    }, 100)
    return () => clearInterval(id)
  }, [seconds, finish])

  const float = (text: string, color: string) => {
    const id = ++floaterId.current
    setFloaters(f => [...f, { id, text, color }])
    setTimeout(() => setFloaters(f => f.filter(x => x.id !== id)), 900)
  }

  const breakRun = () => { stats.current.run = 0; stats.current.misses++; setRun(0) }

  const clear = (cells: number[]) => {
    const st = stats.current
    const r = st.run + 1
    const gained = xpForTrail(cells.length, r)
    st.run = r; st.trails++; st.xp += gained
    st.bestCombo = Math.max(st.bestCombo, r); st.longest = Math.max(st.longest, cells.length)
    setRun(r); setXp(st.xp); setTrails(st.trails)
    float(`+${gained}`, comboMult(r) > 1 ? '#d6702e' : '#138a66')
    if (comboMult(r) > comboMult(r - 1)) {
      sfx.combo(); setBurst(comboMult(r)); setTimeout(() => setBurst(null), 1100); react('cheer')
      confetti({ particleCount: 40 + 20 * comboMult(r), spread: 70, origin: { y: 0.45 }, colors: ['#ffc83d', '#ff8fb8', '#6fd3ff', '#22c493', '#7b61ff'], scalar: 0.9, disableForReducedMotion: true })
    } else { sfx.correct(r); react(cells.length >= 4 ? 'aha' : 'correct') }
    card.start({ scale: [1, 1.04, 1], transition: { duration: 0.25 } })
    const gone = new Set(cells)
    const nextBoard = refill(Math.random, play.board, cells, level)
    setPlay({ board: nextBoard, ids: play.ids.map((id, i) => (gone.has(i) ? ++nextId : id)), target: pickTarget(Math.random, nextBoard, level).target })
  }

  const overshoot = () => {
    sfx.wrong(); buzz(); react('oops'); setOver(true); breakRun()
    board.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } })
    setTimeout(() => { setOver(false); setChain([]); setTip(null) }, 420)
  }

  const skip = () => {
    if (over || finished.current) return
    sfx.tap(); breakRun(); react('shrug'); setChain([]); setTip(null); active.current = null
    setPlay(p => ({ ...p, target: pickTarget(Math.random, p.board, level).target }))
  }

  const toBoard = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE }
  }
  // Only the inner part of a bubble counts, so cutting a corner between two bubbles doesn't grab a diagonal by accident.
  const hit = (p: { x: number; y: number }) => play.board.findIndex((_, i) => { const c = centre(i); return Math.hypot(c.x - p.x, c.y - p.y) < R * 0.8 })

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'pen') penSeen.current = true
    if (e.pointerType === 'touch' && penSeen.current) return // a palm resting on the screen while using a pen
    if (active.current !== null || over || finished.current) return
    const p = toBoard(e), i = hit(p)
    if (i < 0) return
    e.preventDefault()
    active.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    setChain([i]); setTip(p); sfx.plink(0)
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current || over) return
    const p = toBoard(e)
    setTip(p)
    const i = hit(p)
    if (i < 0) return
    const r = step(play.board, chainRef.current, i, play.target)
    if (r.kind === 'ignore') return
    setChain(r.chain)
    if (r.kind === 'over') { active.current = null; overshoot() }
    else sfx.plink(r.chain.length - 1)
  }
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current) return
    active.current = null
    const c = chainRef.current
    if (!finished.current && hits(play.board, c, play.target)) clear(c)
    else if (c.length) sfx.retract()
    setChain([]); setTip(null)
  }

  if (done) return null

  const timed = seconds > 0
  const low = timed && left < 10000
  const mult = comboMult(run)
  const line = [...chain.map(centre), ...(tip && !over ? [tip] : [])].map(p => `${p.x},${p.y}`).join(' ')
  const ringColor = over ? CORAL : sum === play.target ? '#22c493' : '#ffc83d'

  return (
    <div className="mx-auto flex max-w-md flex-col select-none">
      {/* Top bar: quit, time, XP (the same as Drill's) */}
      <div className="flex items-center gap-3">
        <Link to="/" aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></Link>
        <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line">
          {timed ? (
            <motion.div className="h-full rounded-full" animate={{ width: `${Math.max(left / (seconds * 1000), 0.02) * 100}%`, backgroundColor: low ? '#ff6b6b' : '#22c493' }}
              transition={{ duration: 0.1, ease: 'linear' }} style={{ boxShadow: 'inset 0 -5px 0 rgba(0,0,0,.12), inset 0 4px 0 rgba(255,255,255,.35)' }} />
          ) : <div className="h-full w-full rounded-full bg-lilac" />}
        </div>
        <div className="num flex items-center gap-1 text-lg font-bold text-sun-d" aria-label={`${xp} XP this game`}>
          <Icon name="star" size={20} fill="currentColor" weight={0} />
          <motion.span key={xp} initial={{ scale: 1.4 }} animate={{ scale: 1 }}>{xp}</motion.span>
        </div>
      </div>

      {/* Chips */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm font-extrabold">
        <span className={`num rounded-full px-3 py-1 ${low ? 'bg-coral-l text-bad' : 'bg-[light-dark(#fff3d1,#3a2d0d)] text-[light-dark(#8a5a00,#ffd36b)]'}`}>
          {timed ? `${Math.ceil(left / 1000)}s` : `${trails} ${trails === 1 ? 'trail' : 'trails'}`}
        </span>
        <AnimatePresence mode="popLayout">
          {run > 0 && (
            <motion.span key={mult} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}
              className="flex items-center gap-1 rounded-full bg-[light-dark(#ffe3d1,#3d2112)] px-3 py-1 text-[light-dark(#b8460c,#ffa76b)]">
              <Icon name="flame" size={15} />{run} in a row{mult > 1 && <span className="ml-1 rounded-full bg-[#d6702e] px-1.5 text-white">x{mult}</span>}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <div className="mt-1 h-4 text-center text-xs font-bold text-muted">{run > 0 && toNextMult(run) > 0 ? `${toNextMult(run)} more for x${mult + 1}` : ''}</div>

      {/* Target card */}
      <div className="relative mt-6">
        <div className="absolute -top-8 -left-3 z-10"><Mascot {...pi} combo={mult} size={64} /></div>
        <motion.div animate={card} className="relative flex items-center gap-4 rounded-[28px] bg-card px-5 py-4 shadow-[0_6px_0_var(--color-side)]">
          <Ring value={sum / play.target} size={78} color={ringColor} track="var(--color-line)">
            <span className={`num text-2xl font-bold ${over ? 'text-bad' : ''}`} data-testid="sum">{sum}</span>
          </Ring>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold tracking-widest text-lilac-d">MAKE</div>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={`${play.target}-${trails}-${stats.current.misses}`} initial={{ scale: 0.6, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                className="num text-5xl font-bold leading-none" aria-live="polite" data-testid="target">{play.target}</motion.div>
            </AnimatePresence>
            <div className="num mt-1 h-5 truncate text-sm font-bold text-muted">{chain.map(i => play.board[i]).join(' + ')}</div>
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-2" aria-hidden="true">
            <AnimatePresence>
              {floaters.map(f => (
                <motion.div key={f.id} initial={{ y: 10, opacity: 0, scale: 0.6 }} animate={{ y: -50, opacity: [0, 1, 1, 0], scale: 1.1 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.9, ease: 'easeOut' }} className="num absolute right-6 text-3xl font-bold" style={{ color: f.color }}>{f.text}</motion.div>
              ))}
            </AnimatePresence>
          </div>
        </motion.div>
        <AnimatePresence>
          {burst && (
            <motion.div initial={{ scale: 0.3, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 1.6, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 14 }} className="pointer-events-none absolute inset-x-0 -top-12 z-20 flex justify-center" aria-hidden="true">
              <div className="font-display text-4xl font-bold text-orange drop-shadow-[0_4px_0_#d6702e]" style={{ WebkitTextStroke: '2px white' }}>COMBO x{burst}!</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Board */}
      <motion.div animate={board} className="mt-5 rounded-[28px] bg-soft p-2 shadow-[inset_0_3px_0_var(--color-side)]">
        <svg ref={svg} viewBox={`0 0 ${SIZE} ${SIZE}`} className="block w-full cursor-crosshair touch-none"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          role="img" aria-label={`Number grid, 4 by 4. Make ${play.target}. Numbers row by row: ${play.board.join(', ')}.`}>
          {chain.length > 0 && <polyline points={line} fill="none" stroke={over ? CORAL : VIOLET} strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />}
          <AnimatePresence>
            {play.board.map((v, i) => {
              const c = centre(i), [face, side, text] = PALETTE[toneFor(v)], inChain = chain.includes(i)
              return (
                <motion.g key={play.ids[i]} initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1, scale: inChain ? 1.12 : 1 }} exit={{ scale: 0, opacity: 0, transition: { duration: 0.18 } }}
                  transition={{ type: 'spring', stiffness: 500, damping: 26 }} style={{ originX: `${c.x}px`, originY: `${c.y}px` }}>
                  <circle cx={c.x} cy={c.y + 5} r={R} fill={side} />
                  <circle cx={c.x} cy={c.y} r={R} fill={face} stroke={inChain ? (over ? CORAL : VIOLET) : 'none'} strokeWidth={6} />
                  <text x={c.x} y={c.y + 13} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={v >= 10 ? 32 : 38} fill={text} style={{ pointerEvents: 'none' }}>{v}</text>
                </motion.g>
              )
            })}
          </AnimatePresence>
        </svg>
      </motion.div>
      <p className="mt-3 text-center text-xs font-bold text-muted">Touching includes diagonals · draw back over a number to undo · lift on the target to clear</p>
      <div className="mt-2 flex justify-center gap-2">
        <button onClick={skip} className="rounded-xl px-3 py-2 font-extrabold text-muted hover:text-ink">Skip target</button>
        {!timed && <button onClick={finish} className="rounded-xl px-3 py-2 font-extrabold text-muted hover:text-ink">End game</button>}
      </div>
    </div>
  )
}
