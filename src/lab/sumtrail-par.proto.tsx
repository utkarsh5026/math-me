import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { Btn, Card, PageTitle, Segmented, type Tone, PALETTE } from '../components/ui'
import { CELL, centre, R, TargetCard, TrailBoard, type Floater } from '../components/SumTrailPieces'
import { PopTile, blast } from '../components/Celebrate'
import { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { N, neighbours, step } from '../lib/sumtrail'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Prototype: Sum Trail with scarce targets and a longest-trail par.
 *
 * Fake data only: nothing here is saved, no XP is awarded. The little solver
 * below is a throwaway copy of what would move into src/lib/sumtrail.ts once a
 * direction is approved.
 *
 * What the numbers showed (1–9 on 4×4): every target has dozens to hundreds of
 * trails, so "few ways" can't come from counting all trails. What can be scarce
 * is the trail that reaches par (the most numbers that make the target exactly):
 * a typical board has about four targets with only one longest trail. So
 * "scarcity" here counts longest trails, and climbs from many to exactly one.
 */

// ---------------------------------------------------------------------------
// Throwaway solver
// ---------------------------------------------------------------------------
const CAP = 45
const NB = Array.from({ length: N * N }, (_, i) => neighbours(i))

interface Info { par: number; parWays: number; parTrail: number[] }
/** Every trail of 3+ numbers with total ≤ CAP: for each total, the longest length, how many distinct cell sets reach it, and one of them. */
function analyse(board: readonly number[]) {
  const out = new Map<number, { par: number; sets: Set<number>; trail: number[] }>()
  const pairs = new Set<number>()
  const path: number[] = []
  const dfs = (mask: number, s: number) => {
    if (path.length === 2) pairs.add(s)
    if (path.length >= 3) {
      let e = out.get(s)
      if (!e || path.length > e.par) { e = { par: path.length, sets: new Set(), trail: [...path] }; out.set(s, e) }
      if (path.length === e.par) e.sets.add(mask)
    }
    for (const j of NB[path[path.length - 1]]) {
      if (mask >> j & 1 || s + board[j] > CAP) continue
      path.push(j); dfs(mask | 1 << j, s + board[j]); path.pop()
    }
  }
  for (let i = 0; i < N * N; i++) { path.push(i); dfs(1 << i, board[i]); path.pop() }
  const info = new Map<number, Info>()
  for (const [s, e] of out) if (!pairs.has(s) && !board.includes(s)) info.set(s, { par: e.par, parWays: e.sets.size, parTrail: e.trail })
  return info
}

/** Rungs of the climb: how many longest trails the target has, and how big it is. */
const TIERS: { label: string; short: string; tone: Tone; ways: [number, number]; target: [number, number] }[] = [
  { label: 'Lots of longest trails', short: 'Lots', tone: 'mint', ways: [11, 1e9], target: [14, 24] },
  { label: 'A few longest trails', short: 'A few', tone: 'sky', ways: [4, 10], target: [18, 30] },
  { label: 'Only 2 or 3', short: '2 or 3', tone: 'sun', ways: [2, 3], target: [20, 38] },
  { label: 'Only one longest trail', short: 'One', tone: 'coral', ways: [1, 1], target: [22, 45] },
]

const rnd = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1))
const newBoard = () => Array.from({ length: N * N }, () => rnd(1, 9))

function pickScarce(board: readonly number[], tier: number) {
  const info = analyse(board)
  for (let t = tier; t >= 0; t--) {
    const { ways, target } = TIERS[t]
    const ok = [...info].filter(([s, i]) => s >= target[0] && s <= target[1] && i.parWays >= ways[0] && i.parWays <= ways[1])
    if (ok.length) { const [s, i] = ok[rnd(0, ok.length - 1)]; return { target: s, ...i, tier: t } }
  }
  const [s, i] = [...info][0]
  return { target: s, ...i, tier: 0 }
}

const starsFor = (len: number, par: number) => (len >= par ? 3 : len === par - 1 ? 2 : 1)

