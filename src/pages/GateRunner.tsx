import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { HowToBtn } from '../components/HowTo'
import StampedeHowTo from '../components/StampedeHowTo'
import { Show, type Tell } from '../components/stampedeShow'
import { makeCanvas, useSounds, useStage } from '../components/StampedeStage'
import { label } from '../lib/gateRunner'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { loadPref, savePref } from '../lib/onboarding'
import { completeOther } from '../lib/play'
import { sfx } from '../lib/sound'
import { bestKey, headline, NAMES, PACES, slip, wants, xpFor, type Pace, type Step, type Stretch, type Taste } from '../lib/stampede'
import { getData, setBest } from '../lib/storage'
import GateTracks from './GateTracks'

/**
 * Gate Runner (Training): Stampede, a crowd that runs down one long road
 * through gates and past picky monsters, with a boss at the end of every
 * stretch. How many can it get past? The rules are in src/lib/stampede.ts, the
 * running and drawing in src/components/stampedeShow.ts. The four short tracks
 * it began with are still here, one tap away (GateTracks.tsx).
 */

const PACE_KEY = 'mathme:gates:pace'
/** The How to play opens by itself once, also for players who knew Gate Runner before Stampede. */
const SEEN_KEY = 'mathme:gates:stampede-howto'

interface End { beaten: number; perfect: number; biggest: number; no: number; short: number; worth: number; quit: boolean; ms: number; st: Stretch; path: number[] }

// ---------- a run ----------

