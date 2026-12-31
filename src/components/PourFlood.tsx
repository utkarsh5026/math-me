import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Btn, Card, PageTitle } from './ui'
import { LevelBar } from './PuzzleKit'
import Celebrate, { PopTile } from './Celebrate'
import FloodHowTo from './FloodHowTo'
import { HowToBtn } from './HowTo'
import PourStage, { cannot } from './PourStage'
import type { Pour, PourShow, Tell } from './pourShow'
import { capsOf, gcdOf, hasTarget, par, RULES, solve, step, targetOf, type Board } from '../lib/pour'
import { bails, clear, drip, drowned, dry, FLOOD_KEY, floodStars, newRun, NOSE, stormy, wrong, type Flood } from '../lib/pourFlood'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { loadPref, savePref } from '../lib/onboarding'
import { completeOther } from '../lib/play'
import { getData, markTried, setBest } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Pour's Flood run (docs/hooks/pour.md, pour-5): the ordinary boards one after
 * another, with Pi in the cellar under the jugs. The rules live in
 * src/lib/pourFlood.ts; the cellar is part of the picture (pourShow.ts). The
 * score is how many boards were cleared before the water reached Pi's nose.
 */

/** The Flood run's How to play opens by itself the first time it is picked. */
const HOWTO_KEY = 'mathme:pour:flood:howto'

type End = null | 'won' | 'cant' | 'out'
interface Table { s: number[]; end: End }
const fresh = (b: Board): Table => ({ s: capsOf(b).map(() => 0), end: null })
const cellarOf = (f: Flood) => ({ used: f.used, size: f.now.bucket, water: f.water, nose: NOSE })
/** Why a board can't be done, in a line. */
const why = (b: Board) => { const g = gcdOf(capsOf(b)); return `${b.length === 4 ? 'All three' : 'Both'} jugs go up in ${g}s, so ${targetOf(b)} L never comes.` }
const boards = (n: number) => `${n} ${n === 1 ? 'board' : 'boards'}`

export default function PourFlood<P extends string>({ picks, onPick }: { picks: readonly P[]; onPick: (p: P) => void }) {
  const [round, setRound] = useState(0)
  const [help, setHelp] = useState(() => loadPref<number>(HOWTO_KEY, 0, [0, 1]) === 0)
  const again = () => setRound(r => r + 1)
  return <>
    <Run key={round} picks={picks} onPick={onPick} onAgain={again} held={help} onHelp={() => setHelp(true)} />
    <AnimatePresence>{help && <FloodHowTo onClose={() => { setHelp(false); savePref(HOWTO_KEY, 1) }} />}</AnimatePresence>
  </>
}

