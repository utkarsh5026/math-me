import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { HoldBtn } from '../components/PuzzleKit'
import { HowToBtn, useHowTo } from '../components/HowTo'
import CutHowTo from '../components/CutHowTo'
import { CutBoard, type CakePi, type Falling } from '../components/CutPieces'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import type { Mood } from '../components/Mascot'
import {
  all, bestKey, canMove, coachMove, count, cut, deal, drop, formatValue, LEVEL, LEVELS, other, piMove, pieces, value, W, xpForWin,
  type Drawing, type Level, type Who,
} from '../lib/cut'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Cut, the Candy look of the Cut prototypes: a duel against Pi over a drawing
 * of candy canes standing on a cake. You cut yellow canes, Pi cuts purple
 * ones, whatever loses its link to the cake falls off, and whoever can't cut
 * loses. Every board is worth more than 0, so you can win whoever starts, and
 * the start swaps every duel. The rules, values and Pi live in src/lib/cut.ts.
 */

type Phase = 'you' | 'pi' | 'won' | 'lost'
const PI_THINK_MS = 650
/** How long Pi's cane stays lit before Pi cuts it, so you always see Pi's move (Pi walks to it meanwhile). */
const PI_AIM_MS = 700
/** How long cut canes take to tumble off before they are cleared (src/lib/cutFall.ts LIFE, and a little more). */
const FALL_MS = 2500
/** The snip, then the freeze, then the crack (src/lib/cutFall.ts LETGO). */
const CRACK_MS = 170
/** How long Pi watches its own canes come down before it looks at you. */
const WATCH_MS = 950
/** Where Pi stands on the front of the cake: under the cane, clear of the edges. */
const standAt = (board: Drawing, i: number) => {
  const s = board.sticks[i], a = board.nodes[s.a], b = board.nodes[s.b]
  return Math.max(26, Math.min(W - 26, (a.y > b.y ? a : b).x))
}

type Game = { board: Drawing; first: Who; id: number }

