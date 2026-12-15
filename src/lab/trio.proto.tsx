import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import Mascot from '../components/Mascot'
import { Jug, Station } from '../components/PourPieces'
import { gcdOf, hasTarget, into, pairReasons, solve, step, type Move } from '../lib/pour'
import { getData } from '../lib/storage'
import { sfx } from '../lib/sound'

/**
 * Prototype: how Pour's Trio level (three jugs) shows *why* a board needed all
 * three. The board plays with Pour's real moves; nothing is saved and no XP is
 * given. Three directions for the reveal after a solve:
 *
 *  A. Panel: what is built now. A card on the results screen lists each pair's
 *     reason, then "All three".
 *  B. Bridges: the reveal happens on the board itself, before the results
 *     screen. An arc draws under each pair of jugs with its step ("only 2s"),
 *     then a ring joins all three ("1s"), and the three jugs glow.
 *  C. Number lines: one row of dots per pair, 0 up to the bigger jug, filled
 *     where that pair can reach. The target's dot is a hole in every pair's
 *     row, then filled in the row for all three. Same idea as the existing
 *     "Can't be done" ladder, turned sideways.
 *
 * A proposed sound, `trio`: three triangle notes C5-E5-G5 rising 70 ms apart,
 * then held together as a chord for 0.4 s, when "All three" lands.
 */

type Dir = 'A' | 'B' | 'C'
const BOARDS = [
  { caps: [6, 10, 15], target: 1, note: 'The trap: every pair shares a factor (2, 3, 5), all three share none.' },
  { caps: [10, 12, 15], target: 14, note: 'One pair is stuck for size: 10 and 12 can never hold 14.' },
  { caps: [5, 8, 12], target: 7, note: 'An ordinary Trio board: no pair alone can make 7.' },
] as const
const JUG_HEIGHT = 170, W = 72, GAP = 12, CELL = W + 8 + GAP

/** The proposed `trio` sound, played locally until the level is built for real. */
function playTrio() {
  try { if (!getData().sound) return } catch { return }
  const c = new AudioContext()
  const note = (f: number, at: number, dur: number) => {
    const o = c.createOscillator(), g = c.createGain()
    o.type = 'triangle'; o.frequency.value = f
    g.gain.setValueAtTime(0.0001, c.currentTime + at)
    g.gain.exponentialRampToValueAtTime(0.13, c.currentTime + at + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + at + dur)
    o.connect(g).connect(c.destination); o.start(c.currentTime + at); o.stop(c.currentTime + at + dur + 0.02)
  }
  ;[523, 659, 784].forEach((f, i) => { note(f, i * 0.07, 0.12); note(f, 0.24, 0.45) })
}

export default function TrioProto() {
  const [dir, setDir] = useState<Dir>('B')
  const [bi, setBi] = useState(0)
  const [round, setRound] = useState(0)
  const b = BOARDS[bi]
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Trio reveal" sub="Pour with three jugs: how the game shows why it took all three." back="/lab" />
      <div className="mb-3 flex justify-center">
        <Segmented value={dir} onChange={d => { setDir(d); setRound(r => r + 1) }} options={[{ v: 'A', label: 'A Panel' }, { v: 'B', label: 'B Bridges' }, { v: 'C', label: 'C Lines' }]} />
      </div>
      <div className="mb-1 flex flex-wrap justify-center gap-2">
        {BOARDS.map((x, i) => <Chip key={i} on={i === bi} tone="sky" onClick={() => { setBi(i); setRound(r => r + 1) }}>{x.caps.join('-')} → {x.target}</Chip>)}
      </div>
      <p className="mb-3 text-center text-sm font-bold text-muted">{b.note}</p>
      <Board key={`${dir}-${bi}-${round}`} dir={dir} caps={b.caps} target={b.target} onReset={() => setRound(r => r + 1)} />
    </div>
  )
}

