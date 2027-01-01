import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { useBuddies } from '../components/buddies/useBuddies'
import { CAST } from '../components/RobotsPieces'
import { showHeight, type RobotShow, type Tell } from '../components/robotShow'
import type { Mood } from '../components/robotArt'
import { makeCanvas } from '../components/show/stage'
import { seeded } from '../lib/rng'
import { debut, generate, LEVELS, PIECES, trace, type Board, type Level, type Move, type PieceKind } from '../lib/robots'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { useImmersive } from '../lib/immersive'
import { getData } from '../lib/storage'
import { loadToys, RobotToys, STAGE, TodayShow, type World } from './blender/robotToys'

/**
 * Robots as wind-up toys, in two worlds made with Blender, beside today's
 * room. The boards, the slides and par are the game's own. Nothing is saved.
 */
type Look = World | 'today'
const WAYS = ['up', 'right', 'down', 'left'], line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

// ---------- proposed sounds ----------
let ctx: AudioContext | null = null
function note(f: number, at: number, long: number, type: OscillatorType, loud: number, to = f) {
  if (!getData().sound) return
  ctx ??= new AudioContext(); void ctx.resume()
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + long)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + long + 0.02)
}
const snd = {
  /** A key being wound: a ratchet, each tooth a little higher. */
  wind: () => { for (let i = 0; i < 5; i++) { note(900 + i * 130, i * 0.032, 0.02, 'square', 0.022); note(2600, i * 0.032, 0.008, 'triangle', 0.04) } },
  /** Clockwork running down as it drives: the longer the slide, the longer the whirr. */
  run: (cells: number) => { const n = 4 + cells * 3; for (let i = 0; i < n; i++) note(520 - i * 7, i * 0.019, 0.015, 'triangle', 0.05) },
  /** Tin on something soft, on wood, or on tin. */
  tin: (big: number) => { note(190, 0, 0.1, 'sine', 0.14 * big, 110); note(1180, 0.002, 0.16, 'triangle', 0.045 * big, 1120); note(1890, 0.002, 0.1, 'sine', 0.03 * big) },
  clank: () => { for (const [f, l] of [[830, 0.2], [1245, 0.16], [2210, 0.12]]) note(f, 0, l, 'triangle', 0.06); note(160, 0, 0.08, 'sine', 0.14, 100) },
  stuck: () => { for (let i = 0; i < 7; i++) note(i % 2 ? 310 : 270, i * 0.045, 0.03, 'square', 0.022) },
  /** A music box. Zip plays alone; on par, everybody joins in with a part of their own. */
  home: (par: boolean) => { const tune = [1047, 1319, 1568, 2093, 1568, 2093]; tune.forEach((f, i) => { note(f, i * 0.13, 0.5, 'triangle', 0.09); note(f * 2, i * 0.13, 0.2, 'sine', 0.025); if (par) { note(f / 2, i * 0.13, 0.45, 'sine', 0.06); note(f * 0.75, i * 0.13 + 0.065, 0.3, 'triangle', 0.035) } }) },
}

// ---------- boards for each moment ----------
interface Scene { board: Board; play: Move[] }
type Path = ReturnType<typeof trace>
/** The first dealt board whose robots could make a slide like this. */
function find(make: (seed: number) => Board, like: (b: Board, m: Move, t: Path) => boolean): Scene {
  let last: Board | null = null
  for (let s = 1; s < 120; s++) { last = make(s); for (let robot = 0; robot < last.robots.length; robot++) for (let dir = 0; dir < 4; dir++) { const t = trace(last.n, last.walls, last.robots, robot, dir, last.pieces); if (!(robot === 0 && t.to === last.target) && like(last, { robot, dir }, t)) return { board: last, play: [{ robot, dir }] } } }
  return { board: last!, play: [] }
}
const medium = (s: number) => generate('Medium', seeded(s)), inner = (b: Board, c: number, d: number) => { const r = Math.floor(c / b.n), q = c % b.n; return !(d === 0 ? r === 0 : d === 1 ? q === b.n - 1 : d === 2 ? r === b.n - 1 : q === 0) }
const BIT = [1, 2, 4, 8]
const withPiece = (k: PieceKind) => () => find(s => debut(k, 1, seeded(s)), (_b, _m, t) => t.path.length > 2 && t.path.some(q => (k === 'door' ? q.door !== undefined && !q.shut : k === 'bumper' ? q.event === 'bump' : k === 'pad' ? q.event === 'pad' : q.event === 'warp-in')))
const solved = (level: Level, seed: number) => (): Scene => { const board = generate(level, seeded(seed)); return { board, play: [...board.solution] } }
const MOMENTS: { label: string; make: () => Scene }[] = [
  { label: 'A long slide into a wall', make: () => find(medium, (b, m, t) => t.path.length >= 4 && !!(b.walls[t.to] & BIT[m.dir]) && inner(b, t.to, m.dir)) },
  { label: 'One bumps into another', make: () => find(medium, (b, m, t) => t.path.length >= 3 && !(b.walls[t.to] & BIT[m.dir])) },
  { label: "Can't move", make: () => find(medium, (_b, _m, t) => t.path.length === 1) },
  ...PIECES.map(k => ({ label: { bumper: 'Bumper', door: 'One-way door', portal: 'Portals', pad: 'Sticky pad' }[k], make: withPiece(k) })),
  { label: 'Zip gets the star', make: solved('Easy', 5) }, { label: 'A whole Hard board', make: solved('Hard', 3) },
]

