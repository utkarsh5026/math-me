import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { HoldBtn } from '../components/PuzzleKit'
import { HowToBtn, useHowTo } from '../components/HowTo'
import CutHowTo from '../components/CutHowTo'
import { CutBoard, type Falling, type SiteIp } from '../components/CutPieces'
import { Clock } from '../components/show/clock'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import type { Feel } from '../components/buddies/body'
import {
  all, bestKey, canMove, coachMove, count, cut, deal, drop, formatValue, has, LEVEL, LEVELS, other, piMove, pieces, value, W, xpForWin,
  type Drawing, type Level, type Who,
} from '../lib/cut'
import { LETGO, standAt, timber } from '../lib/cutFall'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Cut, on a building site: a duel against Ip over a frame of painted beams.
 * You saw yellow beams, Ip saws purple ones, whatever loses its link to the
 * ground falls, and whoever can't cut loses. Every board is worth more than 0,
 * so you can win whoever starts, and the start swaps every duel. The rules,
 * values and Ip live in src/lib/cut.ts.
 *
 * The page asks the rules first and shows their answer at once; the falls and
 * Ip's walk only stage it. Ip's beats run on the shows' clock, so a tap while
 * you wait for Ip makes the rest of them run 2.6 times as fast. That tap never
 * counts as a cut: the frame changes on Ip's turn and there is no undo, so a
 * double tap must not cost you a beam.
 */

