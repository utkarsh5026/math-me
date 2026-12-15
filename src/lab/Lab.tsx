import { lazy, Suspense, useMemo, type ComponentType } from 'react'
import { Link, Route, Routes, useParams } from 'react-router-dom'
import { PageTitle, Segmented } from '../components/ui'
import { setThemePref, useTheme } from '../lib/theme'

/**
 * The prototype lab: a dev-only page for trying out how a new mode could look
 * before it is built (see `.claude/commands/prototype-mode.md`).
 *
 * Open it with `npm run dev` at http://localhost:5173/lab, or at /lab on a pull
 * request's Vercel preview link. App.tsx only adds the route in dev or when
 * vite.config.ts sets `import.meta.env.VITE_LAB` (Vercel preview builds), so
 * nothing here reaches the live site.
 *
 * Each `src/lab/<name>.proto.tsx` file default-exports one prototype page and
 * shows up here as /lab/<name>. Prototypes use fake data only: they never write
 * to storage, award XP or touch real game logic. Delete the file once the real
 * mode is built.
 */
const FILES = import.meta.glob<{ default: ComponentType }>('./*.proto.tsx')
const NAMES = Object.keys(FILES).map(p => p.replace('./', '').replace('.proto.tsx', '')).sort()

function ThemeSwitch() {
  const theme = useTheme()
  return <Segmented value={theme} onChange={setThemePref} options={[{ v: 'light', label: 'Light' }, { v: 'dark', label: 'Dark' }]} />
}

function Index() {
  return (
    <div>
      <PageTitle title="Prototype lab" sub="Dev and previews only. Try a new mode's look here before building it." />
      {NAMES.length === 0
        ? <p className="font-semibold text-muted">No prototypes yet. <code>/prototype-mode</code> adds them as <code>src/lab/&lt;name&gt;.proto.tsx</code>.</p>
        : <ul className="grid gap-3">{NAMES.map(n => (
            <li key={n}><Link to={n} className="block rounded-3xl bg-card p-4 font-display text-lg font-bold shadow-[0_4px_0_var(--color-side)]">{n}</Link></li>
          ))}</ul>}
    </div>
  )
}

function Proto() {
  const { name = '' } = useParams()
  const Page = useMemo(() => (FILES[`./${name}.proto.tsx`] ? lazy(FILES[`./${name}.proto.tsx`]) : null), [name])
  if (!Page) return <PageTitle title="No such prototype" sub={name} back="/lab" />
  return <Suspense fallback={null}><Page /></Suspense>
}

export default function Lab() {
  return (
    <div>
      <div className="mb-4 flex justify-end"><ThemeSwitch /></div>
      <Routes>
        <Route index element={<Index />} />
        <Route path=":name" element={<Proto />} />
      </Routes>
    </div>
  )
}
