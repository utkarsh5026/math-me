import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import { parRange } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { blockers, DEBUT, debut, DIRS, generate, innerWalls, wallAt, type WallSeg, levelKey, LEVELS, nextStage, pieceKey, pieceOpen, pieceProgress, PIECES, RULES, solve, starsFor, stops, trace, unlockedPieces, xpForBoard, type Board, type Level, type Piece, type PieceKind, type Step } from '../lib/robots'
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
/** Face and side colours: Zip red, Bop blue, Pip green. */
const COLORS = [['#ff6b6b', '#d64545'], ['#6fd3ff', '#2a9fd6'], ['#22c493', '#138a66']] as const
/** Brick walls: face, mortar and dust. */
const BRICK = '#ffa76b', MORTAR = '#a8521c', DUST = '#d6c3a8'
/** A slide's length on screen: quick for one cell, a little longer for each cell after. */
const travel = (cells: number) => 110 + cells * 55

type Mood = 'idle' | 'sleepy' | 'wow' | 'happy' | 'cross' | 'dizzy'
const CAST = [
  { name: 'Zip', trait: 'wants the star, now', hat: 'antenna', go: ['Wheee!', 'Zoom!', 'Here I go!'], blocked: ['Can’t go!', 'Stuck!'], hit: '', help: '', picked: 'Ready!', win: 'I did it!' },
  { name: 'Bop', trait: 'is a bit sleepy', hat: 'cap', go: ['Huh? Okay…', 'Mmkay.', 'Fine, fine.'], blocked: ['Nope.'], hit: 'Oof!', help: 'Glad to help.', picked: 'Hm?', win: 'Yay…' },
  { name: 'Pip', trait: 'is very jumpy', hat: 'tuft', go: ['Eek!', 'Whoa whoa!', 'Okay okay!'], blocked: ['Can’t!'], hit: 'Hey!', help: 'You’re welcome!', picked: 'Me?!', win: 'Hooray!' },
] as const
const line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

/** Each piece: its name, the robot who finds it, the line on its debut card, its rule in one line, and its colours. */
const PIECE_INFO: Record<PieceKind, { name: string; plural: string; finder: number; found: string; rule: string; look: string; tone: string; side: string }> = {
  bumper: { name: 'Bumper', plural: 'Bumpers', finder: 1, found: 'Bop found a bumper!', rule: 'Slide into a bumper and you turn the way it slants.', look: 'Follow Zip’s slide through each bumper: where does the turn send it?', tone: '#ffc83d', side: '#d99a00' },
  door: { name: 'One-way door', plural: 'One-way doors', finder: 2, found: 'Pip found a one-way door!', rule: 'Doors let robots through the way the arrow points. The other way, they’re a wall.', look: 'A door is a wall from one side only. Which side of each door could Zip stop against?', tone: '#c9b8ff', side: '#9a85e6' },
  portal: { name: 'Portals', plural: 'Portals', finder: 0, found: 'Zip found a pair of portals!', rule: 'Slide into one portal and you come out of the other, still going the same way.', look: 'Think of the two portals as one cell: what lies past each of them?', tone: '#ff8fb8', side: '#d65a8a' },
  pad: { name: 'Sticky pad', plural: 'Sticky pads', finder: 1, found: 'Bop sat on a sticky pad!', rule: 'Slide onto a sticky pad and you stop right there.', look: 'A pad is a stop in open space. Which pad can Zip reach, and where can it go from there?', tone: '#b8f28c', side: '#7cc24a' },
}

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
  const kicker = d ? `${PIECE_INFO[d.kind].name.toUpperCase()} · BOARD ${d.stage + 1} OF ${DEBUT.length}` : `${level.toUpperCase()} · BOARD ${n}`

  return <>
    <Game key={round} board={board} kicker={kicker} onNext={onNext} onWin={onWin}
      onRestart={() => { markTried('robots'); setRound(x => x + 1) }}
      picker={<>
        <LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('robots'); if (d) openPiece(d.kind); else deal(level, false) }}
          info={<span className="whitespace-nowrap">{d ? `${PIECE_INFO[d.kind].name} · board ${d.stage + 1} of ${DEBUT.length}` : `${r.n}×${r.n} · ${r.robots} robots · par ${parRange(r.par)}`}</span>} />
        <PieceTrail best={best} active={d?.kind} onOpen={openPiece} />
        <AnimatePresence>{news && !d && <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
          className="mb-3 rounded-2xl bg-soft px-3 py-2 text-center text-sm font-bold">{PIECE_INFO[news].plural} now turn up in Medium and Hard boards.</motion.p>}</AnimatePresence>
      </>} />
    <AnimatePresence>{card && <DebutCard kind={card} onGo={() => setCard(null)} />}</AnimatePresence>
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

