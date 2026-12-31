import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import { gaveMove, HINT_STEPS, parRange } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { blockers, DEBUT, debut, generate, levelKey, LEVELS, lookAt, nextStage, pieceKey, pieceOpen, pieceProgress, PIECES, RULES, solve, starsFor, stops, unlockedPieces, xpForBoard, type Board, type Level, type Piece, type PieceKind } from '../lib/robots'
import { CAST, COLORS, Face, Hat, PIECE_INFO, PieceArt, type Mood } from '../components/RobotsPieces'
import RobotStage from '../components/RobotStage'
import type { Aids, RobotShow, Tell } from '../components/robotShow'
import RobotsHowTo from '../components/RobotsHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Robots, the "Spots" design: tap a robot and the cells where it can stop
 * glow, then tap one to send it sliding there. The robots are a cast: Zip
 * (the hero, impatient), Bop (sleepy) and Pip (jumpy), each with a face that
 * blinks, follows the action and changes with mood, its own voice and lines,
 * and reactions to bumps, long slides, being knocked into and winning.
 * The logic, par and the board generator live in src/lib/robots.ts.
 */

/** A first visit opens on Easy; after that, the last level picked. */
const LEVEL_KEY = 'mathme:robots:level'
const line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

export default function Robots() {
  const [best, setBestState] = useState(() => ({ ...getData().best }))
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level: l, board: generate(l, Math.random, undefined, unlockedPieces(getData().best)), n: 1 }
  })
  const [round, setRound] = useState(0)
  const [card, setCard] = useState<PieceKind | null>(null)
  const [news, setNews] = useState<PieceKind | null>(null)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setNews(null)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board.debut ? undefined : e.board, unlockedPieces(getData().best)), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  /** Open a piece on the trail at its next unsolved debut board; the first time, its robot finds it. */
  const openPiece = (k: PieceKind) => {
    if (!pieceOpen(best, k)) { sfx.bump(); buzz(8); return }
    const stage = nextStage(best, k)
    sfx.tap(); setNews(null)
    setRun(e => ({ ...e, board: debut(k, stage), n: 1 }))
    setRound(r => r + 1)
    if (pieceProgress(best)[k] === 0) { setCard(k); sfx.found() }
  }
  const { level, board, n } = run, r = RULES[level], d = board.debut
  /** A debut board solved: save it on the trail. */
  const onWin = () => { if (d && setBest(pieceKey(d.kind), d.stage + 1)) setBestState({ ...getData().best }) }
  const onNext = () => {
    if (!d) { deal(level, false); return }
    if (d.stage < DEBUT.length - 1) { setRun(e => ({ ...e, board: debut(d.kind, d.stage + 1) })); setRound(x => x + 1); return }
    deal(level, true)
    setNews(d.kind)
  }
  const help = useHowTo('robots')
  const retry = useRetry(board, () => setRound(x => x + 1))
  const kicker = d ? `${PIECE_INFO[d.kind].name.toUpperCase()} · BOARD ${d.stage + 1} OF ${DEBUT.length}` : `${level.toUpperCase()} · BOARD ${n}`

  return <>
    <Game key={round} board={board} kicker={kicker} onNext={onNext} onWin={onWin} onHelp={help.show} paused={help.open}
      onRestart={() => { markTried('robots'); setRound(x => x + 1) }} retry={retry}
      picker={<>
        <LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('robots'); if (d) openPiece(d.kind); else deal(level, false) }}
          info={<span className="whitespace-nowrap">{d ? `${PIECE_INFO[d.kind].name} · board ${d.stage + 1} of ${DEBUT.length}` : `${r.n}×${r.n} · ${r.robots} robots · par ${parRange(r.par)}`}</span>} />
        <PieceTrail best={best} active={d?.kind} onOpen={openPiece} />
        <AnimatePresence>{news && !d && <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
          className="mb-3 rounded-2xl bg-soft px-3 py-2 text-center text-sm font-bold">{PIECE_INFO[news].plural} now turn up in Medium and Hard boards.</motion.p>}</AnimatePresence>
      </>} />
    <AnimatePresence>{card && <DebutCard kind={card} onGo={() => setCard(null)} />}</AnimatePresence>
    <AnimatePresence>{help.open && <RobotsHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

/**
 * The piece trail under the level picker: each piece opens when the one before
 * it is done, shows its three debut boards as dots, and can be replayed.
 */
function PieceTrail({ best, active, onOpen }: { best: Readonly<Record<string, number>>; active?: PieceKind; onOpen: (k: PieceKind) => void }) {
  const done = pieceProgress(best)
  return (
    <div className="mb-3">
      <div className="mb-1.5 text-center text-xs font-extrabold tracking-wide text-muted">NEW PIECES</div>
      <div className="mx-auto grid max-w-[440px] grid-cols-4 gap-2">
        {PIECES.map(k => {
          const open = pieceOpen(best, k), I = PIECE_INFO[k]
          return (
            <motion.button key={k} type="button" onClick={() => onOpen(k)} aria-pressed={active === k}
              aria-label={open ? `${I.name}: ${done[k]} of ${DEBUT.length} boards solved` : `${I.name}: locked until you finish ${PIECE_INFO[PIECES[PIECES.indexOf(k) - 1]].name.toLowerCase()}`}
              initial={false} animate={open ? { scale: 1, opacity: 1 } : { scale: 0.96, opacity: 0.65 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }}
              className={`relative rounded-2xl bg-card p-1.5 text-center shadow-[0_4px_0_var(--color-side)] ${active === k ? 'outline-3 outline-ink' : ''}`}>
              <div className="relative mx-auto aspect-square w-[62%] rounded-xl bg-soft"><PieceArt piece={SAMPLE[k]} reduce /></div>
              <div className="mt-1 font-display text-[12px] font-bold leading-tight">{I.name}</div>
              <div className="mt-1 flex justify-center gap-1">{Array.from({ length: DEBUT.length }, (_, s) => <i key={s} className="size-2 rounded-full" style={{ background: s < done[k] ? I.side : 'var(--color-line)' }} />)}</div>
              {!open && <span className="absolute inset-0 grid place-items-center rounded-2xl bg-card/60 text-muted"><Icon name="lock" size={20} /></span>}
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}

/** Each piece's own sound. */
const PIECE_SOUND: Record<PieceKind, () => void> = { bumper: () => sfx.bonk(), door: () => sfx.swing(), portal: () => sfx.warp(), pad: () => sfx.squelch() }

/** One of each piece, for the trail and the debut card. */
const SAMPLE: Record<PieceKind, Piece> = { bumper: { kind: 'bumper', cell: 0, slant: '/' }, door: { kind: 'door', cell: 0, dir: 1 }, portal: { kind: 'portal', a: 0, b: 0 }, pad: { kind: 'pad', cell: 0 } }

/** The unlock moment, before a piece's first board: the robot who found it holds it up, with its rule in one line. */
function DebutCard({ kind, onGo }: { kind: PieceKind; onGo: () => void }) {
  const I = PIECE_INFO[kind], reduce = !!useReducedMotion(), go = useRef(onGo)
  go.current = onGo
  useEffect(() => {
    const t = window.setTimeout(() => PIECE_SOUND[kind](), 450)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); go.current() } }
    window.addEventListener('keydown', onKey)
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey) }
  }, [kind])
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onGo}>
      <motion.div role="dialog" aria-label={I.found} className="w-full max-w-sm rounded-3xl bg-card p-5 text-center shadow-[0_6px_0_var(--color-side)]" onClick={e => e.stopPropagation()}
        initial={reduce ? false : { scale: 0.6, y: 40 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
        <div className="text-xs font-extrabold tracking-wide text-muted">NEW PIECE</div>
        <div className="relative mx-auto mt-2 h-28 w-44">
          <motion.div className="absolute left-0 top-6 size-20" initial={reduce ? false : { x: -30, rotate: -12 }} animate={{ x: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 14, delay: 0.1 }}>
            <div className="absolute inset-0 rounded-[28%]" style={{ background: COLORS[I.finder][0], boxShadow: `inset 0 -5px 0 ${COLORS[I.finder][1]}, 0 3px 0 rgba(0,0,0,.18)` }}>
              <Hat kind={CAST[I.finder].hat} side={COLORS[I.finder][1]} hero={I.finder === 0} reduce={reduce} />
              <Face mood="wow" blink={false} color={COLORS[I.finder][0]} gx={1} gy={0} />
            </div>
          </motion.div>
          <motion.div className="absolute right-0 top-0 size-20 rounded-2xl bg-soft" initial={reduce ? false : { scale: 0, rotate: 40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 12, delay: 0.35 }}>
            <PieceArt piece={SAMPLE[kind]} reduce={reduce} />
          </motion.div>
        </div>
        <h2 className="mt-2 font-display text-2xl font-bold">{I.found}</h2>
        <p className="mt-1 font-semibold text-body">{I.rule}</p>
        <Btn tone="violet" className="mt-4 w-full" onClick={onGo}>Try it</Btn>
      </motion.div>
    </motion.div>
  )
}

function Game({ board: b, kicker, onNext, onWin, onRestart, retry, onHelp, paused, picker }: { board: Board; kicker: string; onNext: () => void; onWin: () => void; onRestart: () => void; retry: Retry; onHelp: () => void; paused: boolean; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const n = b.n
  const show = useRef<RobotShow | null>(null)
  const [pos, setPos] = useState<number[]>(() => [...b.robots])
  const [moves, setMoves] = useState(0)
  const [sel, setSel] = useState(0)
  const [hint, setHint] = useState(0)
  const [msg, setMsg] = useState('')
  const [home, setHome] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')

  // The cast's life: moods and speech bubbles. The show does the blinking, the looking and the driving.
  const [moods, setMoods] = useState<(Mood | null)[]>([null, null, null])
  const [bubbles, setBubbles] = useState<{ id: number; i: number; text: string }[]>([])
  const [, setTick] = useState(0)
  const lastAct = useRef(Date.now())
  const ids = useRef(0)

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const moodTimers = useRef<number[]>([])
  useEffect(() => () => { timers.current.forEach(clearTimeout); moodTimers.current.forEach(clearTimeout) }, [])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useImmersive(moves > 0 && !celebrate)

  /** Show a mood for a while (or until the next one), then go back to the robot's resting face. */
  const mood = useCallback((i: number, m: Mood | null, ms?: number) => {
    clearTimeout(moodTimers.current[i])
    setMoods(a => a.map((x, j) => (j === i ? m : x)))
    if (ms) moodTimers.current[i] = window.setTimeout(() => setMoods(a => a.map((x, j) => (j === i ? null : x))), ms)
  }, [])
  /** A robot says a line: the show draws it in a bubble over its head, and a screen reader hears it. */
  const bubble = useCallback((i: number, text: string, delay = 0) => later(() => {
    const id = ++ids.current
    show.current?.say(i, text)
    setBubbles(a => [...a, { id, i, text }])
    later(() => setBubbles(a => a.filter(x => x.id !== id)), 1500)
  }, delay), [later])

  // Between moves: Bop dozes off and says so. (Blinks and Pip's fidgets are the show's.)
  useEffect(() => {
    if (home) return
    const id = window.setInterval(() => {
      setTick(t => t + 1)
      const idle = Date.now() - lastAct.current
      if (b.robots.length > 1 && idle > 12000 && idle % 9000 < 400) bubble(1, 'Zzz…')
    }, 400)
    return () => window.clearInterval(id)
  }, [home, b.robots.length, bubble])

  /** The show tells each moment as it happens on screen; the feelings, the lines and the sounds are decided here. */
  const tell = (e: Tell) => {
    const s = show.current
    if (!s) return
    lastAct.current = Date.now()
    if (e.k === 'go') {
      started.current ??= performance.now()
      const C = CAST[e.i], nextMoves = s.hist.length, goal = s.state === 'home'
      setPos([...s.pos]); setMoves(nextMoves); setSel(e.i); setMsg('')
      sfx.whirr(e.cells); sfx.voice(e.i); mood(e.i, 'wow')
      if (e.cells >= 3 || Math.random() < 0.35) bubble(e.i, line(C.go))
      if (goal) {
        // The win counts from the move itself, so leaving during the show keeps it.
        setHome(true)
        const stars = starsFor(nextMoves, b.par, gaveMove(hint))
        const ms = started.current === null ? 0 : performance.now() - started.current
        const reward = completeOther('robots', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: nextMoves, xp: xpForBoard(b.level, stars), tag: levelKey(b.level), stars, helped: gaveMove(hint), par: nextMoves <= b.par && !gaveMove(hint) })
        onWin()
        setWon({ reward, stars })
      } else if (nextMoves === b.par) setMsg("That's par used up, and Zip isn't home yet. Undo, or finish for fewer stars.")
      else if (nextMoves === 1 && e.i !== 0) { react('aha'); setMsg(`${C.name} can be a wall for Zip.`) }
    } else if (e.k === 'stop') {
      buzz(10)
      if (e.on === 'robot') {
        sfx.knock()
        const H = CAST[e.hit]
        if (e.i === 0 && H.help) { mood(e.hit, 'happy', 1100); bubble(e.hit, H.help, 120); sfx.voice(e.hit) }
        else { mood(e.hit, 'cross', 900); if (H.hit) bubble(e.hit, H.hit, 60); sfx.voice(e.hit, true) }
      } else if (e.on !== 'pad') { sfx.thud(); if (e.cells >= 3 && Math.random() < 0.6) bubble(e.i, line(CAST[e.i].bonk), 80) }
      if (!(e.i === 0 && s.state === 'home')) mood(e.i, e.cells >= 4 ? 'dizzy' : null, e.cells >= 4 ? 700 : undefined)
    } else if (e.k === 'strain') {
      if (e.shut) sfx.thud(); else sfx.robotStrain()
      sfx.voice(e.i, true); buzz(8); mood(e.i, 'cross', 700); bubble(e.i, line(CAST[e.i].blocked))
    } else if (e.k === 'piece') {
      if (e.how === 'bump') sfx.robotTwang(); else if (e.how === 'door') sfx.swing(); else if (e.how === 'warp') sfx.warp(); else sfx.squelch()
    } else if (e.k === 'pick') {
      setSel(e.i); sfx.voice(e.i); mood(e.i, 'happy', 500)
      if (Math.random() < 0.5) bubble(e.i, CAST[e.i].picked)
    } else if (e.k === 'home') {
      const full = starsFor(s.hist.length, b.par, gaveMove(hint)) === 3
      sfx.solved(full); react(full ? 'party' : 'proud')
      mood(0, 'happy'); bubble(0, CAST[0].win)
      // Those who helped speak at their high five; the rest cheer.
      const helped = s.helpers()
      for (let j = 1; j < s.pos.length; j++) { mood(j, 'happy'); if (!helped.includes(j)) bubble(j, CAST[j].win, 500 + 300 * j) }
      later(() => setCelebrate(true), reduce ? 700 : 2400)
    } else if (e.k === 'five') { sfx.robotFive(); buzz(15); bubble(e.i, CAST[e.i].five) }
    else if (e.k === 'undo') { sfx.tap(); setPos([...s.pos]); setMoves(s.hist.length); setMsg('') }
  }

  function move(i: number, d: number) {
    if (home) return
    show.current?.go(i, d)
  }
  const pick = (i: number) => {
    if (home || i >= pos.length) return
    setSel(i); show.current?.pick(i)
  }
  const undo = () => {
    if (home || !moves) return
    show.current?.undo()
  }
  const nextHint = () => {
    if (home || !moves || hint >= HINT_STEPS) return
    markTried('robots')
    if (hint === 0) {
      setHint(1); react('aha')
      setMsg(b.debut ? PIECE_INFO[b.debut.kind].look
        : onPad ? 'The star sits on a sticky pad, so Zip stops there by itself. Which slide could carry Zip across it?'
        : 'Zip only stops on the star if something blocks it there. The yellow squares are where another robot would make that wall.')
      return
    }
    if (hint === 1) {
      const at = lookAt(n, b.walls, pos, b.target, b.pieces)
      setHint(2); react('aha')
      setMsg(!at ? 'Zip is stuck from here. Undo a move or two.'
        : at.kind === 'launch' ? "Work backwards: Zip's last slide starts from the yellow square. How could Zip stop there?"
        : at.kind === 'helper' ? 'Zip is already in the right place. Another robot has to reach the yellow square first.'
        : 'Everything is in place. Zip is one slide from the star.')
      return
    }
    setHint(3); react('encourage'); setMsg(next3() ? 'Pi says: the ringed robot moves next, the way the arrow points.' : 'Zip is stuck from here. Undo a move or two.')
  }
  const next3 = () => solve(n, b.walls, pos, b.target, false, 20, b.pieces)?.moves[0]
  // The later hints follow the robots, worked out once per position (the search is too slow for every blink).
  const next = useMemo(() => (gaveMove(hint) && !home ? next3() : undefined), [hint, home, pos, b]) // eslint-disable-line react-hooks/exhaustive-deps
  const look = useMemo(() => (hint >= 2 && !home ? lookAt(n, b.walls, pos, b.target, b.pieces) : null), [hint, home, pos, b, n])
  const onPad = b.pieces.some(p => p.kind === 'pad' && p.cell === b.target)
  // The first hint: on a debut board, the pieces themselves; otherwise the cells that would stop Zip on the star. The second: the cell the last slide starts from, or the one a helper has to reach.
  const glow = hint < 1 || home ? [] : hint >= 2 ? (look ? [look.cell] : []) : b.debut ? b.pieces.flatMap(p => (p.kind === 'portal' ? [p.a, p.b] : [p.cell])) : onPad ? [b.target] : blockers(n, b.walls, b.target)
  const spots = home ? [] : stops(n, b.walls, pos, sel, b.pieces)

  // Keyboard: 1 2 3 pick a robot, arrows slide it, Z undoes. Not while How to play is open: its arrows turn the pages.
  useEffect(() => {
    if (paused) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[e.key]
      if (d != null) { e.preventDefault(); move(sel, d) }
      else if (['1', '2', '3'].includes(e.key)) pick(+e.key - 1)
      else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    const helper = b.solution.find(m => m.robot !== 0)?.robot ?? 1, kind = b.pieces[0]?.kind
    return (
      <Celebrate stars={won.stars} rang reward={won.reward} kicker={kicker}
        headline="Zip is home!"
        sub={moves <= b.par ? 'Right on par' : `Par is ${b.par}. Can you match it?`}
        onAgain={onNext} againLabel="Next board"
        {...parResult({ moves, par: b.par, stars: won.stars, xp: xpForBoard(b.level, won.stars), unit: 'move' }, retry)}
        tiles={<>
          <PopTile label="MOVES" tone="sky">{moves}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par}</PopTile>
          <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          {b.debut ? <>
            <h2 className="font-display text-xl font-bold">What the {PIECE_INFO[b.debut.kind].name.toLowerCase()} did</h2>
            <p className="mt-1 font-semibold leading-relaxed text-body">
              {PIECE_INFO[b.debut.kind].rule} Without {b.pieces.length > 1 || b.debut.kind === 'portal' ? 'them' : 'it'}, Zip couldn't reach the star in {b.par} {b.par === 1 ? 'move' : 'moves'}. Par is {b.par}: the computer tried every move.
            </p>
          </> : <>
            <h2 className="font-display text-xl font-bold">Why move another robot first?</h2>
            <p className="mt-1 font-semibold leading-relaxed text-body">
              {kind
                ? <>A robot can't stop in open space, only at a wall, another robot{b.pieces.some(p => p.kind === 'pad') ? ' or a sticky pad' : ''}. Even with the {PIECE_INFO[kind].plural.toLowerCase()}, Zip can't do it alone in {b.par}, so the shortest route moves {CAST[helper].name} first. Par is {b.par}: the computer tried every position of every robot.</>
                : <>A robot can't stop in open space, only at a wall or another robot. On this board nothing stops Zip on the star from any way Zip can arrive, so the shortest route parks {CAST[helper].name} beside the star first, as a wall. Par is {b.par}: the computer tried every position of every robot.</>}
            </p>
          </>}
        </Card>
      </Celebrate>
    )
  }

  // Bop dozes off when nobody has done anything for a while.
  const dozing = !home && b.robots.length > 1 && Date.now() - lastAct.current > 7000
  const shown = useMemo<(Mood | null)[]>(() => moods.map((m, i) => m ?? (i === 1 && dozing ? 'sleepy' : null)), [moods, dozing])
  const aids = useMemo<Aids>(() => ({ glow, next: next ?? null }), [glow.join(), next]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Robots" sub="Help Zip reach the star." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className={`num font-display text-lg ${moves > b.par ? 'text-coral' : 'text-ink'}`}>{moves}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
        <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <div className="mx-auto mt-3 grid max-w-[440px] gap-2" style={{ gridTemplateColumns: `repeat(${pos.length}, minmax(0, 1fr))` }}>
        {pos.map((_, i) => (
          <button key={i} type="button" onClick={() => pick(i)} aria-pressed={sel === i}
            className={`rounded-2xl bg-card px-2 py-1.5 text-left text-xs font-semibold leading-tight text-muted shadow-[0_3px_0_var(--color-side)] ${sel === i && !home ? 'outline-3 outline-ink' : ''}`}>
            <b className="flex items-center gap-1.5 font-display text-[15px] text-ink"><i className="size-3 rounded" style={{ background: COLORS[i][0] }} />{CAST[i].name}</b>{CAST[i].trait}
          </button>
        ))}
      </div>

      <RobotStage show={show} board={b} pos={pos} sel={sel} spots={spots} held={paused} aids={aids} moods={shown} bubbles={bubbles}
        label={`Robots room, ${n} by ${n}. ${pos.map((p, i) => `${CAST[i].name} at column ${(p % n) + 1}, row ${Math.floor(p / n) + 1}`).join('. ')}. The star is at column ${(b.target % n) + 1}, row ${Math.floor(b.target / n) + 1}. ${CAST[sel].name} is picked and can stop on ${spots.length} squares.`}
        onTell={tell} onPick={pick} onMove={d => move(sel, d)} />

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
          {msg || (home ? 'Zip is home!' : moves === 0 && b.debut ? `${PIECE_INFO[b.debut.kind].rule} Tap ${b.robots.length > 1 ? 'a robot' : 'Zip'}, then a glowing spot.` : moves === 0 ? 'Tap a robot, then tap a glowing spot to slide it there. Robots only stop at a wall or another robot.' : 'Get Zip onto the star.')}
        </p>
      </div>

      <AnimatePresence>
        {!home && <motion.div exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
          <Btn tone="white" depth={5} className="px-3 text-base" disabled={!moves} onClick={undo}>Undo</Btn>
          <HintBtn step={hint} ready={moves > 0} unit="move" onHint={nextHint} />
        </motion.div>}
      </AnimatePresence>

      <Strategy mode="robots">
        <p className="mt-2 font-semibold leading-relaxed text-body">A robot keeps sliding until something stops it, so it can only end up next to a wall, the edge or another robot. Look at the star: which of its four sides would stop Zip there?</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">If a side has no wall, Zip slides straight past. So work backwards: park another robot on the far side of the star, then send Zip in from the other side. Often the best first move isn't Zip at all.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">New pieces add new stops and new routes. A sticky pad is a stop in open space; a door is a wall from one side only; a bumper and a pair of portals change where a slide ends up. Trace the slide one cell at a time and the trick shows itself.</p>
      </Strategy>
    </div>
  )
}
