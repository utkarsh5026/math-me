import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, LevelBar } from '../components/PuzzleKit'
import { Lens, Net, proofWords, type Face } from '../components/UntanglePieces'
import UntangleFree from '../components/UntangleFree'
import UntangleHowTo from '../components/UntangleHowTo'
import { Gallery, glideMs, PictureArt, PictureBanner, PictureFills, useGlide } from '../components/UntanglePictures'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import {
  bestKey, flatLimit, generate, hops, levelKey, LEVELS, meet, moveDot, R, RULES, singHz, starsForSolve, stretch, tangles, WRONG_CLAIM, xpForBoard,
  type Board, type Level, type Pt, type Tangles,
} from '../lib/untangle'
import { FREE_NETS } from '../lib/untangleFree'
import { pictureById, pictureName, PICTURES } from '../lib/untanglePictures'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried, setBest, update, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import { formatMs } from '../lib/dates'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Untangle, in the Bands look: candy dots with faces on rubber bands. Drag
 * the dots until no two bands cross; some networks can't be untangled, and
 * "Can't be done" counts their lines against the most a flat drawing holds.
 * The big levels have smaller dots and a lens over the one being dragged.
 * The rules live in src/lib/untangle.ts; the board in
 * src/components/UntanglePieces.tsx. Free play, the last choice in the level
 * picker, is a toy with nothing to solve (src/components/UntangleFree.tsx).
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:untangle:level'
/** A new board, preferring a picture that isn't in the gallery yet. */
const deal1 = (l: Level) => generate(l, Math.random, undefined, { found: new Set(getData().untanglePics) })
/** The level picker: the levels, then the board with no goal. */
const FREE = 'Free play'
const PICKS = [...LEVELS, FREE] as const
/** A relieved face lasts this long after a dot's crossings clear. */
const RELIEF_MS = 900

