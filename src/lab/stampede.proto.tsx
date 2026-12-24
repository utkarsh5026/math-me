import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { Icon } from '../components/icons'
import Mascot from '../components/Mascot'
import { label } from '../lib/gateRunner'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { bestFrom, begin, NAMES, slip, wants, type Row, type Step, type Stretch, type Taste } from './stampede'
import { Show, type Pace, type Tell, type View } from './stampedeShow'

/**
 * Prototype: Stampede, a rework of Gate Runner. A crowd that really runs, picky
 * monsters between the gates, a boss at the end of every stretch and a road
 * that goes on until one of them stops you. The rules are in stampede.ts, the
 * running in stampedeShow.ts and the drawing in stampedeArt.ts. Nothing is saved.
 */

const make = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }

/** Keeps a canvas the size of its box, and moves and paints a show on it every frame. */
function useStage(show: RefObject<Show | null>) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let raf = 0, last = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const cv = ref.current, s = show.current, dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (!cv || !s) return
      const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1)
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d) }
      const c = cv.getContext('2d')
      if (!c || !w) return
      s.update(dt); c.setTransform(d, 0, 0, d, 0, 0); s.draw(c, w, h)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [show])
  return ref
}

// ---------- sounds ----------

function useSounds() {
  const last = useRef(0)
  return useCallback((e: Tell) => {
    const now = performance.now(), often = now - last.current < 45
    if (e.k === 'gate') {
      if (e.to > e.from) sfx.grow(e.gate[0] === 'x'); else sfx.shrink()
      // A choice that keeps the best crowd in reach chimes, a step higher each time in a row.
      if (e.best) window.setTimeout(() => sfx.correct(e.streak), 130)
    } else if (e.k === 'monster') { if (e.happy) sfx.found(); else { sfx.gulp(); sfx.bossClank(); buzz(120) } }
    else if (e.k === 'steer') sfx.swish(true)
    else if (e.k === 'dash') sfx.wheee(2)
    else if (e.k === 'bump') sfx.bump()
    else if (e.k === 'boss') sfx.boss()
    else if (e.k === 'hit') { if (e.big) { sfx.bossHit('fast2'); buzz(40) } else if (!often) { last.current = now; sfx.plink(Math.floor((1 - e.left / e.of) * 12)) } }
    else if (e.k === 'honk') sfx.shopBus()
    else if (e.k === 'won') { sfx.crumble(); buzz(60); window.setTimeout(() => (e.perfect ? sfx.levelUp() : sfx.win()), 220) }
    else if (e.k === 'seat') { if (!often) { last.current = now; sfx.coinLand(e.bus % 8) } }
    else if (e.k === 'over') { sfx.womp(); buzz(150) }
  }, [])
}

// ---------- how to play ----------

const row = (a: Row['gates'], monster?: Row['monster']): Row => ({ gates: a, monster })
const road = (rows: Row[], boss: number, no = 1): Stretch => { const st = { no, rows, boss, best: 0 }; return { ...st, best: bestFrom(st, begin()).best } }
interface Lesson { title: string; text: string; road: Stretch[]; lanes: number[][] }
/** Three little runs that play themselves, on the real rules. */
export const LESSONS: readonly Lesson[] = [
  {
    title: 'Pick a gate', text: 'Tap a gate, swipe, or use ← →. You can move one lane between gates.',
    road: [road([row([['+', 3], ['x', 2], ['+', 15]]), row([['+', 5], ['+', 8], ['x', 2]])], 30)], lanes: [[2, 2]],
  },
  {
    title: 'Mind the monsters', text: 'Read the sign. A crowd it likes, and it joins you (worth 10 at the boss). Any other crowd, and it eats half.',
    road: [road([row([['x', 2], ['+', 5], ['+', 3]], { taste: 'even' })], 14), road([row([['x', 2], ['+', 5], ['+', 3]], { taste: 'even' })], 6)], lanes: [[0], [1]],
  },
  {
    title: 'Beat the boss', text: 'It takes as many Pis as its number. Extras ride the bus, and the bus helps when you’re short. Empty bus and still short? Run over.',
    road: [road([row([['+', 5], ['x', 3], ['+', 8]])], 20), road([row([['+', 8], ['+', 5], ['+', 3]])], 22)], lanes: [[1], [1]],
  },
]

