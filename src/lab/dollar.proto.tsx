import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Dollar Game: prototype (design stage only, see `.claude/commands/prototype-mode.md`).
 *
 * Dots joined by lines hold money, and some are in debt. Tapping a dot makes it give $1
 * along each of its lines. Get everyone to $0 or more in as few taps as par, or spot that
 * a board can't be done. The ideas to discover: a tap only moves money, so the total never
 * changes (a negative total can never be fixed), and the order of taps doesn't matter.
 *
 * Two looks, both phone-first and both tap-to-give:
 * - Villagers: each dot is a little character who frowns and sweats while in debt.
 * - Coins: plain coin piles; a red dashed hole is a dollar owed.
 *
 * Fake, self-contained logic below (no new src/lib module, no storage writes). When the
 * mode is built it moves to `src/lib/dollar.ts`; the same logic was already checked against
 * a brute-force search over real taps on 450 boards.
 */

type Level = 'Easy' | 'Medium' | 'Hard'
type Look = 'villagers' | 'coins'
type Board = { n: number; edges: [number, number][]; adj: number[][]; money: number[]; impossible: boolean; par: number; sigma: number[] }

// ---- Throwaway logic. Dot 0 is the centre, the rest sit on a ring; lines are ring edges or spokes, so none cross. ----
const RULES: Record<Level, { n: number; genus: [number, number]; par: [number, number]; impossible: number }> = {
  Easy: { n: 5, genus: [0, 1], par: [2, 4], impossible: 0 },
  Medium: { n: 6, genus: [2, 2], par: [3, 6], impossible: 0.25 },
  Hard: { n: 7, genus: [3, 3], par: [5, 9], impossible: 0.3 },
}
const int = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1))
const total = (m: number[]) => m.reduce((s, x) => s + x, 0)
const solved = (m: number[]) => m.every(x => x >= 0)
function layout(n: number): [number, number][] {
  const pts: [number, number][] = [[50, 49]]
  for (let i = 0; i < n - 1; i++) { const a = -Math.PI / 2 + (2 * Math.PI * i) / (n - 1); pts.push([50 + 34 * Math.cos(a), 49 + 34 * Math.sin(a)]) }
  return pts
}
/** A random spanning tree of the ring-and-spoke lines, plus `extra` more lines. */
function randomGraph(n: number, extra: number): [number, number][] {
  const cand: [number, number][] = []
  for (let i = 1; i < n; i++) cand.push([0, i], [i, (i % (n - 1)) + 1])
  for (let i = cand.length - 1; i > 0; i--) { const j = int(0, i); [cand[i], cand[j]] = [cand[j], cand[i]] }
  const parent = [...Array(n).keys()], find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])))
  const tree: [number, number][] = [], rest: [number, number][] = []
  for (const e of cand) { const a = find(e[0]), b = find(e[1]); if (a !== b) { parent[a] = b; tree.push(e) } else rest.push(e) }
  return [...tree, ...rest.slice(0, extra)].map(([a, b]) => (a < b ? [a, b] : [b, a]))
}
/** Dot v gives $1 along each of its lines (times < 0 runs it backwards). */
function tap(m: number[], adj: number[][], v: number, times = 1) {
  const out = m.slice(); out[v] -= adj[v].length * times
  for (const u of adj[v]) out[u] += times
  return out
}
/** Fewest taps to leave nobody in debt: the smallest tap count sigma >= 0 with money - L*sigma >= 0, by increasing sum. */
function solve(m: number[], adj: number[][], maxTaps = 18): { par: number; sigma: number[] } | null {
  if (total(m) < 0) return null
  const n = m.length, sigma = new Array<number>(n).fill(0)
  const ok = () => adj.every((nb, v) => m[v] - nb.length * sigma[v] + nb.reduce((s, u) => s + sigma[u], 0) >= 0)
  const fill = (v: number, left: number): boolean => {
    if (v === n - 1) { sigma[v] = left; return ok() }
    for (let k = 0; k <= left; k++) { sigma[v] = k; if (fill(v + 1, left - k)) return true }
    sigma[v] = 0; return false
  }
  for (let s = 0; s <= maxTaps; s++) if (fill(0, s)) return { par: s, sigma: sigma.slice() }
  return null
}
/** Winnable: scramble a debt-free board by running taps backwards. Impossible: scramble zeros, then take $1 or $2 away. */
function generate(level: Level, wantImpossible?: boolean): Board {
  const R = RULES[level], impossible = wantImpossible ?? Math.random() < R.impossible
  for (;;) {
    const g = int(R.genus[0], R.genus[1]), edges = randomGraph(R.n, g)
    const adj: number[][] = Array.from({ length: R.n }, () => [])
    for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a) }
    let m = new Array<number>(R.n).fill(0)
    for (let i = impossible ? 0 : g + int(0, 1); i > 0; i--) m[int(0, R.n - 1)]++
    for (let i = int(R.par[0], R.par[1] + 1); i > 0; i--) m = tap(m, adj, int(0, R.n - 1), -1)
    if (impossible) for (let i = int(1, 2); i > 0; i--) m[int(0, R.n - 1)]--
    if (m.some(x => Math.abs(x) > 9) || solved(m)) continue
    if (impossible) {
      const debts = m.filter(x => x < 0).length
      if (debts < 2 || debts > R.n - 2 || m.filter(x => x > 0).length < 2) continue
      return { n: R.n, edges, adj, money: m, impossible: true, par: 0, sigma: [] }
    }
    const s = solve(m, adj, R.par[1])
    if (s && s.par >= R.par[0]) return { n: R.n, edges, adj, money: m, impossible: false, ...s }
  }
}
const starsFor = (taps: number, par: number, cap: number) => Math.min(cap, taps <= par ? 3 : taps <= par + 2 ? 2 : 1)