export default function Untangle() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: deal1(l), n: 1, round: 0 }
  })
  const help = useHowTo('untangle')
  /** Which free play network is out, or null in the puzzle. Never saved: the next visit opens on a puzzle. */
  const [free, setFree] = useState<number | null>(null)
  const deal = (l: Level, fresh: boolean) => {
    setFree(null)
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: deal1(l), n: fresh ? 1 : e.n + 1, round: e.round + 1 }))
  }
  const { level, board, n, round } = run
  const choose = (l: Level | typeof FREE) => (l === FREE ? setFree(f => f ?? 0) : deal(l, true))

  if (free !== null) return (
    <UntangleFree deal={free} net={FREE_NETS[free % FREE_NETS.length]}
      picker={<LevelBar levels={PICKS} level={FREE} onLevel={choose} newLabel="New bands" onNew={() => setFree(free + 1)}
        info={<span className="whitespace-nowrap">No goal, no clock</span>} />} />
  )

  return <>
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · NETWORK ${n}`}
      onHelp={help.show} onNext={() => deal(level, false)}
      picker={<LevelBar levels={PICKS} level={level} onLevel={choose} newLabel="New network" onNew={() => { markTried('untangle'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{RULES[level].n} dots · some can't be done</span>} />} />
    <AnimatePresence>{help.open && <UntangleHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'play' | 'won' | 'count'
type Won = { reward: Reward; stars: number; ms: number; best: number | undefined; record: boolean }

function Game({ board, level, kicker, onNext, onHelp, picker }: {
  board: Board; level: Level; kicker: string; onNext: () => void; onHelp: () => void; picker: ReactNode
}) {
  const reduce = !!useReducedMotion()
  const { edges, n } = board, { r } = RULES[level]
  const best = useData().best[bestKey(level)]
  const [state, setState] = useState(() => ({ pos: board.start, t: tangles(edges, board.start, r) }))
  const { pos, t } = state
  const [held, setHeld] = useState<number | null>(null)
  const [drags, setDrags] = useState(0)
  const [phase, setPhase] = useState<Phase>('play')
  const [wrongClaim, setWrongClaim] = useState(false)
  const [twang, setTwang] = useState<{ v: number; n: number } | null>(null)
  const [pops, setPops] = useState<{ id: number; at: Pt }[]>([])
  const [relief, setRelief] = useState<ReadonlySet<number>>(new Set())
  const [winFrom, setWinFrom] = useState(0)
  const [counted, setCounted] = useState(0)
  const [won, setWon] = useState<Won | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('think')
  useImmersive(drags > 0 && !celebrate)
  // A picture board: on the win the dots glide into the picture, it fills in and joins the gallery.
  const pic = pictureById(board.picture)
  const glide = useGlide()
  const [freshPic, setFreshPic] = useState(false)
  const gallery = useData().untanglePics
  /** The dots as last placed, for the glide (a key nudge wins before React re-renders). */
  const latest = useRef(board.start)

  const startedAt = useRef<number | null>(null)
  const [now, setNow] = useState(0)
  const dragCount = useRef(0), cleared = useRef(0), lastKey = useRef<number | null>(null), popId = useRef(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => { timers.current.forEach(clearTimeout); sfx.untangleHush() }, [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const elapsed = () => (startedAt.current === null ? 0 : performance.now() - startedAt.current)

  // The clock starts on the first touch and ticks once a second while playing.
  useEffect(() => {
    if (phase !== 'play' || drags === 0) return
    const id = window.setInterval(() => setNow(elapsed()), 1000)
    return () => clearInterval(id)
  }, [phase, drags])

  /** The note dot v's bands sing with the dots at `at`. */
  const note = (v: number, at: readonly Pt[]) => singHz(stretch(edges, at, v))
  /** Moves dot v to p: its bands sing as they stretch, a chord plays for a crossing undone and a buzz for one made, the undone ones pop, and dots that are free cheer up. */
  const place = (v: number, p: Pt) => {
    const next = moveDot(pos, v, p), nt = tangles(edges, next, r)
    sfx.untangleSing(note(v, next), 0.3 + Math.hypot(next[v].x - pos[v].x, next[v].y - pos[v].y) / 40)
    if (nt.count < t.count) { sfx.untangleClear(cleared.current++); buzz(6) } else if (nt.count > t.count) sfx.untangleKnot()
    const keep = new Set(nt.pairs.map(([i, j]) => `${i}-${j}`))
    const gone = t.pairs.filter(([i, j]) => !keep.has(`${i}-${j}`)).map(([i, j]) => meet(pos[edges[i][0]], pos[edges[i][1]], pos[edges[j][0]], pos[edges[j][1]]))
    if (gone.length && !reduce) {
      const added = gone.map(at => ({ id: popId.current++, at }))
      setPops(ps => [...ps, ...added].slice(-12))
      later(() => setPops(ps => ps.filter(x => !added.includes(x))), 600)
    }
    const freed = [...t.upset].filter(w => !nt.upset.has(w) && w !== v)
    if (freed.length) {
      setRelief(r => new Set([...r, ...freed]))
      later(() => setRelief(r => new Set([...r].filter(w => !freed.includes(w)))), RELIEF_MS)
    }
    latest.current = next
    setState({ pos: next, t: nt })
    return nt
  }
  const begin = () => { if (startedAt.current === null) startedAt.current = performance.now() }

  const grab = (v: number) => {
    if (phase !== 'play') return
    begin(); setHeld(v); cleared.current = 0; lastKey.current = null; sfx.untangleGrab(); buzz(8)
  }
  const move = (p: Pt) => { if (held !== null && phase === 'play') place(held, p) }
  const drop = () => {
    if (held === null) return
    const v = held
    setHeld(null); dragCount.current++; setDrags(dragCount.current); setTwang(x => ({ v, n: (x?.n ?? 0) + 1 })); sfx.untangleHush(); sfx.untangleTwang(note(v, pos))
    settle(v, t)
  }
  const nudge = (v: number, dx: number, dy: number) => {
    if (phase !== 'play') return
    begin()
    if (lastKey.current !== v) { dragCount.current++; setDrags(dragCount.current); lastKey.current = v; cleared.current = 0 }
    settle(v, place(v, { x: pos[v].x + dx, y: pos[v].y + dy }))
  }
  /** After a drop: a board with no tangles left is won. */
  const settle = (v: number, now: Tangles) => {
    if (now.count > 0 || !board.solution || phase !== 'play') return
    win(v)
  }

  const win = (v: number) => {
    const ms = Math.round(elapsed())
    setPhase('won'); setWinFrom(v); setNow(ms)
    sfx.untangleSolve(); react('party'); buzz(40)
    if (pic) {
      const fresh = !getData().untanglePics.includes(pic.id)
      if (fresh) update(d => { d.untanglePics = [...d.untanglePics, pic.id] })
      setFreshPic(fresh)
      glide.start(latest.current, pic.pts, reduce)
      later(() => { sfx.untanglePicture(); react('impressed'); buzz(25); blast(fresh ? 1 : 0.7) }, reduce ? 0 : glideMs(n) + 150)
    } else later(() => blast(0.8), reduce ? 0 : 350)
    const stars = starsForSolve(wrongClaim)
    const record = setBest(bestKey(level), ms, true)
    const reward = completeOther('untangle', { correct: 1, attempted: 1, durationMs: ms, score: dragCount.current, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: wrongClaim })
    setWon({ reward, stars, ms, best, record })
    later(() => setCelebrate(true), pic ? (reduce ? 1600 : glideMs(n) + 2800) : reduce ? 900 : 2300)
  }

  const claim = () => {
    if (phase !== 'play' || wrongClaim) return
    if (!board.proof) {
      setWrongClaim(true); markTried('untangle'); sfx.wrong(); react('oops')
      return
    }
    begin(); setHeld(null); sfx.untangleHush(); setPhase('count'); react('aha')
  }
  // The proof: count the lines one at a time, rising, with a thud on each one past the limit.
  useEffect(() => {
    if (phase !== 'count' || !board.proof) return
    const p = board.proof, total = p.lines
    if (counted > total) return
    const id = window.setTimeout(() => {
      if (counted < total) { sfx.untangleCount(counted, counted >= p.limit); setCounted(c => c + 1); return }
      sfx.proved(); react('proud'); blast(0.6)
      const ms = Math.round(elapsed()), stars = starsForSolve(false)
      const reward = completeOther('untangle', { correct: 1, attempted: 1, durationMs: ms, score: dragCount.current, xp: xpForBoard(level, stars), tag: levelKey(level), stars, proved: true })
      setWon({ reward, stars, ms, best: undefined, record: false })
      setCounted(c => c + 1)
      later(() => setCelebrate(true), reduce ? 900 : 2200)
    }, counted === 0 ? 700 : reduce ? 120 : 230)
    return () => clearTimeout(id)
  }, [phase, counted])

  const proof = board.proof
  const faces = useMemo<Face[]>(() => Array.from({ length: n }, (_, v) =>
    phase === 'won' ? 'happy' : phase === 'count' ? 'sheepish' : held === v ? 'held' : t.upset.has(v) ? 'worried' : relief.has(v) ? 'relief' : 'calm'), [n, phase, held, t, relief])
  const winHops = useMemo(() => (phase === 'won' ? hops(n, edges, winFrom) : null), [phase, n, edges, winFrom])

  if (won && celebrate) {
    if (phase === 'count' && proof) return (
      <Celebrate stars={won.stars} rang reward={won.reward} kicker={kicker} headline="Proved it!" mood="proud" party
        sub="This one can't be untangled, and you counted why."
        onAgain={onNext} againLabel="Next network"
        tiles={<>
          <PopTile label="LINES" tone="orange">{proof.lines}</PopTile>
          <PopTile label="ROOM" tone="sky">{proof.limit}</PopTile>
          <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">Why it can't be done</h2>
          <p className="mt-1 font-semibold leading-relaxed text-body">{proofWords(proof.lines, proof.part?.dots.length ?? n, proof.limit, proof.kind === 'teams', !!proof.part)}</p>
        </Card>
      </Celebrate>
    )
    return (
      <Celebrate stars={won.stars} rang best={won.record && won.best !== undefined && !(pic && freshPic)} perfect={won.stars === 3} reward={won.reward} kicker={kicker} headline="Untangled!"
        sub={pic && freshPic ? `New picture! ${gallery.length} / ${PICTURES.length} in your gallery.` : won.record && won.best !== undefined ? `New best time on ${level}!` : won.best !== undefined ? `Best on ${level}: ${formatMs(won.best)}` : wrongClaim ? 'Max 2 stars after the wrong "Can\'t be done".' : `First ${level} network done!`}
        onAgain={onNext} againLabel="Next network"
        tiles={<>
          <PopTile label="TIME" tone="sky">{formatMs(won.ms)}</PopTile>
          <PopTile label="DRAGS" tone="lilac">{drags}</PopTile>
          <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <div className="mx-auto w-40">{pic ? <PictureArt pic={pic} /> : <Net edges={edges} pos={pos} r={r} faces={Array(n).fill('happy')} still />}</div>
          <p className="mt-2 font-semibold leading-relaxed text-body">
            {pic && `It was ${pictureName(pic)} all along. `}This network fits flat: {edges.length} lines, and {n} dots have room for up to {flatLimit(n)}.
          </p>
        </Card>
      </Celebrate>
    )
  }

  const left = t.count
  const msg = phase === 'won' ? (pic ? (glide.done ? `Untangled! It was ${pictureName(pic)} all along!` : 'Untangled! Wait, the dots are moving…') : 'Untangled! Everyone can breathe.')
    : phase === 'count' ? (proof && counted > proof.lines ? proofWords(proof.lines, proof.part?.dots.length ?? n, proof.limit, proof.kind === 'teams', !!proof.part) : proof?.part ? 'The knot is hiding in these dots. Count their lines with me…' : proof?.kind === 'teams' ? 'Blue dots only join orange ones. Count the lines with me…' : 'Count the lines with me…')
    : wrongClaim ? WRONG_CLAIM
    : drags === 0 ? 'Drag a dot. Get every line uncrossed.'
    : t.over.length ? 'A dot sitting on a line counts as a tangle too.'
    : left <= 2 ? 'So close! Who is still worried?'
    : 'Move the most worried dots first.'
  const time = phase === 'won' && won ? won.ms : now

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Untangle" sub="Drag the dots until no lines cross." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Crossings <motion.b key={left} initial={reduce ? false : { scale: 1.6 }} animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 600, damping: 15 }} className={`num inline-block font-display text-lg ${left ? 'text-coral' : 'text-mint-d'}`}>{left}</motion.b></span>
        <span className="text-sm font-extrabold text-muted">Drags <b className="num font-display text-lg text-ink">{drags}</b></span>
        <span className="text-sm font-extrabold text-muted">Time <b className="num font-display text-lg text-ink">{formatClock(time)}</b></span>
      </div>

      <div className="relative mt-3 rounded-3xl bg-card p-2 shadow-[0_5px_0_var(--color-side)]">
        {pic && phase === 'won' && glide.done && <div className="pointer-events-none absolute inset-2"><PictureFills pic={pic} still={reduce} /></div>}
        <Net edges={edges} pos={glide.pos ?? pos} r={r} faces={faces} bad={phase === 'play' ? t.bad : undefined} pairs={phase === 'play' ? t.pairs : []}
          over={phase === 'play' ? new Set(t.over.map(([w]) => w)) : undefined} held={held} twang={twang} pops={pops} deal
          won={winHops && (!pic || glide.done) ? { from: winFrom, hops: winHops } : null}
          count={phase === 'count' && proof ? { n: Math.min(counted, proof.lines), limit: proof.limit, teams: proof.kind === 'teams' ? proof.teams : null, part: proof.part } : null}
          onGrab={grab} onMove={move} onDrop={drop} onKey={nudge}>
          {r < R && held !== null && phase === 'play' && <Lens edges={edges} pos={pos} faces={faces} r={r} v={held} bad={t.bad} pairs={t.pairs} />}
        </Net>
      </div>

      {pic && phase === 'won' && glide.done && <PictureBanner pic={pic} fresh={freshPic} count={gallery.length} still={reduce} />}

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className={`min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold ${wrongClaim && phase === 'play' ? 'text-bad' : ''}`} aria-live="polite">{msg}</p>
      </div>

      {phase === 'count' && proof && <ProofCount lines={proof.lines} limit={proof.limit} shown={counted} />}

      {phase === 'play' && <div className="mt-4 grid grid-cols-2 gap-3">
        <CantBtn disabled={wrongClaim} onClick={claim} />
        <Btn tone="white" depth={5} className="px-2 text-base" onClick={() => { markTried('untangle'); onNext() }}>New network</Btn>
      </div>}

      <p className="mt-3 hidden text-center text-xs font-bold text-muted sm:block">Keys: Tab to a dot, arrows move it (Shift moves further)</p>

      <Gallery found={new Set(gallery)} fresh={freshPic && pic ? pic.id : null} />

      <Strategy mode="untangle">
        <p className="mt-2 font-semibold leading-relaxed text-body">Find a ring of lines that don't cross, like a triangle or a square, and spread it wide. Then tuck each other dot inside or outside the ring, next to the dots it joins. The dots with the most worried faces usually belong somewhere else entirely.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Why some can't be done: a flat drawing with no crossings cuts the board into faces, and Euler's formula, V − E + F = 2, means V dots can hold at most 3V − 6 lines. Five dots all joined have 10 lines and room for 9. When every line joins two teams, each face needs 4 lines, so the room drops to 2V − 4: three houses joined to three utilities have 9 lines and room for 8.</p>
        {RULES[level].core && <p className="mt-2 font-semibold leading-relaxed text-body">On Expert and Master, counting every line won't tell you: a network that can't be done has an ordinary number of them. The knot hides in a few dots, five to eight of them, with too many lines between themselves. Hunt for five dots all joined to each other, or three that each join the same other three.</p>}
      </Strategy>
    </div>
  )
}

const formatClock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/** The count under the board: one tile per line, sun while there's room, coral past it. */
function ProofCount({ lines, limit, shown }: { lines: number; limit: number; shown: number }) {
  return (
    <Card className="mt-4">
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: lines }, (_, i) => (
          <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: i < shown ? 1 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}
            className={`num grid size-8 place-items-center rounded-xl font-bold ${i >= limit ? 'bg-coral text-white' : 'bg-sun text-deep'}`}>{i + 1}</motion.span>
        ))}
      </div>
      <div className="mt-3 font-display text-lg font-bold">Room for {limit} lines with no crossings.</div>
    </Card>
  )
}

