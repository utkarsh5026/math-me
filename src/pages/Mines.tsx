import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Btn, Card, Chip, PageTitle } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Strategy from '../components/Strategy'
import { HowToBtn, useHowTo } from '../components/HowTo'
import MinesHowTo from '../components/MinesHowTo'
import { Hearts, hintText, Pennant, stepText, TWIST, TwistCard, type Hint } from '../components/MinesPieces'
import MinesStage, { type Marks, type MinesActs, type MinesHandle } from '../components/MinesStage'
import type { Heard } from '../components/minesShow'
import { generate, levelKey, LEVELS, nextStep, solve, starsFor, TWISTS, twistBreaks, xpForBoard, type Board, type Level, type Step, type Twist } from '../lib/mines'
import { partyAt, POP_AT, zip } from '../lib/minesDig'
import { bombsLeft, ctxOfRound, play, see, start, type Move, type Round } from '../lib/minesRound'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useShared } from '../components/shared'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Mines: a Minesweeper where every board can be finished by logic alone, as a
 * mole's garden. You tap a cell and the mole pushes its sod up from below; many
 * at once go one after another, like a zip. The board maker, the solver and the
 * scoring live in src/lib/mines.ts, one game's moves in src/lib/minesRound.ts.
 * The board is components/MinesStage.tsx, shared with How to play, and what
 * moves on it, and when, is components/minesShow.ts, which is never told where
 * a bomb is.
 *
 * A wrong dig sets off a candy bomb and costs a heart (3 per board); the board
 * carries on until they run out. Opening a cell that couldn't be proved yet is
 * a lucky guess and caps the stars at 2, as does the hint's last step.
 */

const LEVEL_KEY = 'mathme:mines:level'
const TWIST_KEY = 'mathme:mines:twist'
/** What just happened, for the words under the board. */
type Moment = 'dig' | 'many' | 'boom' | 'guess' | 'flag' | 'won' | 'lost' | 'streak' | null