export default function RobotsToys() {
  const [look, setLook] = useState<Look>('playroom'), [level, setLevel] = useState<Level>('Hard'), [n, setN] = useState(0), [scene, setScene] = useState<Scene>(() => ({ board: generate('Hard', seeded(3)), play: [] }))
  useImmersive(true)
  const begin = (s: Scene) => { setScene(s); setN(k => k + 1); window.scrollTo({ top: 0 }) }
  const deal = (l: Level) => { setLevel(l); begin({ board: generate(l, Math.random, undefined, [...PIECES]), play: [] }) }
  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Robots" back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={look} onChange={v => { setLook(v); setN(k => k + 1) }} options={[{ v: 'playroom', label: 'Playroom' }, { v: 'moon', label: 'Tiny moon' }, { v: 'today', label: 'Today' }]} /></div>
      <Play key={`${look}${n}`} look={look} scene={scene} onAgain={() => begin({ ...scene, play: [] })} onNew={() => deal(level)} />
      <Card className="mt-5">
        <p className="mb-2 font-bold text-muted">Watch</p>
        <div className="flex flex-wrap gap-2">{MOMENTS.map(m => <Btn key={m.label} tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={() => begin(m.make())}>{m.label}</Btn>)}</div>
        <p className="mb-2 mt-4 font-bold text-muted">Listen (new sounds)</p>
        <div className="flex flex-wrap gap-2">{([['Wound up', snd.wind], ['Driving', () => snd.run(4)], ['Into a wall', () => snd.tin(1)], ['Into each other', snd.clank], ['Stuck', snd.stuck], ['Home', () => snd.home(false)], ['Home on par', () => snd.home(true)]] as const).map(([l, go]) => <Btn key={l} tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={() => go()}>{l}</Btn>)}</div>
        <p className="mb-2 mt-4 font-bold text-muted">New board</p>
        <Segmented value={level} onChange={deal} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </Card>
    </div>
  )
}