function Board({ dir, caps, target, onReset }: { dir: Dir; caps: readonly number[]; target: number; onReset: () => void }) {
  const unit = JUG_HEIGHT / Math.max(...caps)
  const [s, setS] = useState<number[]>(caps.map(() => 0))
  const [sel, setSel] = useState<number | null>(null)
  const [moves, setMoves] = useState(0)
  const [pouring, setPouring] = useState<{ from: number; to: number } | null>(null)
  /** 'play' → 'reveal' (B and C show it on the board) → 'results' (the Celebrate stand-in). */
  const [phase, setPhase] = useState<'play' | 'reveal' | 'results'>('play')
  const live = useRef(s)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const par = solve(caps, caps.map(() => 0), target)!.length

  function act(m: Move) {
    if (phase !== 'play') return
    const n = step(caps, live.current, m)
    if (!n) { sfx.wrong(); return }
    live.current = n; setS(n); setSel(null); setMoves(x => x + 1)
    if (m.k === 'fill') sfx.fill(); else if (m.k === 'empty') sfx.empty()
    else { sfx.glug(); setPouring({ from: m.i, to: into(m) }); later(() => setPouring(null), 450) }
    if (hasTarget(n, target)) later(() => { setPhase(dir === 'A' ? 'results' : 'reveal') }, 500)
  }
  const tapJug = (i: number) => {
    if (sel === null) { setSel(i); sfx.tap() }
    else if (sel === i) setSel(null)
    else act({ k: 'pour', i: sel, j: i })
  }
  const station = (k: 'fill' | 'empty') => { if (sel !== null) act({ k, i: sel }) }
  const autoSolve = () => solve(caps, live.current, target)?.forEach((m, k) => later(() => act(m), 520 * k))

  if (phase === 'results') return (
    <Results moves={moves} par={par} target={target} onAgain={onReset}>
      {dir === 'A' && <Panel caps={caps} target={target} />}
    </Results>
  )

  const won = phase === 'reveal'
  return (
    <Card className="relative">
      <div className="flex items-center justify-between gap-2">
        <div className="rounded-2xl bg-sun px-3 py-1.5 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {target} L</div>
        <div className="flex items-center gap-4 text-sm font-extrabold text-muted">
          <span>Moves <b className="num font-display text-lg text-ink">{moves}</b></span>
          <span>Par <b className="num font-display text-lg text-ink">{par}</b></span>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-3">
        <Station kind="faucet" active={sel !== null} nudge={0} onClick={() => station('fill')} />
        <div className="relative mx-auto" style={{ width: CELL * 3 - GAP }}>
          <div className="flex items-end" style={{ gap: GAP, minHeight: JUG_HEIGHT + 30 }}>
            {caps.map((c, i) => (
              <button key={i} type="button" onClick={() => tapJug(i)} aria-pressed={sel === i} aria-label={`${c} litre jug holding ${s[i]} litres`} className="flex flex-col items-center rounded-2xl p-1">
                <Jug cap={c} amount={s[i]} unit={unit} width={W} lifted={sel === i} tilt={pouring?.from === i ? (pouring.to > i ? 24 : -24) : 0} glow={won && (dir === 'B' || s[i] === target)} pulse={false} />
                <span className="mt-1.5 text-center">
                  <span className="num block font-display text-2xl font-bold leading-none">{s[i]} L</span>
                  <span className="block text-sm font-bold text-muted">holds {c}</span>
                </span>
              </button>
            ))}
          </div>
          {won && dir === 'B' && <Bridges caps={caps} target={target} />}
        </div>
        {won && dir === 'C' && <Lines caps={caps} target={target} />}
        {!won && <Station kind="sink" active={sel !== null} nudge={0} onClick={() => station('empty')} />}
      </div>
      {won
        ? <Btn tone="mint" className="mt-4 w-full" onClick={() => setPhase('results')}>Collect stars</Btn>
        : <div className="mt-4 flex gap-3">
            <Btn tone="white" depth={5} className="flex-1 text-base" onClick={autoSolve}>Auto-solve (par)</Btn>
            <Btn tone="white" depth={5} className="flex-1 text-base" onClick={() => setPhase(dir === 'A' ? 'results' : 'reveal')}>Skip to reveal</Btn>
          </div>}
      <Btn tone="white" depth={4} className="mt-3 w-full text-sm" onClick={playTrio}>Play the proposed "trio" sound</Btn>
    </Card>
  )
}

/** A stand-in for Celebrate: just enough to see where direction A's panel sits. */
function Results({ moves, par, target, onAgain, children }: { moves: number; par: number; target: number; onAgain: () => void; children?: ReactNode }) {
  useEffect(() => { sfx.win() }, [])
  return (
    <div className="text-center">
      <motion.div initial={{ scale: 0.3, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="inline-block"><Mascot mood="party" loop size={100} /></motion.div>
      <div className="font-display text-5xl font-bold text-violet-d">{target} {target === 1 ? 'litre' : 'litres'}!</div>
      <div className="mt-1 font-bold text-muted">{moves <= par ? 'Right on par' : `Par is ${par}. Can you match it?`} (results screen stand-in)</div>
      <div className="mt-4 text-left">{children}</div>
      <Btn tone="mint" className="mt-4 w-full" onClick={onAgain}>Play again</Btn>
    </div>
  )
}

const why = (r: ReturnType<typeof pairReasons>[number], target: number) => r.why === 'step' ? `only ${r.g}s` : `${target} won't fit`

/** A: what is built today, the panel on the results screen. */
function Panel({ caps, target }: { caps: readonly number[]; target: number }) {
  const rows = pairReasons(caps, target)
  useEffect(() => { const t = setTimeout(playTrio, 1200 + rows.length * 200); return () => clearTimeout(t) }, [rows.length])
  return (
    <div className="rounded-3xl border-2 border-line bg-card p-4">
      <div className="text-center font-display text-lg font-bold">Why it took all three</div>
      <div className="mt-2 grid gap-1.5">
        {rows.map((r, k) => (
          <motion.div key={k} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.2 + k * 0.2 }}
            className="num flex justify-between rounded-xl px-3 py-1 font-semibold" style={{ background: '#ff6b6b1f' }}>
            <span className="font-display">{r.pair[0]} L + {r.pair[1]} L</span><span className="text-sm text-muted">{why(r, target)}, never {target}</span>
          </motion.div>
        ))}
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.2 + rows.length * 0.2, type: 'spring', stiffness: 400, damping: 18 }}
          className="num flex justify-between rounded-xl px-3 py-1 font-semibold" style={{ background: '#22c49326' }}>
          <span className="font-display">All three</span><span className="text-sm text-muted">steps of {gcdOf(caps)}: {target} L!</span>
        </motion.div>
      </div>
    </div>
  )
}

