import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import ChaserStage from '../components/ChaserStage'
import type { Aids, ChaserShow, Tell } from '../components/chaserShow'
import ChaserHowTo from '../components/ChaserHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import {
  generate, levelKey, LEVELS, nextTrap, playOut, RULES, solve, starsFor, stepTo, trapsIn, turn, WAIT, xpForBoard, type Board, type Level,
} from '../lib/chaser'
import { gaveMove, HINT_STEPS, parRange } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { sfx } from '../lib/sound'

/**
 * Chaser: you are a sweet on a tray of biscuit tiles with licorice walls, and
 * Pi, who towers over it all, hops two squares for every one of yours, always
 * straight at you. Lure Pi behind a licorice stick, where it runs flat into it
 * and stands still, and slip out of the door. The rules, par and the board
 * maker live in src/lib/chaser.ts; what a move looks like is in
 * src/components/chaserShow.ts, which plays it and tells this page.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:chaser:level'
const line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

const LINES = {
  start: ['Two hops for every step of yours!', 'I always come straight for you.', "You can't outrun me."],
  chase: ['Here I come!', 'Closer…', 'Nowhere to run!', 'Hop, hop!'],
  stuck: ['Hey! Licorice in my way!', 'Bonk.', "I can't get round!", 'Who put that there?'],
  caught: ["Tag, you're it!", 'Got you!', 'Too slow!'],
  again: ['AGAIN?!', 'This stick hates me.', 'I meant to do that.'],
  won: ['My nose!', 'Licorice, my only weakness.', 'Rematch!'],
}
/** How long the dance on the door goes on before the results, in ms. A tap skips it. */
const DANCE_MS = 1250