// ---- Proposed new sounds, played locally until the mode is built (then they move into sfx) ----
let ctx: AudioContext | null = null
function tone(f: number, start: number, dur: number, type: OscillatorType, vol = 0.1, to?: number) {
  try {
    if (!getData().sound) return
    ctx ??= new AudioContext()
    const c = ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
    o.type = type; o.frequency.setValueAtTime(f, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
  } catch { /* no audio */ }
}
const dollarSfx = {
  /** Money leaves: a soft whoosh, lower the more lines it goes down. */
  give(k: number) { tone(540, 0, 0.09, 'sine', 0.08, 360 - k * 20) },
  /** A coin lands: a ding, a little higher for each coin in the same tap. */
  coin(i: number) { tone(1320 + i * 90, 0, 0.06, 'triangle', 0.05, 1760 + i * 90) },
  /** Someone slips into debt. */
  debt() { tone(300, 0, 0.2, 'sine', 0.1, 170) },
  /** Someone climbs out of debt. */
  free() { tone(880, 0, 0.07, 'triangle', 0.07); tone(1175, 0.07, 0.09, 'triangle', 0.07) },
}

const NAMES = ['Ada', 'Bo', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus']
const COLS = [['#7b61ff', '#4a2fc4'], ['#ff6b6b', '#d64545'], ['#6fd3ff', '#2a9fd6'], ['#22c493', '#138a66'], ['#ff9f43', '#d9761a'], ['#ff7ac6', '#d14b97'], ['#b4e05a', '#7ea82a']]
const RED = 'light-dark(#d64545,#ff8a8a)', RED_BG = 'light-dark(#ffe3e3,#4a1f33)'
const fmt = (x: number) => (x < 0 ? `−$${-x}` : `$${x}`)
const LOOKS: { v: Look; label: string }[] = [{ v: 'villagers', label: 'Villagers' }, { v: 'coins', label: 'Coins' }]
const intro = (look: Look) => look === 'villagers'
  ? 'Tap a friend to make them give $1 to everyone they’re linked to. Get everyone out of debt.'
  : 'Tap a pile to send $1 along each of its lines. Fill every red hole.'
type Flight = { id: number; from: number; to: number; i: number }
type Over = { how: 'won' | 'proved'; stars: number }

export default function DollarProto() {
  const reduce = useReducedMotion()
  const [look, setLook] = useState<Look>('villagers')
  const [level, setLevel] = useState<Level>('Easy')
  const [b, setB] = useState(() => generate('Easy'))
  const [money, setMoney] = useState(b.money)
  const [shown, setShown] = useState(b.money)
  const [log, setLog] = useState<number[]>([])
  const [hint, setHint] = useState(0)
  const [cap, setCap] = useState(3)
  const [nudge, setNudge] = useState<number | null>(null)
  const [over, setOver] = useState<Over | null>(null)
  const [flights, setFlights] = useState<Flight[]>([])
  const [pulse, setPulse] = useState<Record<number, number>>({})
  const [shake, setShake] = useState(0)
  const [say, setSay] = useState(intro('villagers'))
  const [pi, react] = usePi()
  const fid = useRef(0)
  const pts = layout(b.n)
  const R = RULES[level]

  const fresh = (lv: Level = level, imp?: boolean) => {
    const nb = generate(lv, imp)
    setLevel(lv); setB(nb); setMoney(nb.money); setShown(nb.money); setLog([]); setHint(0); setCap(3); setNudge(null); setOver(null); setFlights([]); setSay(intro(look))
  }
  const sync = (m: number[]) => { setFlights([]); setShown(m); setMoney(m); setNudge(null) }
  const replay = (seq: number[]) => seq.reduce((m, v) => tap(m, b.adj, v), b.money)

  const press = (v: number) => {
    if (over) return
    const before = money, after = tap(money, b.adj, v)
    setMoney(after); setLog(l => [...l, v]); if (nudge === v) setNudge(null)
    dollarSfx.give(b.adj[v].length); buzz(8)
    setPulse(p => ({ ...p, [v]: -(Math.abs(p[v] ?? 0) + 1) }))
    setShown(s => { const t = s.slice(); t[v] -= b.adj[v].length; return t })
    if (before[v] >= 0 && after[v] < 0) { window.setTimeout(dollarSfx.debt, 60); if (look === 'villagers') setSay(`${NAMES[v]} is in debt now!`) }
    if (reduce) { setShown(after); b.adj[v].forEach((_, i) => dollarSfx.coin(i)) }
    else setFlights(f => [...f, ...b.adj[v].map((u, i) => ({ id: ++fid.current, from: v, to: u, i }))])
    if (solved(after)) window.setTimeout(() => finish('won', log.length + 1), reduce ? 150 : 650)
  }
  const land = (fl: Flight) => {
    setFlights(f => f.filter(x => x.id !== fl.id))
    setShown(s => { const t = s.slice(); t[fl.to] += 1; if (t[fl.to] === 0) window.setTimeout(dollarSfx.free, 40); return t })
    setPulse(p => ({ ...p, [fl.to]: Math.abs(p[fl.to] ?? 0) + 1 }))
    dollarSfx.coin(fl.i)
  }
  const finish = (how: Over['how'], taps: number) => {
    sfx.win(); buzz(30); react('party')
    const stars = how === 'proved' ? cap : starsFor(taps, b.par, cap)
    setOver({ how, stars })
    setSay(how === 'proved' ? 'Spot on. That board could never be fixed.' : taps <= b.par ? 'Right on par. Everyone’s smiling!' : `Done! Par was ${b.par}. Can you match it?`)
  }
  const undo = () => { if (!log.length || over) return; const l = log.slice(0, -1); setLog(l); sync(replay(l)); setSay('Undone.') }
  const restart = () => { if (over) return; setLog([]); sync(b.money); setSay(intro(look)) }
  const doHint = () => {
    if (over) return
    setCap(c => Math.min(c, 2)); setHint(h => h + 1)
    if (hint === 0) { react('aha'); return setSay(`Add up all the money: ${fmt(total(money))}. A tap only moves money around, so the total never changes.`) }
    react('encourage')
    if (b.impossible) return setSay(`The total is ${fmt(total(money))}. Could everyone have $0 or more with that much in total?`)
    const s = solve(money, b.adj)
    const opts = s ? s.sigma.flatMap((k, v) => (k ? [v] : [])) : []
    const v = opts.length ? opts[int(0, opts.length - 1)] : null
    setNudge(v); setSay(v == null ? 'Hmm, try undoing a few taps.' : `Try tapping ${look === 'villagers' ? NAMES[v] : 'the ringed pile'}.`)
  }
  const cant = () => {
    if (over) return
    if (b.impossible) return finish('proved', log.length)
    setCap(1); sfx.wrong(); buzz(60); react('oops'); setShake(k => k + 1)
    setSay('This one can be done! Keep going. (A wrong “can’t” drops this board to 1 star.)')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[1-7]$/.test(e.key) && +e.key <= b.n) press(+e.key - 1)
      else if (e.key === 'z' || e.key === 'Z') undo()
      else if (e.key === 'h' || e.key === 'H') doHint()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const debts = money.filter(x => x < 0).length
  const perDot = b.money.map((_, v) => log.filter(x => x === v).length)
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Dollar Game (prototype)" sub="Tap a dot to give $1 along each of its lines. Get everyone out of debt." back="/lab" />
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Segmented value={look} onChange={v => { setLook(v); setSay(intro(v)) }} options={LOOKS} />
        <Segmented value={level} onChange={v => fresh(v)} options={(['Easy', 'Medium', 'Hard'] as Level[]).map(v => ({ v, label: v }))} />
      </div>
      <p className="mb-2 text-sm font-semibold text-muted">Par {R.par[0]}–{R.par[1]} taps · {R.impossible ? 'some can’t be done' : 'always possible'}</p>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Card className="!py-2"><div className="num font-display text-2xl font-bold">{log.length}</div><div className="text-xs text-muted">taps</div></Card>
        <Card className="!py-2"><div className={`num font-display text-2xl font-bold ${debts ? 'text-bad' : 'text-mint-d'}`}>{debts}</div><div className="text-xs text-muted">in debt</div></Card>
        <Card className="!py-2"><div className="num font-display text-2xl font-bold">{hint || over ? fmt(total(money)) : '?'}</div><div className="text-xs text-muted">total money</div></Card>
      </div>
      <div className="my-3 flex items-center gap-3">
        <Mascot {...pi} size={64} />
        <p className="rounded-2xl bg-soft px-3 py-2 text-[15px] font-semibold" aria-live="polite">{say}</p>
      </div>

      <motion.div key={shake} animate={shake && !reduce ? { x: [0, -6, 6, -6, 6, 0] } : undefined} transition={{ duration: 0.4 }}
        className="mx-auto w-full max-w-[440px] rounded-3xl bg-card p-1.5 shadow-[0_6px_0_var(--color-side)]" style={{ touchAction: 'manipulation', userSelect: 'none' }}>
        <svg viewBox="0 -1 100 104" className="block h-auto w-full overflow-visible" role="group" aria-label="Board">
          {b.edges.map(([u, v]) => <line key={`${u}-${v}`} x1={pts[u][0]} y1={pts[u][1]} x2={pts[v][0]} y2={pts[v][1]} stroke="var(--color-line)" strokeWidth={1.8} strokeLinecap="round" />)}
          {flights.map(fl => {
            const [x1, y1] = pts[fl.from], [x2, y2] = pts[fl.to]
            const mx = (x1 + x2) / 2 + (y2 - y1) * 0.12, my = (y1 + y2) / 2 - (x2 - x1) * 0.12 - 3
            return (
              <motion.g key={fl.id} initial={{ x: x1, y: y1, scale: 0.4 }} animate={{ x: [x1, mx, x2], y: [y1, my, y2], scale: [0.4, 1.15, 0.7] }}
                transition={{ duration: 0.42, delay: fl.i * 0.045, ease: [0.4, 0, 0.3, 1] }} onAnimationComplete={() => land(fl)}>
                <circle r={2.8} fill="#ffc83d" stroke="#d99a00" strokeWidth={0.6} />
                <text textAnchor="middle" dominantBaseline="central" fontSize={3.4} fontWeight={700} fill="#8a5a00" className="font-display">$</text>
              </motion.g>
            )
          })}
          {pts.map(([x, y], v) => {
            const m = shown[v], sad = m < 0, p = pulse[v] ?? 0
            return (
              <g key={v} transform={`translate(${x} ${y})`} role="button" tabIndex={0} className="cursor-pointer outline-none"
                aria-label={`${look === 'villagers' ? NAMES[v] : `Pile ${v + 1}`}: ${sad ? `owes $${-m}` : `has $${m}`}`}
                onPointerDown={e => { e.preventDefault(); press(v) }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(v) } }}>
                {nudge === v && <circle r={11.5} fill="none" stroke="#ffc83d" strokeWidth={1.6} strokeDasharray="3 2" />}
                <motion.g key={p} initial={reduce ? false : { scale: p < 0 ? 0.84 : 1.12, y: p > 0 ? -1.5 : 0 }} animate={over && !reduce ? { y: [0, -4, 0, -4, 0] } : { scale: 1, y: 0 }}
                  transition={over ? { duration: 1, delay: v * 0.06 } : { type: 'spring', stiffness: 600, damping: 14 }}>
                  {look === 'villagers' ? <Villager v={v} m={m} /> : <Pile m={m} />}
                </motion.g>
                {look === 'villagers' && <text y={-10.6} textAnchor="middle" fontSize={3.6} fontWeight={600} fill="var(--color-muted)" className="font-display">{NAMES[v]}</text>}
                <g transform="translate(0 12.2)">
                  <rect x={-6.5} y={-3.3} width={13} height={6.6} rx={3.3} fill={sad ? RED_BG : 'var(--color-card)'} stroke={sad ? RED : 'var(--color-line)'} strokeWidth={0.5} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={5.4} fontWeight={700} fill={sad ? RED : 'var(--color-ink)'} className="font-display">{fmt(m)}</text>
                </g>
              </g>
            )
          })}
        </svg>
      </motion.div>

      {over
        ? <Card className="mt-4">
            <div className="text-3xl tracking-widest text-[#d99a00]">{[1, 2, 3].map(k => <span key={k} className={k <= over.stars ? '' : 'text-line'}>★</span>)}</div>
            {over.how === 'proved'
              ? <>
                  <h2 className="font-display text-2xl font-bold">Right, it can’t be done!</h2>
                  <p className="mt-2"><b>Why?</b> Add up all the money:</p>
                  <p className="font-display text-xl font-bold">{b.money.map((x, i) => <span key={i} style={{ color: x < 0 ? RED : undefined }}>{i ? (x < 0 ? ` − ${-x}` : ` + ${x}`) : x}</span>)} = <span style={{ color: RED }}>{fmt(total(b.money))}</span></p>
                  <p className="mt-1">Each tap moves $1 from one dot to another, so the total never changes. If nobody were in debt, the total would be $0 or more. It’s stuck at {fmt(total(b.money))}, so somebody is always in debt.</p>
                </>
              : <>
                  <h2 className="font-display text-2xl font-bold">Nobody’s in debt! {log.length} taps, par {b.par}</h2>
                  <p className="mt-2"><b>Does the order of taps matter?</b> No. Your taps were:</p>
                  <div className="my-1.5 flex flex-wrap gap-1.5">{perDot.map((k, v) => k ? <span key={v} className="rounded-full bg-soft px-2.5 py-0.5 font-display font-semibold">{look === 'villagers' ? NAMES[v] : `${fmt(b.money[v])} pile`} × {k}</span> : null)}</div>
                  <p>Each tap just adds $1 here and takes $1 there, so the same taps in any order end on the same board. All that counts is how many times each dot gives.</p>
                </>}
            <div className="mt-3 flex gap-2"><Btn tone="violet" className="flex-1" onClick={() => fresh()}>Next board</Btn></div>
          </Card>
        : <div className="mt-4 grid grid-cols-6 gap-2">
            <Btn tone="white" className="col-span-2 !px-2 !text-base" onClick={undo} disabled={!log.length}>Undo</Btn>
            <Btn tone="white" className="col-span-2 !px-2 !text-base" onClick={restart} disabled={!log.length}>Reset</Btn>
            <Btn tone="sun" className="col-span-2 !px-2 !text-base" onClick={doHint}>Hint</Btn>
            {R.impossible > 0 && <Btn tone="coral" className="col-span-3 !px-2 !text-base" onClick={cant}>Can’t be done</Btn>}
            <Btn tone="violet" className={`${R.impossible > 0 ? 'col-span-3' : 'col-span-6'} !px-2 !text-base`} onClick={() => fresh()}>New board</Btn>
          </div>}

      <Card className="mt-6">
        <p className="font-display text-lg font-bold">Feedback moments</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => { if (b.impossible) return; const seq = b.sigma.flatMap((k, v) => Array<number>(k).fill(v)); setLog(seq); sync(replay(seq)); finish('won', seq.length) }}>Finish at par</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => fresh(level === 'Easy' ? 'Medium' : level, true)}>Can’t-be-done board</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => dollarSfx.give(3)}>Give</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => [0, 1, 2].forEach(i => window.setTimeout(() => dollarSfx.coin(i), i * 45))}>Coins land</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => dollarSfx.debt()}>Into debt</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => dollarSfx.free()}>Out of debt</Btn>
        </div>
        <p className="mt-3 text-sm text-muted">Keys: 1 to 7 tap a dot, Z undoes, H gives a hint. A hint caps the board at 2 stars; a wrong “can’t be done” caps it at 1.</p>
      </Card>
    </div>
  )
}

