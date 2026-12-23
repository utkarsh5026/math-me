import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { Crumbs, Door, Floor, Ghost, Gumdrop, HOP_S, Licorice, PiToken, StepArrow, Tray } from '../components/ChaserPieces'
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
import { buzz, sfx } from '../lib/sound'

/**
 * Chaser, the Candy design: you are a mint gumdrop on a pink baking tray with
 * licorice walls, and Pi (in a bib) hops two cells for every one of yours,
 * always straight at you. Lure Pi behind a licorice stick, where it pushes
 * into it and stands still, and slip out of the shop door. The rules, par and
 * the board maker live in src/lib/chaser.ts.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:chaser:level'
const line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

const LINES = {
  start: ['Two hops for every step of yours!', 'I always come straight for you.', "You can't outrun me."],
  chase: ['Here I come!', 'Closer…', 'Nowhere to run!', 'Hop, hop!'],
  stuck: ['Hey! Licorice in my way!', 'Bonk.', "I can't get round!", 'Who put that there?'],
  caught: ["Tag, you're it!", 'Got you!', 'Too slow!'],
  won: ['How did you get past me?', 'Licorice, my only weakness.', 'Rematch!'],
}

export default function Chaser() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]
  const help = useHowTo('chaser')
  const retry = useRetry(board, () => setRound(x => x + 1))

  return <>
    <Game key={round} board={board} kicker={`${level.toUpperCase()} · BOARD ${n}`} onNext={() => deal(level, false)} onHelp={help.show}
      onRestart={() => { markTried('chaser'); setRound(x => x + 1) }} retry={retry}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('chaser'); deal(level, false) }} tone="orange"
        info={<span className="whitespace-nowrap">{r.n}×{r.n} · par {parRange(r.par)}</span>} />} />
    <AnimatePresence>{help.open && <ChaserHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Pos = { you: number; pi: number }

function Game({ board: b, kicker, onNext, onRestart, retry, onHelp, picker }: { board: Board; kicker: string; onNext: () => void; onRestart: () => void; retry: Retry; onHelp: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const n = b.n
  const [hist, setHist] = useState<Pos[]>([{ you: b.you, pi: b.pi }])
  const [out, setOut] = useState<'play' | 'caught' | 'won'>('play')
  const [path, setPath] = useState<number[]>([b.pi])
  const [hop, setHop] = useState(0)
  const [crumbs, setCrumbs] = useState<{ cell: number; id: number }[]>([])
  const [bump, setBump] = useState<{ cell: number; d: number; id: number } | null>(null)
  const [hint, setHint] = useState(0)
  const [tried, setTried] = useState(false)
  const [say, setSay] = useState(() => line(LINES.start))
  const [msg, setMsg] = useState('')
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('smug')
  const cur = hist[hist.length - 1], moves = hist.length - 1

  const started = useRef<number | null>(null)
  /** A catch is on its way (Pi is still mid-hop): no more moves until Undo. */
  const ending = useRef(false)
  const ids = useRef(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  const clearLater = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useImmersive(moves > 0 && !celebrate)

  const live = out === 'play'
  const best = useMemo(() => (live && gaveMove(hint) ? solve(b, cur.you, cur.pi) : null), [b, cur, live, hint])
  const trap = useMemo(() => (live && hint >= 2 ? nextTrap(b, cur.you, cur.pi) : null), [b, cur, live, hint])
  const ghost = live && hint >= 1 ? turn(b, cur.you, cur.pi, WAIT).path.slice(1).filter((c, i, a) => c !== cur.pi && a.indexOf(c) === i) : []
  const lost = live && hint >= 1 && !solve(b, cur.you, cur.pi)

  function move(m: number) {
    if (!live || ending.current) return
    const t = turn(b, cur.you, cur.pi, m)
    if (t.out === 'blocked') { sfx.bump(); buzz(8); setMsg("There's licorice in the way."); return }
    started.current ??= performance.now()
    const next = moves + 1, id = ++ids.current
    sfx.chaseStep()
    setHist(h => [...h, { you: t.you, pi: t.pi }])
    setPath(t.path); setHop(id); setMsg('')
    setCrumbs(t.path.slice(0, -1).filter(c => c !== t.pi).map((cell, i) => ({ cell, id: id * 10 + i })))
    const hops = t.path.slice(1).filter((c, i) => c !== t.path[i]).length
    if (hops) later(() => sfx.chaseHops(hops), 60)

    if (t.out === 'won') {
      setOut('won')
      const stars = starsFor(next, b.par, gaveMove(hint))
      later(() => {
        sfx.chaseEscape(); react(stars === 3 ? 'impressed' : 'shrug'); setSay(line(LINES.won))
        const ms = started.current === null ? 0 : performance.now() - started.current
        const reward = completeOther('chaser', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: next, xp: xpForBoard(b.level, stars), tag: levelKey(b.level), stars, helped: gaveMove(hint), par: next <= b.par && !gaveMove(hint) })
        setWon({ reward, stars })
      }, 200)
      later(() => setCelebrate(true), reduce ? 700 : 1700)
      return
    }
    const hopMs = 80 + HOP_S * 1000
    if (t.bumps.length) {
      later(() => { setBump({ ...t.bumps[0], id }); sfx.chaseBonk(); buzz(10) }, hopMs)
      react('oops'); setSay(line(LINES.stuck))
    } else setSay(line(LINES.chase))
    if (t.out === 'caught') {
      ending.current = true
      later(() => { setOut('caught'); sfx.chaseCaught(); buzz(120); react('party'); setSay(line(LINES.caught)); setTried(true); markTried('chaser') }, hopMs)
      return
    }
    if (next === b.par) setMsg("That's par used up and you're not out yet. Undo, or finish for fewer stars.")
  }

  const undo = () => {
    if (out === 'won' || hist.length < 2) return
    clearLater(); sfx.tap(); ending.current = false
    const prev = hist[hist.length - 2]
    setHist(h => h.slice(0, -1)); setOut('play'); setPath([prev.pi]); setHop(++ids.current); setCrumbs([]); setBump(null); setMsg('')
  }
  const nextHint = () => {
    if (!live || (!moves && !tried) || hint >= HINT_STEPS) return
    markTried('chaser')
    const h = hint + 1
    setHint(h)
    react(gaveMove(h) ? 'encourage' : 'aha')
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

  const tapCell = (cell: number) => {
    if (cell === cur.you) { move(WAIT); return }
    for (let d = 0; d < 4; d++) {
      const r = Math.floor(cur.you / n) + [-1, 0, 1, 0][d], c = (cur.you % n) + [0, 1, 0, -1][d]
      if (r >= 0 && r < n && c >= 0 && c < n && r * n + c === cell) { move(d); return }
    }
  }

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

  const near = Math.abs((cur.you % n) - (cur.pi % n)) + Math.abs(Math.floor(cur.you / n) - Math.floor(cur.pi / n)) <= 2
  const arrowTo = best ? (best.moves[0] === WAIT ? cur.you : stepTo(n, cur.you, best.moves[0])) : null

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Chaser" sub="Get out of the door before Pi catches you." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className={`num font-display text-lg ${moves > b.par ? 'text-coral' : 'text-ink'}`}>{moves}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
        <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <AnimatePresence mode="wait">
          <motion.p key={say} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} aria-live="polite"
            className="rounded-2xl bg-card px-3 py-2 font-display font-semibold shadow-[0_3px_0_var(--color-side)]">{say}</motion.p>
        </AnimatePresence>
      </div>

      <motion.div className="mt-3" animate={out === 'caught' && !reduce ? { x: [0, -8, 7, -4, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
        <Tray label={`Chaser tray, ${n} by ${n}. You have made ${moves} moves.`} style={{ touchAction: 'manipulation' }}>
          <Floor n={n} />
          <Door n={n} exit={b.exit} open={out === 'won'} />
          <Crumbs n={n} cells={crumbs} />
          <Ghost n={n} cells={ghost} />
          {arrowTo !== null && <StepArrow n={n} from={cur.you} to={arrowTo} />}
          <Licorice maze={b} bump={bump} glow={trap} reduce={reduce} />
          {Array.from({ length: n * n }, (_, i) => (
            <button key={i} type="button" tabIndex={-1} aria-hidden onClick={() => tapCell(i)} className="absolute left-0 top-0"
              style={{ width: `${100 / n}%`, height: `${100 / n}%`, transform: `translate(${(i % n) * 100}%, ${Math.floor(i / n) * 100}%)` }} />
          ))}
          <Gumdrop n={n} cell={cur.you} mood={out === 'won' ? 'happy' : out === 'caught' || near ? 'scared' : 'ok'} escaped={out === 'won'} reduce={reduce} />
          <PiToken n={n} path={path} hop={hop} mood={pi.mood} rest="smug" play={pi.play} pounce={out === 'caught'} reduce={reduce} />
        </Tray>
      </motion.div>

      <AnimatePresence>
        {out === 'caught' && (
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
