import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { Candy, PiStage } from '../components/OneLiePieces'
import { aliveIn, answer, bestAsk, livesOf, need, tally, upTo, type Ask } from '../lib/onelie'
import { sfx } from '../lib/sound'

/**
 * Prototype: looks for three One Lie ideas (docs/hooks/onelie.md). Nothing here
 * is saved or scored. onelie-3 has no prototype: see its spec for why.
 */
type Idea = 'tree' | 'lies' | 'runs'
type Look = 'A' | 'B'
const NAMES: Record<Idea, Record<Look, string>> = {
  tree: { A: 'A · Roads', B: 'B · Tree' }, lies: { A: 'A · Double shell', B: 'B · Hard hat' }, runs: { A: 'A · Grid', B: 'B · Snake' },
}

export default function OneLieHooks() {
  const [idea, setIdea] = useState<Idea>('tree'), [look, setLook] = useState<Look>('A')
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="One Lie: what's next" sub="Looks to pick from. Nothing is saved." back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={idea} onChange={setIdea} options={[{ v: 'tree', label: 'Your questions' }, { v: 'lies', label: 'Two lies' }, { v: 'runs', label: 'Runs only' }]} /></div>
      <div className="mb-5 flex justify-center"><Segmented value={look} onChange={setLook} options={(['A', 'B'] as const).map(v => ({ v, label: NAMES[idea][v] }))} /></div>
      {idea === 'tree' ? <Tree key={look} look={look} /> : idea === 'lies' ? <Lies key={look} look={look} /> : <Runs key={look} look={look} />}
    </div>
  )
}

// ---- Your questions as a tree ----

type Road = { yes: boolean; asked: number; took: [number, number]; other: [number, number]; cost: boolean }
/** A won game on 12 numbers whose first question was a poor one, so it ends one over par. */
function demoRoads(): { N: number; n: number; roads: Road[] } {
  const N = 12, log: Ask[] = [], roads: Road[] = []
  const after = (l: Ask[]): [number, number] => { const { a, b } = tally(N, l); return [a + b, need(a, b)] }
  while (aliveIn(N, log).length > 1) {
    const set = log.length ? bestAsk(N, log) : [1, 2], yes = answer(N, log, set, () => 0.3), before = after(log)[1]
    const took = after([...log, { set, yes }]), other = after([...log, { set, yes: !yes }])
    roads.push({ yes, asked: set.length, took, other, cost: Math.max(took[1], other[1]) >= before })
    log.push({ set, yes })
  }
  return { N, n: aliveIn(N, log)[0], roads }
}
const left = ([k, q]: [number, number]) => (k <= 1 ? (k ? 'Cornered' : 'Nothing fits') : `${k} left, ${q} to go`)

function Tree({ look }: { look: Look }) {
  const { N, n, roads } = useMemo(demoRoads, []), par = need(N, 0), still = !!useReducedMotion()
  const [round, setRound] = useState(0)
  const replay = () => { setRound(r => r + 1); if (!still) roads.forEach((_, i) => setTimeout(() => sfx.plink(i), 200 + i * 160)) }
  return (
    <Card>
      <h2 className="font-display text-xl font-bold">The road Pi took</h2>
      <p className="mb-3 mt-1 font-semibold text-body">You asked {roads.length}, par is {par}. Each time, Pi gave the answer that kept you asking longer.</p>
      <div key={round}>{look === 'A' ? <Roads roads={roads} still={still} /> : <Trunk roads={roads} n={n} still={still} />}</div>
      <Btn tone="white" depth={5} className="mt-4 w-full py-2.5 text-base" onClick={replay}>Play it again</Btn>
    </Card>
  )
}
const Cost = () => <span className="rounded-lg px-2 py-0.5 text-sm font-bold" style={{ background: PALETTE.sun[0], color: PALETTE.sun[2] }}>Cost you one</span>

