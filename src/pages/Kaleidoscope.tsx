import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar } from '../components/PuzzleKit'
import { gaveMove, HINT_STEPS, parRange, wrongClaimMsg } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { TargetCard, Tray, useArrivals, Window } from '../components/KaleidoscopePieces'
import KaleidoscopeHowTo from '../components/KaleidoscopeHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import {
  compare, elOf, generate, isMirror, levelKey, LEVELS, PIECE_NAME, proof, RULES, solve, solved as isSolved, starsFor, symmetry,
  xpForBoard, type Board, type Level, type PieceId,
} from '../lib/kaleidoscope'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Kaleidoscope, in the Stained glass look: lay mirrors and turn pins on a
 * window so its one tile is copied into the target pattern. Every piece
 * copies every copy, so the window shows the whole group the pieces make.
 * The maths, the exact solver and the reason a board can't be done live in
 * src/lib/kaleidoscope.ts.
 */

type End = null | 'won' | 'cant'
/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:kaleidoscope:level'

export default function Kaleidoscope() {
  const [deal, setDeal] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const next = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setDeal(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = deal, r = RULES[level]
  const help = useHowTo('kaleidoscope')

  return (<>
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · WINDOW ${n}`} onNext={() => next(level, false)}
      onRestart={() => { markTried('kaleidoscope'); setRound(x => x + 1) }} onHelp={help.show}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => next(l, true)} onNew={() => { markTried('kaleidoscope'); next(level, false) }} newLabel="New window"
        info={<span className="whitespace-nowrap">Par {parRange(r.par)}{r.impossible > 0 ? " · some can't be done" : ''}</span>} />} />
    <AnimatePresence>{help.open && <KaleidoscopeHowTo onClose={help.close} />}</AnimatePresence>
  </>)
}

function Game({ board, level, kicker, onNext, onRestart, onHelp, picker }: {
  board: Board; level: Level; kicker: string; onNext: () => void; onRestart: () => void; onHelp: () => void; picker: ReactNode
}) {
  const reduce = !!useReducedMotion()
  const { n } = board
  const [placed, setPlaced] = useState<PieceId[]>([])
  /** Every time a piece is laid counts, even if it is lifted again: par is about knowing, not trying. */
  const [lays, setLays] = useState(0)
  const [hint, setHint] = useState(0)
  const [wrongClaim, setWrongClaim] = useState(false)
  const [msg, setMsg] = useState('')
  const [end, setEnd] = useState<End>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')

  const { copies, fresh, delays } = useArrivals(n, placed, reduce)
  const { extra, missing } = useMemo(() => compare(board, placed), [board, placed])
  const done = useMemo(() => isSolved(board, placed), [board, placed])

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(lays > 0 && !celebrate)

  const helped = gaveMove(hint)
  const capped = helped || wrongClaim

  function finish(stars: number, how: { par?: boolean; proved?: boolean }) {
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('kaleidoscope', { correct: 1, attempted: 1, durationMs: ms, score: lays, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, ...how })
    setWon({ reward, stars })
  }

  // Each new pane rings as it lands; once they've all landed, one reaction for the new state of the window.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const landing = copies.filter(c => fresh.has(c.e))
    landing.forEach((c, i) => later(() => sfx.kaleidoPane(i), (delays.get(c.e) ?? 0) * 1000 + 280))
    const settle = Math.max(0, ...landing.map(c => delays.get(c.e) ?? 0)) * 1000 + (landing.length ? 420 : 0)
    if (done) {
      const stars = starsFor(lays, board.par, capped)
      setEnd('won'); markTried('kaleidoscope')
      later(() => { sfx.kaleidoMatch(); buzz(20); react('party') }, settle)
      later(() => finish(stars, { par: board.par !== null && lays <= board.par && !capped }), settle + 50)
      later(() => setCelebrate(true), settle + 1600)
    } else if (extra.length) later(() => { sfx.kaleidoExtra(); react('shrug') }, settle)
  }, [copies]) // eslint-disable-line react-hooks/exhaustive-deps

  function toggle(p: PieceId) {
    if (end) return
    if (placed.includes(p)) { setPlaced(ps => ps.filter(x => x !== p)); sfx.kaleidoLift(); setMsg(''); return }
    started.current ??= performance.now()
    setPlaced(ps => [...ps, p]); setLays(x => x + 1); sfx.kaleidoLay(isMirror(p)); buzz(10); setMsg('')
  }

  const claimCant = () => {
    if (end) return
    markTried('kaleidoscope')
    if (board.par === null) { setEnd('cant'); sfx.proved(); react('aha') }
    else {
      sfx.wrong(); buzz(60); react('encourage'); setWrongClaim(true)
      setMsg(wrongClaimMsg(solve(board, placed)?.length ?? null, 'piece'))
    }
  }

  const nextHint = () => {
    if (end || !lays || hint >= HINT_STEPS) return
    markTried('kaleidoscope')
    if (hint === 0) {
      setHint(1)
      setMsg('Count the target\'s panes, and how many are flipped: the leaf points the other way round. Mirrors flip the tile; turns never do.')
      return
    }
    if (hint === 1) {
      setHint(2); react('aha')
      setMsg('Fold the target along a line in your head. If it lands on itself, that line is one of its mirrors. A piece that isn\'t one of the target\'s own mirrors or turns adds panes it doesn\'t have.')
      return
    }
    setHint(3); react('encourage')
    const wrong = placed.find(p => !board.target.includes(elOf(n, p)))
    const rest = solve(board, placed)
    setMsg(wrong ? `Pi says: lift the ${PIECE_NAME(n, wrong)}. It adds panes the target doesn't have.`
      : rest && rest.length ? `Pi says: lay the ${PIECE_NAME(n, rest[0])}.`
      : "No piece finishes it from here. Lift a piece, or maybe it can't be done?")
  }
  const glow = useMemo(() => {
    if (!helped || end) return null
    return placed.find(p => !board.target.includes(elOf(n, p))) ?? solve(board, placed)?.[0] ?? null
  }, [helped, end, board, placed, n])

  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={kicker}
      headline={end === 'cant' ? "Can't be done!" : 'It matches!'}
      sub={end === 'cant' ? 'The pieces that fit the target can\'t make all of it.' : board.par !== null && lays > board.par ? `Par is ${board.par}. Can you match it?` : 'Right on par'}
      onAgain={onNext} againLabel="Next window"
      tiles={<>
        <PopTile label="PIECES" tone="pink">{end === 'cant' ? '–' : lays}</PopTile>
        <PopTile label="PAR" tone="sky">{board.par ?? '–'}</PopTile>
        <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
      </>} />
  )

  const sym = symmetry(n, copies.map(c => c.e))
  const line = msg || (end === 'won' ? `It matches! ${sym.mirrors.length} mirror${sym.mirrors.length === 1 ? '' : 's'} (green) and ×${sym.turns}: it turns onto itself ${sym.turns === 1 ? 'only one way' : `${sym.turns} ways`}.`
    : extra.length ? `${extra.length} pane${extra.length === 1 ? '' : 's'} the target doesn't have (red). Pieces work together: two mirrors make a turn too.`
    : lays === 0 ? 'Tap a piece to lay it on the window. Every piece copies every copy.'
    : `${missing.length} more pane${missing.length === 1 ? '' : 's'} to go (dashed).`)

  const pr = end === 'cant' ? proof(board) : null

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Kaleidoscope" sub="Lay mirrors and turns to copy the tile into the target." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center gap-3">
        <TargetCard n={n} target={board.target} matched={done} />
        <div className="flex-1 text-right">
          <div className="num font-display text-2xl font-bold">{copies.length}<span className="text-muted">/{board.target.length}</span></div>
          <div className="text-xs font-extrabold text-muted">panes</div>
          <div className="num mt-1 text-sm font-extrabold text-muted">Pieces {lays}{board.par !== null ? ` · par ${board.par}` : ''}</div>
        </div>
        <button type="button" aria-label="Clear the window" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center self-start rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <div className="mx-auto mt-3 max-w-[420px]">
        <Window n={n} copies={copies} fresh={fresh} delays={delays} placed={placed} target={end === 'cant' ? undefined : board.target} reveal={end === 'won'}
          label={`Window: ${copies.length} panes, target ${board.target.length}`} />
      </div>

      <div className="mt-2 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{line}</p>
      </div>

      <div className="mt-4">
        <Tray n={n} tray={board.tray} placed={placed} onToggle={p => toggle(p)} disabled={!!end} glow={glow}
          mark={pr ? p => (pr.fit.includes(p) ? 'fit' : 'misfit') : undefined} />
      </div>

      <AnimatePresence mode="wait">
        {pr
          ? <motion.div key="proof" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
              <Card className="mt-4 text-center">
                <div className="flex items-center justify-center gap-2"><Mascot mood="aha" size={56} /><h2 className="font-display text-2xl font-bold">Right, it can't be done</h2></div>
                <p className="mx-auto mt-3 max-w-[38ch] font-semibold text-body">
                  {pr.flips === 0 ? 'The target has no flipped panes, so no mirror can be in it. ' : ''}
                  A piece that isn't one of the target's own mirrors or turns adds panes it doesn't have, so only the green pieces can be used. Together they make {pr.makes} pane{pr.makes === 1 ? '' : 's'}, and the target has {pr.need}.
                </p>
                <Btn onClick={() => { finish(starsFor(0, null, capped), { proved: true }); later(() => setCelebrate(true), 50) }} className="mt-4 min-w-48">Collect stars</Btn>
              </Card>
            </motion.div>
          : <motion.div key="play" exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
              <Btn tone="white" depth={5} className="px-3 text-base" disabled={!placed.length || !!end} onClick={() => { sfx.kaleidoLift(); setPlaced([]); setMsg('') }}>Lift all</Btn>
              <HintBtn step={hint} ready={lays > 0} unit="piece" onHint={nextHint} disabled={!!end} />
              <CantBtn className="col-span-2" disabled={!!end || wrongClaim} onClick={claimCant} />
            </motion.div>}
      </AnimatePresence>

      <Strategy mode="kaleidoscope">
        <p className="mt-2 font-semibold leading-relaxed text-body">Every piece copies every copy, so the window always shows a whole family of moves: lay two mirrors and you get a turn for free. The angle between two mirrors decides the turn: mirrors 45° apart turn the window by 90°, mirrors 90° apart by 180°.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">A mirror flips the tile, so the leaf points the other way round; a turn never does. Count the flipped panes in the target: none means no mirror can be used at all.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Only the target's own mirrors and turns can go on the window. Any other piece adds panes the target doesn't have. If the pieces that fit can't make the whole target together, it can't be done.</p>
      </Strategy>
    </div>
  )
}