function Villager({ v, m }: { v: number; m: number }) {
  const [c, d] = COLS[v], sad = m < 0
  const mouth = sad ? 'M-2.8 4 Q0 1.6 2.8 4' : m === 0 ? 'M-2.2 3 H2.2' : m >= 3 ? 'M-3.4 1.8 Q0 6 3.4 1.8 Z' : 'M-3 2.2 Q0 5 3 2.2'
  return (
    <g>
      <circle r={8.6} cy={0.9} fill={d} />
      <circle r={8.6} fill={c} />
      <circle r={3} cx={-3.6} cy={-3.4} fill="#fff" opacity={0.25} />
      {sad && <><line x1={-4.6} y1={-4.4} x2={-2} y2={-3.4} stroke="#2a1f5c" strokeWidth={0.7} strokeLinecap="round" /><line x1={4.6} y1={-4.4} x2={2} y2={-3.4} stroke="#2a1f5c" strokeWidth={0.7} strokeLinecap="round" /></>}
      <circle r={1.15} cx={-3} cy={-1.4} fill="#2a1f5c" />
      <circle r={1.15} cx={3} cy={-1.4} fill="#2a1f5c" />
      <path d={mouth} fill={m >= 3 ? '#2a1f5c' : 'none'} stroke="#2a1f5c" strokeWidth={0.9} strokeLinecap="round" />
      {sad && <path d="M6.4 -7 q1.6 2.4 0 3.2 q-1.6 -.8 0 -3.2z" fill="#6fd3ff" />}
    </g>
  )
}
function Pile({ m }: { m: number }) {
  const sad = m < 0
  return (
    <g>
      <circle r={8.6} fill={sad ? RED_BG : 'var(--color-soft)'} stroke={sad ? RED : 'var(--color-line)'} strokeWidth={0.6} strokeDasharray={sad ? '2 1.2' : undefined} />
      {Array.from({ length: Math.min(Math.abs(m), 6) }, (_, i) => sad
        ? <ellipse key={i} cy={3.2 - i * 2} rx={5} ry={1.9} fill="none" stroke={RED} strokeWidth={0.6} strokeDasharray="1.2 .8" />
        : <ellipse key={i} cy={3.2 - i * 2} rx={5} ry={1.9} fill="#ffc83d" stroke="#d99a00" strokeWidth={0.5} />)}
    </g>
  )
}
