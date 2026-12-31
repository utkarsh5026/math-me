import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Card, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import { ClueFeed, useChain } from '../components/LiarsPieces'
import LiarsStage, { type End, type Say } from '../components/LiarsStage'
import LiarsHowTo from '../components/LiarsHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import {
  begin, cardText, clueText, generate, judge, learn, levelKey, LEVELS, lineFor, NAMES, PROVE_LINE, refs, RULES, starsFor, unmarked, WRONG_LINE, xpForBoard,
  type Board, type Know, type Level,
} from '../lib/liars'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useShared } from '../components/shared'
import { useImmersive } from '../lib/immersive'
import { sfx } from '../lib/sound'

/**
 * Liars, in the Gallery look: a wall of portraits that are alive, each honest or
 * a liar. Mark someone only when the clues showing prove it; a right mark shows
 * their clue too. The rules, the exact checker and the board maker live in
 * src/lib/liars.ts; the gallery in src/components/LiarsStage.tsx, which is told
 * what has been proven and never who lies; the clue feed in LiarsPieces.tsx.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:liars:level'
/** How long a speech bubble stays up, and a clue somebody says again. */
const SAY_MS = 1700, CLUE_MS = 3200
/** The last person's own moment, before the end plays. */
const LAST_MS = 900
/** The fastest solve with no wrong marks, per level, in seconds. */
const bestKey = (level: Level) => `liars:flawless:${level}`

/** The next board for each level, made while the player is busy so a new board appears at once. */
const ahead = new Map<Level, Board>()
const take = (l: Level) => { const b = ahead.get(l) ?? generate(l); ahead.delete(l); return b }
const prepare = (l: Level) => { if (!ahead.has(l)) window.setTimeout(() => { if (!ahead.has(l)) ahead.set(l, generate(l)) }, 1200) }

