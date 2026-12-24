import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, Bars, LineChart } from '../components/Charts'
import { Btn, Card, PageTitle, Segmented, Tile } from '../components/ui'
import { OPS } from '../lib/problems'
import { exportData, importData, resetAll, streak, useData, type OpStat } from '../lib/storage'
import { formatMs } from '../lib/dates'
import { accountsOn, eraseEverywhere, useAccount } from '../lib/account'
import { setThemePref, useThemePref, type ThemePref } from '../lib/theme'
import { puzzleStats, puzzleTotals, type PuzzleStat } from '../lib/puzzleStats'
import { ALL_PUZZLES } from '../components/games'
import { Icon } from '../components/icons'
import { sfx } from '../lib/sound'
import { PALETTE } from '../components/ui'

const MODE_LABEL: Record<string, string> = { sprint: 'Sprint', survival: 'Survival', zen: 'Adaptive', daily: 'Daily', trick: 'Trick', review: 'Review', compare: 'Compare', target: 'Make 24', memory: 'Digit span', slide: 'Slide', glow: 'Glow', sumtrail: 'Sum Trail', pour: 'Pour', nim: 'Nim', hex: 'Hex', cut: 'Cut', onelie: 'One Lie', balance: 'Balance', dots: 'Dots', roll: 'Roll', pancakes: 'Pancakes', robots: 'Robots', dollar: 'Dollar Game', code: 'Code', wrap: 'Wrap', mines: 'Mines', liars: 'Liars', loop: 'Loop', bridges: 'Bridges', ladder: 'Ladder', hive: 'Hive', fillin: 'Fill-in', trace: 'Trace', wordsquare: 'Word square', curtain: 'Curtain', pattern: 'Pattern', chime: 'Chime', untangle: 'Untangle', keys: 'Keys', fold: 'Fold', traffic: 'Traffic', pop: 'Pop', gates: 'Gate Runner', checkout: 'Checkout', shop: 'Shopkeeper', boss: 'Boss Battle', picheats: 'Pi cheats', dominoes: 'Dominoes', groups: 'Groups', compass: 'Compass', beat: 'Beat Tables', cipher: 'Cipher', gears: 'Gears', deckrun: 'Deck Run', chaser: 'Chaser', rule: 'Rule', cryptic: 'Cryptic', pastme: 'Past Me', achoo: 'Achoo' }

