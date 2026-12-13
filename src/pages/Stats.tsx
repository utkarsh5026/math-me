import { useRef, useState } from 'react'
import { Activity, Bars, LineChart } from '../components/Charts'
import { Btn, Card, PageTitle, Segmented, Tile } from '../components/ui'
import { OPS } from '../lib/problems'
import { exportData, importData, resetAll, streak, useData, type OpStat } from '../lib/storage'
import { formatMs } from '../lib/dates'
import { setThemePref, useThemePref, type ThemePref } from '../lib/theme'
import { afterImport, cloudEnabled, continueWithGoogle, dismissNotice, inAppBrowser, resetCloud, signInWithGoogle, signOut, useAccount, useCloudStatus, type CloudStatus } from '../lib/supabase'
import { puzzleStats, puzzleTotals, type PuzzleStat } from '../lib/puzzleStats'
import { PUZZLES } from '../components/games'
import { Icon } from '../components/icons'
import { PALETTE } from '../components/ui'

const MODE_LABEL: Record<string, string> = { sprint: 'Sprint', survival: 'Survival', zen: 'Adaptive', daily: 'Daily', trick: 'Trick', review: 'Review', compare: 'Compare', target: 'Make 24', memory: 'Digit span', slide: 'Slide', glow: 'Glow', sumtrail: 'Sum Trail', pour: 'Pour', nim: 'Nim' }

export default function Stats() {
  const d = useData()
  const { account } = useAccount()
  const themePref = useThemePref()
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
    try { importData(await f.text()); afterImport(); alert('Backup restored.') } catch (e) { alert(`Could not import: ${(e as Error).message}`) }
  }

  return (
    <div>
      <PageTitle title="Your progress" back={false} sub={cloudEnabled ? 'Saved in this browser and backed up privately. No sign-up needed.' : 'Everything is saved in this browser. No account needed.'} />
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

      {cloudEnabled && <CloudCard />}

      <Card className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="font-semibold text-muted">Back up your progress or move it to another device.</div>
        <div className="flex gap-2">
          <Btn tone="white" depth={4} className="text-base" onClick={download}>Export</Btn>
          <Btn tone="white" depth={4} className="text-base" onClick={() => fileRef.current?.click()}>Import</Btn>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={e => e.target.files?.[0] && upload(e.target.files[0])} />
          <Btn tone="coral" depth={4} className="text-base" onClick={() => { if (confirm(account.kind === 'member' ? 'Erase all progress, on every device signed in to this account? This cannot be undone.' : 'Erase all progress? This cannot be undone.')) { resetAll(); resetCloud() } }}>Reset</Btn>
        </div>
      </Card>
    </div>
  )
}

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function cloudLine(s: CloudStatus): { dot: string; text: string } {
  const since = 'last' in s && s.last ? ` Last backup ${ago(s.last)}.` : ''
  switch (s.kind) {
    case 'synced': return { dot: 'bg-mint-d', text: `Backed up ${ago(s.last)}.` }
    case 'syncing': return { dot: 'bg-sky-d animate-pulse', text: `Backing up…${since}` }
    case 'offline': return { dot: 'bg-lilac-d', text: `Offline. Progress is safe in this browser and backs up when you reconnect.${since}` }
    case 'error': return { dot: 'bg-bad', text: `Backup paused: ${s.message}. Progress is safe in this browser.${since}` }
    default: return { dot: 'bg-lilac-d', text: 'Starting…' }
  }
}

function CloudCard() {
  const { dot, text } = cloudLine(useCloudStatus())
  const { account, notice } = useAccount()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const go = (fn: () => Promise<void>) => async () => {
    setBusy(true); setProblem(null)
    try { await fn() } catch (e) { setProblem((e as Error).message) } finally { setBusy(false) }
  }
  const taken = notice?.code === 'identity_already_exists'

  return (
    <Card className="mt-4">
      <h2 className="font-display text-xl font-bold">Cloud backup</h2>
      <p className="mt-1 flex items-start gap-2 font-semibold text-muted" role="status" aria-live="polite">
        <span className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} aria-hidden />{text}
      </p>

      {account.kind === 'member' ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="font-semibold">Signed in as <span className="font-bold">{account.name ?? account.email ?? 'your Google account'}</span>
            {account.name && account.email && <span className="block text-sm text-muted">{account.email}</span>}
            <span className="block text-sm text-muted">Your progress follows you to any device you sign in on.</span></p>
          <Btn tone="white" depth={4} className="text-base" disabled={busy} onClick={go(signOut)}>Sign out</Btn>
        </div>
      ) : (
        <div className="mt-3">
          {taken ? (
            <div className="rounded-2xl bg-soft p-3">
              <p className="font-semibold">That Google account already has MathMe progress.</p>
              <p className="text-sm font-semibold text-muted">Sign in to it and what you've played here is added to it. Nothing is lost.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <GoogleBtn label="Sign in and combine" disabled={busy} onClick={go(signInWithGoogle)} />
                <Btn tone="white" depth={4} className="text-base" onClick={dismissNotice}>Not now</Btn>
              </div>
            </div>
          ) : inAppBrowser ? (
            <p className="font-semibold text-muted">To sign in, open MathMe in your phone's browser (Chrome or Safari). Google doesn't allow signing in inside other apps.</p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-muted">Saved to a private account made for this browser. Sign in to keep it and play on other devices. Under 13? Ask a grown-up.</p>
              <GoogleBtn label="Continue with Google" disabled={busy} onClick={go(continueWithGoogle)} />
            </div>
          )}
          {notice && !taken && <p className="mt-2 text-sm font-semibold text-bad">{notice.code === 'google_off' ? notice.message : `Sign-in didn't finish: ${notice.message}`}</p>}
        </div>
      )}
      {problem && <p className="mt-2 text-sm font-semibold text-bad">{problem}</p>}
    </Card>
  )
}

/** Google's sign-in button: their "G" on a plain button, as their branding guidelines ask. */
function GoogleBtn({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <Btn tone="white" depth={4} className="flex items-center gap-2 text-base" disabled={disabled} onClick={onClick}>
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
      {label}
    </Btn>
  )
}

/** One puzzle's progress: solves, then the facts that puzzle has (par, stars, proofs, a best). */
function PuzzleRow({ p }: { p: PuzzleStat }) {
  const g = PUZZLES.find(x => x.mode === p.mode)!
  const [face, side, text] = PALETTE[g.tone]
  const chips: string[] = []
  if (p.par?.of) chips.push(`${p.par.hit}/${p.par.of} at par`)
  if (p.stars?.got) chips.push(`★ ${p.stars.got}/${p.stars.max}`)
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
        <div className="text-[11px] font-extrabold tracking-wider text-muted">{p.mode === 'sumtrail' ? 'TRAILS' : p.mode === 'nim' ? 'WINS' : 'SOLVED'}</div>
      </div>
    </li>
  )
}