function Play({ seed, pace, calm, best, onEnd, onQuit }: { seed: number; pace: Pace; calm: boolean; best: number; onEnd: (e: End) => void; onQuit: () => void }) {
  const show = useRef<Show | null>(null)
  const [hud, setHud] = useState({ no: 1, boss: 0, perfect: 0 })
  const [say, setSay] = useState('')
  const [meet, setMeet] = useState<{ no: number; taste: Taste; text: string } | null>(null)
  const [held, setHeld] = useState(false)
  const heldRef = useRef(false)
  heldRef.current = held
  const sound = useSounds()
  const done = useRef(onEnd)
  done.current = onEnd

  useEffect(() => {
    const met = new Set<Taste>(), timers: number[] = []
    const greet = (s: Show) => {
      setHud({ no: s.no, boss: s.st.boss, perfect: s.perfect })
      setSay(`Boss ${s.no} needs ${s.st.boss}. ${ahead(s)}`)
      const m = s.st.rows.map(r => r.monster).find(x => x && !met.has(x.taste))
      for (const r of s.st.rows) if (r.monster) met.add(r.monster.taste)
      if (m) { setMeet({ no: s.no, taste: m.taste, text: m.taste === 'small' ? 'Asleep. A bigger crowd than its sign says wakes it.' : `Only likes ${wants(m)}.` }); timers.push(window.setTimeout(() => setMeet(null), 4200)) }
    }
    const tell = (e: Tell) => {
      sound(e)
      if (e.k === 'stretch') greet(s)
      else if (e.k === 'gate' || e.k === 'monster') setSay(`${s.spot.n} Pis. ${ahead(s)}`)
      else if (e.k === 'won') setHud(h => ({ ...h, perfect: s.perfect }))
      else if (e.k === 'over') timers.push(window.setTimeout(() => done.current(endOf(s, e.short, e.worth, false)), 1500))
    }
    const s = show.current = new Show({ seed, pace, calm, best, make: makeCanvas, tell })
    greet(s)
    return () => { timers.forEach(clearTimeout); show.current = null }
  }, [seed, pace, calm, best, sound])
  const stage = useStage(show, heldRef)

  // Looking away from a crowd that never stops holds it.
  useEffect(() => {
    if (pace !== 'run') return
    const f = () => { if (document.hidden && show.current?.phase !== 'over') setHeld(true) }
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [pace])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const s = show.current
      if (!s || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key.toLowerCase() === 'p' && s.phase !== 'over') { setHeld(h => !h); return }
      if (heldRef.current || (e.target as Element).closest?.('button')) return
      const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === ' ' ? 0 : null, n = ['1', '2', '3'].indexOf(e.key)
      if (d === null && n < 0) return
      e.preventDefault()
      if (e.repeat) return
      if (n >= 0) s.steer(n); else s.nudge(d!)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  // Leaving after a boss or more still counts: the run ends where it stands.
  const quit = () => { sfx.tap(); const s = show.current; if (s && s.beaten > 0) onEnd(endOf(s, 0, 0, true)); else onQuit() }

  // A swipe steps a lane as soon as it's long enough; a tap heads for the gate nearest the finger.
  const down = useRef<{ x: number; used: boolean } | null>(null)
  const round = 'grid size-10 place-items-center rounded-2xl bg-card text-muted shadow-[0_3px_0_var(--color-side)]'
  return (
    <div className="mx-auto max-w-[440px]">
      <div className="mb-2 flex items-center gap-2">
        <button type="button" onClick={quit} aria-label="Quit" className={round}><Icon name="x" size={20} /></button>
        <motion.span key={hud.no} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="num rounded-full bg-violet px-3 py-1.5 font-extrabold text-white">Boss {hud.no} needs {hud.boss}</motion.span>
        <span className="num ml-auto flex items-center gap-1 rounded-full bg-card px-3 py-1.5 font-extrabold text-ink shadow-[0_3px_0_var(--color-side)]" title="Stretches run at their best"><span className="text-sun-d"><Icon name="star" size={18} fill="currentColor" /></span>{hud.perfect}</span>
        {pace === 'run' && (
          <button type="button" onClick={() => { sfx.tap(); setHeld(h => !h) }} aria-label={held ? 'Carry on' : 'Pause'} className={round}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden fill="currentColor">{held ? <path d="M5 2.5v13l10-6.5z" /> : <><rect x="3.5" y="2.5" width="4" height="13" rx="1.5" /><rect x="10.5" y="2.5" width="4" height="13" rx="1.5" /></>}</svg>
          </button>
        )}
      </div>
      <div className="relative">
        <canvas ref={stage} role="img" aria-label="The road ahead" className="block w-full touch-none select-none rounded-3xl shadow-[0_5px_0_var(--color-side)]" style={{ height: 'clamp(380px, calc(100dvh - 130px), 720px)' }}
          onPointerDown={e => { down.current = { x: e.clientX, used: false }; e.currentTarget.setPointerCapture?.(e.pointerId) }}
          onPointerMove={e => { const d = down.current; if (!d || d.used || held) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 26) { d.used = true; show.current?.nudge(dx < 0 ? -1 : 1) } }}
          onPointerCancel={() => { down.current = null }}
          onPointerUp={e => { const d = down.current, s = show.current; down.current = null; if (d && !d.used && s && !held) s.steer(s.laneAt(e.clientX - e.currentTarget.getBoundingClientRect().left)) }} />
        <AnimatePresence>
          {meet && (
            <motion.div key={meet.no} initial={{ y: -30, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -20, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className="pointer-events-none absolute right-2 top-2 max-w-[62%] rounded-2xl bg-card px-3 py-1.5 text-sm font-bold leading-tight text-ink shadow-[0_4px_0_var(--color-side)]">
              <span className="font-display font-bold text-violet-d">{NAMES[meet.taste]}.</span> {meet.text}
            </motion.div>
          )}
          {held && (
            <motion.div key="held" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center rounded-3xl bg-[#14102b80] p-6">
              <Btn tone="mint" className="px-8 text-xl" onClick={() => setHeld(false)} autoFocus>Keep running</Btn>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="mt-2 text-center text-xs font-bold text-muted">{pace === 'walk' ? 'Tap a gate or swipe. The crowd waits for you.' : 'Tap a gate or swipe. Tap your own lane to dash.'}</p>
      <p className="sr-only" aria-live="polite">{say}</p>
    </div>
  )
}

/** The row coming up, in words. */
function ahead(s: Show): string {
  const row = s.st.rows[s.spot.r]
  return row ? `Next: ${row.gates.map(label).join(', ')}${row.monster ? `, then ${NAMES[row.monster.taste]}, who likes ${wants(row.monster)}` : ''}.` : 'Boss next.'
}
const endOf = (s: Show, short: number, worth: number, quit: boolean): End =>
  ({ beaten: s.beaten, perfect: s.perfect, biggest: s.biggest, no: s.no, short, worth, quit, ms: s.t * 1000, st: s.st, path: [...s.path] })

// ---------- the reveal ----------

/** Who met the last boss: "You brought 34 and the bus 25. Boss 2 needed 65". */
const broughtLine = (e: End) => {
  const helped = e.st.boss - e.worth - e.short
  return `You brought ${e.worth}${helped > 0 ? ` and the bus ${helped}` : ''}. Boss ${e.no} needed ${e.st.boss}`
}

/** What a step did, in a few words: "50, and Twosie joined". */
const told = (st: Stretch, r: number, s: Step) => {
  const m = st.rows[r].monster
  return s.happy === null ? `${s.gate}` : s.happy ? `${s.gate}, and ${NAMES[m!.taste]} joined` : `${s.gate}, and ${NAMES[m!.taste]} ate half`
}

function Slip({ e }: { e: End }) {
  const x = slip(e.st, e.path)
  let text: ReactNode = 'You took the best way there was on this stretch. The bus was just too empty.'
  if (x) {
    const { gates, monster: m } = e.st.rows[x.row]
    text = <>
      Row {x.row + 1}, with {x.n}{m ? `, and ${NAMES[m.taste]} next, who likes ${wants(m)}` : ''}: you took <b>{label(gates[x.took])}</b> ({told(e.st, x.row, x.tookStep)}).{' '}
      <b>{label(gates[x.better])}</b> ({told(e.st, x.row, x.betterStep)}) could still have made {x.could}. After yours, the most was {x.kept}.
    </>
  }
  return (
    <Card>
      <div className="text-[11px] font-extrabold tracking-widest text-mint-d">WHERE IT SLIPPED</div>
      <p className="mt-1 font-semibold text-body">{text}</p>
    </Card>
  )
}

// ---------- the page ----------

const fresh = () => Math.floor(Math.random() * 1e9)

function Stampede({ onTracks }: { onTracks: () => void }) {
  const calm = !!useReducedMotion()
  const [help, setHelp] = useState(() => loadPref(SEEN_KEY, 0, [0, 1]) === 0)
  const [pace, setPaceState] = useState<Pace>(() => loadPref<Pace>(PACE_KEY, calm ? 'walk' : 'run', PACES))
  const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup')
  /** The road being run: its seed, a key for each go, and the XP it has paid if this is another go at it. */
  const [road, setRoad] = useState<{ seed: number; go: number; paid?: number }>({ seed: 0, go: 0 })
  const [out, setOut] = useState<{ end: End; xp: number; reward: Reward; record: boolean } | null>(null)
  useImmersive(phase !== 'setup')

  const setPace = (p: Pace) => { setPaceState(p); savePref(PACE_KEY, p) }
  const start = (again?: { seed: number; paid: number }) => { setRoad(r => ({ seed: again?.seed ?? fresh(), go: r.go + 1, paid: again?.paid })); setPhase('play') }
  const end = useCallback((e: End) => {
    const xp = xpFor(e.beaten, e.perfect)
    // Bests are for roads met fresh; a second go already knows what's coming.
    const record = road.paid === undefined && e.beaten > 0 && setBest(bestKey(pace), e.beaten)
    const reward = completeOther('gates', { paid: road.paid, correct: e.beaten, attempted: e.beaten + (e.quit ? 0 : 1), durationMs: Math.round(e.ms), score: e.beaten, xp, tag: bestKey(pace) })
    setOut({ end: e, xp, reward, record })
    setPhase('done')
  }, [pace, road])

  const best = getData().best
  if (phase === 'play') return <Play key={road.go} seed={road.seed} pace={pace} calm={calm} best={road.paid === undefined ? best[bestKey(pace)] ?? 0 : 0} onEnd={end} onQuit={() => setPhase('setup')} />

  if (phase === 'done' && out) {
    const { end: e, record, reward, xp } = out, gone = !e.quit && e.worth <= 0
    return (
      <Celebrate best={record} reward={reward} mood={record ? 'party' : e.beaten >= 3 ? 'cheer' : 'encourage'} party={record}
        kicker={record ? 'NEW BEST!' : e.quit ? 'RUN ENDED' : gone ? 'EVERYONE’S GONE' : `BOSS ${e.no} HELD ON`}
        headline={headline(e.beaten, gone ? 0 : e.short)}
        sub={e.quit ? undefined : gone ? `Nobody left to meet boss ${e.no}` : broughtLine(e)}
        onRetry={e.quit ? undefined : () => start({ seed: road.seed, paid: Math.max(xp, road.paid ?? 0) })} retryLabel="Same road again"
        onAgain={() => start()} againLabel="New road"
        tiles={<>
          <PopTile label="BOSSES" tone="mint">{e.beaten}</PopTile>
          <PopTile label="PERFECT" tone="sun">{e.perfect}</PopTile>
          <PopTile label="TOP CROWD" tone="pink">{e.biggest}</PopTile>
        </>}>
        {!e.quit && <Slip e={e} />}
      </Celebrate>
    )
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Gate Runner" sub="Lead the stampede. How many bosses can your crowd get past? Practises mental arithmetic and planning ahead." action={<HowToBtn onClick={() => setHelp(true)} />} />
      <Card className="text-center">
        <div className="num font-display text-6xl font-bold text-violet-d">{best[bestKey(pace)] ?? 0}</div>
        <div className="font-bold text-muted">{best[bestKey(pace)] ? 'most bosses beaten' : 'bosses beaten so far'}</div>
        <div className="mt-4"><Segmented value={pace} onChange={setPace} options={[{ v: 'run', label: 'Run' }, { v: 'walk', label: 'Walk' }]} /></div>
        <p className="mt-3 text-sm font-semibold text-body">{pace === 'run' ? 'The crowd never stops. Think on your feet.' : 'The crowd waits at every row until you choose.'}</p>
      </Card>
      <Btn tone="mint" onClick={() => start()} className="mt-5 w-full py-4 text-2xl" autoFocus>START</Btn>
      <button type="button" onClick={() => { sfx.tap(); onTracks() }} className="mt-6 w-full text-center text-sm font-extrabold text-muted underline decoration-2 underline-offset-4">Play the old short tracks</button>
      <AnimatePresence>{help && <StampedeHowTo onClose={() => { setHelp(false); savePref(SEEN_KEY, 1) }} />}</AnimatePresence>
    </div>
  )
}

export default function GateRunner() {
  const [tracks, setTracks] = useState(false)
  return tracks ? <GateTracks onBack={() => setTracks(false)} /> : <Stampede onTracks={() => setTracks(true)} />
}
