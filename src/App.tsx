import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { MotionConfig, motion } from 'motion/react'
import { lazy, Suspense, useEffect } from 'react'
import Home from './pages/Home'
import GameLoader, { LoadError } from './components/GameLoader'
import { PAGES, preloadPage, type Page } from './routes'
// Prototype lab for designing new modes: in dev and Vercel previews only (see vite.config.ts).
const Lab = import.meta.env.DEV || import.meta.env.VITE_LAB ? lazy(() => import('./lab/Lab')) : null
import { Icon, type IconName } from './components/icons'
import { useIsImmersive } from './lib/immersive'
import { applyFreezes } from './lib/storage'
import { startAccount } from './lib/account'
import { sfx } from './lib/sound'

/**
 * A lazy screen in its own Suspense boundary. Navigations run as transitions,
 * which would keep Home frozen on screen with no feedback while the chunk
 * downloads; a boundary that mounts fresh with the route shows GameLoader instead.
 */
function Screen({ page: { Page } }: { page: Page }) {
  return <LoadError><Suspense fallback={<GameLoader />}><Page /></Suspense></LoadError>
}

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Play', icon: 'home', end: true },
  { to: '/tricks', label: 'Tricks', icon: 'book' },
  { to: '/trophies', label: 'Trophies', icon: 'trophy' },
  { to: '/stats', label: 'Stats', icon: 'chart' },
]

export default function App() {
  const { pathname } = useLocation()
  const immersive = useIsImmersive()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  useEffect(() => { void startAccount().then(() => applyFreezes()) }, [])

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh">
        <main className={`mx-auto max-w-2xl px-4 pt-5 ${immersive ? 'pb-10' : 'pb-32'}`}>
          <Suspense fallback={null}><Routes>
            <Route path="/" element={<Home />} />
            {Object.entries(PAGES).map(([path, page]) => <Route key={path} path={path} element={<Screen page={page} />} />)}
            {Lab && <Route path="/lab/*" element={<Lab />} />}
            <Route path="*" element={<Home />} />
          </Routes></Suspense>
        </main>
        {!immersive && (
          <nav className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur" aria-label="Main">
            <div className="mx-auto flex max-w-md justify-around px-3 py-2">
              {NAV.map(n => (
                <NavLink key={n.to} to={n.to} end={n.end} onClick={() => sfx.tap()} onPointerEnter={() => preloadPage(n.to)} onFocus={() => preloadPage(n.to)} aria-label={n.label}
                  className={({ isActive }) => `relative flex w-16 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-extrabold ${isActive ? 'text-violet-d' : 'text-lilac-d hover:text-muted'}`}>
                  {({ isActive }) => (<>
                    {isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-2xl bg-soft" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
                    <Icon name={n.icon} size={24} />{n.label}
                  </>)}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </div>
    </MotionConfig>
  )
}