// ---------------------------------------------------------------------------
// Proposed sounds (local, same style as sound.ts; they join `sfx` when built)
// ---------------------------------------------------------------------------
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
const proto = {
  /** A trail at par: four quick triangle notes up G major (G5 B5 D6 G6), then a soft high sparkle. */
  par() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.05, 0.14, 'triangle', 0.12)); tone(2093, 0.22, 0.3, 'sine', 0.06) },
  /** The climb steps up a rung: a low square tick, then a triangle note a fourth higher, like a ratchet clicking. */
  tighten() { tone(330, 0, 0.06, 'square', 0.05); tone(440, 0.08, 0.16, 'triangle', 0.1) },
  /** A par pip fills as the line reaches par length: a tiny bright ding (only once per line). */
  reach() { tone(1318, 0, 0.07, 'triangle', 0.06) },
}

// ---------------------------------------------------------------------------
// New pieces
// ---------------------------------------------------------------------------
/** Under the MAKE card: the rarity badge on the left, the par pips on the right. */
function ParStrip({ parWays, par, len, wobble }: { parWays: number; par: number; len: number; wobble: number }) {
  // The badge's colour follows how many longest trails there are, whatever rung the target came from.
  const t = TIERS.find(x => parWays >= x.ways[0] && parWays <= x.ways[1]) ?? TIERS[0], [face, side, ink] = PALETTE[t.tone]
  return (
    <div className="mt-3 flex items-center justify-between gap-2">
      <motion.div key={wobble} initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: parWays === 1 ? [0, -6, 6, -3, 0] : 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 18 }}
        className="flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold" style={{ background: face, color: ink, boxShadow: `0 3px 0 ${side}` }}>
        <Icon name="target" size={14} />{parWays === 1 ? 'Only 1 longest trail' : `${parWays} longest trails`}
      </motion.div>
      <div className="flex items-center gap-1" aria-label={`Par ${par} numbers, line has ${len}`}>
        <span className="mr-1 text-xs font-extrabold tracking-widest text-lilac-d">PAR</span>
        {Array.from({ length: par }, (_, i) => (
          <motion.span key={i} animate={{ scale: i < len ? [1, 1.35, 1] : 1 }} transition={{ duration: 0.18 }}
            className="size-3 rounded-full" style={{ background: i < len ? (len >= par ? '#ffc83d' : '#7b61ff') : 'var(--color-line)', boxShadow: i < len && len >= par ? '0 0 0 2px #d99a00' : undefined }} />
        ))}
        <span className="num ml-1 text-sm font-bold text-muted">{par}</span>
      </div>
    </div>
  )
}