export default function Chaser() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: generate(l), n: 1, sweet: Math.floor(Math.random() * 6) }
  })
  const [round, setRound] = useState(0)
  /** The board last played on: seeing it again skips the entrance. */
  const seen = useRef<Board | null>(null)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1, sweet: e.sweet + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]
  const help = useHowTo('chaser')
  const quick = seen.current === board
  useEffect(() => { seen.current = board }, [board, round])
  const retry = useRetry(board, () => setRound(x => x + 1))

  return <>
    <Game key={round} board={board} sweet={run.sweet} quick={quick} held={help.open} kicker={`${level.toUpperCase()} · BOARD ${n}`} onNext={() => deal(level, false)} onHelp={help.show}
      onRestart={() => { markTried('chaser'); setRound(x => x + 1) }} retry={retry}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('chaser'); deal(level, false) }} tone="orange"
        info={<span className="whitespace-nowrap">{r.n}×{r.n} · par {parRange(r.par)}</span>} />} />
    <AnimatePresence>{help.open && <ChaserHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Pos = { you: number; pi: number }

function Game({ board: b, sweet, quick, held, kicker, onNext, onRestart, retry, onHelp, picker }: {
  board: Board; sweet: number; quick: boolean; held: boolean; kicker: string; onNext: () => void; onRestart: () => void; retry: Retry; onHelp: () => void; picker: ReactNode
}) {
  const reduce = !!useReducedMotion()
  const show = useRef<ChaserShow | null>(null)
  const [hist, setHist] = useState<Pos[]>([{ you: b.you, pi: b.pi }])
  const [out, setOut] = useState<'play' | 'caught' | 'won'>('play')
  /** Pi has landed on you and the banner can come up. */
  const [caught, setCaught] = useState(false)
  const [hint, setHint] = useState(0)
  const [tried, setTried] = useState(false)
  const [say, setSay] = useState(() => line(LINES.start))
  const [msg, setMsg] = useState('')
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const cur = hist[hist.length - 1], moves = hist.length - 1
  const started = useRef<number | null>(null)
  const timer = useRef(0)
  /** The door has slammed: from here a tap goes straight on to the results, and an eager double tap before it doesn't. */
  const over = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])
  useImmersive(moves > 0 && !celebrate)

  const live = out === 'play'
  const aids = useMemo<Aids | null>(() => {
    if (!live || !hint) return null
    const best = gaveMove(hint) ? solve(b, cur.you, cur.pi) : null
    return {
      rings: turn(b, cur.you, cur.pi, WAIT).path.slice(1).filter((c, i, a) => c !== cur.pi && a.indexOf(c) === i),
      trap: hint >= 2 ? nextTrap(b, cur.you, cur.pi) : null,
      to: best ? (best.moves[0] === WAIT ? cur.you : stepTo(b.n, cur.you, best.moves[0])) : null,
    }
  }, [b, cur, live, hint])
  const lost = live && hint >= 1 && !solve(b, cur.you, cur.pi)

  /** The show reports each moment as it happens on screen. */
  const tell = (e: Tell) => {
    if (e.k === 'turn') {
      const { t, moves: next } = e, from = (started.current ??= performance.now())
      setHist(h => [...h, { you: t.you, pi: t.pi }]); setOut(t.out === 'won' || t.out === 'caught' ? t.out : 'play'); setMsg('')
      if (t.out === 'won') {
        const stars = starsFor(next, b.par, gaveMove(hint)), ms = performance.now() - from
        setWon({ stars, reward: completeOther('chaser', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: next, xp: xpForBoard(b.level, stars), tag: levelKey(b.level), stars, helped: gaveMove(hint), par: next <= b.par && !gaveMove(hint) }) })
      } else if (t.out === 'caught') { setTried(true); markTried('chaser') }
      else {
        setSay(line(!t.bumps.length ? LINES.chase : (show.current?.row ?? 0) > 0 ? LINES.again : LINES.stuck))
        if (next === b.par) setMsg("That's par used up and you're not out yet. Undo, or finish for fewer stars.")
      }
    } else if (e.k === 'blocked') setMsg("There's licorice in the way.")
    else if (e.k === 'caught') { setCaught(true); setSay(line(LINES.caught)) }
    else if (e.k === 'won') { over.current = true; setSay(line(LINES.won)); timer.current = window.setTimeout(() => setCelebrate(true), reduce ? 500 : DANCE_MS) }
    else if (e.k === 'undo') { setHist(h => h.slice(0, -1)); setOut('play'); setCaught(false); setMsg('') }
  }
  const move = (m: number) => { if (over.current) setCelebrate(true); else show.current?.go(m) }
  const undo = () => { show.current?.undo() }
  const nextHint = () => {
    if (!live || (!moves && !tried) || hint >= HINT_STEPS) return
    markTried('chaser')
    const h = hint + 1
    setHint(h)
    setMsg(h === 1 ? "The dashed rings show where Pi hops if you wait. Pi closes the side-to-side gap first, then up and down, and never walks round."
      : h === 2 ? 'The glowing stick is where Pi gets stuck next on the shortest way out.'
        : 'The green arrow is the best next step. Max 2 stars now.')
  }

  // Keyboard: arrows step, space waits, Z undoes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, ' ': WAIT } as Record<string, number>)[e.key]
      if (d != null) { e.preventDefault(); move(d) }
      else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    const traps = trapsIn(playOut(b, b.you, b.pi, b.solution) ?? [])
    return (
      <Celebrate reward={won.reward} kicker={kicker} mood={won.stars === 3 ? 'party' : 'proud'}
        headline="You got out!"
        sub={moves <= b.par ? 'Right on par' : `Par is ${b.par}. Can you lose Pi sooner?`}
        onAgain={onNext} againLabel="Next board"
        {...parResult({ moves, par: b.par, stars: won.stars, xp: xpForBoard(b.level, won.stars), unit: 'move' }, retry)}
        tiles={<>
          <PopTile label="MOVES" tone="orange">{moves}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par}</PopTile>
          <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">Why not just run?</h2>
          <p className="mt-1 font-semibold leading-relaxed text-body">
            Pi hops twice for every step of yours, so in the open it always catches up. But Pi only ever hops straight at you, sideways first, and never walks round. Put licorice between you and Pi and it pushes into it and stands still. The shortest way out of this tray gets Pi stuck {traps === 1 ? 'once' : `${traps} times`}. Par is {b.par}: the computer tried every place you and Pi could be.
          </p>
        </Card>
      </Celebrate>
    )
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Chaser" sub="Get out of the door before Pi catches you." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className={`num font-display text-lg ${moves > b.par ? 'text-coral' : 'text-ink'}`}>{moves}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
        <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <p className="my-3 text-center font-display font-semibold" aria-live="polite">
        <motion.span key={say} initial={reduce ? false : { scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }}
          className="inline-block rounded-2xl bg-card px-3 py-2 shadow-[0_3px_0_var(--color-side)]">Pi: {say}</motion.span>
      </p>

      <ChaserStage show={show} board={b} sweet={sweet} quick={quick} held={held} aids={aids} onTell={tell} onMove={move} label={`Chaser tray, ${b.n} by ${b.n}. You have made ${moves} moves.`} />

      <AnimatePresence>
        {caught && (
          <motion.div initial={reduce ? false : { y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="mt-4">
            <Card tone="coral" className="flex items-center gap-3 text-white">
              <div className="min-w-0 flex-1">
                <p className="font-display text-xl font-bold">Pi caught you!</p>
                <p className="font-semibold opacity-90">Undo is free. Where could Pi get stuck?</p>
              </div>
              <Btn tone="white" onClick={undo}>Undo</Btn>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {(msg || lost) && <p className="mt-3 rounded-2xl bg-soft px-3 py-2 text-center text-[15px] font-bold" aria-live="polite">{lost ? 'From here Pi always catches you. Undo a few moves and look again.' : msg}</p>}

      {out !== 'won' && (
        <div className="mt-4 flex items-center justify-center gap-5">
          <div className="grid grid-cols-3 gap-2">
            <span /><Arrow d={0} onClick={() => move(0)} disabled={!live} /><span />
            <Arrow d={3} onClick={() => move(3)} disabled={!live} />
            <Btn tone="white" depth={4} silent className="grid h-14 w-14 place-items-center !p-0 text-sm" disabled={!live} onClick={() => move(WAIT)}>Wait</Btn>
            <Arrow d={1} onClick={() => move(1)} disabled={!live} />
            <span /><Arrow d={2} onClick={() => move(2)} disabled={!live} /><span />
          </div>
          <div className="grid w-36 gap-2">
            <Btn tone="white" depth={4} className="px-3 py-2.5 text-base" disabled={!moves} onClick={undo}>Undo</Btn>
            <HintBtn step={hint} ready={moves > 0 || tried} unit="move" onHint={nextHint} disabled={!live} />
          </div>
        </div>
      )}
      <p className="mt-3 text-center text-sm font-semibold text-muted">Tap a square next to you to step there, or tap yourself to wait. Arrow keys and space work too.</p>

      <Strategy mode="chaser">
        <p className="mt-2 font-semibold leading-relaxed text-body">Pi is twice as fast as you, so running away in the open never works. But Pi is greedy: each hop goes straight at you, side-to-side first, then up or down. It never goes round anything.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">So stand where the straight line from Pi to you crosses a licorice stick. Pi pushes into the stick and stands still while you walk away. Waiting can help too: it lets Pi walk into a trap.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Before each step, picture Pi's two hops. If they land on you, or Pi gets round the stick, pick another square.</p>
      </Strategy>
    </div>
  )
}

function Arrow({ d, onClick, disabled }: { d: number; onClick: () => void; disabled: boolean }) {
  return (
    <Btn tone="orange" depth={4} silent className="grid h-14 w-14 place-items-center !p-0" disabled={disabled} onClick={onClick} aria-label={['Step up', 'Step right', 'Step down', 'Step left'][d]}>
      <svg viewBox="0 0 24 24" width="24" height="24" style={{ transform: `rotate(${d * 90}deg)` }} aria-hidden><path d="M12 4l7 8h-4v7H9v-7H5z" fill="currentColor" /></svg>
    </Btn>
  )
}