function Roads({ roads, still }: { roads: Road[]; still: boolean }) {
  return (
    <ol className="grid gap-2.5">
      {roads.map((r, i) => (
        <motion.li key={i} initial={still ? false : { opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 24, delay: 0.2 + i * 0.16 }}>
          <div className="mb-1 flex items-center gap-2 text-sm font-bold text-muted">Question {i + 1}: one of {r.asked}? {r.cost && <Cost />}</div>
          <div className="grid grid-cols-2 gap-2">
            {[true, false].map(yes => {
              const took = yes === r.yes, [face, side, ink] = PALETTE[yes ? 'mint' : 'orange']
              return (
                <div key={String(yes)} className={`rounded-xl px-3 py-1.5 ${took ? '' : 'border-2 border-dashed border-line text-muted'}`} style={took ? { background: face, color: ink, boxShadow: `0 3px 0 ${side}` } : undefined}>
                  <div className="font-display font-bold leading-tight">{yes ? 'Yes' : 'No'}{took ? ' · Pi said' : ''}</div>
                  <div className="num text-sm font-bold">{left(took ? r.took : r.other)}</div>
                </div>
              )
            })}
          </div>
        </motion.li>
      ))}
    </ol>
  )
}

function Trunk({ roads, n, still }: { roads: Road[]; n: number; still: boolean }) {
  const H = 62, W = 320, mid = 160, h = roads.length * H + 64
  const x = (i: number) => (i === 0 ? mid : mid + (roads[i - 1].yes ? -26 : 26))
  const draw = (i: number) => (still ? {} : { initial: { pathLength: 0, opacity: 0 }, animate: { pathLength: 1, opacity: 1 }, transition: { duration: 0.2, delay: 0.2 + i * 0.16 } })
  const pop = (i: number) => (still ? {} : { initial: { scale: 0 }, animate: { scale: 1 }, transition: { type: 'spring' as const, stiffness: 500, damping: 18, delay: 0.2 + i * 0.16 } })
  return (
    <svg viewBox={`0 0 ${W} ${h}`} className="w-full" role="img" aria-label="Each question, the answer Pi gave, and what the other answer would have left">
      {roads.map((r, i) => {
        const y = 24 + i * H, side = r.yes ? 1 : -1, sx = mid + side * 84
        return <g key={i} fill="none" strokeLinecap="round">
          <motion.path d={`M${x(i)} ${y}Q${x(i)} ${y + H / 2} ${x(i + 1)} ${y + H}`} stroke={PALETTE[r.yes ? 'mint' : 'orange'][0]} strokeWidth="9" {...draw(i)} />
          <path d={`M${x(i)} ${y}Q${sx - side * 30} ${y + 4} ${sx - side * 14} ${y + 26}`} stroke="var(--color-line)" strokeWidth="4" strokeDasharray="2 8" />
        </g>
      })}
      {roads.map((r, i) => {
        const y = 24 + i * H, side = r.yes ? 1 : -1, sx = mid + side * 100, t = PALETTE[r.cost ? 'sun' : 'violet']
        return <g key={i} fontFamily="Fredoka,sans-serif" fontWeight="700" textAnchor="middle">
          <motion.g {...pop(i)} style={{ transformBox: 'fill-box', originX: 0.5, originY: 0.5 }}>
            <circle cx={x(i)} cy={y} r="17" fill={t[0]} /><text x={x(i)} y={y + 6} fontSize="17" fill={t[2]}>{i + 1}</text>
          </motion.g>
          <text x={sx} y={y + 34} fontSize="12.5" fill="var(--color-muted)">{r.yes ? 'No' : 'Yes'}: {left(r.other)}</text>
          <text x={mid - side * 98} y={y + 34} fontSize="13" fill="var(--color-ink)">{r.yes ? 'Yes' : 'No'}: {left(r.took)}</text>
          {r.cost && <text x={x(i) + 26} y={y - 4} fontSize="13" textAnchor="start" fill="var(--color-ink)">Cost you one</text>}
        </g>
      })}
      <g fontFamily="Fredoka,sans-serif" fontWeight="700" textAnchor="middle">
        <rect x={x(roads.length) - 20} y={h - 42} width="40" height="38" rx="11" fill={PALETTE.sun[0]} /><text x={x(roads.length)} y={h - 16} fontSize="20" fill={PALETTE.sun[2]}>{n}</text>
      </g>
    </svg>
  )
}

// ---- Two lies ----