export default function Cut() {
  const d = useData()
  const help = useHowTo('cut')
  const [level, setLevel] = useState<Level>('Learn')
  const [game, setGame] = useState<Game>(() => ({ board: deal('Learn'), first: 'you', id: 0 }))
  const [streak, setStreak] = useState(0)
  const best = d.best[bestKey(level)] ?? 0

  const next = (l = level, first: Who = other(game.first)) => setGame(g => ({ board: deal(l), first, id: g.id + 1 }))
  const again = () => setGame(g => ({ ...g, id: g.id + 1 }))

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Cut" sub="A duel against Pi. Cut one of your canes; whatever is no longer joined to the cake falls off. If you can't cut, you lose." action={<HowToBtn onClick={help.show} />} />
      <div className="mb-4 flex justify-center">
        <Segmented value={level} onChange={l => { setLevel(l); setStreak(0); next(l, 'you') }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </div>
      <Duel key={game.id} level={level} board={game.board} first={game.first} streak={streak} best={best}
        onResult={won => { setStreak(s => (won ? s + 1 : 0)); if (!won) markTried('cut') }} onNext={() => next()} onAgain={again} />

      <Strategy mode="cut">
        <p className="mt-2 font-semibold leading-relaxed text-body">Every drawing is worth a number. A stalk of three of your canes is +3, one of Pi's is −1, and one of yours with one of Pi's on top is +½: it's yours, but only just.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Separate pieces add up. Above 0 you win whoever starts, so save your canes: cut the one worth least to you, and cut under Pi's canes to bring them down with yours.</p>
      </Strategy>

      <AnimatePresence>{help.open && <CutHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}

function Duel({ level, board, first, streak, best, onResult, onNext, onAgain }: {
  level: Level; board: Drawing; first: Who; streak: number; best: number
  onResult: (won: boolean) => void; onNext: () => void; onAgain: () => void
}) {
  const memo = useMemo(() => new Map<number, number>(), [board])
  const startValue = useMemo(() => value(board, all(board), memo), [board, memo])
  const [mask, setMask] = useState(() => all(board))
  const [falling, setFalling] = useState<Falling[]>([])
  const [phase, setPhase] = useState<Phase>(first)
  const [hover, setHover] = useState<number | null>(null)
  const [aiming, setAiming] = useState<number | null>(null)
  const [coach, setCoach] = useState<number | null>(null)
  const [numbers, setNumbers] = useState(false)
  const [mood, setMood] = useState<Mood>(first === 'pi' ? 'smug' : 'idle')
  const [pi, setPi] = useState<Omit<CakePi, 'mood'>>({ x: W - 34, lean: 0, walk: false, raised: false, snap: 0 })
  const [youSnap, setYouSnap] = useState(0)
  const [said, setSaid] = useState(first === 'pi' ? 'Pi goes first this time. Does it help Pi?' : 'Your move. Cut one of your yellow canes.')
  const [cuts, setCuts] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; streak: number; newBest: boolean; coached: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)

  const coached = useRef(false)
  const started = useRef<number | null>(null)
  const fallKey = useRef(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(cuts > 0 && !celebrate)

  // Pi opens every other duel.
  useEffect(() => {
    if (first === 'pi') later(() => { started.current = performance.now(); piTurn(all(board)) }, 1000)
  }, [])

  function finish() {
    const nextStreak = streak + 1
    const newBest = setBest(bestKey(level), nextStreak)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('cut', { correct: 1, attempted: 1, durationMs: ms, score: nextStreak, xp: xpForWin(level, coached.current), tag: bestKey(level), helped: coached.current })
    onResult(true)
    setWon({ reward, streak: nextStreak, newBest, coached: coached.current })
  }

  /** Cut stick i: it and everything it held up tumble off the cake. */
  function doCut(i: number, who: Who, cur: number) {
    const gone = drop(board, cur, i), after = cut(board, cur, i)
    const key = ++fallKey.current
    // The rules have already decided: the board shows the cut at once, and the fall only stages it.
    setFalling(f => [...f, { key, mask: gone, at: i, who }])
    later(() => setFalling(f => f.filter(x => x.key !== key)), FALL_MS)
    setMask(after); setAiming(null); setHover(null); setCoach(null); setCuts(c => c + 1)
    setPi(p => ({ ...p, walk: false, raised: false }))
    sfx.cutSnip(who === 'pi'); buzz(who === 'you' ? 12 : 25)
    later(() => { sfx.cutCrack(who === 'pi'); buzz(who === 'you' ? 8 : 15) }, CRACK_MS)
    if (who === 'you') {
      if (!canMove(board, after, 'pi')) {
        // Pi has nothing left to cut: it snaps its scissors at nothing, twice.
        setPhase('won'); setMood('worried'); setSaid('Pi has no cane left to cut. You win!')
        later(() => { setPi(p => ({ ...p, raised: true, snap: p.snap + 1 })); sfx.cutAir(true); later(() => sfx.cutAir(true), 220) }, 420)
        later(() => { setMood('dizzy'); setPi(p => ({ ...p, raised: false })); sfx.win(); buzz(40) }, 900)
        later(finish, 1100)
        later(() => setCelebrate(true), 2100)
        return
      }
      const lostPi = count(board, gone, 'pi')
      setPhase('pi')
      if (lostPi) {
        // Pi watches its canes all the way down, then looks at you.
        const fx = board.sticks.reduce((sum, s, k) => (gone & (1 << k) ? sum + board.nodes[s.a].x + board.nodes[s.b].x : sum), 0) / (2 * (lostPi + count(board, gone, 'you')))
        setMood('nervous'); setPi(p => ({ ...p, lean: Math.sign(fx - p.x || 1) * 14 }))
        setSaid(lostPi === 1 ? "One of Pi's canes came down with yours!" : `${lostPi} of Pi's canes came down with yours!`)
        later(() => { setPi(p => ({ ...p, lean: 0 })); setMood('oops') }, WATCH_MS)
        later(() => piTurn(after), WATCH_MS + 600)
        return
      }
      if (value(board, after, memo) > 0) { setMood('worried'); setSaid('Pi looks worried…') }
      else { setMood('think'); setSaid('Pi is thinking…') }
      later(() => piTurn(after), PI_THINK_MS + 250)
    } else if (!canMove(board, after, 'you')) {
      // You have nothing left to cut: your scissors snap at nothing, twice.
      setPhase('lost'); setMood('smug'); setSaid('You have no cane left to cut. Pi wins.'); setNumbers(true)
      later(() => { setYouSnap(n => n + 1); sfx.cutAir(); later(() => sfx.cutAir(), 220) }, 420)
      later(() => { sfx.piWins(); buzz(60) }, 900)
      onResult(false)
    } else {
      setPhase('you'); setMood('idle'); setSaid('Your move.')
    }
  }

  function piTurn(cur: number) {
    setPhase('pi'); setMood('think')
    later(() => {
      const i = piMove(board, cur, LEVEL[level].slip, Math.random, memo)
      // Pi walks along the cake to its cane, scissors up.
      setAiming(i); setSaid("Pi picks a cane…"); sfx.aim()
      setPi(p => ({ ...p, x: standAt(board, i), walk: true, raised: true }))
      later(() => setPi(p => ({ ...p, walk: false })), 450)
      later(() => doCut(i, 'pi', cur), PI_AIM_MS)
    }, PI_THINK_MS)
  }

  const tap = (i: number) => {
    if (phase !== 'you' || board.sticks[i].who !== 'you') return
    started.current ??= performance.now()
    doCut(i, 'you', mask)
  }

  const doCoach = () => {
    coached.current = true
    setCoach(coachMove(board, mask, memo))
    setSaid('Pi coaches: the glowing cane is the cut Pi would make in your place.')
  }

  if (won && celebrate) return (
    <Celebrate rang reward={won.reward} mood="dizzy" party kicker={`${level.toUpperCase()} · DUEL`} headline="You beat Pi!"
      sub={`This cake was worth ${formatValue(startValue)} at the start, so a perfect game wins it whoever goes first.`}
      onAgain={onNext} againLabel="Next duel"
      tiles={<>
        <PopTile label="STREAK" tone="sun">{won.streak}</PopTile>
        <PopTile label="BEST" tone="sky">{Math.max(best, won.streak)}</PopTile>
        <PopTile label="CUTS" tone="pink">{cuts}</PopTile>
      </>} />
  )

  const done = phase === 'won' || phase === 'lost'
  const preview = phase === 'you' && hover !== null && board.sticks[hover].who === 'you' ? drop(board, mask, hover) : 0
  const lit = aiming !== null ? drop(board, mask, aiming) : preview
  const parts = pieces(board, mask)
  const line = (() => {
    if (!preview) return said
    const mine = count(board, preview, 'you'), theirs = count(board, preview, 'pi')
    const yours = `${mine} of yours`
    return theirs ? `This cut drops ${yours} and ${theirs} of Pi's.` : mine > 1 ? `This cut drops ${yours}. Costly!` : 'This cut drops just this cane.'
  })()

  return (
    <Card>
      <div className="rounded-2xl bg-soft px-3 py-2 font-bold" aria-live="polite">{line}</div>
      <div className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm font-extrabold text-muted">
        <span>{first === 'you' ? 'You start' : 'Pi starts'}</span>
        <span>Canes left <b className="num font-display text-lg text-ink">{count(board, mask, 'you')}</b> · <b className="num font-display text-lg text-violet">{count(board, mask, 'pi')}</b></span>
        <span>Streak <b className="num font-display text-lg text-ink">{streak}</b></span>
      </div>

      <div className="mt-3">
        <CutBoard d={board} mask={mask} falling={falling} lit={lit} litWho={aiming !== null ? 'pi' : 'you'} aiming={aiming} coach={coach}
          bend={aiming ?? (preview ? hover : null)} cast={{ ...pi, mood }} youSnap={youSnap} sound
          onTap={phase === 'you' ? tap : undefined} onHover={setHover}
          labels={numbers ? parts.map(p => ({ piece: p, v: value(board, p, memo) })) : []} />
      </div>

      <AnimatePresence>
        {numbers && (
          <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="mt-3 rounded-2xl bg-soft p-3 text-center">
            <p className="num font-display text-xl font-bold">
              {parts.length ? parts.map((p, k) => {
                const v = value(board, p, memo)
                return <span key={p}>{k ? (v < 0 ? ' − ' : ' + ') : ''}{formatValue(k ? Math.abs(v) : v, false)}</span>
              }) : '0'}
              {parts.length > 1 && <> = {formatValue(value(board, mask, memo), false)}</>}
            </p>
            <p className="mt-1 text-sm font-bold text-muted">
              {phase === 'lost' ? `This cake was worth ${formatValue(startValue)} at the start: above 0, so it could be won even with Pi starting.`
                : value(board, mask, memo) > 0 ? 'Above 0: you win whoever moves next, if you play well.'
                : value(board, mask, memo) < 0 ? 'Below 0: Pi wins whoever moves next, if Pi plays well.'
                : 'Exactly 0: whoever has to move next loses.'}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {phase === 'lost' && (
          <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="mt-4">
            <Card tone="lilac" className="p-4 text-center">
              <div className="font-display text-2xl font-bold">Pi made the last cut</div>
              <p className="mt-1 font-semibold">Tip: every cane you keep is a turn you can still take. Cut the one worth least to you, or one that brings Pi's canes down.</p>
              <div className="mt-3 flex gap-3">
                <Btn tone="white" depth={5} className="flex-1 px-3 text-base" onClick={onAgain}>Same cake</Btn>
                <Btn tone="violet" depth={5} className="flex-1 px-3 text-base" onClick={onNext}>New cake</Btn>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {!done && (
        <div className="mt-4 flex gap-3">
          <Btn tone="white" depth={5} className="flex-1 whitespace-nowrap px-3 text-base" onClick={() => setNumbers(x => !x)}>{numbers ? 'Hide' : 'Show'} the numbers</Btn>
          <HoldBtn onDone={doCoach} disabled={phase !== 'you'}>Hold: Pi coaches</HoldBtn>
        </div>
      )}
    </Card>
  )
}