function Play({ look, scene, onAgain, onNew }: { look: Look; scene: Scene; onAgain: () => void; onNew: () => void }) {
  const b = scene.board, dark = useTheme() === 'dark', today = look === 'today', [, redraw] = useState(0), [sel, setSel] = useState(0), [moods, setMoods] = useState<(Mood | null)[]>([null, null, null]), [said, setSaid] = useState(''), idle = useRef(performance.now()), timers = useRef<number[]>([])
  const told = useRef<(e: Tell) => void>(() => {})
  const make = useCallback(() => { const o = { board: b, make: makeCanvas, tell: (e: Tell) => told.current(e) }; return look === 'today' ? new TodayShow(o) : new RobotToys(o, look) }, [b, look])
  const { canvas, show, live, failed } = useBuddies<RobotToys | TodayShow, void>(make, { now: true, dark, also: loadToys })
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => { timers.current.forEach(clearTimeout) }, [])
  const mood = (i: number, m: Mood | null, ms?: number) => { setMoods(a => a.map((x, j) => (j === i ? m : x))); if (ms) later(() => { setMoods(a => a.map((x, j) => (j === i && x === m ? null : x))) }, ms) }
  const say = (i: number, text: string, ms = 0) => { later(() => { show?.say(i, text); setSaid(`${CAST[i].name}: ${text}`) }, ms) }
  useEffect(() => { show?.setMoods(moods) }, [show, moods])
  // Bop dozes off when nobody does anything.
  useEffect(() => { const id = window.setInterval(() => { if (performance.now() - idle.current > 7000) setMoods(a => (a[1] ? a : [a[0], 'sleepy', a[2]])) }, 700); return () => { clearInterval(id) } }, [])

  useEffect(() => {
    told.current = e => {
      if (!show) return
      const s = show as RobotShow; idle.current = performance.now(); redraw(k => k + 1)
      if (e.k === 'go') { setSel(e.i); if (today) sfx.whirr(e.cells); else snd.run(e.cells); sfx.voice(e.i); mood(e.i, 'wow'); if (e.cells >= 3) say(e.i, line(CAST[e.i].go)) }
      else if (e.k === 'stop') {
        buzz(10)
        if (e.on === 'robot') { if (today) sfx.knock(); else snd.clank(); const H = CAST[e.hit]; if (e.i === 0 && H.help) { mood(e.hit, 'happy', 1100); say(e.hit, H.help, 120) } else { mood(e.hit, 'cross', 900); if (H.hit) say(e.hit, H.hit, 60) } }
        else if (e.on !== 'pad') { if (today) sfx.thud(); else snd.tin(Math.min(1, 0.5 + e.cells * 0.12)); if (e.cells >= 3) say(e.i, line(CAST[e.i].bonk), 80) }
        mood(e.i, e.cells >= 4 ? 'dizzy' : null, e.cells >= 4 ? 800 : undefined)
      } else if (e.k === 'strain') { if (today) sfx.robotStrain(); else snd.stuck(); buzz(8); mood(e.i, 'cross', 700); say(e.i, line(CAST[e.i].blocked)) }
      else if (e.k === 'piece') { if (e.how === 'bump') sfx.robotTwang(); else if (e.how === 'door') sfx.swing(); else if (e.how === 'warp') sfx.warp(); else sfx.squelch() }
      else if (e.k === 'pick') { setSel(e.i); if (today) sfx.voice(e.i); else snd.wind(); mood(e.i, 'happy', 500) }
      else if (e.k === 'home') { const par = s.hist.length <= b.par; if (today) sfx.solved(par); else snd.home(par); setMoods(['happy', 'happy', 'happy']); say(0, CAST[0].win) }
      else if (e.k === 'five') { sfx.robotFive(); say(e.i, CAST[e.i].five) }
    }
  })
  // The moment that was asked for, move by move.
  useEffect(() => {
    if (!show || !live) return
    if (import.meta.env.DEV) (window as unknown as { toys: unknown }).toys = { show }
    if (!scene.play.length) return
    const ids = scene.play.flatMap((m, k) => [window.setTimeout(() => { show.pick(m.robot) }, 500 + k * 1500), window.setTimeout(() => { show.go(m.robot, m.dir) }, 1000 + k * 1500)])
    return () => { ids.forEach(clearTimeout) }
  }, [show, live, scene])

  const spots = show?.reach ?? [], pos = show?.pos ?? b.robots, moves = show?.hist.length ?? 0, home = show?.state === 'home'
  const tap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!show) return
    const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, c = show.cellAt(x, y), spot = spots.find(q => q.to === c), i = show.robotAt(x, y)
    // A lit square wins over the head of a toy that stands in front of it.
    if (spot && !pos.includes(c)) show.go(sel, spot.dir); else if (i >= 0) show.pick(i); else if (pos.includes(c)) show.pick(pos.indexOf(c))
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[e.key]; if (d !== undefined) { e.preventDefault(); show?.go(sel, d) } else if ('123'.includes(e.key) && e.key) show?.pick(Number(e.key) - 1); else if (e.key === 'z') { show?.undo(); redraw(k => k + 1) } }
    window.addEventListener('keydown', key); return () => { window.removeEventListener('keydown', key) }
  }, [show, sel])
  const at = useMemo(() => (show instanceof RobotToys ? spots.map(s => show.spot(s.to)) : []), [show, spots])
  return (
    <div>
      <div className="mb-2 flex items-center justify-between rounded-3xl bg-card px-4 py-2 font-extrabold text-muted shadow-[0_5px_0_var(--color-side)]"><span>Moves <b className="num font-display text-lg text-ink">{moves}</b></span><span>{home ? (moves <= b.par ? 'Right on par!' : 'Home!') : `${b.n}×${b.n}`}</span><span>Par <b className="num font-display text-lg text-ink">{b.par}</b></span></div>
      <div className="relative">
        <canvas ref={canvas} onPointerDown={tap} role="img" aria-label={`Robots, ${b.n} by ${b.n}. ${CAST[sel].name} is picked.`} className="block w-full cursor-pointer rounded-3xl bg-soft shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: today ? `1000 / ${showHeight(1000)}` : `${STAGE.w} / ${STAGE.h}`, touchAction: 'manipulation' }} />
        {failed && !live && <p className="absolute inset-0 grid place-items-center font-bold">This browser can't show it in 3D.</p>}
        {at.map((p, k) => <button key={spots[k].dir} type="button" aria-label={`Slide ${CAST[sel].name} ${WAYS[spots[k].dir]}`} onClick={() => show?.go(sel, spots[k].dir)} className="pointer-events-none absolute size-11 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 focus-visible:opacity-100 focus-visible:outline-3" style={{ left: `${p.left}%`, top: `${p.top}%` }} />)}
        <p aria-live="polite" className="sr-only">{said}</p>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3"><Btn tone="white" depth={5} className="!px-2 text-base" disabled={!moves || home} onClick={() => { show?.undo(); sfx.tap(); redraw(k => k + 1) }}>Undo</Btn><Btn tone="white" depth={5} className="!px-2 text-base" onClick={onAgain}>Restart</Btn><Btn tone="violet" depth={5} className="!px-2 text-base" onClick={onNew}>New</Btn></div>
    </div>
  )
}