/** A candy with up to three lives: the third is a gold outer shell (A) or a hard hat (B). */
function Tough({ n, lives, small, look, still }: { n: number; lives: number; small: boolean; look: Look; still: boolean }) {
  const full = lives === 3, t = still ? { duration: 0 } : { duration: 0.35 }
  return (
    <>
      <Candy n={n} lives={Math.min(lives, 2)} small={small} still={still} face={lives === 1 ? 'worried' : 'calm'} />
      {look === 'A'
        ? <motion.span aria-hidden className={`pointer-events-none absolute block ${small ? '-inset-[7px] rounded-[18px] border-[3px]' : '-inset-[11px] rounded-[26px] border-4'}`} style={{ borderColor: PALETTE.sun[0] }}
            initial={false} animate={full ? { scale: 1, opacity: 1 } : { scale: 1.3, opacity: 0 }} transition={t} />
        : <motion.svg aria-hidden viewBox="0 0 44 24" className={`pointer-events-none absolute left-1/2 z-10 ${small ? '-top-3 w-8' : '-top-4 w-12'}`} style={{ x: '-50%' }}
            initial={false} animate={full ? { y: 0, rotate: 0, opacity: 1 } : { y: -46, rotate: 70, opacity: 0 }} transition={t}>
            <path d="M7 18a15 14 0 0 1 30 0z" fill={PALETTE.sun[0]} stroke={PALETTE.sun[1]} strokeWidth="2.5" /><path d="M3 19.5h38" stroke={PALETTE.sun[1]} strokeWidth="5" strokeLinecap="round" /><path d="M22 4v12" stroke={PALETTE.sun[1]} strokeWidth="3" />
          </motion.svg>}
    </>
  )
}
const START = (n: number) => [3, 3, 2, 1, 3, 2, 3, 1, 0][(n - 1) % 9]

function Lies({ look }: { look: Look }) {
  const still = !!useReducedMotion(), [size, setSize] = useState<8 | 20>(8)
  const [lives, setLives] = useState<Record<number, number>>({})
  const of = (n: number) => lives[n] ?? START(n), small = size === 20
  const hit = (n: number) => { const l = of(n); if (!l) return; if (l === 1) sfx.pop(3); else sfx.shell(1); setLives(s => ({ ...s, [n]: l - 1 })) }
  return (
    <div className="grid gap-4">
      <PiStage pi={{ mood: 'giggle' }} say="Tap a number to hit it. Three hits, because I may lie twice!" card={{ n: null, open: false }} />
      <div className="mx-auto grid grid-cols-5 gap-1.5" aria-label="Ten questions">{Array.from({ length: 10 }, (_, i) => <span key={i} className="grid h-8 w-12 place-items-center rounded-xl border-2 border-dashed border-line font-display text-sm font-bold text-muted">{i + 1}</span>)}</div>
      <Card>
        <div className="grid" style={{ gridTemplateColumns: `repeat(${small ? 7 : 4}, 1fr)`, gap: small ? '20px 15px' : 26 }}>
          {upTo(size).map(n => <button key={n} type="button" aria-label={`${n}, ${of(n)} lives`} onClick={() => hit(n)} className="relative aspect-square"><Tough n={n} lives={of(n)} small={small} look={look} still={still} /></button>)}
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        <Btn tone="white" depth={5} className="py-2.5 text-base" onClick={() => setLives({})}>Reset</Btn>
        <Btn tone="violet" depth={5} className="py-2.5 text-base" onClick={() => { setLives({}); setSize(small ? 8 : 20) }}>{small ? '8 numbers' : '20 numbers'}</Btn>
      </div>
      <Room />
    </div>
  )
}

const TONES: Tone[] = ['sky', 'sun', 'pink', 'mint', 'orange', 'lilac', 'lime', 'violet']
/** Why 12 numbers in 9 questions can't be done with two lies: 12 × 46 = 552 squares, out of 512. */
function Room() {
  const N = 12, q = 9, each = 1 + q + q * (q - 1) / 2, cells = 2 ** q, fit = Math.floor(cells / each)
  return (
    <Card>
      <h2 className="font-display text-xl font-bold">Not enough room</h2>
      <p className="mb-3 mt-1 font-semibold leading-relaxed text-body">{q} answers can come out {cells} ways. Each number needs <b className="text-ink">{each}</b> squares: 1 if Pi is honest, {q} for one lie, and {q * (q - 1) / 2} for two.</p>
      <svg viewBox="0 0 320 160" className="w-full" aria-hidden="true">
        {Array.from({ length: cells }, (_, i) => { const n = Math.floor(i / each); return <rect key={i} x={(i % 32) * 10 + 0.5} y={Math.floor(i / 32) * 10 + 0.5} width="9" height="9" rx="2.5" fill={PALETTE[n === fit ? 'coral' : TONES[n % 8]][0]} /> })}
      </svg>
      <p className="num mt-3 text-center text-lg font-bold">{N} × {each} = <span className="text-bad">{N * each}</span> &gt; {cells}</p>
    </Card>
  )
}