function Game({ board: b, kicker, onNext, onWin, onRestart, picker }: { board: Board; kicker: string; onNext: () => void; onWin: () => void; onRestart: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const n = b.n
  const [pos, setPos] = useState<number[]>(() => [...b.robots])
  const [hist, setHist] = useState<number[][]>([])
  const [sel, setSel] = useState(0)
  const [mover, setMover] = useState<{ i: number; t: number } | null>(null)
  const [hint, setHint] = useState(0)
  const [msg, setMsg] = useState('')
  const [home, setHome] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const moves = hist.length

  // The cast's life: moods, where each robot looks, blinks and speech bubbles.
  const [moods, setMoods] = useState<(Mood | null)[]>([null, null, null])
  const [facing, setFacing] = useState<([number, number] | null)[]>([null, null, null])
  const [blink, setBlink] = useState<number | null>(null)
  const [bubbles, setBubbles] = useState<{ id: number; i: number; text: string }[]>([])
  const [, setTick] = useState(0)
  const lastAct = useRef(Date.now())
  const ids = useRef(0)
  const bodies = useRef<(HTMLDivElement | null)[]>([])
  const bricks = useRef(new Map<string, SVGGElement | null>())
  /** Each piece's drawn elements (a portal has two), so a piece can react when a robot touches it. */
  const pieceEls = useRef(new Map<number, (HTMLDivElement | null)[]>())
  const [dust, setDust] = useState<{ id: number; seg: WallSeg; d: number }[]>([])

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
  const bubble = useCallback((i: number, text: string, delay = 0) => later(() => {
    const id = ++ids.current
    setBubbles(a => [...a, { id, i, text }])
    later(() => setBubbles(a => a.filter(x => x.id !== id)), 1300)
  }, delay), [later])
  const hop = useCallback((i: number, times = 1, delay = 0) => {
    if (reduce) return
    later(() => bodies.current[i]?.animate?.([...Array.from({ length: times }, () => [{ translate: '0 0' }, { translate: '0 -22%' }]).flat(), { translate: '0 0' }], { duration: 260 * times, easing: 'ease-in-out' }), delay)
  }, [reduce, later])

  /** A robot hit the wall on side d of its cell: the bricks jolt one after another and, if it slid in, dust puffs off. */
  const shake = useCallback((cell: number, d: number, puff: boolean) => {
    const seg = wallAt(n, b.walls, cell, d)
    if (!seg) return false
    sfx.thud()
    if (reduce) return true
    const g = bricks.current.get(`${seg.cell}${seg.side}`), D = DIRS[d]
    ;[...(g?.children ?? [])].forEach((el, k) => (el as SVGElement).animate?.([{ translate: '0 0' }, { translate: `${D.dc * 0.06}px ${D.dr * 0.06}px` }, { translate: '0 0' }], { duration: 140, delay: k * 50 }))
    if (puff) {
      const id = ++ids.current
      setDust(a => [...a, { id, seg, d }])
      later(() => setDust(a => a.filter(x => x.id !== id)), 450)
    }
    return true
  }, [n, b.walls, reduce, later])

  // Between moves: blinks, Bop dozing off, Pip fidgeting.
  useEffect(() => {
    if (home) return
    const id = window.setInterval(() => {
      setTick(t => t + 1)
      if (Math.random() < 0.3) { setBlink(Math.floor(Math.random() * b.robots.length)); later(() => setBlink(null), 130) }
      const idle = Date.now() - lastAct.current
      if (b.robots.length > 1 && idle > 12000 && idle % 9000 < 400) bubble(1, 'Zzz…')
      if (!reduce && b.robots.length > 2 && Math.random() < 0.06) bodies.current[2]?.animate?.([{ rotate: '0deg' }, { rotate: '-4deg' }, { rotate: '4deg' }, { rotate: '-3deg' }, { rotate: '0deg' }], { duration: 300 })
    }, 400)
    return () => window.clearInterval(id)
  }, [home, reduce, b.robots.length, bubble, later])

  const rc = (c: number) => [Math.floor(c / n), c % n] as const
  const pct = (k: number) => `${(k * 100) / n}%`

  /** A piece reacts when a robot touches it: a bumper springs, a door swings or rattles, portals pulse, a pad squishes. */
  const poke = useCallback((k: number, how: 'bump' | 'door' | 'shut' | 'warp' | 'pad') => {
    if (how === 'bump') sfx.bonk(); else if (how === 'door') sfx.swing(); else if (how === 'pad') sfx.squelch(); else if (how === 'shut') sfx.thud(); else sfx.warp()
    if (reduce) return
    const frames: Record<string, Keyframe[]> = {
      bump: [{ scale: '1' }, { scale: '1.25' }, { scale: '0.92' }, { scale: '1' }],
      door: [{ scale: '1 1' }, { scale: '1 0.2' }, { scale: '1 1' }],
      shut: [{ translate: '0 0' }, { translate: '2px 0' }, { translate: '-2px 0' }, { translate: '0 0' }],
      warp: [{ scale: '1' }, { scale: '1.3' }, { scale: '1' }],
      pad: [{ scale: '1 1' }, { scale: '1.2 0.8' }, { scale: '0.95 1.05' }, { scale: '1 1' }],
    }
    pieceEls.current.get(k)?.forEach(el => el?.animate?.(frames[how], { duration: how === 'pad' ? 320 : 240, easing: 'ease-out' }))
  }, [reduce])

  function move(i: number, d: number) {
    if (home) return
    const { to, dir: endDir, path } = trace(n, b.walls, pos, i, d, b.pieces), D = DIRS[endDir], body = bodies.current[i], C = CAST[i]
    lastAct.current = Date.now()
    if (to === pos[i]) {
      if (path[0].shut && path[0].door != null) poke(path[0].door, 'shut')
      else if (!shake(pos[i], d, false)) sfx.bump()
      sfx.voice(i, true); buzz(8); mood(i, 'cross', 700); bubble(i, line(C.blocked))
      if (!reduce) body?.animate?.([{ rotate: '0deg' }, { rotate: '-9deg' }, { rotate: '9deg' }, { rotate: '0deg' }], { duration: 320 })
      return
    }
    started.current ??= performance.now()
    const cells = path.filter(st => st.event !== 'warp-out').length - 1
    // A slide through pieces turns or jumps, so it's walked cell by cell; a plain one glides straight.
    const walked = path.some(st => st.event || st.door != null)
    const times: number[] = []
    path.forEach((st, k) => times.push(k === 0 ? 0 : times[k - 1] + (st.event === 'warp-out' ? 0 : 55)))
    const np = pos.slice(); np[i] = to
    // The robot it stopped against, if it stopped against one rather than a wall.
    const hit = np.findIndex((p, j) => j !== i && p === to + D.dr * n + D.dc && !(b.walls[to] & D.bit))
    const end = path[path.length - 1]
    const t = reduce ? 0 : walked ? times[times.length - 1] + 110 : travel(cells), goal = i === 0 && to === b.target, nextMoves = moves + 1
    setMover({ i, t: walked ? 0 : t }); setPos(np); setHist(h => [...h, pos]); setSel(i); setMsg('')
    sfx.whirr(cells); sfx.voice(i)
    mood(i, 'wow'); setFacing(f => f.map((x, j) => (j === i ? [DIRS[d].dc, DIRS[d].dr] : x)))
    if (cells >= 3 || Math.random() < 0.35) bubble(i, line(C.go))
    if (walked) {
      const last = times[times.length - 1], span = reduce ? 0 : t - 110
      const at = (c: number, big: boolean) => `translate(${(c % n) * 100}%, ${Math.floor(c / n) * 100}%) scale(${big ? 1 : 0.1})`
      if (!reduce) body?.parentElement?.animate?.(path.map((st, k) => ({ transform: at(st.cell, !((st.event === 'warp-in' || st.event === 'warp-out') && k < path.length - 1)), offset: times[k] / last })), { duration: span, easing: 'linear' })
      // Each piece reacts as the robot reaches it.
      path.forEach((st, k) => {
        const ms = (times[k] * span) / last
        if (st.door != null && !st.shut) later(() => poke(st.door!, 'door'), ms)
        if (st.piece == null) return
        if (st.event === 'bump') later(() => poke(st.piece!, 'bump'), ms)
        else if (st.event === 'warp-in') later(() => poke(st.piece!, 'warp'), ms)
        else if (st.event === 'pad') later(() => poke(st.piece!, 'pad'), ms)
      })
    } else if (!reduce) body?.animate?.([{ rotate: '0deg' }, { rotate: `${-D.dc * 10}deg`, offset: 0.35 }, { rotate: '0deg' }], { duration: t }) // lean back, like a cart that just set off
    later(() => {
      if (hit >= 0) {
        sfx.knock()
        const H = CAST[hit]
        if (i === 0 && H.help) { mood(hit, 'happy', 1100); bubble(hit, H.help, 120); sfx.voice(hit) }
        else { mood(hit, 'cross', 900); if (H.hit) bubble(hit, H.hit, 60); sfx.voice(hit, true) }
        if (!reduce) bodies.current[hit]?.animate?.([{ rotate: '0deg' }, { rotate: `${D.dc ? 8 * D.dc : -6}deg` }, { rotate: '0deg' }], { duration: 240 })
      } else if (end.shut && end.door != null) poke(end.door, 'shut')
      else if (end.event !== 'pad' && !shake(to, endDir, true)) sfx.bump()
      if (!goal) mood(i, cells >= 4 ? 'dizzy' : null, cells >= 4 ? 700 : undefined)
      later(() => setFacing(f => f.map((x, j) => (j === i ? null : x))), 500)
      buzz(10)
      // A squash against whatever stopped it (a pad just sinks a little).
      if (!reduce && body) {
        const sx = end.event === 'pad' ? 1.12 : D.dc ? 0.84 : 1.1, sy = end.event === 'pad' ? 0.86 : D.dr ? 0.84 : 1.1
        body.style.transformOrigin = end.event === 'pad' ? '50% 100%' : `${50 + D.dc * 50}% ${50 + D.dr * 50}%`
        body.animate?.([{ scale: '1 1' }, { scale: `${sx} ${sy}` }, { scale: '1 1' }], { duration: 170, easing: 'ease-out' })
      }
    }, t)
    if (goal) {
      setHome(true)
      const stars = starsFor(nextMoves, b.par, hint >= 2)
      later(() => {
        sfx.win(); react(stars === 3 ? 'party' : 'proud')
        mood(0, 'happy'); bubble(0, CAST[0].win)
        for (let j = 1; j < np.length; j++) { mood(j, 'happy'); hop(j, 2, 150 * j); bubble(j, CAST[j].win, 300 + 250 * j) }
        if (!reduce) body?.animate?.([{ translate: '0 0', rotate: '0deg' }, { translate: '0 -30%', rotate: '180deg' }, { translate: '0 0', rotate: '360deg' }, { translate: '0 -15%', rotate: '360deg' }, { translate: '0 0', rotate: '360deg' }], { duration: 760, easing: 'ease-out' })
        const ms = started.current === null ? 0 : performance.now() - started.current
        const reward = completeOther('robots', { correct: 1, attempted: 1, durationMs: ms, score: nextMoves, xp: xpForBoard(b.level, stars), tag: levelKey(b.level), stars, helped: hint >= 2, par: nextMoves <= b.par && hint < 2 })
        onWin()
        setWon({ reward, stars })
      }, t + 120)
      later(() => setCelebrate(true), t + (reduce ? 700 : 2200))
    } else if (nextMoves === b.par) setMsg("That's par used up, and Zip isn't home yet. Undo, or finish for fewer stars.")
    else if (moves === 0 && i !== 0) { react('aha'); setMsg(`${C.name} can be a wall for Zip.`) }
  }

  const pick = (i: number) => {
    if (home || i >= pos.length) return
    setSel(i); lastAct.current = Date.now(); sfx.voice(i); mood(i, 'happy', 500); hop(i)
    if (Math.random() < 0.5) bubble(i, CAST[i].picked)
  }
  const undo = () => {
    if (home || !hist.length) return
    lastAct.current = Date.now(); sfx.tap()
    setMover(null); setPos(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); setMsg('')
  }
  const nextHint = () => {
    if (home || !moves) return
    markTried('robots')
    if (hint === 0) {
      setHint(1); react('aha')
      setMsg(b.debut ? PIECE_INFO[b.debut.kind].look
        : onPad ? 'The star sits on a sticky pad, so Zip stops there by itself. Which slide could carry Zip across it?'
        : 'Zip only stops on the star if something blocks it there. The yellow squares are where another robot would make that wall.')
      return
    }
    setHint(2); react('encourage'); setMsg('Pi says: the ringed robot moves next, the way the arrow points.')
  }
  const next = hint >= 2 && !home ? solve(n, b.walls, pos, b.target, false, 20, b.pieces)?.moves[0] : undefined
  const onPad = b.pieces.some(p => p.kind === 'pad' && p.cell === b.target)
  // The first hint: on a debut board, the pieces themselves; otherwise the cells that would stop Zip on the star.
  const glow = hint < 1 || home ? [] : b.debut ? b.pieces.flatMap(p => (p.kind === 'portal' ? [p.a, p.b] : [p.cell])) : onPad ? [b.target] : blockers(n, b.walls, b.target)
  const spots = home ? [] : stops(n, b.walls, pos, sel, b.pieces)

  // Keyboard: 1 2 3 pick a robot, arrows slide it, Z undoes.
  useEffect(() => {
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
      <Celebrate reward={won.reward} kicker={kicker}
        headline="Zip is home!"
        sub={moves <= b.par ? 'Right on par' : `Par is ${b.par}. Can you match it?`}
        onAgain={onNext} againLabel="Next board"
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

  const cellAt = (x: number, y: number, el: HTMLElement) => {
    const box = el.getBoundingClientRect(), k = Math.floor(((x - box.left) / box.width) * n), r = Math.floor(((y - box.top) / box.height) * n)
    return k < 0 || r < 0 || k >= n || r >= n ? -1 : r * n + k
  }
  const cellBox = (c: number) => { const [r, k] = rc(c); return { left: pct(k), top: pct(r), width: pct(1), height: pct(1) } }
  /** Where a robot looks when it isn't moving: Zip at the star, the others at the picked robot, or at Zip. */
  const gazeAt = (i: number): [number, number] => {
    const to = home ? pos[i] + n : i === 0 ? b.target : sel !== i ? pos[sel] : pos[0]
    const [r, k] = rc(pos[i]), [r2, k2] = rc(to)
    return [k2 - k, r2 - r]
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Robots" sub="Help Zip reach the star. Robots slide until something stops them." />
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

      <div className="relative mx-auto mt-3 aspect-square w-full max-w-[440px] rounded-3xl bg-card p-2 shadow-[0_6px_0_var(--color-side)] select-none" style={{ touchAction: 'manipulation' }}
        role="group" aria-label={`Robots board, ${n} by ${n}. ${CAST[sel].name} is picked and can stop on ${spots.length} cells.`}>
        <div className="relative h-full w-full overflow-hidden rounded-2xl"
          onClick={e => {
            const c = cellAt(e.clientX, e.clientY, e.currentTarget), i = pos.indexOf(c)
            if (i >= 0) { pick(i); return }
            const s = spots.find(x => x.to === c)
            if (s) move(sel, s.dir)
          }}>
          {Array.from({ length: n * n }, (_, c) => {
            const [r, k] = rc(c)
            return <div key={c} className="absolute" style={{ ...cellBox(c), background: glow.includes(c) ? '#ffc83d88' : (r + k) % 2 ? 'var(--color-line)' : 'var(--color-soft)' }} />
          })}
          {b.pieces.map((p, k) => <PieceOnBoard key={k} piece={p} n={n} reduce={reduce} refs={els => { pieceEls.current.set(k, els) }} />)}
          <div className="absolute grid place-items-center" style={cellBox(b.target)}>
            <svg viewBox="0 0 24 24" aria-hidden className="h-[72%] w-[72%] drop-shadow-[0_2px_0_#d64545]"><path fill="#ff6b6b" d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.5 9.3l6.6-.8z" /></svg>
          </div>
          <BrickWalls n={n} walls={b.walls} dust={dust} reduce={reduce} refs={bricks.current} />
          {b.pieces.length > 0 && <PathTrails n={n} color={COLORS[sel][0]} paths={spots.map(s => trace(n, b.walls, pos, sel, s.dir, b.pieces).path)} />}
          {spots.map(s => {
            const [r1, k1] = rc(pos[sel]), [r2, k2] = rc(s.to), w = 100 / n
            return [
              b.pieces.length ? null :
              <div key={`t${s.dir}`} className="pointer-events-none absolute z-[2] rounded-full opacity-30" style={{ background: COLORS[sel][0], top: `${Math.min(r1, r2) * w + w * 0.4}%`, left: `${Math.min(k1, k2) * w + w * 0.4}%`, height: `${Math.abs(r1 - r2) * w + w * 0.2}%`, width: `${Math.abs(k1 - k2) * w + w * 0.2}%` }} />,
              <div key={`s${s.dir}`} className="absolute z-[4] grid cursor-pointer place-items-center" style={cellBox(s.to)} aria-label={`Slide ${CAST[sel].name} ${['up', 'right', 'down', 'left'][s.dir]}`}>
                <i className={`h-[38%] w-[38%] rounded-full border-[3px] border-dashed ${reduce ? '' : 'animate-pulse'}`} style={{ borderColor: COLORS[sel][0], background: `${COLORS[sel][0]}38` }} />
              </div>,
            ]
          })}
          {pos.map((p, i) => {
            const [r, k] = rc(p), t = mover?.i === i ? mover.t : 0
            return (
              <div key={i} className="absolute left-0 top-0 z-[5] cursor-pointer" aria-label={`${CAST[i].name}, ${CAST[i].trait}`}
                style={{ width: pct(1), height: pct(1), transform: `translate(${k * 100}%, ${r * 100}%)`, transition: `transform ${t}ms cubic-bezier(.2,.8,.25,1)` }}>
                <div ref={el => { bodies.current[i] = el }} className="absolute inset-[9%] rounded-[28%]"
                  style={{ background: COLORS[i][0], boxShadow: `inset 0 -5px 0 ${COLORS[i][1]}, 0 3px 0 rgba(0,0,0,.18)`, outline: next?.robot === i ? '3px dashed #ffc83d' : sel === i && !home ? '3px solid var(--color-ink)' : undefined, outlineOffset: 2 }}>
                  <Hat kind={CAST[i].hat} side={COLORS[i][1]} hero={i === 0} reduce={reduce} />
                  <Face mood={moods[i] ?? (i === 1 && !home && Date.now() - lastAct.current > 7000 ? 'sleepy' : 'idle')} blink={blink === i} color={COLORS[i][0]}
                    gx={facing[i]?.[0] ?? gazeAt(i)[0]} gy={facing[i]?.[1] ?? gazeAt(i)[1]} />
                  {next?.robot === i && <span className="absolute inset-0 grid place-items-center font-display text-2xl font-bold text-[#ffc83d] [text-shadow:0_2px_0_#d99a00]">{'↑→↓←'[next.dir]}</span>}
                </div>
              </div>
            )
          })}
        </div>
        <div aria-live="polite" className="pointer-events-none absolute inset-2 z-[8]">
          {bubbles.map(bb => {
            const [r, k] = rc(pos[bb.i]), w = 100 / n, top = r === 0
            return <span key={bb.id} className={`absolute whitespace-nowrap rounded-xl bg-card px-2 py-1 font-display text-[13px] font-semibold text-ink shadow-[0_3px_0_var(--color-side)] -translate-x-1/2 ${top ? '' : '-translate-y-full'}`}
              style={{ left: `${(k + 0.5) * w}%`, top: top ? `${(r + 1) * w}%` : `${r * w + w * 0.05}%` }}><span className="sr-only">{CAST[bb.i].name}: </span>{bb.text}</span>
          })}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
          {msg || (home ? 'Zip is home!' : moves === 0 && b.debut ? `${PIECE_INFO[b.debut.kind].rule} Tap ${b.robots.length > 1 ? 'a robot' : 'Zip'}, then a glowing spot.` : moves === 0 ? 'Tap a robot, then tap a glowing spot to slide it there. Robots only stop at a wall or another robot.' : 'Get Zip onto the star.')}
        </p>
      </div>

      <AnimatePresence>
        {!home && <motion.div exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
          <Btn tone="white" depth={5} className="px-3 text-base" disabled={!moves} onClick={undo}>Undo</Btn>
          <Btn tone="white" depth={5} className="px-3 text-base leading-tight" disabled={!moves || hint >= 2} onClick={nextHint}>
            <Icon name="lightbulb" size={18} className="mr-1 inline" />{!moves ? 'Hints after 1 move' : hint === 0 ? 'Hint' : 'Hint 2 (max 2 stars)'}
          </Btn>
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

/** A robot's face. Eyes follow (gx, gy); the mood swaps eyes and mouth; blink closes the lids. */
function Face({ mood, gx, gy, blink, color }: { mood: Mood; gx: number; gy: number; blink: boolean; color: string }) {
  const len = Math.hypot(gx, gy) || 1, px = (gx / len) * 2.4, py = (gy / len) * 2.4
  const lid = blink ? 1 : mood === 'sleepy' ? 0.55 : 0
  const ink = { fill: 'none', stroke: '#2a1f5c', strokeWidth: 2.3, strokeLinecap: 'round' } as const
  return (
    <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
      {mood === 'happy' ? <path d="M9 18q4-5 8 0M23 18q4-5 8 0" {...ink} />
        : mood === 'dizzy' ? <path d="M10 14l6 6M16 14l-6 6M24 14l6 6M30 14l-6 6" {...ink} />
        : [13, 27].map(x => (
          <g key={x} style={{ transformBox: 'fill-box', transformOrigin: 'center', transform: mood === 'wow' ? 'scale(1.15)' : undefined }}>
            <circle cx={x} cy={17} r={5.6} fill="#fff" />
            <circle cx={x} cy={17} r={2.7} fill="#2a1f5c" style={{ transform: `translate(${px}px, ${py}px)`, transition: 'transform .18s ease-out' }} />
            <rect x={x - 6} y={11} width={12} height={12} fill={color} style={{ transformBox: 'fill-box', transformOrigin: '50% 0', transform: `scaleY(${lid})`, transition: 'transform .09s' }} />
          </g>))}
      {mood === 'cross' && <path d="M8 10l9 3M32 10l-9 3" {...ink} />}
      {mood === 'wow' ? <ellipse cx={20} cy={28.5} rx={3} ry={3.6} fill="#2a1f5c" />
        : mood === 'happy' ? <path d="M13 25.5h14q-1 7-7 7t-7-7z" fill="#2a1f5c" />
        : <path d={{ idle: 'M15 27q5 4 10 0', sleepy: 'M16 28h8', cross: 'M15 30q5-4 10 0', dizzy: 'M13 28q2-2 4 0t4 0t4 0t4 0' }[mood]} {...ink} />}
    </svg>
  )
}

/** Zip's glowing antenna, Bop's cap, Pip's tuft. */
function Hat({ kind, side, hero, reduce }: { kind: string; side: string; hero: boolean; reduce: boolean }) {
  if (kind === 'cap') return <span className="absolute left-[20%] top-[-8%] h-[16%] w-[60%] rounded-t-full rounded-b-sm" style={{ background: side }} />
  if (kind === 'tuft') return <span className="absolute left-[30%] top-[-10%] flex h-[18%] w-[40%] justify-between">{[0, 1, 2].map(k => <i key={k} className="h-full w-[22%] rounded-t-full" style={{ background: side }} />)}</span>
  return <span className={`absolute left-1/2 top-[-6%] h-[16%] w-[16%] -translate-x-1/2 rounded-full ${hero && !reduce ? 'animate-pulse' : ''}`} style={{ background: hero ? '#ffc83d' : side, boxShadow: hero ? '0 0 0 2px #d99a00' : undefined }} />
}

/** A wall's two ends, in cells. */
const ends = (n: number, w: WallSeg) => {
  const r = Math.floor(w.cell / n), c = w.cell % n
  return w.side === 'r' ? [c + 1, r, c + 1, r + 1] : [c, r + 1, c + 1, r + 1]
}

/**
 * The inner walls as brick walls, two bricks a cell on a darker mortar line,
 * drawn in one SVG in cell units so the bricks of an L meet cleanly. Each wall
 * is a group the board can jolt; `dust` puffs come off the side a robot hit.
 */
function BrickWalls({ n, walls, dust, reduce, refs }: { n: number; walls: readonly number[]; dust: { id: number; seg: WallSeg; d: number }[]; reduce: boolean; refs: Map<string, SVGGElement | null> }) {
  const segs = innerWalls(n, walls)
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="pointer-events-none absolute inset-0 z-[3] h-full w-full overflow-visible" aria-hidden>
      {segs.map(w => {
        const [x1, y1, x2, y2] = ends(n, w)
        return <line key={`m${w.cell}${w.side}`} x1={x1} y1={y1 + 0.06} x2={x2} y2={y2 + 0.06} stroke={MORTAR} strokeWidth={0.22} strokeLinecap="round" />
      })}
      {segs.map(w => {
        const [x1, y1] = ends(n, w), h = w.side === 'd'
        return (
          <g key={`${w.cell}${w.side}`} ref={el => { refs.set(`${w.cell}${w.side}`, el) }}>
            {[0, 1].map(k => {
              const a = (h ? x1 : y1) + k * 0.5 - (k === 0 ? 0.08 : 0), len = 0.54
              const r = h ? { x: a + 0.02, y: y1 - 0.11, width: len, height: 0.2 } : { x: x1 - 0.11, y: a + 0.02, width: 0.22, height: len }
              return <g key={k}><rect {...r} rx={0.04} fill={BRICK} /><rect x={r.x + 0.03} y={r.y + 0.03} width={r.width - 0.06} height={0.035} rx={0.02} fill="#fff" fillOpacity={0.4} /></g>
            })}
          </g>
        )
      })}
      {!reduce && dust.map(p => {
        const [x1, y1, x2, y2] = ends(n, p.seg), D = DIRS[p.d], cx = (x1 + x2) / 2 - D.dc * 0.12, cy = (y1 + y2) / 2 - D.dr * 0.12
        return [-0.25, 0, 0.25].map((o, k) => <Puff key={`${p.id}-${k}`} x={cx + (D.dc ? 0 : o)} y={cy + (D.dr ? 0 : o)} dx={D.dc ? -D.dc * 0.22 : o * 0.6} dy={D.dr ? -D.dr * 0.22 : o * 0.6} />)
      })}
    </svg>
  )
}

/** One puff of brick dust, drifting off and fading once. */
function Puff({ x, y, dx, dy }: { x: number; y: number; dx: number; dy: number }) {
  const el = useRef<SVGCircleElement>(null)
  useEffect(() => { el.current?.animate?.([{ translate: '0 0', opacity: 0.9 }, { translate: `${dx}px ${dy}px`, opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' }) }, [dx, dy])
  return <circle ref={el} cx={x} cy={y} r={0.06} fill={DUST} />
}

/** The faint trail to each spot on a board with pieces: a slide may bend at a bumper or jump through a portal, so each is a polyline in cell units. */
function PathTrails({ n, color, paths }: { n: number; color: string; paths: Step[][] }) {
  const xy = (c: number) => `${(c % n) + 0.5},${Math.floor(c / n) + 0.5}`
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="pointer-events-none absolute inset-0 z-[2] h-full w-full opacity-30" aria-hidden>
      {paths.flatMap((path, k) => {
        // Split at portals, so the trail doesn't draw a line through the board between the two rings.
        const parts: number[][] = [[]]
        path.forEach(st => { if (st.event === 'warp-out') parts.push([]); parts[parts.length - 1].push(st.cell) })
        return parts.map((cells, j) => <polyline key={`${k}-${j}`} points={cells.map(xy).join(' ')} fill="none" stroke={color} strokeWidth={0.2} strokeLinecap="round" strokeLinejoin="round" />)
      })}
    </svg>
  )
}

/** A piece placed on the board. Portals draw both rings; a door sits on the edge it guards. */
function PieceOnBoard({ piece: p, n, reduce, refs }: { piece: Piece; n: number; reduce: boolean; refs: (els: (HTMLDivElement | null)[]) => void }) {
  const els = useRef<(HTMLDivElement | null)[]>([])
  useEffect(() => { refs(els.current) })
  const box = (c: number) => ({ left: `${((c % n) * 100) / n}%`, top: `${(Math.floor(c / n) * 100) / n}%`, width: `${100 / n}%`, height: `${100 / n}%` })
  const cells = p.kind === 'portal' ? [p.a, p.b] : [p.cell]
  return <>{cells.map((c, k) => {
    // A door is centred on the edge between its cell and the next one.
    const style = p.kind === 'door'
      ? { ...box(c), left: `${(((c % n) + [0, 0.5, 0, -0.5][p.dir]) * 100) / n}%`, top: `${((Math.floor(c / n) + [-0.5, 0, 0.5, 0][p.dir]) * 100) / n}%` }
      : box(c)
    return <div key={k} ref={el => { els.current[k] = el }} className={`pointer-events-none absolute ${p.kind === 'door' ? 'z-[3]' : 'z-[1]'}`} style={style}><PieceArt piece={p} reduce={reduce} /></div>
  })}</>
}

/** How a piece looks: a sun-yellow bumper bar, a lilac door flap with its arrow, a pink swirling ring, a lime blob of goo. */
function PieceArt({ piece: p, reduce }: { piece: Piece; reduce: boolean }) {
  const I = PIECE_INFO[p.kind]
  if (p.kind === 'bumper') {
    return (
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-label={`Bumper, slanting ${p.slant === '/' ? 'up to the right' : 'up to the left'}`} style={{ transform: p.slant === '\\' ? 'scaleX(-1)' : undefined }}>
        <line x1={8} y1={32} x2={32} y2={8} stroke={I.side} strokeWidth={8} strokeLinecap="round" transform="translate(0 2)" />
        <line x1={8} y1={32} x2={32} y2={8} stroke={I.tone} strokeWidth={8} strokeLinecap="round" />
        <circle cx={8} cy={32} r={3} fill="#fff" fillOpacity={0.7} /><circle cx={32} cy={8} r={3} fill="#fff" fillOpacity={0.7} />
      </svg>
    )
  }
  if (p.kind === 'door') {
    // Drawn passing right, then turned to the door's direction.
    return (
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full overflow-visible" aria-label={`One-way door, through going ${['up', 'right', 'down', 'left'][p.dir]}`} style={{ transform: `rotate(${(p.dir - 1) * 90}deg)` }}>
        <rect x={17} y={4} width={6} height={32} rx={3} fill={I.side} />
        <rect x={16} y={3} width={6} height={32} rx={3} fill={I.tone} />
        <path d="M24 14l7 6-7 6" fill="none" stroke="#2a1f5c" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (p.kind === 'portal') {
    return (
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-label="Portal">
        <circle cx={20} cy={20} r={14} fill={`${I.tone}55`} stroke={I.side} strokeWidth={3} />
        <circle cx={20} cy={20} r={9} fill="none" stroke={I.tone} strokeWidth={3} strokeDasharray="6 5" className={reduce ? '' : 'origin-center animate-[spin_3s_linear_infinite]'} />
        <circle cx={20} cy={20} r={3} fill="#fff" fillOpacity={0.8} />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-label="Sticky pad">
      <path d="M8 26q-3-10 6-13q6-6 13 0q9 3 5 13q-2 6-12 6t-12-6z" fill={I.side} transform="translate(0 2)" />
      <path d="M8 26q-3-10 6-13q6-6 13 0q9 3 5 13q-2 6-12 6t-12-6z" fill={I.tone} />
      <circle cx={15} cy={19} r={2.2} fill="#fff" fillOpacity={0.6} /><circle cx={25} cy={23} r={1.6} fill="#fff" fillOpacity={0.6} />
    </svg>
  )
}