function HowTo({ view, calm }: { view: View; calm: boolean }) {
  const [i, setI] = useState(0)
  const show = useRef<Show | null>(null)
  useEffect(() => {
    const l = LESSONS[i]
    let s: Show | null = null
    const start = () => { s = show.current = new Show({ seed: 3, view, pace: 'run', calm, make, road: l.road, auto: st => l.lanes[l.road.indexOf(st)] ?? [], tell: e => { if (e.k === 'stretch' && s && e.no > l.road.length) again = true } }) }
    let again = false
    start()
    // Round again once the last stretch is done.
    const id = window.setInterval(() => { if (again) { again = false; start() } }, 100)
    return () => clearInterval(id)
  }, [i, view, calm])
  const stage = useStage(show)
  const l = LESSONS[i]
  return (
    <Card className="!p-3">
      <canvas ref={stage} className="block h-[300px] w-full rounded-2xl" role="img" aria-label={`${l.title}. ${l.text}`} />
      <div className="mt-3 flex gap-2">
        {LESSONS.map((x, k) => (
          <button key={x.title} type="button" aria-pressed={k === i} onClick={() => { sfx.tap(); setI(k) }}
            className={`num grid size-8 shrink-0 place-items-center rounded-full font-bold ${k === i ? 'bg-violet text-white' : 'bg-soft text-muted'}`}>{k + 1}</button>
        ))}
        <div className="min-w-0"><div className="font-display text-lg font-bold leading-tight">{l.title}</div><p className="text-sm font-semibold text-body">{l.text}</p></div>
      </div>
    </Card>
  )
}

// ---------- the run ----------

type Over = Extract<Tell, { k: 'over' }> & { beaten: number; perfect: number; biggest: number }

/** What a step did, in a few words: "25 → 50, and Twosie joined". */
const told = (st: Stretch, r: number, s: Step) => {
  const m = st.rows[r].monster
  return s.happy === null ? `${s.gate}` : s.happy ? `${s.gate}, and ${NAMES[m!.taste]} joined` : `${s.gate}, and ${NAMES[m!.taste]} ate half`
}

function Slip({ o }: { o: Over }) {
  const x = slip(o.st, o.path)
  if (!x) return <p className="text-sm font-semibold text-body">You took the best road there was on this stretch. The bus was just too empty.</p>
  const g = o.st.rows[x.row].gates, m = o.st.rows[x.row].monster
  return (
    <div className="text-left">
      <div className="text-[11px] font-extrabold tracking-widest text-mint-d">WHERE IT SLIPPED</div>
      <p className="mt-1 text-sm font-semibold text-body">
        Row {x.row + 1}, with {x.n}{m ? <> and {NAMES[m.taste]} next, who likes {wants(m)}</> : null}. You took <b>{label(g[x.took])}</b> ({told(o.st, x.row, x.tookStep)}).{' '}
        <b>{label(g[x.better])}</b> ({told(o.st, x.row, x.betterStep)}) could still have made {x.could}. After yours, the most was {x.kept}.
      </p>
    </div>
  )
}