export default function Mines() {
  const shared = useShared('mines')
  const [run, setRun] = useState(() => {
    if (shared) return { level: shared.level, twist: shared.board.twist, board: shared.board, n: 1 }
    const level = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS), twist = loadPref<Twist>(TWIST_KEY, 'touch', TWISTS)
    return { level, twist, board: generate(level, twist), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (level: Level, twist: Twist, fresh: boolean) => {
    savePref(LEVEL_KEY, level); savePref(TWIST_KEY, twist)
    setRun(e => ({ level, twist, board: generate(level, twist, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, twist, board, n } = run
  const help = useHowTo('mines')

  return <>
    <Game key={round} board={board} level={level} held={help.open} kicker={shared?.kicker ?? `${level.toUpperCase()} · BOARD ${n}`} onHelp={help.show} again={!!shared && round > 0}
      onNext={shared?.leave ?? (() => deal(level, twist, false))} onRetry={() => { markTried('mines'); setRound(r => r + 1) }}
      picker={shared?.strip ?? <>
        <LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, twist, true)} tone="pink" onNew={() => deal(level, twist, false)}
          info={<span>{board.w}×{board.h} · {board.total} candy bombs · no guessing needed</span>} />
        {level !== 'Easy' && <div className="mb-3 flex flex-wrap justify-center gap-1.5">
          {TWISTS.map(t => <Chip key={t} on={twist === t} tone="pink" onClick={() => deal(level, t, true)}>{TWIST[t].name}</Chip>)}
        </div>}
      </>} />
    <AnimatePresence>{help.open && <MinesHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

/** `again`: a second go at a shared board. The bombs seen the first time are known, so it is worth 2 stars at most. */
function Game({ board: b, level, held, kicker, again, onNext, onRetry, onHelp, picker }: {
  board: Board; level: Level; held: boolean; kicker: string; again: boolean; onNext: () => void; onRetry: () => void; onHelp: () => void; picker: ReactNode
}) {
  const shared = useShared('mines')
  /** The game so far. `now` is the same one, for a second tap that comes before React has drawn the first. */
  const [g, setG] = useState<Round>(() => start(b)), now = useRef(g), garden = useRef<MinesHandle>(null)
  const [hint, setHint] = useState<Hint | null>(null), [hintCap, setHintCap] = useState(false), [lucky, setLucky] = useState<number | null>(null)
  const [moment, setMoment] = useState<{ m: Moment; n: number }>({ m: null, n: 0 })
  const fire = (m: Moment) => setMoment(x => ({ m, n: x.n + 1 }))
  const [mode, setMode] = useState<'dig' | 'flag'>('dig')
  const [acted, setActed] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [proof, setProof] = useState<{ chain: Step[]; i: number } | null>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; newBest: boolean }>(null)
  /** Seconds from the last dig until every bomb is a sweet. */
  const [party, setParty] = useState(0)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi(g.phase === 'play' && g.hearts === 1 ? 'nervous' : 'focus')
  const reduce = !!useReducedMotion()
  const started = useRef(Date.now())
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(acted && !celebrate)
  const scoreOf = (r: Round) => starsFor(r.booms.length, r.guesses > 0 || hintCap || again)

  function win(r: Round, secs: number) {
    setParty(secs)
    later(() => { blast(1); react('party') }, secs * 1000)
    const stars = scoreOf(r), tag = levelKey(level, b.twist), newBest = setBest(tag, stars), ms = Date.now() - started.current
    const reward = completeOther('mines', {
      paid: shared?.paid, correct: 1, attempted: 1, durationMs: ms, score: stars, xp: xpForBoard(level, stars),
      bestCombo: r.best, tag, stars, helped: r.guesses > 0 || hintCap,
    })
    shared?.finish({ stars, ms }, xpForBoard(level, stars))
    setWon({ reward, stars, newBest })
  }
  /** The rules answer first, and only then is the garden told. */
  function act(move: Move) {
    if (now.current.phase !== 'play') return
    const { r, tell: t } = play(now.current, move)
    now.current = r; setG(r); garden.current?.play(see(r), t)
    if (t.k === 'no') return
    setActed(true); setLucky(t.k === 'open' && t.lucky && !t.won ? t.from : null)
    if (t.k === 'boom') { setHint(null); if (t.lost) markTried('mines'); fire(t.lost ? 'lost' : 'boom'); return }
    if (t.k !== 'open') { fire('flag'); return }
    setHint(h => (h && h.step.cells.some(c => r.k[c] === -1) ? h : null))
    if (t.won) { win(r, partyAt(zip(b.w, t.from, t.cells), b.total - r.booms.length, reduce)); fire('won') }
    else fire(t.lucky ? 'guess' : t.streak % 5 === 0 ? 'streak' : t.cells.length > 3 ? 'many' : 'dig')
  }
  const acts: MinesActs = {
    tap: i => { act({ do: mode, i }) }, long: i => { act({ do: mode === 'dig' ? 'flag' : 'dig', i }) }, flagKey: i => { act({ do: 'flag', i }) },
    // A bare cell has nothing to say, and a number that isn't finished yet shakes its head.
    chord: i => { if (g.nums[i]) act({ do: 'chord', i }) },
  }
  /** What the garden does, heard and felt. Every sound comes after the rules have answered. */
  const hear = (h: Heard) => {
    switch (h.k) {
      case 'crack': sfx.minesDig(h.ring?.note, h.n, h.ring?.size); if (!h.n) buzz(h.of > 3 ? 18 : 10); break
      case 'pop': sfx.minesPop(); buzz(8); break
      case 'flag': sfx.minesFlag(); buzz(12); break
      case 'unflag': sfx.minesUnflag(); break
      case 'no': sfx.minesNo(); break
      case 'done': sfx.minesDone(); break
      case 'fuse': sfx.minesFuse(); break
      case 'boom': sfx.minesBoom(); buzz(140); react(g.phase === 'lost' ? 'deflated' : 'oops'); break
      case 'sweet': sfx.minesSweet(h.n); break
      case 'drop': sfx.minesDrop(); break
      case 'party': sfx.minesParty(won?.stars); break
      case 'lost': sfx.minesLost(); break
    }
  }
  /** Three steps on one deduction: a nudge, where to look, then the answer (which caps the stars). */
  function askHint() {
    if (g.phase !== 'play') return
    markTried('mines')
    if (hint && hint.step.cells.some(c => g.k[c] === -1)) {
      const lv = Math.min(3, hint.level + 1) as 1 | 2 | 3
      setHint({ step: hint.step, level: lv }); if (lv === 3) setHintCap(true)
      return
    }
    const step = nextStep(ctxOfRound(g), g.k)
    if (step) setHint({ step, level: 1 })
  }

  useEffect(() => {
    const m = moment.m
    if (m === 'boom') setNote('POP! That was a candy bomb, and logic could have found it. One heart gone; the board carries on.')
    if (m === 'lost') setNote('Out of hearts. Replay the proof to see how each bomb could be found.')
    if (m === 'guess') { react('shrug'); setNote("Lucky! That one couldn't be proved yet, so this board tops out at 2 stars.") }
    if (m === 'many') react('correct')
    if (m === 'streak') react(g.streak >= 10 ? 'starstruck' : 'cheer')
    if (m === 'dig' || m === 'flag' || m === 'many' || m === 'streak' || m === 'won') setNote(null)
  }, [moment.n]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!proof || proof.i >= proof.chain.length - 1) return
    const t = window.setTimeout(() => setProof(p => (p ? { ...p, i: p.i + 1 } : p)), reduce ? 1400 : 900)
    return () => clearTimeout(t)
  }, [proof, reduce])
  useEffect(() => { if (proof) sfx.plink(proof.i) }, [proof?.i]) // eslint-disable-line react-hooks/exhaustive-deps
  const startProof = () => { const chain = solve(b); if (chain?.length) setProof({ chain, i: 0 }) }

  if (won && celebrate) return (
    <Celebrate stars={won.stars} rang perfect={won.stars === 3} reward={won.reward} kicker={kicker} headline="All candy!"
      sub={won.newBest ? `New best on ${level}${level === 'Easy' ? '' : `, ${TWIST[b.twist].name}`}` : g.booms.length ? 'Can you clear one without a single pop?' : 'Not a single pop'}
      onAgain={onNext} againLabel="Next board"
      tiles={<>
        <PopTile label="POPS" tone="sun">{g.booms.length}</PopTile>
        <PopTile label="STREAK" tone="sky">{g.best}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>} />
  )

  const seen = see(g), breaks = twistBreaks(b, g.flags.map((f, i) => f || g.k[i] === 1)), left = bombsLeft(g), stars = scoreOf(g)
  const marks = marksOf()
  function marksOf(): Marks {
    const role = new Map<number, 'why' | 'safe' | 'mine'>(), nth = new Map<number, number>()
    const ring = (s: Step, why: boolean, answer: boolean) => { if (why) s.why.forEach(c => role.set(c, 'why')); if (answer) s.cells.forEach(c => role.set(c, s.mine ? 'mine' : 'safe')) }
    if (proof) { ring(proof.chain[proof.i], true, true); proof.chain.slice(0, proof.i + 1).forEach((st, n) => { st.cells.forEach(c => { if (!nth.has(c)) nth.set(c, n + 1) }) }) }
    else if (hint) ring(hint.step, hint.level >= 2, hint.level === 3)
    return { role, proof: nth, bad: new Set([...breaks].filter(i => g.phase === 'play' && g.flags[i])), lucky }
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Mines" sub="Find every candy bomb. No guessing needed." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <TwistCard twist={b.twist} bad={breaks.size > 0} />

      <div className="mb-2 mt-3 flex items-center justify-between gap-2 text-sm font-bold text-muted">
        <Hearts n={g.hearts} />
        <span className="flex items-center gap-1" aria-live="polite">
          <motion.span key={left} className="num inline-block text-ink" initial={reduce ? false : { scale: 1.6, color: '#ff6b6b' }} animate={{ scale: 1, color: 'var(--color-ink)' }}>{left}</motion.span> bombs left
        </span>
        {!shared && <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRetry() }} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>}
      </div>

      <div className="relative mx-auto w-full max-w-[min(420px,calc((100svh-216px)*0.775))]">
        <AnimatePresence>{g.streak >= 3 && g.phase === 'play' && <motion.span key={g.streak} className="absolute -top-3 right-0 z-40 rounded-full bg-sun px-2.5 py-0.5 font-display text-sm font-bold text-deep shadow-[0_3px_0_#d99a00]"
          initial={reduce ? { opacity: 0 } : { scale: 0, rotate: -15, y: 8 }} animate={reduce ? { opacity: 1 } : { scale: [0, 1.4, 1], rotate: 0, y: 0 }} exit={{ scale: 0, opacity: 0 }} transition={{ duration: 0.35 }}>Sweet ×{g.streak}</motion.span>}</AnimatePresence>
        <MinesStage ref={garden} seen={seen} marks={marks} acts={acts} onHear={hear} held={held} label={`Mines board, ${b.w} by ${b.h}`} />
      </div>

      <div className="mt-4 flex items-start gap-3">
        <Mascot {...pi} size={60} />
        <div className="min-h-[60px] flex-1" aria-live="polite">
          <AnimatePresence mode="wait">
            {proof ? <motion.p key={`p${proof.i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl bg-card p-3 text-sm font-semibold text-body shadow-[0_3px_0_var(--color-side)]">
              <span className="font-display font-bold text-ink">Step {proof.i + 1} of {proof.chain.length}. </span>{stepText(proof.chain[proof.i], b.twist)}
            </motion.p>
              : note ? <motion.p key={note} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: (moment.m === 'boom' || moment.m === 'lost') && !reduce ? POP_AT : 0 }} className="rounded-2xl bg-card p-3 text-sm font-semibold text-body shadow-[0_3px_0_var(--color-side)]">{note}</motion.p>
              : hint ? <motion.p key={`h${hint.level}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl bg-sun/30 p-3 text-sm font-semibold text-body">{hintText(hint, b.twist)}</motion.p>
              : <motion.p key="tip" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="p-3 text-sm font-semibold text-muted">
                Tap to {mode === 'dig' ? 'dig' : 'flag'}; hold (or right-click, or F) for the other. Tap a number with a green ring to open the rest around it.
              </motion.p>}
          </AnimatePresence>
        </div>
      </div>

      {g.phase === 'play' ? (
        <div className="mt-3 flex items-center gap-2">
          <div className="flex rounded-2xl bg-soft p-1" role="radiogroup" aria-label="What a tap does">
            {(['dig', 'flag'] as const).map(m => <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className="relative min-h-11 px-4 font-display font-bold text-ink">
              {mode === m && <motion.span layoutId="mines-mode" className="absolute inset-0 rounded-xl bg-pink shadow-[0_3px_0_#d65a8a]" transition={{ type: 'spring', stiffness: 600, damping: 32 }} />}
              <span className="relative flex items-center gap-1.5">{m === 'dig' ? <span className="inline-block size-3.5 rounded-sm bg-current opacity-70" /> : <Pennant size={16} />}{m === 'dig' ? 'Dig' : 'Flag'}</span>
            </button>)}
          </div>
          <HoldBtn onDone={askHint}>{hint ? (hint.level === 3 ? 'Hint shown' : hint.level === 2 ? 'Hold: answer (max 2 stars)' : 'Hold: more help') : 'Hold for a hint'}</HoldBtn>
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : g.phase === 'won' ? party + 0.3 : POP_AT + 0.8, type: 'spring', stiffness: 400, damping: 26 }}>
          <Card className="mt-3 text-center">
            <p className="font-display text-2xl font-bold text-ink">{g.phase === 'won' ? 'Every bomb is a sweet now!' : 'Out of hearts'}</p>
            {g.phase === 'won' && <div className="my-2 flex justify-center gap-1">{[0, 1, 2].map(s => (
              <motion.span key={s} initial={reduce ? false : { scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: reduce ? 0 : party + 0.5 + s * 0.15, type: 'spring', stiffness: 500, damping: 14 }}>
                <Icon name="star" size={34} className={s < stars ? 'text-sun' : 'text-line'} fill="currentColor" />
              </motion.span>))}</div>}
            <p className="mb-3 text-sm font-semibold text-muted">
              {g.phase === 'won'
                ? `${g.booms.length} ${g.booms.length === 1 ? 'pop' : 'pops'} · ${g.guesses} lucky ${g.guesses === 1 ? 'guess' : 'guesses'} · best streak ${g.best}${hintCap ? ' · hint used' : ''}`
                : 'Every bomb could be found by logic. See how:'}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Btn tone="sun" onClick={startProof}>Replay the proof</Btn>
              {g.phase === 'won' ? <Btn tone="pink" onClick={() => setCelebrate(true)}>Collect stars</Btn> : <>
                <Btn tone="white" onClick={onRetry}>{shared ? 'Try again (max 2 stars)' : 'Try again'}</Btn>
                {!shared && <Btn tone="pink" onClick={onNext}>New board</Btn>}
              </>}
            </div>
          </Card>
        </motion.div>
      )}

      <Strategy mode="mines">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start where a number is already done: if a 1 touches a flag, every other cell around it is safe. Then look for two numbers side by side. The cells they share can't hold more mines than either number allows, and what's left over has to go somewhere.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">When you're stuck, pick a hidden cell and ask "what if this were a mine?" Follow it: if some number, the mine count or the twist can no longer be true, the cell is safe. On twist boards the rule card is a clue like any number, and every board needs it at least once.</p>
      </Strategy>
    </div>
  )
}
