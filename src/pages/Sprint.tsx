import { useCallback, useEffect, useState } from 'react'
import SurpriseRun, { type RunResult } from '../components/SurpriseRun'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { getData, setBest } from '../lib/storage'
import { completeDrill, needsReview } from '../lib/play'
import { addMiss } from '../lib/srs'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { KIND_ORDER, KINDS, thin, type Clock, type Kind, type Mark, type SprintOp } from '../lib/sprint'

/** The only choice left to the player is the clock: every run uses all four operations and every kind of card. */
interface Settings { clock: Clock }
const KEY = 'mathme:sprint'
const GHOST_KEY = 'mathme:sprint-ghost'
const DEFAULTS: Settings = { clock: 60 }
const CLOCKS: readonly Clock[] = [60, 120, 'bank']
const loadSettings = (): Settings => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>
    return CLOCKS.includes(saved.clock as Clock) ? { clock: saved.clock as Clock } : DEFAULTS
  } catch { return DEFAULTS }
}
const OPS_ALL: SprintOp[] = ['add', 'sub', 'mul', 'div']

/** Your best run per clock, kept as points over time so the next run can race it. Stored beside the main record, like the settings. */
const loadGhosts = (): Record<string, Mark[]> => { try { return JSON.parse(localStorage.getItem(GHOST_KEY) ?? '{}') } catch { return {} } }
const saveGhost = (key: string, trail: Mark[]) => {
  try { localStorage.setItem(GHOST_KEY, JSON.stringify({ ...loadGhosts(), [key]: thin(trail.map(m => ({ t: Math.round(m.t), p: m.p }))) })) } catch { /* storage full: the ghost is a nice-to-have */ }
}

const KIND_EXAMPLE: Record<Kind, string> = {
  calc: '47 + 6, typed in',
  missing: '7 × ? = 56',
  tf: 'Is 8 × 7 = 54? Tap true or false',
  bigger: 'Tap the bigger of two close sums',
  flash: 'The sum shows for a moment, then hides',
  boss: 'Two steps, worth 3 times the points',
  sign: '6 ? 4 = 24: tap + − × or ÷',
  parity: 'Is 47 × 23 + 18 odd or even? No need to work it out',
  last: 'The last digit of 47 × 23: only 7 × 3 matters',
  estimate: '48 × 21 is closest to 800, 1000 or 1200?',
  chain: 'In a chain, ans is your last answer: ans + 7',
  which: 'Upside down: here is 42, tap the sum that makes it',
}

export default function Sprint() {
  const [s, setS] = useState<Settings>(loadSettings)
  const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup')
  const [out, setOut] = useState<{ r: RunResult; reward: Reward; isNew: boolean; prev?: number } | null>(null)
  const [run, setRun] = useState(0)
  useImmersive(phase !== 'setup')

  const save = (n: Settings) => { setS(n); localStorage.setItem(KEY, JSON.stringify(n)) }
  // Same record key as before the options were removed, so earlier bests and ghosts still count.
  const sKey = `sprint:surprise:${[...OPS_ALL].sort().join('+')}:${s.clock}:mix`
  const ghost = loadGhosts()[sKey] ?? null

  const start = () => { setRun(r => r + 1); setPhase('play') }
  // Each phase opens at the top. On a short phone the START button's focus scrolls the setup down, and without this the run would start scrolled with the clock off screen.
  useEffect(() => { window.scrollTo(0, 0) }, [phase, run])
  const done = useCallback((r: RunResult) => {
    const prev = getData().best[sKey]
    const isNew = r.points > 0 && setBest(sKey, r.points)
    if (isNew) saveGhost(sKey, r.trail)
    const reward = completeDrill('sprint', r, { score: r.points, tag: sKey, review: false })
    // Only plain typed sums go to the review deck: Review asks "what is …?", which a true-or-false card can't be.
    r.answers.forEach((a, i) => { if (r.review[i] && needsReview(a)) addMiss(a.problem) })
    setOut({ r, reward, isNew, prev })
    setPhase('done')
  }, [sKey])

  if (phase === 'play') return <SurpriseRun key={run} ops={OPS_ALL} clock={s.clock} mix ghost={ghost} onDone={done} />
  if (phase === 'done' && out) return <SprintResults {...out} onAgain={start} onSettings={() => setPhase('setup')} />

  const best = getData().best[sKey]
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Sprint" sub="Start easy. The sums climb with you, and you never know what the next card will be." />
      <Card className="space-y-5">
        <div>
          <div className="mb-2 font-display text-lg font-semibold">Clock</div>
          <Segmented<Clock> value={s.clock} onChange={v => save({ clock: v })} options={[{ v: 60, label: '1 min' }, { v: 120, label: '2 min' }, { v: 'bank', label: 'Time bank' }]} />
          <p className="mt-2 text-sm font-semibold text-muted">{s.clock === 'bank' ? 'Start with 30 seconds. Each right answer adds 2, each miss takes 5.' : 'A fixed countdown. It pauses while a missed answer is shown.'}</p>
        </div>
        <details className="rounded-2xl bg-soft p-3">
          <summary className="cursor-pointer font-display text-lg font-semibold">How it works</summary>
          <div className="mt-2 space-y-2 text-sm font-semibold text-body">
            <p>Everyone starts at level 1. Until your first miss, each quick right answer jumps a whole level, so you find your level in a few cards. After that it climbs a little when you're quick and drops when you miss.</p>
            <p>Each right answer scores its level (a level 6 sum is 6 points), times your combo.</p>
            <ul className="space-y-1">
              {KIND_ORDER.map(k => <li key={k}><span className="mr-2 rounded-md bg-lilac px-1.5 py-0.5 text-[11px] font-extrabold text-deep">{KINDS[k].name.toUpperCase()}</span>{KIND_EXAMPLE[k]}</li>)}
            </ul>
            <p>New kinds of card join as your level climbs. Every 7 to 10 cards a twist changes the rules for a few cards: a time rush, double points, a 3-second blitz, a chain where each sum starts from your last answer, or upside down, where you get the answer and find the sum.</p>
            <p>{ghost ? 'You race your best run with this clock, shown as ahead or behind.' : 'After your first score, you race your best run.'}</p>
          </div>
        </details>
      </Card>
      <div className="mt-3 text-center font-bold text-muted">
        Best with this clock: <span className="num text-ink">{best ?? '—'}</span>{best !== undefined && ' points'}
      </div>
      <Btn tone="mint" onClick={start} className="mt-4 w-full py-4 text-2xl" autoFocus>START</Btn>
    </div>
  )
}

