import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, LevelBar } from '../components/PuzzleKit'
import { DominoBoard, Tally, TONES, type Lit, type Piece } from '../components/DominoesPieces'
import DominoesHowTo from '../components/DominoesHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import {
  bestKey, chain, deal, fallAt, fits, judge, pairUp, levelKey, LEVELS, missWords, proofWords, RULES, squares, starsForBoard, stuck, xpForBoard,
  type Deal, type Level, type Open, type Verdict,
} from '../lib/dominoes'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import { formatMs } from '../lib/dates'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Dominoes: cover every square of a board with holes using dominoes, or
 * prove it can't be done by marking the area that can't be covered. The
 * rules live in src/lib/dominoes.ts; the tray and pieces in
 * src/components/DominoesPieces.tsx.
 */

/** The new best has a sound of its own; the chain has already said the rest. */
const VOICE = { best: sfx.dominoBest }

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:dominoes:level'

export default function Dominoes() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, deal: deal(l), n: 1, round: 0 }
  })
  const help = useHowTo('dominoes')
  const next = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(r => ({ level: l, deal: deal(l), n: fresh ? 1 : r.n + 1, round: r.round + 1 }))
  }
  const { level, n, round } = run
  const R = RULES[level]
  return <>
    <Game key={round} d={run.deal} level={level} kicker={`${level.toUpperCase()} · BOARD ${n}`} onHelp={help.show} onNext={() => next(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => next(l, true)} onNew={() => { markTried('dominoes'); next(level, false) }}
        info={<span className="whitespace-nowrap">{R.w}×{R.h} · {R.holes} holes · some can't be done</span>} />} />
    <AnimatePresence>{help.open && <DominoesHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'play' | 'mark' | 'proving' | 'won' | 'proved'
type Won = { reward: Reward; stars: number; ms: number; best: number | undefined; record: boolean }

function Game({ d, level, kicker, onNext, onHelp, picker }: { d: Deal; level: Level; kicker: string; onNext: () => void; onHelp: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const { board } = d
  const best = useData().best[bestKey(level)]
  const [pieces, setPieces] = useState<Piece[]>([])
  const [pending, setPending] = useState<number | null>(null)
  const [pressed, setPressed] = useState<number | null>(null)
  const [linked, setLinked] = useState<{ pairs: [number, number][]; left: ReadonlySet<number> }>({ pairs: [], left: new Set() })
  const [phase, setPhase] = useState<Phase>('play')
  const [misses, setMisses] = useState(0)
  const [marked, setMarked] = useState<Set<number>>(new Set())
  const [verdict, setVerdict] = useState<(Verdict & { whole: boolean }) | null>(null)
  const [lit, setLit] = useState<Lit | null>(null)
  const [count, setCount] = useState(0)
  const [painted, setPainted] = useState(false)
  /** When each wave of the win's chain tips; null stands them up again. */
  const [topple, setTopple] = useState<((wave: number) => number) | null>(() => fallAt)
  const [note, setNote] = useState<string | null>(null)
  const [won, setWon] = useState<Won | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('think')
  const boardRef = useRef<HTMLDivElement>(null)
  const ids = useRef(0)
  const started = useRef<number | null>(null)
  const [now, setNow] = useState(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const elapsed = () => (started.current === null ? 0 : performance.now() - started.current)
  const begin = () => { if (started.current === null) started.current = performance.now() }
  useImmersive(pieces.length > 0 && !celebrate)

  // The clock starts on the first touch and ticks once a second while playing.
  useEffect(() => {
    if (phase !== 'play' && phase !== 'mark') return
    const id = window.setInterval(() => setNow(elapsed()), 1000)
    return () => clearInterval(id)
  }, [phase])

  const covered = useMemo(() => new Set(pieces.flatMap(p => [p.a, p.b])), [pieces])
  const open: Open = i => !board.hole[i] && !covered.has(i)
  const total = useMemo(() => squares(board).length, [board])
  const lonely = useMemo(() => new Set(stuck(board, open)), [covered])
  const left = total - covered.size

  const place = (a: number, b: number) => {
    begin()
    const next = [...pieces, { a, b, id: ids.current++, tone: TONES[ids.current % TONES.length] }]
    setPieces(next); setPending(null); setNote(null)
    sfx.dominoPlace(next.length); buzz(8)
    const own = new Set(next.flatMap(p => [p.a, p.b]))
    if (own.size === total) { win(next); return }
    if (!lonely.size && stuck(board, i => !board.hole[i] && !own.has(i)).length) { later(() => sfx.dominoStuck(), 120); react('oops') }
  }
  const lift = (p: Piece) => { setPieces(ps => ps.filter(x => x !== p)); setPending(null); sfx.dominoLift() }

  const tapMark = (i: number, on?: boolean) => {
    if (board.hole[i]) return
    setMarked(m => {
      const add = on ?? !m.has(i)
      if (add === m.has(i)) return m
      const s = new Set(m)
      if (add) s.add(i); else s.delete(i)
      sfx.dominoMark(s.size)
      return s
    })
  }
  const tap = (i: number) => {
    if (phase === 'mark') { tapMark(i); return }
    if (phase !== 'play' || board.hole[i]) return
    const p = pieces.find(x => x.a === i || x.b === i)
    if (p) { lift(p); return }
    if (pending !== null && pending !== i && fits(board, pending, i, open)) { place(pending, i); return }
    setPending(pending === i ? null : i); sfx.tap()
  }

  // Drag across two squares to lay a domino (or across squares to mark them); a press without a drag is a tap.
  const drag = useRef<{ from: number; done: boolean; adding: boolean } | null>(null)
  const cellAt = (e: ReactPointerEvent) => {
    const r = boardRef.current!.getBoundingClientRect()
    const c = Math.floor(((e.clientX - r.left) / r.width) * board.w), row = Math.floor(((e.clientY - r.top) / r.height) * board.h)
    return c < 0 || row < 0 || c >= board.w || row >= board.h ? -1 : row * board.w + c
  }
  const onDown = (e: ReactPointerEvent) => {
    const i = cellAt(e)
    if (i < 0 || board.hole[i] || (phase !== 'play' && phase !== 'mark')) return
    boardRef.current?.setPointerCapture?.(e.pointerId)
    drag.current = { from: i, done: false, adding: !marked.has(i) }
    if (phase === 'play' && open(i)) setPressed(i)
    if (phase === 'mark') { begin(); tapMark(i, drag.current.adding) }
  }
  const onMove = (e: ReactPointerEvent) => {
    const g = drag.current
    if (!g || g.done) return
    const i = cellAt(e)
    if (i < 0 || i === g.from) return
    if (phase === 'mark') { tapMark(i, g.adding); return }
    if (phase === 'play' && open(g.from) && fits(board, g.from, i, open)) { g.done = true; setPressed(null); place(g.from, i) }
  }
  const onUp = (e: ReactPointerEvent) => {
    const g = drag.current
    drag.current = null
    setPressed(null)
    if (!g || g.done || phase === 'mark') return
    if (cellAt(e) === g.from) tap(g.from)
  }

  const win = (all: Piece[]) => {
    const ms = Math.round(elapsed())
    setPhase('won'); setNow(ms); setPending(null)
    react('party')
    const stars = starsForBoard(misses), full = stars === 3
    // The domino chain knocks over, and with full marks runs all the way back. The last one brings it home and the colours wash in.
    const { knocks, turn, last, home } = chain(board, all.map(p => [p.a, p.b]), full)
    if (!reduce) {
      knocks.forEach(({ ms, k, of, back }) => later(() => sfx.dominoTip(k, of, back), ms))
      if (turn !== null) { later(() => setTopple(null), turn - 40); later(() => setTopple(() => (w: number) => fallAt(last - w)), turn) }
    }
    const homeMs = reduce ? 0 : home
    later(() => { setPainted(true); sfx.dominoHome(full); buzz(40) }, homeMs)
    later(() => blast(full ? 1 : 0.7), homeMs + 150)
    const record = setBest(bestKey(level), ms, true)
    const reward = completeOther('dominoes', { correct: 1, attempted: 1, durationMs: ms, score: total / 2, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: misses > 0 })
    setWon({ reward, stars, ms, best, record })
    later(() => setCelebrate(true), homeMs + (reduce ? 900 : 1700))
  }

  const claim = () => { begin(); setPhase('mark'); setPending(null); setMarked(new Set()); setNote(null); react('aha') }

  /** Checks the marked area: paint the colours, light the area, count the bigger colour against its partners. */
  const check = () => {
    const v = judge(board, marked)
    if (!v) return
    const whole = squares(board).every(i => marked.has(i))
    setVerdict({ ...v, whole }); setPhase('proving'); setPainted(true); setCount(0); sfx.dominoPaint()
    later(() => setLit({ many: new Set(v.many), few: new Set(v.few) }), reduce ? 0 : 600)
    const steps = Math.max(v.many.length, v.few.length), gap = reduce ? 40 : Math.max(70, Math.min(160, 2400 / steps))
    for (let k = 1; k <= steps; k++) later(() => { setCount(k); sfx.dominoCount(k, k > v.few.length) }, (reduce ? 200 : 900) + k * gap)
    // Then every partner links to its own square, and whatever is left over shakes.
    const counted = (reduce ? 200 : 900) + steps * gap + 300
    const { pairs, left } = pairUp(board, v.many, v.few)
    const link = reduce ? 0 : Math.max(40, Math.min(110, 1400 / Math.max(1, pairs.length)))
    pairs.forEach((_, k) => later(() => { setLinked(x => ({ ...x, pairs: pairs.slice(0, k + 1) })); sfx.dominoPair(k) }, counted + k * link))
    const linkedAt = counted + pairs.length * link + 200
    if (left.length) later(() => { setLinked({ pairs, left: new Set(left) }); sfx.dominoStuck(); buzz(20) }, linkedAt)
    later(() => {
      if (v.proves) proved(v)
      else {
        setMisses(m => m + 1); markTried('dominoes'); sfx.wrong(); react('oops')
        setPhase('play'); setLit(null); setVerdict(null); setPainted(false); setMarked(new Set()); setLinked({ pairs: [], left: new Set() }); setNote(missWords(v))
      }
    }, linkedAt + (left.length ? 900 : 500))
  }
  const proved = (v: Verdict) => {
    const ms = Math.round(elapsed()), stars = starsForBoard(misses)
    setPhase('proved'); setNow(ms); sfx.proved(); react('proud'); blast(0.6)
    const reward = completeOther('dominoes', { correct: 1, attempted: 1, durationMs: ms, score: v.many.length, xp: xpForBoard(level, stars), tag: levelKey(level), stars, proved: true, helped: misses > 0 })
    setWon({ reward, stars, ms, best: undefined, record: false })
    later(() => setCelebrate(true), reduce ? 900 : 2400)
  }

  if (won && celebrate) {
    if (phase === 'proved' && verdict) return (
      <Celebrate rang reward={won.reward} kicker={kicker} headline="Proved it!" mood="proud" party
        sub="This board can't be covered, and you showed why."
        onAgain={onNext} againLabel="Next board"
        tiles={<>
          <PopTile label={verdict.dark ? 'DARK' : 'LIGHT'} tone="orange">{verdict.many.length}</PopTile>
          <PopTile label="PARTNERS" tone="sun">{verdict.few.length}</PopTile>
          <PopTile label="STARS" tone="sky">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">Why it can't be done</h2>
          <div className="mx-auto mt-2 w-44"><DominoBoard board={board} pieces={[]} colours lit={lit} pairs={linked.pairs} left={linked.left} still maxCell={26} /></div>
          <p className="mt-2 font-semibold leading-relaxed text-body">{proofWords({ kind: verdict.whole && d.proof?.kind === 'count' ? 'count' : undefined, ...verdict })}</p>
        </Card>
      </Celebrate>
    )
    return (
      <Celebrate rang best={won.record && won.best !== undefined} voice={VOICE} reward={won.reward} kicker={kicker} headline="Covered!"
        sub={won.record && won.best !== undefined ? `New best time on ${level}!` : won.best !== undefined ? `Best on ${level}: ${formatMs(won.best)}` : misses ? `Max ${won.stars} stars after a wrong area.` : `First ${level} board done!`}
        onAgain={onNext} againLabel="Next board"
        tiles={<>
          <PopTile label="TIME" tone="sky">{formatMs(won.ms)}</PopTile>
          <PopTile label="DOMINOES" tone="lilac">{pieces.length}</PopTile>
          <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <div className="mx-auto w-44"><DominoBoard board={board} pieces={pieces} colours still maxCell={26} /></div>
          <p className="mt-2 font-semibold leading-relaxed text-body">
            Every domino sits on one dark and one light square: {pieces.length} of each.
          </p>
        </Card>
      </Celebrate>
    )
  }

  const msg = phase === 'won' ? 'Covered! Look at the colours: every domino sits on one dark and one light square.'
    : phase === 'proved' && verdict ? `Proved it! ${proofWords({ kind: verdict.whole && d.proof?.kind === 'count' ? 'count' : undefined, ...verdict })}`
    : phase === 'proving' ? 'Let\'s colour it like a chessboard and count…'
    : phase === 'mark' ? 'Mark the squares that can\'t all be covered, then Check. All of it? Tap Whole board.'
    : note ?? (lonely.size ? 'That square has no partner left. Tap a domino to lift it.'
      : pieces.length === 0 ? 'Drag across two squares to lay a domino.'
      : left <= 4 ? 'Nearly there!' : 'Fill the tight corners first.')

  const showMarked = phase === 'mark' || (phase === 'proving' && !lit)
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Dominoes" sub="Cover every square, or prove you can't." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Left <b className={`num font-display text-lg ${left ? 'text-ink' : 'text-mint-d'}`}>{left}</b></span>
        <span className="text-sm font-extrabold text-muted">Stars <motion.b key={misses} initial={misses && !reduce ? { scale: 1.8, rotate: -12 } : false} animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 14 }} className={`num inline-block font-display text-lg ${misses ? 'text-coral' : 'text-ink'}`}>{starsForBoard(misses)}</motion.b></span>
        <span className="text-sm font-extrabold text-muted">Time <b className="num font-display text-lg text-ink">{clock(now)}</b></span>
      </div>

      <div className="mt-3 rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
        <DominoBoard board={board} pieces={pieces} pending={pending} pressed={phase === 'play' ? pressed : null} pairs={linked.pairs} left={linked.left} colours={painted} lit={lit} won={phase === 'won'} topple={topple}
          marked={showMarked ? marked : null} stuck={phase === 'play' ? lonely : undefined} faded={phase === 'mark' || phase === 'proving' || phase === 'proved'}
          boardRef={boardRef} onKey={tap} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} />
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className={`min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold ${note && phase === 'play' ? 'text-bad' : ''}`} aria-live="polite">{msg}</p>
      </div>

      {verdict && lit && (phase === 'proving' || phase === 'proved') && <div className="mt-3">
        <Tally many={Math.min(count, verdict.many.length)} few={Math.min(count, verdict.few.length)} dark={verdict.dark} whole={verdict.whole} />
      </div>}

      {phase === 'play' && <div className="mt-4 grid grid-cols-2 gap-3">
        <CantBtn onClick={claim} />
        <Btn tone="white" depth={5} className="px-2 text-base" disabled={!pieces.length} onClick={() => { setPieces([]); setPending(null); sfx.dominoLift() }}>Clear</Btn>
      </div>}
      {phase === 'mark' && <div className="mt-4 grid grid-cols-3 gap-2">
        <Btn tone="white" depth={5} className="px-2 text-base" onClick={() => { setPhase('play'); setMarked(new Set()) }}>Back</Btn>
        <Btn tone="sky" depth={5} className="px-2 text-base" onClick={() => { setMarked(new Set(squares(board))); sfx.dominoMark(6) }}>Whole board</Btn>
        <Btn tone="coral" depth={5} className="px-2 text-base" disabled={!marked.size} onClick={check}>Check</Btn>
      </div>}

      <p className="mt-3 hidden text-center text-xs font-bold text-muted sm:block">Keys: Tab to a square, Enter picks it; Enter on a neighbour lays the domino</p>

      <Strategy mode="dominoes">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start where squares have the fewest neighbours: a square with only one free neighbour has only one domino that can cover it, so lay that one first, and look again. When every square has a choice, picture what each choice leaves behind before you lay it.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Why some can't be done: colour the board like a chessboard. Two squares side by side are always different colours, so every domino covers exactly one dark and one light square. A board with more dark squares than light can never be covered. Even with equal counts, look for a group of dark squares that only touch a few light ones: if 4 dark squares can only reach 3 light partners, one of them is always left over. That counting test is Hall's theorem, and it is exact: a board can be covered unless some group like that exists.</p>
      </Strategy>
    </div>
  )
}

const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