/** The stamp over the MAKE card after a clear: PAR! in gold, or the stars and how far short. */
function Stamp({ s }: { s: { stars: number; len: number; par: number } | null }) {
  return (
    <AnimatePresence>
      {s && (
        <motion.div initial={{ scale: 2.2, opacity: 0, rotate: -14 }} animate={{ scale: 1, opacity: 1, rotate: -6 }} exit={{ opacity: 0, scale: 0.8 }}
          transition={{ type: 'spring', stiffness: 520, damping: 20 }} className="pointer-events-none absolute top-3 right-3 z-20" aria-live="polite">
          <div className={`rounded-2xl px-3 py-1 font-display text-2xl font-bold ${s.len >= s.par ? 'bg-sun text-[#4a2c00] shadow-[0_4px_0_#d99a00]' : 'bg-card text-ink shadow-[0_4px_0_var(--color-side)]'}`}>
            {s.len >= s.par ? 'PAR!' : `${s.len} of ${s.par}`}
            <span className="ml-2 text-sun-d">{'★'.repeat(s.stars)}<span className="text-line">{'★'.repeat(3 - s.stars)}</span></span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Direction B's progress: ten slots, each filling with the stars that target earned; a rung line marks the climb. */
function TenSlots({ stars, at }: { stars: number[]; at: number }) {
  return (
    <div className="mt-4 mb-2 grid grid-cols-10 gap-1">
      {Array.from({ length: 10 }, (_, i) => {
        const t = TIERS[tierOfTen(i)], done = stars[i] !== undefined
        return (
          <motion.div key={i} animate={{ y: i === at ? -3 : 0 }} className="flex h-9 flex-col items-center justify-center rounded-lg text-[10px] font-extrabold leading-none"
            style={{ background: done ? PALETTE[t.tone][0] : 'var(--color-soft)', boxShadow: i === at ? '0 0 0 2px #7b61ff' : `0 3px 0 ${done ? PALETTE[t.tone][1] : 'var(--color-line)'}`, color: done ? PALETTE[t.tone][2] : 'var(--color-muted)' }}>
            {done ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>{'★'.repeat(stars[i])}</motion.span> : i + 1}
          </motion.div>
        )
      })}
    </div>
  )
}
const tierOfTen = (i: number) => (i < 3 ? 0 : i < 6 ? 1 : i < 9 ? 2 : 3)

// ---------------------------------------------------------------------------
// The playable board, one per direction
// ---------------------------------------------------------------------------
type Dir = 'rush' | 'ten' | 'hunt'
const SIZE = N * CELL
let nextId = 0

interface Round { board: number[]; ids: number[]; target: number; par: number; parWays: number; parTrail: number[]; tier: number }
function fresh(tier: number, board = newBoard(), ids = board.map(() => ++nextId)): Round {
  return { board, ids, ...pickScarce(board, tier) }
}

function Game({ dir, moment }: { dir: Dir; moment: { kind: string; n: number } }) {
  const [round, setRound] = useState<Round>(() => fresh(0))
  const [chain, setChainS] = useState<number[]>([])
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const [over, setOver] = useState(false)
  const [stamp, setStamp] = useState<{ stars: number; len: number; par: number } | null>(null)
  const [found, setFound] = useState<number[] | null>(null)
  const [cleared, setCleared] = useState(0)
  const [stars, setStars] = useState<number[]>([])
  const [parCount, setParCount] = useState(0)
  const [rung, setRung] = useState<string | null>(null)
  const [wobble, setWobble] = useState(0)
  const [floaters, setFloaters] = useState<Floater[]>([])
  const [left, setLeft] = useState(90)
  const [pi, react] = usePi(dir === 'rush' && left < 10 ? 'nervous' : 'focus')
  const chainRef = useRef<number[]>([])
  const active = useRef<number | null>(null)
  const reached = useRef(false)
  const svg = useRef<SVGSVGElement>(null)
  const card = useAnimationControls(), shake = useAnimationControls()
  const fid = useRef(0)

  const setChain = (c: number[]) => { chainRef.current = c; setChainS(c) }
  const sum = chain.reduce((a, i) => a + round.board[i], 0)

  useEffect(() => {
    if (dir !== 'rush') return
    const id = setInterval(() => setLeft(l => (l > 0 ? l - 1 : 90)), 1000)
    return () => clearInterval(id)
  }, [dir])

  const float = (text: string, color: string) => {
    const id = ++fid.current
    setFloaters(f => [...f, { id, text, color }])
    setTimeout(() => setFloaters(f => f.filter(x => x.id !== id)), 900)
  }
  const showStamp = (s: typeof stamp) => { setStamp(s); setTimeout(() => setStamp(null), 900) }

  const tierFor = (n: number) => (dir === 'ten' ? tierOfTen(n) : Math.min(3, Math.floor(n / 3)))

  const advance = (cells: number[]) => {
    const n = cleared + 1
    const gone = new Set(cells)
    const board = round.board.map((v, i) => (gone.has(i) ? rnd(1, 9) : v))
    const ids = round.ids.map((id, i) => (gone.has(i) ? ++nextId : id))
    const next = fresh(tierFor(n), board, ids)
    if (dir === 'ten' && n >= 10) { setCleared(0); setStars([]); setRound(fresh(0)); return }
    setCleared(n); setFound(null)
    if (next.tier > round.tier) { proto.tighten(); react('aha'); setRung(TIERS[next.tier].label); setTimeout(() => setRung(null), 1100) }
    setRound(next); setWobble(w => w + 1)
  }

  const land = (cells: number[]) => {
    const len = cells.length, s = starsFor(len, round.par), atPar = len >= round.par
    if (dir === 'hunt' && !atPar) {
      sfx.retract(); react('aha'); setFound(cells); showStamp({ stars: s, len, par: round.par })
      return
    }
    if (atPar) { proto.par(); react('cheer'); blast(0.6); setParCount(c => c + 1) } else { sfx.correct(len); react('correct') }
    card.start({ scale: [1, 1.04, 1], transition: { duration: 0.25 } })
    showStamp({ stars: s, len, par: round.par })
    if (dir === 'rush') float(atPar ? `+${5 * len + 10}` : `+${5 * len}`, atPar ? '#d99a00' : '#138a66')
    if (dir === 'ten') setStars(st => [...st, s])
    advance(cells)
  }

  const overshoot = () => {
    sfx.wrong(); buzz(); react('oops'); setOver(true)
    shake.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } })
    setTimeout(() => { setOver(false); setChain([]); setTip(null) }, 420)
  }

  // Buttons in the moments panel play each moment on demand.
  useEffect(() => {
    if (!moment.n) return
    const len = round.par
    if (moment.kind === 'par') land(round.parTrail)
    else if (moment.kind === 'short') { const t = round.parTrail.slice(0, Math.max(3, len - 1)); showStamp({ stars: starsFor(t.length, len), len: t.length, par: len }); sfx.correct(2); react('correct') }
    else if (moment.kind === 'over') overshoot()
    else if (moment.kind === 'tighten') { const t = Math.min(3, round.tier + 1); proto.tighten(); react('aha'); setRung(TIERS[t].label); setTimeout(() => setRung(null), 1100); setRound(fresh(t, round.board, round.ids)); setWobble(w => w + 1) }
    else if (moment.kind === 'one') { setRound(fresh(3, round.board, round.ids)); setWobble(w => w + 1); proto.tighten() }
  }, [moment.n])

  const toBoard = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE }
  }
  const hit = (p: { x: number; y: number }) => round.board.findIndex((_, i) => { const c = centre(i); return Math.hypot(c.x - p.x, c.y - p.y) < R * 0.8 })
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (active.current !== null || over) return
    const p = toBoard(e), i = hit(p)
    if (i < 0) return
    e.preventDefault(); active.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId)
    reached.current = false; setChain([i]); setTip(p); sfx.plink(0)
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current || over) return
    const p = toBoard(e); setTip(p)
    const i = hit(p); if (i < 0) return
    const r = step(round.board, chainRef.current, i, round.target)
    if (r.kind === 'ignore') return
    setChain(r.chain)
    if (r.kind === 'over') { active.current = null; overshoot(); return }
    sfx.plink(r.chain.length - 1)
    if (r.chain.length === round.par && !reached.current) { reached.current = true; proto.reach() }
  }
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current) return
    active.current = null
    const c = chainRef.current
    if (c.length >= 2 && c.reduce((a, i) => a + round.board[i], 0) === round.target) land(c)
    else if (c.length) sfx.retract()
    setChain([]); setTip(null)
  }

  const shown = chain.length ? chain : found ?? []
  return (
    <div className="select-none">
      {/* Top bar, per direction */}
      <div className="flex items-center gap-3">
        <div className="grid size-11 place-items-center text-lilac-d"><Icon name="x" size={24} weight={3} /></div>
        <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line">
          {dir === 'rush'
            ? <motion.div className="h-full rounded-full" animate={{ width: `${(left / 90) * 100}%`, backgroundColor: left < 10 ? '#ff6b6b' : '#22c493' }} transition={{ duration: 0.2 }} />
            : <motion.div className="h-full rounded-full bg-lilac" animate={{ width: dir === 'ten' ? `${(cleared / 10) * 100}%` : '100%' }} />}
        </div>
        <div className="num flex items-center gap-1 text-lg font-bold text-sun-d">
          {dir === 'rush' ? <>{left}s</> : <><Icon name="clock" size={18} />0:{String(12 + cleared * 9).padStart(2, '0')}</>}
        </div>
      </div>
      <div className="mt-3 flex justify-center gap-2 text-sm font-extrabold">
        {dir === 'rush' && <span className="rounded-full bg-[light-dark(#fff3d1,#3a2d0d)] px-3 py-1 text-[light-dark(#8a5a00,#ffd36b)]">{cleared} trails · {parCount} at par</span>}
        {dir === 'hunt' && <span className="rounded-full bg-[light-dark(#fff3d1,#3a2d0d)] px-3 py-1 text-[light-dark(#8a5a00,#ffd36b)]">Target {cleared + 1} · {parCount} found at par</span>}
      </div>
      {dir === 'ten' && <TenSlots stars={stars} at={cleared} />}

      <TargetCard pi={pi} sum={sum} target={round.target} targetKey={`${round.target}-${cleared}-${wobble}`} parts={chain.map(i => round.board[i])} over={over} card={card} floaters={floaters}>
        <Stamp s={stamp} />
        <AnimatePresence>
          {rung && (
            <motion.div initial={{ y: 10, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -10 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}
              className="pointer-events-none absolute inset-x-0 -bottom-4 z-20 flex justify-center">
              <div className="flex items-center gap-1 rounded-full bg-violet px-3 py-1 text-sm font-extrabold text-white shadow-[0_3px_0_#4a2fc4]"><Icon name="ladder" size={15} />Next rung: {rung.toLowerCase()}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </TargetCard>
      <ParStrip parWays={round.parWays} par={round.par} len={chain.length} wobble={wobble} />

      <TrailBoard board={round.board} ids={round.ids} chain={shown} over={over} tip={tip} shake={shake} svgRef={svg}
        onDown={down} onMove={move} onUp={up} label={`Make ${round.target}. Par ${round.par}.`} />

      {dir === 'hunt' && (
        <div className="mt-3 flex min-h-11 items-center justify-center gap-2">
          {found
            ? <>
                <span className="text-sm font-bold text-muted">{found.length} of {round.par}: a longer one exists</span>
                <Btn tone="white" depth={4} className="px-3 py-2 text-sm" onClick={() => { const f = found; sfx.correct(1); setStars(s => [...s, starsFor(f.length, round.par)]); advance(f) }}>Take {'★'.repeat(starsFor(found.length, round.par))}</Btn>
              </>
            : <span className="text-sm font-bold text-muted">Make it with {round.par} numbers. Shorter trails stay on the board.</span>}
        </div>
      )}
      <p className="mt-3 text-center text-xs font-bold text-muted">Cheat for the prototype: the par trail is {round.parTrail.map(i => round.board[i]).join(' + ')}</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Setup and results mocks
// ---------------------------------------------------------------------------
const BLURB: Record<Dir, { name: string; line: string }> = {
  rush: { name: 'A · Rush', line: '90 seconds, as today. Any trail clears; a trail at par pays +10 and a gold PAR! stamp. Every 3 clears the targets step up a rung, until each has only one longest trail.' },
  ten: { name: 'B · Ten targets', line: 'No countdown: ten targets, the clock counts up. Each target earns stars against par (3 at par, 2 one short, 1 otherwise). Rungs climb 3-3-3-1: the tenth target has exactly one longest trail.' },
  hunt: { name: 'C · Hunt', line: 'One target at a time, held until you find a longest trail. A shorter trail stays on the board, shows how short it is, and you can take its stars or keep hunting.' },
}

function Setup({ dir, onStart }: { dir: Dir; onStart: () => void }) {
  return (
    <div>
      <Card className="space-y-4">
        <div>
          <div className="mb-2 font-display text-lg font-semibold">Mode</div>
          <Segmented value={dir === 'rush' ? 'trails' : 'par'} onChange={() => {}} options={[{ v: 'trails', label: 'Classic' }, { v: 'par', label: 'Par' }]} />
        </div>
        {dir === 'rush' && <div><div className="mb-2 font-display text-lg font-semibold">Time</div><Segmented value={90} onChange={() => {}} options={[{ v: 60, label: '60s' }, { v: 90, label: '90s' }]} /></div>}
        {dir !== 'rush' && (
          <div>
            <div className="mb-2 font-display text-lg font-semibold">The climb</div>
            <div className="grid grid-cols-4 gap-2">
              {TIERS.map((t, i) => (
                <div key={i} className="rounded-2xl py-2 text-center text-xs font-extrabold" style={{ background: PALETTE[t.tone][0], color: PALETTE[t.tone][2], boxShadow: `0 4px 0 ${PALETTE[t.tone][1]}` }}>
                  <div className="num text-lg">{dir === 'ten' ? ['1–3', '4–6', '7–9', '10'][i] : i + 1}</div>{t.short}
                </div>
              ))}
            </div>
          </div>
        )}
        <p className="text-sm font-semibold text-muted">Par is the most numbers any trail can use to make the target. The badge says how many trails reach it.</p>
      </Card>
      <Btn tone="mint" onClick={onStart} className="mt-4 w-full py-4 text-2xl">START</Btn>
    </div>
  )
}

function Results({ dir }: { dir: Dir }) {
  const tiles = dir === 'rush'
    ? [['TRAILS', 'mint', 14], ['AT PAR', 'sun', 5], ['BEST', 'sky', 16]] as const
    : dir === 'ten'
      ? [['STARS', 'sun', '24/30'], ['AT PAR', 'mint', '6/10'], ['TIME', 'sky', '3:42']] as const
      : [['FOUND', 'sun', '7/10'], ['STARS', 'mint', 26], ['TIME', 'sky', '5:10']] as const
  return (
    <div className="text-center">
      <div className="text-sm font-extrabold tracking-widest text-lilac-d">SUM TRAIL · PAR</div>
      <div className="font-display text-4xl font-bold">{dir === 'rush' ? '14 trails!' : dir === 'ten' ? '24 stars!' : '7 found at par!'}</div>
      <div className="mt-1 font-bold text-muted">{dir === 'rush' ? '5 at par · reached rung 4' : 'Target 10 had only one longest trail, and you found it'}</div>
      <motion.div initial="h" animate="s" transition={{ staggerChildren: 0.08 }} className="mt-5 grid grid-cols-3 gap-3">
        {tiles.map(([l, t, v]) => <PopTile key={l} label={l} tone={t}>{v}</PopTile>)}
      </motion.div>
      {dir !== 'rush' && (
        <Card className="mt-5 text-left">
          <div className="font-display text-lg font-semibold">Why the longest trail is hard</div>
          <p className="mt-1 text-sm font-semibold text-body">Small numbers stretch a trail; big ones end it. The longest trail strings together the smallest numbers it can reach, and the last few must land exactly.</p>
        </Card>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// The lab page
// ---------------------------------------------------------------------------
export default function SumTrailParProto() {
  const [dir, setDir] = useState<Dir>('ten')
  const [screen, setScreen] = useState<'setup' | 'play' | 'done'>('play')
  const [moment, setMoment] = useState({ kind: '', n: 0 })
  const fire = (kind: string) => setMoment(m => ({ kind, n: m.n + 1 }))
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Sum Trail: par" sub="Scarce targets and a longest-trail par." back="/lab" />
      <div className="space-y-2">
        <Segmented value={dir} onChange={setDir} options={[{ v: 'rush', label: 'A Rush' }, { v: 'ten', label: 'B Ten' }, { v: 'hunt', label: 'C Hunt' }]} />
        <Segmented value={screen} onChange={setScreen} options={[{ v: 'setup', label: 'Setup' }, { v: 'play', label: 'Play' }, { v: 'done', label: 'Results' }]} />
      </div>
      <p className="mt-3 text-sm font-semibold text-muted"><b className="text-ink">{BLURB[dir].name}.</b> {BLURB[dir].line}</p>
      <div className="mt-4">
        {screen === 'setup' && <Setup dir={dir} onStart={() => setScreen('play')} />}
        {screen === 'play' && <Game key={dir} dir={dir} moment={moment} />}
        {screen === 'done' && <Results dir={dir} />}
      </div>
      {screen === 'play' && (
        <Card className="mt-6">
          <div className="font-display text-lg font-semibold">Moments</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {([['par', 'Clear at par'], ['short', 'Clear 1 short'], ['over', 'Overshoot'], ['tighten', 'Next rung'], ['one', 'Only one longest']] as const).map(([k, l]) => (
              <Btn key={k} tone="white" depth={4} className="px-3 py-2 text-sm" onClick={() => fire(k)}>{l}</Btn>
            ))}
          </div>
          <div className="mt-3 font-display text-lg font-semibold">New sounds</div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn tone="sun" depth={4} className="px-3 py-2 text-sm" silent onClick={proto.par}>par</Btn>
            <Btn tone="violet" depth={4} className="px-3 py-2 text-sm" silent onClick={proto.tighten}>tighten</Btn>
            <Btn tone="sky" depth={4} className="px-3 py-2 text-sm" silent onClick={proto.reach}>reach</Btn>
          </div>
        </Card>
      )}
    </div>
  )
}