/** The level you played at, card by card: climbs while you're quick and right, dips after a miss. */
function LevelLine({ trail }: { trail: RunResult['trail'] }) {
  const maxT = Math.max(trail.at(-1)?.t ?? 1, 1)
  const y = (l: number) => 86 - ((l - 1) / 9) * 80
  const d = trail.map((m, i) => `${i ? 'L' : 'M'}${((m.t / maxT) * 300).toFixed(1)},${y(m.l).toFixed(1)}`).join(' ')
  return (
    <svg viewBox="0 0 300 90" preserveAspectRatio="none" className="mt-1 h-24 w-full" role="img" aria-label="Your level through the run">
      {[1, 4, 7, 10].map(l => <line key={l} x1="0" x2="300" y1={y(l)} y2={y(l)} stroke="var(--color-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
      <path d={d} fill="none" stroke="var(--color-chart)" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function SprintResults({ r, reward, isNew, prev, onAgain, onSettings }: { r: RunResult; reward: Reward; isNew: boolean; prev?: number; onAgain: () => void; onSettings: () => void }) {
  const seen = r.answers.length, right = r.answers.filter(a => a.correct).length
  const mood = seen === 0 ? 'shrug' : isNew ? 'starstruck' : right / seen >= 0.75 ? 'party' : right / seen >= 0.5 ? 'proud' : 'encourage'
  const missed = r.answers.filter(a => !a.correct)
  return (
    <Celebrate best={isNew} over reward={reward} mood={mood} onAgain={onAgain}
      kicker={isNew ? (prev !== undefined ? 'NEW BEST · YOU BEAT YOUR BEST RUN' : 'FIRST SCORE') : 'SPRINT POINTS'}
      headline={r.points}
      sub={isNew ? (prev !== undefined ? `Your old best was ${prev}. Next time you race this run.` : 'Next run, you race this one.') : prev !== undefined ? `Your best is still ${prev}.` : 'Score a point and your next run races this one.'}
      tiles={<>
        <PopTile label="TOP LEVEL" tone="lilac">{Math.floor(r.peak)}</PopTile>
        <PopTile label="RIGHT" tone="mint">{right}/{seen}</PopTile>
        <PopTile label="BEST COMBO" tone="orange">{r.bestCombo}</PopTile>
      </>}>
      <div className="rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
        <div className="font-display text-lg font-semibold">Your level through the run</div>
        <LevelLine trail={r.trail} />
        <p className="text-sm font-semibold text-muted">It climbs while you're quick and right, and drops a little after a miss, so it ends near your level.</p>
      </div>
      {Object.keys(r.seen).length > 1 && (
        <div className="rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
          <div className="mb-1 font-display text-lg font-semibold">By kind of card</div>
          <table className="w-full text-base font-bold">
            <tbody>{KIND_ORDER.filter(k => r.seen[k]).map(k => <tr key={k} className="border-t border-line first:border-0"><td className="py-1">{KINDS[k].name}</td><td className="num py-1 text-right">{r.right[k] ?? 0} / {r.seen[k]}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      {missed.length > 0 && (
        <details className="rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
          <summary className="cursor-pointer font-display text-lg font-semibold">Missed ({missed.length})</summary>
          <ul className="mt-2 space-y-1">{missed.slice(0, 10).map((a, i) => <li key={i} className="num text-lg">{a.problem.text}</li>)}</ul>
        </details>
      )}
      <button type="button" onClick={onSettings} className="w-full rounded-xl py-2 font-extrabold text-muted hover:text-ink">Change clock</button>
    </Celebrate>
  )
}
