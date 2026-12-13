import { Link } from 'react-router-dom'
import { streak, useData } from '../lib/storage'
import { dayKey, dayNumber } from '../lib/dates'
import { Stat } from '../components/ui'

const MODES = [
  { to: '/sprint', title: 'Sprint', desc: 'Answer as many as you can in 60 seconds. Pick operations and difficulty.', tag: 'Speed', icon: '⚡' },
  { to: '/zen', title: 'Adaptive', desc: 'Endless practice that gets harder when you are fast and easier when you slip.', tag: 'Flow', icon: '∞' },
  { to: '/daily', title: 'Daily challenge', desc: '20 problems, the same for everyone today. Beat your time.', tag: 'Daily', icon: '◷' },
  { to: '/review', title: 'Review weak spots', desc: 'Spaced repetition of problems you missed or answered slowly.', tag: 'Memory', icon: '↻' },
  { to: '/tricks', title: 'Tricks', desc: 'Learn why mental-math shortcuts work, then drill each one.', tag: 'Technique', icon: '✦' },
  { to: '/compare', title: 'Which is bigger?', desc: 'Estimate fast: compare products, fractions, percents and powers.', tag: 'Number sense', icon: '⇄' },
  { to: '/target', title: 'Make 24', desc: 'Combine four numbers with + − × ÷ to hit the target.', tag: 'Puzzle', icon: '◎' },
  { to: '/memory', title: 'Digit span', desc: 'Hold a growing string of digits in mind, forwards or backwards.', tag: 'Working memory', icon: '▦' },
]

export default function Home() {
  const d = useData()
  const today = dayKey()
  const todayCount = d.sessions.filter(s => s.day === today).length
  const due = Object.values(d.cards).filter(c => c.due <= dayNumber()).length
  const st = streak(d.sessions)
  const dailyDone = d.daily[today] !== undefined

  return (
    <div>
      <section className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Sharpen your mind, <span className="text-accent">one problem at a time.</span></h1>
        <p className="mt-2 max-w-2xl text-muted">A few focused minutes of fast mental math every day. Train speed, learn the techniques behind it, and keep weak spots coming back until they stick.</p>
      </section>

      <section className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Streak" value={`${st} day${st === 1 ? '' : 's'}`} hint={todayCount ? 'Trained today' : st ? 'Train today to keep it' : 'Start one today'} />
        <Stat label="Today" value={`${Math.min(todayCount, d.dailyGoal)}/${d.dailyGoal}`} hint="sessions toward your goal" />
        <Stat label="Review due" value={due} hint={due ? <Link className="text-accent" to="/review">Review now →</Link> : 'All caught up'} />
        <Stat label="Daily" value={dailyDone ? '✓' : '—'} hint={dailyDone ? 'Done. Try to beat it' : <Link className="text-accent" to="/daily">Not played yet →</Link>} />
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {MODES.map(m => (
          <Link key={m.to} to={m.to} className="group rounded-2xl border border-line bg-surface p-5 transition hover:border-accent/60 hover:bg-raised">
            <div className="flex items-center justify-between">
              <span className="grid size-9 place-items-center rounded-lg bg-raised text-lg text-accent group-hover:bg-bg">{m.icon}</span>
              <span className="text-[11px] uppercase tracking-wider text-muted">{m.tag}</span>
            </div>
            <h2 className="mt-4 font-semibold">{m.title}</h2>
            <p className="mt-1 text-sm text-muted">{m.desc}</p>
          </Link>
        ))}
      </section>

      <section className="mt-10 rounded-2xl border border-line bg-surface p-6">
        <h2 className="font-semibold">How to train well</h2>
        <div className="mt-3 grid gap-5 text-sm text-muted sm:grid-cols-3">
          <p><span className="text-ink">Short and daily beats long and rare.</span> Practice spread over days (spaced practice) is remembered better than the same amount crammed into one sitting. Aim for 5–10 minutes.</p>
          <p><span className="text-ink">Stay near your edge.</span> Adaptive mode keeps you succeeding roughly 70–80% of the time: hard enough to stretch, easy enough to keep momentum.</p>
          <p><span className="text-ink">Understand, then automate.</span> Learn why a trick works, drill it until it is automatic, and let the review deck bring back the facts you keep missing.</p>
        </div>
      </section>
    </div>
  )
}