// ---- Runs only ----

function Runs({ look }: { look: Look }) {
  const N = 15, cols = 5, still = !!useReducedMotion()
  const [log, setLog] = useState<Ask[]>([]), [run, setRun] = useState<[number, number] | null>(null), from = useRef(0)
  const lo = run ? Math.min(...run) : 0, hi = run ? Math.max(...run) : -1, set = upTo(N).filter(n => n >= lo && n <= hi)
  const alive = aliveIn(N, log), fresh = set.filter(n => livesOf(n, log)), ok = fresh.length > 0 && fresh.length < alive.length
  const under = (e: PointerEvent) => Number((document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-n]') as HTMLElement | null)?.dataset.n ?? 0)
  const down = (e: PointerEvent) => { const n = under(e); if (n) { from.current = n; setRun([n, n]); sfx.plink(0) } }
  const move = (e: PointerEvent) => { const n = under(e); if (!from.current || !e.buttons || !n || n === run?.[1]) return; setRun([from.current, n]); sfx.plink(Math.min(12, Math.abs(n - from.current))) }
  const ask = () => { const yes = answer(N, log, set); sfx.hoot(3, yes); setLog(l => [...l, { set, yes }]); setRun(null) }
  const at = (n: number) => { const r = Math.floor((n - 1) / cols), c = (n - 1) % cols; return { r, c: look === 'B' && r % 2 ? cols - 1 - c : c } }
  const pt = (n: number) => { const { r, c } = at(n); return `${c * 20 + 10} ${r * 20 + 10}` }
  const last = log[log.length - 1]
  return (
    <div className="grid gap-4">
      <PiStage pi={{ mood: alive.length <= 3 ? 'nervous' : 'smug' }} say={last ? `${last.yes ? 'Yes!' : 'No!'} ${alive.length} left.` : 'Runs of neighbours only! Drag from one end to the other.'} big={last ? (last.yes ? 'yes' : 'no') : null} card={{ n: null, open: false }} />
      <Card>
        <div className="relative select-none" style={{ touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={() => { from.current = 0 }}>
          {look === 'B' && <svg viewBox="0 0 100 60" className="absolute inset-0 size-full" aria-hidden="true"><path d={`M${upTo(N).map(pt).join('L')}`} fill="none" stroke="var(--color-line)" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
            {run && <path d={`M${set.map(pt).join('L')}${set.length === 1 ? 'h.01' : ''}`} fill="none" stroke={PALETTE.violet[0]} strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" />}</svg>}
          <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
            {upTo(N).map(n => {
              const { r, c } = at(n), on = n >= lo && n <= hi, l = livesOf(n, log)
              return (
                <div key={n} data-n={n} style={{ gridRow: r + 1, gridColumn: c + 1 }} className="relative aspect-square">
                  {look === 'A' && on && <span className={`absolute inset-x-0 inset-y-0.5 ${n === lo || c === 0 ? 'rounded-l-3xl' : ''} ${n === hi || c === cols - 1 ? 'rounded-r-3xl' : ''}`} style={{ background: PALETTE.violet[0] }} />}
                  <span className="pointer-events-none absolute inset-[9px]"><Candy n={n} lives={l} on={on && l > 0} still={still} face={on ? 'keen' : l === 1 ? 'worried' : 'calm'} /></span>
                </div>
              )
            })}
          </div>
        </div>
      </Card>
      <Btn tone="violet" silent disabled={!ok} onClick={ask}>{ok ? (lo === hi ? `Is it ${lo}?` : `Is it from ${lo} to ${hi}?`) : alive.length === 1 ? `Cornered! It's ${alive[0]}` : run ? 'Pick some, not all' : 'Drag a run'}</Btn>
      <Btn tone="white" depth={5} className="py-2.5 text-base" onClick={() => { setLog([]); setRun(null) }}>Start over</Btn>
    </div>
  )
}