function Run<P extends string>({ picks, onPick, onAgain, onHelp, held }: { picks: readonly P[]; onPick: (p: P) => void; onAgain: () => void; onHelp: () => void; held: boolean }) {
  const [first] = useState(() => newRun(Math.random)), [before] = useState(() => getData().best[FLOOD_KEY] ?? 0)
  const [run, setRun] = useState(first), [v, setV] = useState(() => fresh(first.now.board))
  const [sel, setSel] = useState<number | null>(null), [msg, setMsg] = useState('')
  const [over, setOver] = useState<null | { reward: Reward; record: boolean }>(null)
  // The latest of everything, so a tap or a timer never acts on an old board.
  const live = useRef(v), flood = useRef(first), show = useRef<PourShow | null>(null), timers = useRef<number[]>([])
  const started = useRef<number | null>(null), paid = useRef(false)
  const put = (t: Table) => { live.current = t; setV(t) }
  const soak = (f: Flood) => { flood.current = f; setRun(f) }
  const later = (go: () => void, ms: number) => { timers.current.push(window.setTimeout(go, ms)) }

  /** Saves the run and pays what its boards are worth, once. */
  const pay = useCallback(() => {
    const f = flood.current
    if (paid.current) return null
    if (!f.cleared && !drowned(f)) return null
    paid.current = true
    const ms = started.current === null ? 0 : performance.now() - started.current
    return completeOther('pour', { correct: f.cleared, attempted: f.cleared + 1, durationMs: ms, score: f.cleared, xp: f.xp, tag: FLOOD_KEY })
  }, [])
  // Walking away keeps what the run has earned.
  useEffect(() => () => { timers.current.forEach(clearTimeout); pay() }, [pay])
  useImmersive((run.used > 0 || run.cleared > 0) && !over)

  const board = run.now.board, caps = capsOf(board), target = targetOf(board), storm = stormy(run)
  const start = useCallback((p: PourShow) => p.cellar(cellarOf(flood.current), 'now'), [])

  function next() {
    const f = clear(flood.current, Math.random), was = stormy(flood.current)
    soak(f); setBest(FLOOD_KEY, f.cleared); put(fresh(f.now.board)); setSel(null)
    setMsg(stormy(f) && !was ? "Storm! From here Pi can't bail any more." : '')
    show.current?.deal(capsOf(f.now.board)); show.current?.bucket(f.now.bucket)
    if (stormy(f) && !was) show.current?.weather(true)
  }
  const hear = (e: Tell) => {
    if (e.k === 'out') {
      const f = flood.current, reward = pay()
      if (reward) setOver({ reward, record: f.cleared > before })
      return
    }
    if (e.k !== 'win') return
    const f = flood.current, saved = bails(f), cant = live.current.end === 'cant'
    setMsg(cant ? `Right! ${why(f.now.board)}` : saved ? 'No spill! Pi bails a step out.' : dry(f) ? 'No spill!' : '')
    if (saved) later(() => show.current?.cellar({ ...cellarOf(f), water: f.water - 1 }, 'bail'), 350)
    later(next, cant ? 2600 : saved ? 1500 : 1050)
  }
  const finish = (end: 'won' | 'cant', t: Table) => { put({ ...t, end }); setSel(null); show.current?.win(end === 'cant' ? -1 : t.s.indexOf(target), floodStars(flood.current)) }
  function act(m: Pour): boolean {
    const t = live.current
    if (t.end || m.k === 'serve') return false
    const n = step(caps, t.s, m)
    if (!n) { show.current?.no(m.i); setSel(null); show.current?.select(null); setMsg(cannot(m)); return false }
    started.current ??= performance.now()
    const done = hasTarget(n, target), f = drip(flood.current, done)
    show.current?.play(m, n); setSel(null); setMsg(''); soak(f); show.current?.cellar(cellarOf(f), 'drip')
    if (drowned(f)) put({ s: n, end: 'out' })
    else if (done) finish('won', { ...t, s: n })
    else put({ ...t, s: n })
    return true
  }
  const claim = () => {
    const t = live.current, f0 = flood.current
    if (t.end || f0.claimed) return
    started.current ??= performance.now(); markTried('pour')
    if (par(board) === null) { finish('cant', t); return }
    const left = solve(caps, t.s, target)?.length, f = wrong(f0)
    sfx.wrong(); buzz(60); setMsg(left ? `It can be done, in ${left} more ${left === 1 ? 'move' : 'moves'}. In comes the water!` : 'It could be done. In comes the water!')
    soak(f); show.current?.cellar(cellarOf(f), 'rise')
    if (drowned(f)) { put({ ...t, end: 'out' }); setSel(null); show.current?.select(null) }
  }
  const tapJug = (i: number) => {
    if (live.current.end) return
    if (sel === null) { setSel(i); show.current?.select(i); setMsg('') } else if (sel === i) { setSel(null); show.current?.select(null) } else act({ k: 'pour', i: sel, j: i })
  }
  const station = (k: 'fill' | 'empty') => { if (sel !== null) act({ k, i: sel }); else if (!live.current.end) { sfx.wrong(); setMsg('Pick a jug first.') } }
  useEffect(() => {
    if (sel === null) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSel(null); show.current?.select(null) } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [sel])

  if (over) {
    const n = run.cleared, p = par(board)
    return <Celebrate over best={over.record} reward={over.reward} mood={over.record ? 'starstruck' : n >= 5 ? 'proud' : 'encourage'} party={over.record} kicker="POUR · FLOOD RUN"
      headline={`${boards(n)} cleared!`} sub={<>{over.record ? `Your best run yet${before ? `, up from ${before}` : ''}. ` : `Your best is ${before}. `}{p === null ? why(board) : `The last board takes ${p} moves.`}</>}
      onAgain={onAgain} againLabel="One more run"
      tiles={<>
        <PopTile label="BOARDS" tone="sun">{n}</PopTile>
        <PopTile label="BEST" tone="sky">{Math.max(before, n)}</PopTile>
        <PopTile label="LAST LEVEL" tone="orange">{run.now.level}</PopTile>
      </>} />
  }

  const can = RULES[run.now.level].impossible > 0, left = Math.max(0, run.now.bucket - run.used)
  return (
    <div className="mx-auto max-w-xl" onClick={e => { if (sel !== null && !(e.target as Element).closest('button, a, input')) { setSel(null); show.current?.select(null) } }}>
      <PageTitle title="Pour" sub="Board after board, before the water reaches Pi's nose." action={<HowToBtn onClick={onHelp} />} />
      <LevelBar levels={picks} level={'Flood' as P} onLevel={onPick} newLabel="New run" onNew={onAgain}
        info={<span className="whitespace-nowrap">{before ? `Best run: ${boards(before)}` : 'Your first run'}</span>} />
      <Card className="relative !p-3">
        <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
          <div className="rounded-2xl bg-sun px-3 py-1.5 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {target} L</div>
          <div className="flex items-center gap-2 text-sm font-extrabold text-muted">
            {storm && <span className="rounded-full bg-coral px-2 text-white">Storm</span>}
            <span>{run.now.level}</span><span>Board <b className="num font-display text-lg text-ink">{run.cleared + 1}</b></span>
          </div>
        </div>
        <PourStage show={show} caps={caps} s={v.s} sel={sel} off={!!v.end || held} held={held} cellar onStart={start} onTell={hear} onJug={tapJug} onStation={station} onMove={act} onHold={setSel}
          label={`Pi's bucket takes ${left} more ${left === 1 ? 'move' : 'moves'}. The water is ${run.water} of ${NOSE} steps up to Pi's nose.`} />
        <p className="mt-2.5 min-h-12 text-center font-bold leading-snug text-muted" aria-live="polite">
          {msg || (run.used === 0 && run.cleared === 0 ? 'Tap a jug, then the tap, the drain or the other jug. Or drag it there.' : left === 0 && !v.end ? 'The bucket is full. Every move floods the cellar now!' : '')}
        </p>
        {can && <Btn tone="coral" className="w-full" disabled={run.claimed || !!v.end || held} onClick={claim}>Can't be done</Btn>}
      </Card>
    </div>
  )
}
