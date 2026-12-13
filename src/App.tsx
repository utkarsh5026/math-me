import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import Home from './pages/Home'
import Sprint from './pages/Sprint'
import Zen from './pages/Zen'
import Daily from './pages/Daily'
import Tricks from './pages/Tricks'
import TrickDetail from './pages/TrickDetail'
import Review from './pages/Review'
import Compare from './pages/Compare'
import Target from './pages/Target'
import Memory from './pages/Memory'
import Stats from './pages/Stats'

const NAV = [
  { to: '/', label: 'Train', end: true },
  { to: '/tricks', label: 'Tricks' },
  { to: '/review', label: 'Review' },
  { to: '/stats', label: 'Stats' },
]

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-bg/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <NavLink to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="grid size-7 place-items-center rounded-lg bg-accent text-accent-ink">+</span>
            MathMe
          </NavLink>
          <nav className="flex gap-1 text-sm">
            {NAV.map(n => (
              <NavLink key={n.to} to={n.to} end={n.end}
                className={({ isActive }) => `rounded-md px-2.5 py-1.5 sm:px-3 ${isActive ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/sprint" element={<Sprint />} />
          <Route path="/zen" element={<Zen />} />
          <Route path="/daily" element={<Daily />} />
          <Route path="/tricks" element={<Tricks />} />
          <Route path="/tricks/:id" element={<TrickDetail />} />
          <Route path="/review" element={<Review />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/target" element={<Target />} />
          <Route path="/memory" element={<Memory />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <footer className="mx-auto max-w-5xl px-4 pb-10 text-xs text-muted">
        Progress is saved in this browser only. Back it up from Stats.
      </footer>
    </div>
  )
}
