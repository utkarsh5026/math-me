import { Link } from 'react-router-dom'
import { PageTitle } from '../components/ui'
import { TRICKS } from '../lib/tricks'
import { useData } from '../lib/storage'

export default function Tricks() {
  const d = useData()
  return (
    <div>
      <PageTitle back="/" title="Tricks" sub="Mental-math shortcuts, each explained from first principles: what property of numbers makes it work. Understand it, then drill it until it's automatic." />
      {(['Starter', 'Core', 'Advanced'] as const).map(level => (
        <section key={level} className="mb-8">
          <h2 className="mb-3 text-xs uppercase tracking-wider text-muted">{level}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TRICKS.filter(t => t.level === level).map(t => {
              const best = d.best[`trick:${t.id}`]
              return (
                <Link key={t.id} to={`/tricks/${t.id}`} className="rounded-2xl border border-line bg-surface p-5 transition hover:border-accent/60 hover:bg-raised">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold">{t.title}</h3>
                    {best !== undefined && <span className="num shrink-0 rounded-full bg-raised px-2 py-0.5 text-xs text-good">{(best / 1000).toFixed(1)}s</span>}
                  </div>
                  <p className="mt-1 text-sm text-muted">{t.tagline}</p>
                  <p className="num mt-3 text-xs text-accent/90">{t.identity}</p>
                </Link>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