type Phase = 'you' | 'pi' | 'won' | 'lost'
// Ip's beats, in seconds.
const PI_THINK = 0.65
/** How long Ip's beam is marked before Ip cuts it, so you always see Ip's move (Ip walks to it meanwhile). */
const PI_AIM = 0.7
/** How long Ip watches its own beams come down before it looks at you. */
const WATCH = 0.95
/** When whoever can't cut starts sawing at nothing, and when the winner's beams start to be counted. */
const AIR = 0.4, COUNT = 0.95
/** How long cut beams take to fall and sink before they are cleared (src/lib/cutFall.ts LIFE, a slow-motion moment, and a little more). */
const FALL_MS = 2900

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
      <PageTitle title="Cut" sub="Take turns sawing your own beams. Can't cut? You lose." action={<HowToBtn onClick={help.show} />} />
      <div className="mb-4 flex justify-center">
        <Segmented value={level} onChange={l => { setLevel(l); setStreak(0); next(l, 'you') }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </div>
      <Duel key={game.id} fresh={game.id > 0} level={level} board={game.board} first={game.first} streak={streak} best={best} held={help.open}
        onResult={won => { setStreak(s => (won ? s + 1 : 0)); if (!won) markTried('cut') }} onNext={() => next()} onAgain={again} />

      <Strategy mode="cut">
        <p className="mt-2 font-semibold leading-relaxed text-body">Every drawing is worth a number. A post of three of your beams is +3, one of Ip's is −1, and one of yours with one of Ip's on top is +½: it's yours, but only just.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Separate pieces add up. Above 0 you win whoever starts, so save your beams: cut the one worth least to you, and cut under Ip's beams to bring them down with yours.</p>
      </Strategy>

      <AnimatePresence>{help.open && <CutHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}

function Duel({ level, board, first, streak, best, held, fresh, onResult, onNext, onAgain }: {
  level: Level; board: Drawing; first: Who; streak: number; best: number; held: boolean; fresh: boolean
  onResult: (won: boolean) => void; onNext: () => void; onAgain: () => void
}) {
  const calm = !!useReducedMotion()
  const memo = useMemo(() => new Map<number, number>(), [board])
  const startValue = useMemo(() => value(board, all(board), memo), [board, memo])
  const [mask, setMask] = useState(() => all(board))
  const [falling, setFalling] = useState<Falling[]>([])
  const [phase, setPhase] = useState<Phase>(first)
  const [hover, setHover] = useState<number | null>(null)
  const [aiming, setAiming] = useState<number | null>(null)
  const [coach, setCoach] = useState<number | null>(null)
  const [numbers, setNumbers] = useState(false)
  const [mood, setMood] = useState<Feel>(first === 'pi' ? 'gloat' : 'hello')
  const [pi, setPi] = useState<Omit<SiteIp, 'feel'> & { snap: number; hat: number }>({ x: W - 50, look: 0, raised: false, snap: 0, hat: 0 })
  const [youSnap, setYouSnap] = useState(0)
  const [said, setSaid] = useState(first === 'pi' ? 'Ip goes first this time. Does it help Ip?' : 'Your move. Saw a yellow beam.')
  const [cuts, setCuts] = useState(0)
  const [nope, setNope] = useState<{ i: number; n: number } | null>(null)
  const [spare, setSpare] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; streak: number; newBest: boolean; coached: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)

  const coached = useRef(false)
  const started = useRef<number | null>(null)
  const fallKey = useRef(0)
  const isHeld = useRef(held)
  useEffect(() => { isHeld.current = held })
  // Ip's beats run on a clock that a tap can hurry, and that waits while How to play is open.
  const [clock] = useState(() => new Clock())
  const later = (fn: () => void, s: number) => clock.at(s, fn)
  // A fall runs at its own speed, so what goes with it is on a plain timer.
  const timers = useRef<number[]>([])
  const plain = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => {
    let raf = 0, last = performance.now()
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
      last = now
      if (!isHeld.current) clock.tick(dt)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); clock.clear(); timers.current.forEach(clearTimeout) }
  }, [clock])
  useImmersive(cuts > 0 && !celebrate)

  // Ip opens every other duel.
  useEffect(() => {
    if (first === 'pi') later(() => { started.current = performance.now(); piTurn(all(board)) }, 1)
    if (fresh) sfx.cutBuild()
  }, [])

  // It has waved; now it waits.
  useEffect(() => { if (mood !== 'hello') return; const t = setTimeout(() => setMood(m => (m === 'hello' ? 'wait' : m)), 2600); return () => clearTimeout(t) }, [mood])

  // While you think, Ip keeps itself busy: a look round, a hop of the hat, some plotting, a nap. Picked by chance alone, so it never hints.
  useEffect(() => {
    if (phase !== 'you' || calm || held) return
    const ids: number[] = []
    const wait = (fn: () => void, ms: number) => { ids.push(window.setTimeout(fn, ms)) }
    const antic = (n: number) => wait(() => {
      const k = Math.random()
      if (n > 2 && k < 0.3) { setMood('sleep'); wait(() => { setMood('wait'); setPi(p => ({ ...p, hat: p.hat + 1 })) }, 3400) }
      else if (k < 0.5) { setMood('plot'); wait(() => setMood('wait'), 3000) }
      else if (k < 0.75) { const side = Math.random() < 0.5 ? -1 : 1; setPi(p => ({ ...p, look: side })); wait(() => setPi(p => ({ ...p, look: -side })), 700); wait(() => setPi(p => ({ ...p, look: 0 })), 1400) }
      else setPi(p => ({ ...p, hat: p.hat + 1 }))
      antic(n + 1)
    }, 5000 + Math.random() * 3000)
    antic(0)
    return () => ids.forEach(clearTimeout)
  }, [phase, cuts, calm, held])

  function finish() {
    const nextStreak = streak + 1
    const newBest = setBest(bestKey(level), nextStreak)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('cut', { correct: 1, attempted: 1, durationMs: ms, score: nextStreak, xp: xpForWin(level, coached.current), tag: bestKey(level), helped: coached.current })
    onResult(true)
    setWon({ reward, streak: nextStreak, newBest, coached: coached.current })
  }

  /** Count the winner's beams left to cut, one by one from the left, each a note higher. Returns when it's done. */
  function countSpare(after: number, who: Who): number {
    const left = board.sticks.flatMap((s, i) => (has(after, i) && s.who === who ? [i] : []))
      .sort((a, b) => board.nodes[board.sticks[a].a].x - board.nodes[board.sticks[b].a].x || a - b)
    const step = Math.min(0.11, 0.6 / Math.max(1, left.length))
    left.forEach((i, k) => later(() => { setSpare(m => m | (1 << i)); sfx.cutSpare(k, who === 'pi') }, COUNT + k * step))
    return COUNT + left.length * step + 0.15
  }

  /** Saw stick i: it and everything it held up come down. */
  function doCut(i: number, who: Who, cur: number) {
    const gone = drop(board, cur, i), after = cut(board, cur, i)
    const lostPi = count(board, gone, 'pi'), lostYou = count(board, gone, 'you')
    const key = ++fallKey.current
    // The rules have already decided: the board shows the cut at once, and the fall only stages it.
    setFalling(f => [...f, { key, mask: gone, at: i, who, timber: timber(lostPi + lostYou, who === 'you' ? lostPi : 0) }])
    plain(() => setFalling(f => f.filter(x => x.key !== key)), FALL_MS)
    clock.hurry = false
    setMask(after); setAiming(null); setHover(null); setCoach(null); setNope(null); setCuts(c => c + 1)
    setPi(p => ({ ...p, raised: false, quick: false, look: 0 }))
    sfx.cutSaw(who === 'pi'); buzz(who === 'you' ? 12 : 25)
    plain(() => { sfx.cutCrack(who === 'pi'); buzz(who === 'you' ? 8 : 15) }, LETGO * 1000)
    if (who === 'you') {
      if (!canMove(board, after, 'pi')) {
        // Ip has nothing left to cut: it saws at nothing, twice. Your beams left are counted, then the crane comes for Ip.
        const n = count(board, after, 'you')
        setPhase('won'); setMood('shock'); setSaid('Ip has no beam left to cut. You win!')
        later(() => { setPi(p => ({ ...p, raised: true, snap: p.snap + 1 })); sfx.cutAir(true) }, AIR)
        later(() => sfx.cutAir(true), AIR + 0.22)
        later(() => { setMood('fume'); setPi(p => ({ ...p, raised: false })); setSaid(n ? `You win, with ${beams(n)} to spare!` : 'You win with nothing to spare. What a finish!') }, COUNT)
        const t = countSpare(after, 'you')
        const full = !coached.current
        later(() => { finish(); sfx.solved(full); buzz(40) }, t)
        // The crane is for a win that was all your own.
        if (full && !calm) { later(() => setPi(p => ({ ...p, lifted: true })), t); later(() => sfx.cutCrane(), t + 0.4) }
        later(() => setCelebrate(true), t + (full && !calm ? 1.2 : 0.8))
        return
      }
      setPhase('pi')
      if (lostPi) {
        // Ip watches its beams all the way down, then looks at you.
        const fx = board.sticks.reduce((sum, s, k) => (has(gone, k) ? sum + board.nodes[s.a].x + board.nodes[s.b].x : sum), 0) / (2 * (lostPi + lostYou))
        setMood('shock'); setPi(p => ({ ...p, look: Math.sign(fx - p.x || 1) }))
        setSaid(lostPi === 1 ? "One of Ip's beams came down with yours!" : `${lostPi} of Ip's beams came down with yours!`)
        later(() => { setPi(p => ({ ...p, look: 0 })); setMood('cross') }, WATCH)
        later(() => piTurn(after), WATCH + 0.6)
        return
      }
      if (value(board, after, memo) > 0) { setMood('oops'); setSaid('Ip looks worried…') }
      else { setMood('think'); setSaid('Ip is thinking…') }
      later(() => piTurn(after), PI_THINK + 0.25)
    } else if (!canMove(board, after, 'you')) {
      // You have nothing left to cut: your saw goes through nothing, twice. Then Ip counts what it had left.
      const n = count(board, after, 'pi')
      setPhase('lost'); setMood('gloat'); setSaid('You have no beam left to cut. Ip wins.')
      later(() => { setYouSnap(n => n + 1); sfx.cutAir() }, AIR)
      later(() => sfx.cutAir(), AIR + 0.22)
      later(() => { setPi(p => ({ ...p, crown: true })); setSaid(n ? `Ip wins, with ${beams(n)} to spare.` : 'So close: Ip had nothing left to cut either!') }, COUNT)
      later(() => { setNumbers(true); sfx.piWins(); buzz(60) }, countSpare(after, 'pi'))
      onResult(false)
    } else {
      setPhase('you'); setMood('wait')
      setSaid(lostYou === 1 ? 'One of your beams came down with it. Your move.' : lostYou ? `${lostYou} of your beams came down with it. Your move.` : 'Your move.')
    }
  }

  function piTurn(cur: number) {
    setPhase('pi'); setMood('think')
    later(() => {
      const i = piMove(board, cur, LEVEL[level].slip, Math.random, memo)
      // Ip walks along the lot to its beam, saw up.
      setAiming(i); setSaid("Ip picks a beam…"); sfx.aim()
      setPi(p => ({ ...p, x: standAt(board, i), raised: true, quick: clock.hurry }))
      later(() => doCut(i, 'pi', cur), PI_AIM)
    }, PI_THINK)
  }

  /** Whatever is being shown runs faster. */
  const hurry = () => {
    if (clock.hurry || phase === 'you') return
    clock.hurry = true
    if (phase === 'pi') { setPi(p => ({ ...p, hat: p.hat + 1, quick: true })); sfx.tap() }
  }

  const tap = (i: number) => {
    if (board.sticks[i].who !== 'you') {
      // Ip's beam: it knocks, and Ip says whose it is.
      setNope(x => ({ i, n: (x?.n ?? 0) + 1 })); setSaid("That beam is Ip's. Yours are the yellow ones."); sfx.cutKnock(); buzz(10)
      setMood('tease'); setPi(p => ({ ...p, look: 0 }))
      later(() => setMood(m => (m === 'tease' ? 'wait' : m)), 2.6)
      return
    }
    started.current ??= performance.now()
    doCut(i, 'you', mask)
  }
  const tapPi = () => {
    if (phase !== 'you') return // the tap on the site hurries Ip
    setPi(p => ({ ...p, hat: p.hat + 1 })); sfx.tap()
  }

  const doCoach = () => {
    coached.current = true
    setCoach(coachMove(board, mask, memo))
    setSaid('Pi coaches: the glowing beam is the cut Pi would make in your place.')
  }

  if (won && celebrate) return (
    <Celebrate beatIp rang reward={won.reward} mood="party" party kicker={`${level.toUpperCase()} · DUEL`} headline="You beat Ip!"
      sub={`This site was worth ${formatValue(startValue)} at the start, so a perfect game wins it whoever goes first.`}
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
    return theirs ? `This cut brings down ${yours} and ${theirs} of Ip's.` : mine > 1 ? `This cut brings down ${yours}. Costly!` : 'This cut brings down just this beam.'
  })()

  return (
    <Card>
      {/* Always two lines tall: if a longer line moved the board, the beam would slip from under the pointer. */}
      <div className="flex min-h-14 items-center rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold leading-5" aria-live="polite">{line}</div>
      <div className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm font-extrabold text-muted">
        <span>{first === 'you' ? 'You start' : 'Ip starts'}</span>
        <span>Beams left <b className="num font-display text-lg text-ink">{count(board, mask, 'you')}</b> · <b className="num font-display text-lg text-violet">{count(board, mask, 'pi')}</b></span>
        <span>Streak <b className="num font-display text-lg text-ink">{streak}</b></span>
      </div>

      <div className="mt-3">
        <CutBoard d={board} mask={mask} falling={falling} lit={lit} litWho={aiming !== null ? 'pi' : 'you'} aiming={aiming} coach={coach}
          bend={aiming ?? (preview ? hover : null)} cast={{ ...pi, feel: mood }} alive held={held} onIp={tapPi} youSnap={youSnap} nope={nope} spare={spare} build sound
          live={phase === 'you'} onTap={tap} onHurry={hurry} onHover={setHover}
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
              {phase === 'lost' ? `This site was worth ${formatValue(startValue)} at the start: above 0, so it could be won even with Ip starting.`
                : value(board, mask, memo) > 0 ? 'Above 0: you win whoever moves next, if you play well.'
                : value(board, mask, memo) < 0 ? 'Below 0: Ip wins whoever moves next, if Ip plays well.'
                : 'Exactly 0: whoever has to move next loses.'}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {phase === 'lost' && (
          <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="mt-4">
            <Card tone="lilac" className="p-4 text-center">
              <div className="font-display text-2xl font-bold">Ip made the last cut</div>
              <p className="mt-1 font-semibold">Tip: every beam you keep is a turn you can still take. Cut the one worth least to you, or one that brings Ip's beams down.</p>
              <div className="mt-3 flex gap-3">
                <Btn tone="white" depth={5} className="flex-1 px-3 text-base" onClick={onAgain}>Same site</Btn>
                <Btn tone="violet" depth={5} className="flex-1 px-3 text-base" onClick={onNext}>New site</Btn>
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

const beams = (n: number) => `${n} ${n === 1 ? 'beam' : 'beams'}`