export default function Liars() {
  const shared = useShared('liars')
  const [run, setRun] = useState(() => {
    if (shared) return { level: shared.level, board: shared.board, n: 1 }
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: take(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const help = useHowTo('liars')
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: take(l), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]
  useEffect(() => { if (!shared) prepare(level) }, [level, round, !shared])

  return <>
    <Game key={round} board={board} level={level} kicker={shared?.kicker ?? `${level.toUpperCase()} · BOARD ${n}`} held={help.open} onHelp={help.show} onNext={shared?.leave ?? (() => deal(level, false))}
      picker={shared?.strip ?? <LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('liars'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{r.rows * r.cols} people · {r.rows}×{r.cols}{level === 'Hard' ? ' · odd counts' : ''}</span>} />} />
    <AnimatePresence>{help.open && <LiarsHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function Game({ board: b, level, kicker, held, onNext, onHelp, picker }: {
  board: Board; level: Level; kicker: string; held: boolean; onNext: () => void; onHelp: () => void; picker: ReactNode
}) {
  const shared = useShared('liars')
  const N = b.rows * b.cols
  const [know, setKnow] = useState<Know>(() => begin(b))
  const [order, setOrder] = useState<number[]>([b.start])
  const [mistakes, setMistakes] = useState(0)
  const [streak, setStreak] = useState(0)
  const [sel, setSel] = useState<number | null>(null)
  const [say, setSay] = useState<Say | null>(null)
  /** The clue being pointed at, by whose it is: everyone it speaks of looks up. */
  const [pointed, setPointed] = useState<number | null>(null)
  const point = useMemo(() => (pointed === null ? null : { ids: refs(b, b.clues[pointed]), by: pointed }), [b, pointed])
  const [end, setEnd] = useState<End | null>(null)
  /** What Pi says under the board. */
  const [msg, setMsg] = useState(`${NAMES[b.start]} is honest, so ${NAMES[b.start]}'s clue is true. Who does it prove?`)
  const [secs, setSecs] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const done = unmarked(know) === 0
  useImmersive(!celebrate)

  const startedAt = useRef(Date.now())
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => { if (done) return; const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t) }, [done])
  // A speech bubble goes away by itself.
  useEffect(() => { if (!say) return; const t = setTimeout(() => setSay(s => (s === say ? null : s)), say.kind === 'clue' ? CLUE_MS : SAY_MS); return () => clearTimeout(t) }, [say])
  const sayN = useRef(0)
  const speak = (cell: number, kind: Say['kind'], text: string) => {
    setSay({ cell, kind, text, n: ++sayN.current })
    later(() => sfx.liarsBabble(cell, kind === 'liar', text.split(' ').length + 1), kind === 'honest' || kind === 'liar' ? 420 : 140)
  }
  // A clue that was tapped lets go by itself; one under the mouse or the keyboard stays.
  const letGo = useRef(0)
  useEffect(() => () => clearTimeout(letGo.current), [])
  const aimAt = (i: number | null, tapped = false) => {
    clearTimeout(letGo.current)
    if (done) return
    if (i !== null) setSel(null)
    setPointed(i)
    if (tapped) letGo.current = window.setTimeout(() => setPointed(null), CLUE_MS)
  }
  const tap = (i: number) => {
    if (know.marks[i] === -1) { sfx.tap(); aimAt(null); setSay(null); setSel(sel === i ? null : i); return }
    // Somebody already found says their clue again.
    aimAt(i, true); speak(i, 'clue', clueText(b, b.clues[i], i))
  }

  const mark = (cell: number, liar: boolean) => {
    setSel(null); aimAt(null)
    if (done || know.marks[cell] !== -1) return
    const name = NAMES[cell], v = judge(know, cell, liar)
    if (v === 'unproven') {
      react('shrug'); speak(cell, 'unproven', PROVE_LINE)
      setMsg(`Not proven yet. No clue showing settles ${name} so far. Look for someone who is.`)
      return
    }
    if (v === 'wrong') {
      react('oops'); speak(cell, 'wrong', WRONG_LINE); markTried('liars')
      setMistakes(m => m + 1); setStreak(0)
      setMsg(`That clashes with the clues, so it's a mistake. Read what they say about ${name} again.`)
      return
    }
    const next = learn(b, know, cell, liar), run = streak + 1, nextOrder = [...order, cell]
    setKnow(next); setOrder(nextOrder); setStreak(run)
    speak(cell, liar ? 'liar' : 'honest', lineFor(liar, order.length - 1))
    later(() => sfx.liarsFlick(), 520)
    setMsg(liar ? `${name} is a liar, so ${name}'s clue is false. Flip it to see what's true.` : `${name} is honest, so ${name}'s clue is true.`)
    if (unmarked(next) > 0) { react(run >= 3 ? 'cheer' : 'correct'); return }
    // Everyone is marked: the board is solved.
    const stars = starsFor(mistakes), ms = Date.now() - startedAt.current
    const reward = completeOther('liars', { paid: shared?.paid, correct: 1, attempted: 1, durationMs: ms, score: stars, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: false })
    const newBest = stars === 3 && setBest(bestKey(level), Math.round(ms / 1000), true)
    shared?.finish({ stars, ms }, xpForBoard(level, stars))
    setWon({ reward, stars, newBest })
    setMsg('Everyone found!')
    later(() => { setSay(null); react('party'); setEnd({ order: nextOrder, cards: b.clues.map(cardText), stars }) }, LAST_MS)
  }

  // Keyboard: H or L marks the picked person, Escape closes the choice.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sel === null || e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'h') mark(sel, false)
      else if (k === 'l') mark(sel, true)
      else if (k === 'escape') setSel(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) return (
    <Celebrate stars={won.stars} rang best={won.newBest} reward={won.reward} kicker={kicker} mood={won.newBest ? 'starstruck' : 'party'}
      headline="Everyone found!"
      sub={won.newBest ? `New best flawless time on ${level}` : mistakes ? `${mistakes} wrong ${mistakes === 1 ? 'mark' : 'marks'}. Can you solve one with none?` : 'Not one wrong mark'}
      onAgain={onNext} againLabel="Next board"
      tiles={<>
        <PopTile label="TIME" tone="sky">{mmss(secs)}</PopTile>
        <PopTile label="MISTAKES" tone="sun">{mistakes}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>}>
      <Chain b={b} order={order} marks={know.marks} />
    </Celebrate>
  )

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Liars" sub="Honest people tell the truth. Liars never do. Who's who?" action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="num text-sm font-extrabold text-muted">Time <b className="font-display text-lg text-ink">{mmss(secs)}</b></span>
        <span className="text-sm font-extrabold text-muted">Found <b className="num font-display text-lg text-ink">{N - unmarked(know)}/{N}</b></span>
        <span className="flex items-center gap-1.5 text-sm font-extrabold text-muted" aria-label={`${mistakes} mistakes`}>
          Mistakes {[0, 1].map(i => <motion.span key={i} animate={{ scale: mistakes > i ? [1, 1.6, 1] : 1 }} className={`size-3 rounded-full ${mistakes > i ? 'bg-coral' : 'bg-soft'}`} />)}
        </span>
      </div>

      <div className="mt-4">
        <LiarsStage rows={b.rows} cols={b.cols} marks={know.marks} run={streak} sel={sel} say={say} point={point} end={end} held={held} onTap={done ? undefined : tap} onPick={mark} onEnd={() => setCelebrate(true)} />
      </div>

      <div className="mt-5 flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg}</p>
      </div>

      <h2 className="mt-5 font-display text-lg font-bold">What they say</h2>
      <p className="mb-2 text-sm font-bold text-muted">Tap a clue, or someone already found, to see who it's about.</p>
      <ClueFeed b={b} order={order} marks={know.marks} flip={level === 'Learn'} pointed={pointed} onPoint={done ? undefined : aimAt} />

      <p className="mt-3 hidden text-center text-xs font-bold text-muted sm:block">Keys: pick someone, then H for honest or L for liar · Esc closes</p>

      <Strategy mode="liars">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start from what's certain. An honest person's clue is true as it stands. A liar's clue is false, so flip it: a liar saying "Cleo is honest" means Cleo is a liar, and a liar saying "Row 2 has no liars" means row 2 has at least one.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">When nothing seems proven, try a what-if. Suppose Dev is honest: does that clash with a clue showing? If it does, Dev must be a liar. Counting clues, about a row or someone's neighbours, are where those clashes hide.</p>
      </Strategy>
    </div>
  )
}

/** The end-screen card: the board in the order it was proven, replayed one person at a time. */
function Chain({ b, order, marks }: { b: Board; order: readonly number[]; marks: ArrayLike<number> }) {
  const step = useCallback((i: number) => sfx.liarsStep(i), [])
  const chain = useChain(order, step)
  useEffect(() => { const t = setTimeout(chain.play, 700); return () => clearTimeout(t) }, [])
  const liars = Array.from(marks).filter(v => v === 1).length
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">The chain</h2>
      <p className="mb-3 text-sm font-bold text-muted">{liars} {liars === 1 ? 'liar' : 'liars'} among {order.length}. Each number is when that person was proven.</p>
      <LiarsStage rows={b.rows} cols={b.cols} marks={marks} badge={chain.badge} hop={chain.at} quick demo />
      <button type="button" disabled={chain.playing} onClick={chain.play} className="mt-3 w-full text-center text-sm font-extrabold text-violet disabled:opacity-50">Replay the chain</button>
    </Card>
  )
}