function Play({ seed, view, pace, calm, best, onOver, onAgain, onQuit }: { seed: number; view: View; pace: Pace; calm: boolean; best: number; onOver: (n: number) => void; onAgain: (same: boolean) => void; onQuit: () => void }) {
  const show = useRef<Show | null>(null)
  const [hud, setHud] = useState({ no: 1, boss: 0, perfect: 0 })
  const [say, setSay] = useState('')
  const [meet, setMeet] = useState<{ no: number; taste: Taste; text: string } | null>(null)
  const [over, setOver] = useState<Over | null>(null)
  const [card, setCard] = useState(false)
  const sound = useSounds()
  const done = useRef(onOver)
  done.current = onOver

  useEffect(() => {
    const met = new Set<Taste>(), timers: number[] = []
    const tell = (e: Tell) => {
      sound(e)
      // The first stretch is reported while the show is still being made, so read it a moment later.
      queueMicrotask(() => {
        const s = show.current
        if (!s) return
        if (e.k === 'stretch') {
          setHud({ no: s.no, boss: s.st.boss, perfect: s.perfect })
          const m = s.st.rows.map(r => r.monster).find(x => x && !met.has(x.taste))
          for (const r of s.st.rows) if (r.monster) met.add(r.monster.taste)
          if (m) { setMeet({ no: s.no, taste: m.taste, text: m.taste === 'small' ? 'Asleep. A bigger crowd than its sign says wakes it.' : `Only likes ${wants(m)}.` }); timers.push(window.setTimeout(() => setMeet(null), 4200)) }
          setSay(`Boss ${s.no} needs ${s.st.boss}.`)
        }
        if (e.k === 'gate' || e.k === 'monster') setSay(`${s.spot.n} Pis. ${s.st.rows[s.spot.r] ? `Next: ${s.st.rows[s.spot.r].gates.map(label).join(', ')}${s.st.rows[s.spot.r].monster ? `, then a monster that likes ${wants(s.st.rows[s.spot.r].monster!)}` : ''}` : 'Boss next.'}`)
        if (e.k === 'won') setHud(h => ({ ...h, perfect: s.perfect }))
        if (e.k === 'over') {
          setOver({ ...e, beaten: s.beaten, perfect: s.perfect, biggest: s.biggest })
          timers.push(window.setTimeout(() => { setCard(true); done.current(s.beaten) }, 1500))
        }
      })
    }
    show.current = new Show({ seed, view, pace, calm, make, tell })
    return () => { timers.forEach(clearTimeout); show.current = null }
  }, [seed, view, pace, calm, sound])
  const stage = useStage(show)

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const s = show.current
      if (!s || card) return
      const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === ' ' ? 0 : null, n = ['1', '2', '3'].indexOf(e.key)
      if (d === null && n < 0) return
      e.preventDefault()
      if (e.repeat) return
      if (n >= 0) s.steer(n); else s.nudge(d!)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [card])

  // A swipe steps a lane as soon as it's long enough; a tap heads for the gate nearest the finger.
  const down = useRef<{ x: number; used: boolean } | null>(null)
  return (
    <div className="mx-auto max-w-[440px]">
      <div className="mb-2 flex items-center gap-2">
        <button type="button" onClick={() => { sfx.tap(); onQuit() }} aria-label="Quit" className="grid size-10 place-items-center rounded-2xl bg-card text-muted shadow-[0_3px_0_var(--color-side)]"><Icon name="x" size={20} /></button>
        <motion.span key={hud.no} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="num rounded-full bg-violet px-3 py-1.5 font-extrabold text-white">Boss {hud.no} needs {hud.boss}</motion.span>
        <span className="num ml-auto flex items-center gap-1 rounded-full bg-card px-3 py-1.5 font-extrabold text-ink shadow-[0_3px_0_var(--color-side)]" title="Stretches run at their best"><span className="text-sun-d"><Icon name="star" size={18} fill="currentColor" /></span>{hud.perfect}</span>
      </div>
      <div className="relative">
        <canvas ref={stage} role="img" aria-label="The road ahead" className="block w-full touch-none select-none rounded-3xl shadow-[0_5px_0_var(--color-side)]" style={{ height: 'clamp(380px, calc(100dvh - 130px), 720px)' }}
          onPointerDown={e => { down.current = { x: e.clientX, used: false }; e.currentTarget.setPointerCapture?.(e.pointerId) }}
          onPointerMove={e => { const d = down.current; if (!d || d.used) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 26) { d.used = true; show.current?.nudge(dx < 0 ? -1 : 1) } }}
          onPointerCancel={() => { down.current = null }}
          onPointerUp={e => { const d = down.current, s = show.current; down.current = null; if (d && !d.used && s) s.steer(s.laneAt(e.clientX - e.currentTarget.getBoundingClientRect().left)) }} />
        <AnimatePresence>
          {meet && (
            <motion.div key={meet.no} initial={{ y: -30, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -20, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className="pointer-events-none absolute right-2 top-2 max-w-[62%] rounded-2xl bg-card px-3 py-1.5 text-sm font-bold leading-tight text-ink shadow-[0_4px_0_var(--color-side)]">
              <span className="font-display font-bold text-violet-d">New: {NAMES[meet.taste]}.</span> {meet.text}
            </motion.div>
          )}
          {card && over && (
            <motion.div key="over" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 grid place-items-center overflow-y-auto rounded-3xl bg-[#14102b99] p-4">
              <motion.div initial={{ scale: 0.7, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 22 }} className="w-full rounded-3xl bg-card p-4 text-center shadow-[0_6px_0_var(--color-side)]">
                <div className="flex justify-center"><Mascot mood={over.beaten > best ? 'party' : 'encourage'} size={72} loop /></div>
                <div className="font-display text-3xl font-bold">{over.worth > 0 ? `${over.short} short!` : 'Everyone’s gone!'}</div>
                <p className="font-bold text-muted">{over.beaten > best ? 'Your furthest yet: ' : ''}{over.beaten} {over.beaten === 1 ? 'boss' : 'bosses'} beaten, {over.perfect} perfect, biggest crowd {over.biggest}</p>
                <div className="my-3 rounded-2xl bg-soft p-3"><Slip o={over} /></div>
                <Btn tone="mint" className="w-full" onClick={() => onAgain(false)} autoFocus>New road</Btn>
                <Btn tone="white" depth={4} className="mt-3 w-full !py-2.5" onClick={() => onAgain(true)}>Same road again</Btn>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="mt-2 text-center text-xs font-bold text-muted">{pace === 'walk' ? 'Tap a gate or swipe. The crowd waits for you.' : 'Tap a gate or swipe. Tap the same lane again to dash.'}</p>
      <p className="sr-only" aria-live="polite">{say}</p>
    </div>
  )
}

export default function StampedeProto() {
  const calm = !!useReducedMotion()
  const [view, setView] = useState<View>('chase')
  const [pace, setPace] = useState<Pace>('run')
  const [run, setRun] = useState<{ seed: number; key: number } | null>(null)
  const [best, setBest] = useState<Record<Pace, number>>({ run: 0, walk: 0 })
  useImmersive(run !== null)
  const fresh = () => Math.floor(Math.random() * 1e9)

  if (run) return (
    <Play key={run.key} seed={run.seed} view={view} pace={pace} calm={calm} best={best[pace]} onQuit={() => setRun(null)}
      onOver={n => setBest(b => ({ ...b, [pace]: Math.max(b[pace], n) }))} onAgain={same => setRun(r => ({ seed: same && r ? r.seed : fresh(), key: (r?.key ?? 0) + 1 }))} />
  )
  return (
    <div className="mx-auto max-w-[440px]">
      <PageTitle title="Stampede" sub="Gate Runner, reworked. How many bosses can your crowd get past?" back="/lab" />
      <HowTo view={view} calm={calm} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={view} onChange={setView} options={[{ v: 'chase', label: 'Behind' }, { v: 'map', label: 'From above' }]} />
        <Segmented value={pace} onChange={setPace} options={[{ v: 'run', label: 'Run' }, { v: 'walk', label: 'Walk' }]} />
      </div>
      <p className="mt-2 text-sm font-semibold text-body">{pace === 'run' ? 'Run: the crowd never stops, so think on your feet.' : 'Walk: the crowd waits at every row until you choose.'}</p>
      <Btn tone="mint" className="mt-4 w-full py-4 text-2xl" onClick={() => setRun({ seed: fresh(), key: 1 })}>GO</Btn>
      {best[pace] > 0 && <p className="num mt-3 text-center text-sm font-extrabold text-muted">Furthest this visit: {best[pace]}</p>}
    </div>
  )
}