export default function Stats() {
  const d = useData()
  const themePref = useThemePref()
  const signedIn = useAccount().status === 'in'
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const fileRef = useRef<HTMLInputElement>(null)
  const ss = d.sessions

  const totalMs = ss.reduce((a, s) => a + s.durationMs, 0)
  const totalCorrect = ss.reduce((a, s) => a + s.correct, 0)
  const totalAttempted = ss.reduce((a, s) => a + s.attempted, 0)

  // Speed trend: correct answers per minute in sprints, so different durations compare fairly.
  const sprints = ss.filter(s => s.mode === 'sprint').slice(-40)
  const trend = sprints.map(s => ({
    x: new Date(s.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    y: s.correct / (s.durationMs / 60000),
    note: `${s.correct} correct in ${formatMs(s.durationMs)}`,
  }))

  const agg: Record<string, OpStat> = {}
  for (const s of ss) for (const [op, v] of Object.entries(s.perOp ?? {})) {
    const a = (agg[op] ??= { n: 0, correct: 0, totalMs: 0 })
    a.n += v!.n; a.correct += v!.correct; a.totalMs += v!.totalMs
  }
  const opRows = OPS.filter(o => agg[o.id]?.correct).map(o => {
    const a = agg[o.id]
    return { label: o.label, value: a.totalMs / a.correct, acc: a.correct / a.n, n: a.n }
  })

  const puzzles = puzzleStats(d)
  const totals = puzzleTotals(puzzles)

  const counts: Record<string, number> = {}
  ss.forEach(s => { counts[s.day] = (counts[s.day] ?? 0) + 1 })

  const download = () => {
    const blob = new Blob([exportData()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `mathme-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const upload = async (f: File) => {
    try { importData(await f.text()); alert('Backup restored.') } catch (e) { alert(`Could not import: ${(e as Error).message}`) }
  }

  const reset = async () => {
    if (!signedIn) { if (confirm('Erase all progress? This cannot be undone.')) resetAll(); return }
    if (confirm('Erase all progress on every device you use? This cannot be undone.') && !(await eraseEverywhere())) alert('Nothing was erased: the server can’t be reached. Try again when you’re online.')
  }

  return (
    <div>
      <PageTitle title="Your progress" back={false} sub={signedIn ? 'Saved to your account, and on every device you sign in on.' : 'Everything is saved in this browser. No account needed.'} />
      {accountsOn && <AccountCard signedIn={signedIn} />}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="STREAK" tone="orange">{streak(ss)}d</Tile>
        <Tile label="SOLVED" tone="sky">{totals.solves}</Tile>
        <Tile label="AT PAR" tone="mint">{totals.parOf ? `${Math.round((totals.parHit / totals.parOf) * 100)}%` : '—'}</Tile>
        <Tile label="PROVED" tone="lilac">{totals.proved}</Tile>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <h2 className="font-display text-xl font-bold">Puzzles</h2>
          <p className="text-sm font-semibold text-muted">Par is the fewest moves possible, worked out exactly. Proved counts boards you rightly called impossible.</p>
          <ul className="mt-3 flex flex-col gap-2.5">
            {puzzles.map(p => <PuzzleRow key={p.mode} p={p} />)}
          </ul>
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="font-display text-xl font-bold">Activity</h2>
          <p className="mb-3 text-sm font-semibold text-muted">Games per day · {ss.length} in all · {formatMs(totalMs)} played</p>
          <Activity counts={counts} />
        </Card>
      </div>

      <h2 className="mt-8 font-display text-2xl font-bold">Training</h2>
      <p className="font-semibold text-muted">Mental-math warm-ups · {totalAttempted ? `${Math.round((totalCorrect / totalAttempted) * 100)}% of answers right` : 'no answers yet'}</p>

      <Card className="mt-3">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold">Sprint speed</h2>
            <p className="text-sm font-semibold text-muted">Correct answers per minute, last {trend.length || 0} sprints</p>
          </div>
          <Segmented value={view} onChange={setView} options={[{ v: 'chart', label: 'Chart' }, { v: 'table', label: 'Table' }]} />
        </div>
        {view === 'chart' ? <LineChart points={trend} format={v => v.toFixed(1)} label="Sprint correct answers per minute over time" /> : (
          <div className="max-h-56 overflow-auto text-sm">
            <table className="w-full"><thead className="text-left text-sm font-bold text-muted"><tr><th className="py-1">Date</th><th>Per min</th><th>Detail</th></tr></thead>
              <tbody className="num">{trend.map((p, i) => <tr key={i} className="border-t border-line"><td className="py-1">{p.x}</td><td>{p.y.toFixed(1)}</td><td className="text-muted">{p.note}</td></tr>)}</tbody></table>
          </div>
        )}
      </Card>

      <Card className="mt-4">
        <h2 className="font-display text-xl font-bold">Average time per correct answer</h2>
        <p className="mb-4 text-sm font-semibold text-muted">Across Sprint, Adaptive and Daily. Your slowest operation is the one worth practising. Hover a bar for accuracy.</p>
        {opRows.length ? <Bars rows={opRows.map(r => ({ label: r.label, value: r.value, note: `${Math.round(r.acc * 100)}% accuracy over ${r.n} problems` }))} format={formatMs} />
          : <p className="font-semibold text-muted">No data yet. Play a Sprint!</p>}
      </Card>

      <Card className="mt-4">
        <h2 className="font-display text-xl font-bold">Recent sessions</h2>
        {ss.length ? (
          <ul className="mt-2 divide-y-2 divide-line font-semibold">
            {ss.slice(-12).reverse().map((s, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2">
                <span className="w-24 shrink-0 font-display font-semibold">{MODE_LABEL[s.mode]}</span>
                <span className="num flex-1 text-muted">{s.correct}/{s.attempted} · {formatMs(s.durationMs)}</span>
                <span className="text-sm font-semibold text-muted">{new Date(s.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 font-semibold text-muted">No games yet.</p>}
      </Card>

      <Card className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Appearance</h2>
          <p className="text-sm font-semibold text-muted">System follows your device's light or dark setting.</p>
        </div>
        <Segmented<ThemePref> value={themePref} onChange={setThemePref}
          options={[{ v: 'system', label: 'System' }, { v: 'light', label: 'Light' }, { v: 'dark', label: 'Dark' }]} />
      </Card>

      <Card className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="font-semibold text-muted">{signedIn ? 'Keep a copy of your progress, or start over.' : 'Back up your progress or move it to another device.'}</div>
        <div className="flex gap-2">
          <Btn tone="white" depth={4} className="text-base" onClick={download}>Export</Btn>
          {/* Signed in, the account is the backup: loading an old file over it would take XP away on every device. */}
          {!signedIn && <Btn tone="white" depth={4} className="text-base" onClick={() => fileRef.current?.click()}>Import</Btn>}
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={e => e.target.files?.[0] && upload(e.target.files[0])} />
          <Btn tone="coral" depth={4} className="text-base" onClick={reset}>Reset</Btn>
        </div>
      </Card>
    </div>
  )
}

/** The way in to an account: an offer for a guest, a quiet status for a player who has one. */
function AccountCard({ signedIn }: { signedIn: boolean }) {
  return (
    <Link to="/account" onClick={() => sfx.tap()} className="mb-4 flex items-center gap-3 rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-mint text-deep"><Icon name={signedIn ? 'check' : 'swap'} size={24} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-bold leading-tight">{signedIn ? 'Your account' : 'Play on all your devices'}</span>
        <span className="block text-sm font-semibold text-muted">{signedIn ? 'See if everything is saved, or sign out.' : 'Sign in with your email and your progress follows you.'}</span>
      </span>
      <span className="rotate-180 text-muted"><Icon name="back" size={20} /></span>
    </Link>
  )
}

/** One puzzle's progress: solves, then the facts that puzzle has (par, proofs, a best). */
function PuzzleRow({ p }: { p: PuzzleStat }) {
  const g = ALL_PUZZLES.find(x => x.mode === p.mode)!
  const [face, side, text] = PALETTE[g.tone]
  const chips: string[] = []
  if (p.par?.of) chips.push(`${p.par.hit}/${p.par.of} at par`)
  if (p.proved) chips.push(`${p.proved} proved`)
  p.notes.forEach(n => chips.push(`${n.label}: ${n.text}`))
  return (
    <li className="flex items-center gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl" style={{ background: face, color: text, boxShadow: `0 3px 0 ${side}` }}><Icon name={g.icon} size={24} /></span>
      <div className="min-w-0 flex-1">
        <div className="font-display text-lg font-bold leading-tight">{g.title}</div>
        <div className="mt-0.5 flex flex-wrap gap-1.5">
          {chips.length ? chips.map(c => <span key={c} className="num rounded-full bg-soft px-2 py-0.5 text-xs font-bold text-muted">{c}</span>)
            : <span className="text-xs font-bold text-muted">Not solved yet</span>}
        </div>
      </div>
      <div className="text-right">
        <div className="num font-display text-2xl font-bold leading-none">{p.solves}</div>
        <div className="text-[11px] font-extrabold tracking-wider text-muted">{p.mode === 'sumtrail' ? 'TRAILS' : p.mode === 'nim' || p.mode === 'hex' || p.mode === 'cut' ? 'WINS' : p.mode === 'balance' ? 'FOUND' : 'SOLVED'}</div>
      </div>
    </li>
  )
}
