import { useCallback, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { QuestionCard, XyloStage, type KeyHit, type Said } from '../components/BeatPieces'
import { useBuddies } from '../components/buddies/useBuddies'
import { hiss, tone } from '../lib/audio'
import { bpmFor, COUNT_IN, isDownbeat, isSpeedUp, ROWS, trackById, type TrackId } from '../lib/beatTables'
import { useImmersive } from '../lib/immersive'
import { ac } from '../lib/audio'
import { beatClock, buzz, on, sfx, tickAt } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { BeatRun } from './blender/beatRun'
import { BeatShow, loadBeat, type Look } from './blender/beatShow'

/**
 * Beat Tables with a band, three ways to see it and today's, for the user to
 * choose from. The rules, the clock and the judge are the game's own. Nothing
 * is saved, and there's no XP.
 */
type Way = Look | 'today'
const TRACKS: TrackId[] = ['x2', 'x5', 'x7', 'mix']
interface Go { first: number; auto: boolean; /** The row the player who plays by itself gets wrong. */ slip?: number }
const YOU: Go = { first: 0, auto: false }
const MOMENTS: { label: string; go: Go }[] = [
  { label: 'The drummer comes on', go: { first: 3, auto: true } }, { label: 'One loses the beat', go: { first: 14, auto: true, slip: 16 } }, { label: 'The big finish', go: { first: 20, auto: true } }, { label: 'A whole perfect run', go: { first: 0, auto: true } },
]

/** What each player adds to one beat, at an exact time: drums, bass, horn, maracas. Bass and horn go round C, A minor, F, G, which any note of the tune sits well on. */
const ROOT = [130.81, 110, 87.31, 98], CHORD = [[261.63, 329.63, 392], [261.63, 329.63, 440], [261.63, 349.23, 440], [246.94, 293.66, 392]]
function bandBeat(run: BeatRun, i: number, when: number) {
  if (!on()) return
  const { here, lost } = run.band, at = Math.max(0, when - ac().currentTime), b = i - COUNT_IN, half = ((run.beats[i + 1] ?? run.beats[i] + 500) - run.beats[i]) / 2000, bar = ((Math.floor(b / 4) % 4) + 4) % 4, plays = (k: number) => k < here && k !== lost
  if (b < 0) return
  if (plays(0)) { if (b % 2 === 0) tone(150, at, 0.13, 'sine', 0.2, 52); else { hiss(at, 0.09, 0.09, 3800, 900); tone(210, at, 0.05, 'triangle', 0.06) } hiss(at + half, 0.03, 0.03, 9000, 5000) }
  if (plays(1)) { const f = ROOT[bar] * (b % 4 === 2 ? 1.5 : 1); if (b % 4 !== 3) { tone(f, at, 0.3, 'triangle', 0.13); tone(f * 2, at, 0.12, 'sine', 0.05) } }
  if (plays(2) && b % 2 === 0) for (const f of CHORD[bar]) tone(f, at, b % 4 ? 0.12 : 0.24, 'sawtooth', 0.014)
  if (plays(3)) for (const k of [0, half]) hiss(at + k, 0.035, k ? 0.025 : 0.04, 7500, 3500)
}
function lastChord(full: number) { if (!on()) return; for (const [i, f] of [130.81, 261.63, 329.63, 392, 523.25, 659.25, 783.99].slice(0, 3 + full).entries()) { tone(f, i * 0.02, 1.3, 'triangle', 0.07); if (i > 3) tone(f * 2, 0.1 + i * 0.05, 0.5, 'sine', 0.03) } if (full) { hiss(0, 0.7, 0.08, 9000, 2500); tone(150, 0, 0.2, 'sine', 0.22, 48) } }
const myLag = () => { try { return Math.max(0, Math.min(250, Number(JSON.parse(localStorage.getItem('mathme:beat:lag') ?? '0')) || 0)) } catch { return 0 } }

export default function BeatTablesBand() {
  const [way, setWay] = useState<Way>('road'), [track, setTrack] = useState<TrackId>('x5'), [n, setN] = useState(0), [go, setGo] = useState<Go | null>(null), [busy, setBusy] = useState(false)
  useImmersive(true)
  const begin = (g: Go | null) => { setGo(g); setN(k => k + 1); window.scrollTo({ top: 0 }) }
  return (
    <div className="mx-auto max-w-md select-none">
      {/* While you play, the lab's own things make room, so the keys fit on a short phone. */}
      {!busy && <><PageTitle title="Beat Tables" back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={way} onChange={v => { setWay(v); begin(null) }} options={[{ v: 'road', label: 'Road' }, { v: 'box', label: 'Music box' }, { v: 'stand', label: 'Bandstand' }, { v: 'today', label: 'Today' }]} /></div></>}
      <Play key={`${way}${track}${n}`} way={way} track={track} go={go} onBusy={setBusy} onStart={() => { begin(YOU) }} />
      <Card className="mt-5">
        <p className="mb-2 font-bold text-muted">Watch</p>
        <div className="flex flex-wrap gap-2">{MOMENTS.map(m => <Btn key={m.label} tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={() => { begin(m.go) }}>{m.label}</Btn>)}</div>
        <p className="mb-2 mt-4 font-bold text-muted">Track</p>
        <Segmented value={track} onChange={t => { setTrack(t); begin(null) }} options={TRACKS.map(t => ({ v: t, label: trackById(t).label }))} />
      </Card>
    </div>
  )
}

const LANE_OF: Record<string, number> = { '1': 0, '2': 1, '3': 2, j: 0, k: 1, l: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2 }
function Play({ way, track, go, onBusy, onStart }: { way: Way; track: TrackId; go: Go | null; onBusy: (b: boolean) => void; onStart: () => void }) {
  const [run] = useState(() => new BeatRun(track, go?.first ?? 0)), calm = !!useReducedMotion(), dark = useTheme() === 'dark', [said, setSaid] = useState<Said | null>(null), [keys, setKeys] = useState<KeyHit[]>(() => [0, 1, 2].map(() => ({ n: 0, kind: 'open' }))), [, redraw] = useState(0)
  const make = useCallback(() => new BeatShow(run, way as Look), [run, way]), { canvas, show, live, failed } = useBuddies(make, { now: true, dark, also: loadBeat })
  const ready = way === 'today' || live || failed, flat = way === 'today' || way === 'stand', count = useRef(0)
  useEffect(() => {
    if (!show) return
    if (import.meta.env.DEV) (window as unknown as { band: unknown }).band = { show, run }
    return () => { show.close() }
  }, [show, run])
  useEffect(() => run.on(e => {
    if (e.k === 'tap') sfx.tap()
    else if (e.k === 'hit') { sfx.xylo(e.note, e.grade === 'perfect'); buzz(12); setSaid(s => ({ n: (s?.n ?? 0) + 1, lane: e.lane, text: e.grade === 'perfect' ? 'Perfect' : 'Good', good: true })) }
    else if (e.k === 'miss') { sfx.beatMiss(); buzz(40); setSaid(s => ({ n: (s?.n ?? 0) + 1, lane: e.lane ?? run.rows[e.row].lane, text: e.lane === null ? 'Missed' : 'Wrong key', good: false })) }
    else if (e.k === 'end' && way !== 'today') { lastChord(run.band.here); buzz([40, 80, 60]) }
    const lane = 'lane' in e ? e.lane : null, kind = e.k === 'hit' ? e.grade : e.k === 'miss' ? 'miss' as const : 'open' as const
    if (lane !== null) setKeys(ks => ks.map((k, i) => (i === lane ? { n: k.n + 1, kind } : k))); else redraw(k => k + 1)
  }), [run, way])
  const playing = !!go && ready && !run.over
  useEffect(() => { onBusy(playing); return () => { onBusy(false) } }, [playing, onBusy])
  useEffect(() => {
    if (!go || !ready) return
    const lag = myLag(), clock = beatClock(run.beats.map(b => b - run.from), (i, when) => { if (run.beats[i] < run.from - 1 || run.over) return; tickAt(when, isDownbeat(i)); if (way !== 'today') bandBeat(run, i, when) }), t0 = clock.t0 - run.from
    run.clock = () => performance.now() - t0 - (go.auto ? 0 : lag)
    let raf = 0, sped = Math.floor(run.beat(run.from))
    const frame = () => {
      raf = requestAnimationFrame(frame); const t = run.now, i = run.next
      if (go.auto && i >= 0 && t >= run.hits[i] - 8) run.tap(go.slip === i ? (run.rows[i].lane + 1) % 3 : run.rows[i].lane, run.hits[i])
      run.pass(t); const b = Math.floor(run.beat(t)); if (b > sped) { sped = b; if (isSpeedUp(b)) sfx.faster() }
      // The flat lanes are the page's to move; the rest only needs to know when the count changes.
      const c = flat ? -1 : Math.min(COUNT_IN, b - run.beats.indexOf(run.from)); if (flat || c !== count.current) { count.current = c; redraw(k => k + 1) }
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); clock.stop() }
  }, [go, ready, run, way, flat])
  useEffect(() => {
    if (!go || go.auto) return
    const onKey = (e: KeyboardEvent) => { if (e.key in LANE_OF && !e.repeat) { e.preventDefault(); run.tap(LANE_OF[e.key]) } }
    window.addEventListener('keydown', onKey); return () => { window.removeEventListener('keydown', onKey) }
  }, [go, run])
  const tap = (l: number) => { if (go && !go.auto) run.tap(l) }, next = run.next, first = go ? run.beats.indexOf(run.from) : 0, left = go ? COUNT_IN - Math.max(0, Math.floor(run.beat()) - first) : 0, before = !!go && left > 0
  const rows = run.rows.map((r, i) => ({ i, y: run.along(i), opts: r.opts, lane: r.lane, mark: run.marks[i], hitLane: run.lanes[i] })).filter(r => go && r.y > -0.15 && r.y < 1.3)
  const stage = (cls: string) => (
    <div className={`relative w-full overflow-hidden rounded-[28px] ${cls}`} style={{ background: dark ? 'linear-gradient(#3b2f63, #a37196)' : 'linear-gradient(#bfe6ff, #fff0e2)' }}>
      <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full ${live ? '' : 'opacity-0'}`} />
      {failed && <p className="p-4 font-semibold text-deep" role="status">This browser can't show the 3D part.</p>}
      {!flat && [0, 1, 2].map(l => (
        <button key={l} type="button" aria-label={`Lane ${l + 1}`} onPointerDown={e => { e.preventDefault(); tap(l) }} className="absolute bottom-0 h-3/5 touch-none" style={{ left: `${l * 100 / 3}%`, width: '33.4%' }}>
          {said && said.lane === l && !run.over && <span key={said.n} className={`absolute inset-x-0 bottom-1 mx-auto w-fit rounded-full bg-white/90 px-2.5 py-0.5 font-display text-sm font-bold ${said.good ? 'text-deep' : 'text-[#c2264f]'}`}>{said.text}</span>}
        </button>
      ))}
      {!go && ready && <div className="absolute inset-0 grid place-items-center"><Btn tone="mint" className="px-10 py-4 text-2xl" onClick={onStart}>START</Btn></div>}
    </div>
  )
  return (
    <div>
      <div className="mb-2 flex h-12 items-center justify-between gap-2">
        <div className="num font-bold text-muted">{trackById(track).label} · {bpmFor(run.level, Math.max(0, next))} bpm<br /><span className="text-ink">{run.right} of {ROWS}{run.run > 1 ? ` · ${run.run} in a row` : ''}</span></div>
        {go && <QuestionCard k={before ? `c${left}` : next} text={before ? String(left) : next >= 0 ? run.rows[next].q : 'Done!'} still={calm} />}
      </div>
      {way === 'today' ? null : way === 'stand' ? stage('h-[min(26dvh,14rem)] min-h-40') : stage('h-[min(60dvh,33rem)] min-h-80')}
      {flat && <div className="relative mt-3"><XyloStage rows={rows} keys={keys} said={said} onTap={tap} reduce={calm} height={way === 'today' ? 420 : 300} />
        {way === 'today' && !go && <div className="absolute inset-0 grid place-items-center"><Btn tone="mint" className="px-10 py-4 text-2xl" onClick={onStart}>START</Btn></div>}</div>}
      {run.over && <Btn tone="mint" className="mt-3 w-full" onClick={onStart}>Play again</Btn>}
      {go?.auto && !run.over && <p className="mt-2 text-center font-bold text-muted" role="status">Playing by itself</p>}
    </div>
  )
}