/**
 * B: arcs under the jugs, one per pair, drawn one after another (0.25 s each)
 * with the pair's reason, then a ring round all three. With reduced motion the
 * arcs and chips simply appear.
 */
function Bridges({ caps, target }: { caps: readonly number[]; target: number }) {
  const rows = pairReasons(caps, target)
  const x = (i: number) => i * CELL + (W + 8) / 2, top = 8
  const depth = (i: number, j: number) => (j - i === 2 ? 70 : 26)
  const order: [number, number][] = [[0, 1], [1, 2], [0, 2]]
  const last = 0.3 + order.length * 0.35
  useEffect(() => { const t = setTimeout(playTrio, last * 1000); return () => clearTimeout(t) }, [last])
  return (
    <div className="relative" style={{ height: 136 }}>
      <svg className="absolute inset-0 overflow-visible" width="100%" height="136">
        {order.map(([i, j], k) => {
          const d = depth(i, j)
          return <motion.path key={k} d={`M ${x(i)} ${top} Q ${(x(i) + x(j)) / 2} ${top + d * 2} ${x(j)} ${top}`} fill="none" stroke="#ff6b6b" strokeWidth={4} strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.3 + k * 0.35, duration: 0.3 }} />
        })}
      </svg>
      {order.map(([i, j], k) => {
        const r = rows.find(q => q.pair[0] === caps[i] && q.pair[1] === caps[j])!
        return (
          <motion.span key={k} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.5 + k * 0.35, type: 'spring', stiffness: 500, damping: 20 }}
            className="num absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border-2 bg-card px-2 text-sm font-bold"
            style={{ left: (x(i) + x(j)) / 2, top: top + depth(i, j), borderColor: '#ff6b6b', color: 'var(--color-ink)' }}>{why(r, target)}</motion.span>
        )
      })}
      <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: last, type: 'spring', stiffness: 400, damping: 16 }}
        className="num absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-2xl bg-mint px-3 py-1 font-display font-bold text-deep shadow-[0_4px_0_#138a66]">
        All three: steps of {gcdOf(caps)} → {target} L
      </motion.div>
    </div>
  )
}

/**
 * C: one number line per pair, 0 up to the bigger jug of the pair, a dot
 * filled where the pair can reach. The target sits in a dashed hole on each
 * pair's line, then fills on the line for all three.
 */
function Lines({ caps, target }: { caps: readonly number[]; target: number }) {
  const rows = pairReasons(caps, target), top = Math.max(...caps)
  const all = [...rows.map(r => ({ label: `${r.pair[0]} + ${r.pair[1]}`, g: r.g, max: Math.max(...r.pair), ok: false })), { label: 'All three', g: gcdOf(caps), max: top, ok: true }]
  useEffect(() => { const t = setTimeout(playTrio, (0.3 + rows.length * 0.3) * 1000); return () => clearTimeout(t) }, [rows.length])
  const size = Math.min(14, Math.floor(230 / (top + 1)) - 2)
  return (
    <div className="grid gap-2">
      {all.map((row, k) => (
        <motion.div key={k} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + k * 0.3 }} className="flex items-center gap-2">
          <span className="num w-20 shrink-0 text-right font-display text-sm font-bold">{row.label}</span>
          <div className="flex flex-wrap items-center" style={{ gap: 2 }}>
            {Array.from({ length: top + 1 }, (_, v) => {
              const reach = v <= row.max && v % row.g === 0, isT = v === target
              return (
                <motion.span key={v} title={`${v} L`} className="block rounded-full"
                  initial={isT && row.ok ? { scale: 0.4 } : false} animate={isT && row.ok ? { scale: [0.4, 1.4, 1] } : undefined} transition={{ delay: 0.3 + k * 0.3 + 0.2, duration: 0.35 }}
                  style={{
                    width: size, height: size,
                    background: reach ? (isT ? '#22c493' : 'var(--color-violet)') : v > row.max ? 'transparent' : 'var(--color-soft)',
                    border: isT && !reach ? '2px dashed #ff6b6b' : v > row.max ? '2px dotted var(--color-line)' : 'none',
                  }} />
              )
            })}
          </div>
        </motion.div>
      ))}
      <p className="text-center text-sm font-bold text-muted">Dots are the amounts each pair can ever make (0 to {top} L). {target} L is missing from every pair.</p>
    </div>
  )
}
