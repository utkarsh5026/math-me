import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { MotionConfig, motion } from 'motion/react'
import { lazy, Suspense, useEffect } from 'react'
import Home from './pages/Home'
const Sprint = lazy(() => import('./pages/Sprint'))
const Zen = lazy(() => import('./pages/Zen'))
const Survival = lazy(() => import('./pages/Survival'))
const Daily = lazy(() => import('./pages/Daily'))
const Tricks = lazy(() => import('./pages/Tricks'))
const TrickDetail = lazy(() => import('./pages/TrickDetail'))
const Review = lazy(() => import('./pages/Review'))
const Compare = lazy(() => import('./pages/Compare'))
const Pop = lazy(() => import('./pages/Pop'))
const GateRunner = lazy(() => import('./pages/GateRunner'))
const Checkout = lazy(() => import('./pages/Checkout'))
const BossBattle = lazy(() => import('./pages/BossBattle'))
const Target = lazy(() => import('./pages/Target'))
const Memory = lazy(() => import('./pages/Memory'))
const Slide = lazy(() => import('./pages/Slide'))
const Glow = lazy(() => import('./pages/Glow'))
const SumTrail = lazy(() => import('./pages/SumTrail'))
const Pour = lazy(() => import('./pages/Pour'))
const Nim = lazy(() => import('./pages/Nim'))
const Hex = lazy(() => import('./pages/Hex'))
const Balance = lazy(() => import('./pages/Balance'))
const Dots = lazy(() => import('./pages/Dots'))
const Roll = lazy(() => import('./pages/Roll'))
const Pancakes = lazy(() => import('./pages/Pancakes'))
const Curtain = lazy(() => import('./pages/Curtain'))
const Liars = lazy(() => import('./pages/Liars'))
const Untangle = lazy(() => import('./pages/Untangle'))
const Dominoes = lazy(() => import('./pages/Dominoes'))
const Keys = lazy(() => import('./pages/Keys'))
const Groups = lazy(() => import('./pages/Groups'))
const Fold = lazy(() => import('./pages/Fold'))
const Traffic = lazy(() => import('./pages/Traffic'))
const Pattern = lazy(() => import('./pages/Pattern'))
const Chime = lazy(() => import('./pages/Chime'))
const Robots = lazy(() => import('./pages/Robots'))
const Dollar = lazy(() => import('./pages/Dollar'))
const Code = lazy(() => import('./pages/Code'))
const Wrap = lazy(() => import('./pages/Wrap'))
const Mines = lazy(() => import('./pages/Mines'))
const Loop = lazy(() => import('./pages/Loop'))
const Ladder = lazy(() => import('./pages/Ladder'))
const PiCheats = lazy(() => import('./pages/PiCheats'))
const Hive = lazy(() => import('./pages/Hive'))
const Fillin = lazy(() => import('./pages/Fillin'))
const Trace = lazy(() => import('./pages/Trace'))
const WordSquare = lazy(() => import('./pages/WordSquare'))
const Stats = lazy(() => import('./pages/Stats'))
const Trophies = lazy(() => import('./pages/Trophies'))
// Prototype lab for designing new modes: in dev and Vercel previews only (see vite.config.ts).
const Lab = import.meta.env.DEV || import.meta.env.VITE_LAB ? lazy(() => import('./lab/Lab')) : null
import { Icon, type IconName } from './components/icons'
import { useIsImmersive } from './lib/immersive'
import { applyFreezes } from './lib/storage'
import { sfx } from './lib/sound'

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
  useEffect(() => { applyFreezes() }, [])

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh">
        <main className={`mx-auto max-w-2xl px-4 pt-5 ${immersive ? 'pb-10' : 'pb-32'}`}>
          <Suspense fallback={null}><Routes>
            <Route path="/" element={<Home />} />
            <Route path="/sprint" element={<Sprint />} />
            <Route path="/zen" element={<Zen />} />
            <Route path="/survival" element={<Survival />} />
            <Route path="/daily" element={<Daily />} />
            <Route path="/tricks" element={<Tricks />} />
            <Route path="/tricks/:id" element={<TrickDetail />} />
            <Route path="/review" element={<Review />} />
            <Route path="/compare" element={<Compare />} />
            <Route path="/pop" element={<Pop />} />
            <Route path="/gates" element={<GateRunner />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/boss" element={<BossBattle />} />
            <Route path="/target" element={<Target />} />
            <Route path="/memory" element={<Memory />} />
            <Route path="/slide" element={<Slide />} />
            <Route path="/glow" element={<Glow />} />
            <Route path="/sumtrail" element={<SumTrail />} />
            <Route path="/pour" element={<Pour />} />
            <Route path="/nim" element={<Nim />} />
            <Route path="/hex" element={<Hex />} />
            <Route path="/balance" element={<Balance />} />
            <Route path="/dots" element={<Dots />} />
            <Route path="/roll" element={<Roll />} />
            <Route path="/pancakes" element={<Pancakes />} />
            <Route path="/curtain" element={<Curtain />} />
            <Route path="/liars" element={<Liars />} />
            <Route path="/untangle" element={<Untangle />} />
            <Route path="/dominoes" element={<Dominoes />} />
            <Route path="/keys" element={<Keys />} />
            <Route path="/groups" element={<Groups />} />
            <Route path="/fold" element={<Fold />} />
            <Route path="/traffic" element={<Traffic />} />
            <Route path="/pattern" element={<Pattern />} />
            <Route path="/chime" element={<Chime />} />
            <Route path="/robots" element={<Robots />} />
            <Route path="/wrap" element={<Wrap />} />
            <Route path="/dollar" element={<Dollar />} />
            <Route path="/code" element={<Code />} />
            <Route path="/mines" element={<Mines />} />
            <Route path="/loop" element={<Loop />} />
            <Route path="/ladder" element={<Ladder />} />
            <Route path="/picheats" element={<PiCheats />} />
            <Route path="/hive" element={<Hive />} />
            <Route path="/fillin" element={<Fillin />} />
            <Route path="/trace" element={<Trace />} />
            <Route path="/wordsquare" element={<WordSquare />} />
            <Route path="/stats" element={<Stats />} />
            <Route path="/trophies" element={<Trophies />} />
            {Lab && <Route path="/lab/*" element={<Lab />} />}
            <Route path="*" element={<Home />} />
          </Routes></Suspense>
        </main>
        {!immersive && (
          <nav className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur" aria-label="Main">
            <div className="mx-auto flex max-w-md justify-around px-3 py-2">
              {NAV.map(n => (
                <NavLink key={n.to} to={n.to} end={n.end} onClick={() => sfx.tap()} aria-label={n.label}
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
