import { useEffect, useRef, useState } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import GlowBoard, { FACE_MS, LAND_MS } from '../components/GlowBoard'
import { isDark, litCount, par, press, reach, scramble, solve } from '../lib/glow'
import { getData } from '../lib/storage'

/**
 * glow-2 · Each bulb plays a note (docs/hooks/glow.md). Three ways the notes
 * could sound, on the real Glow board and rules. Sound only: nothing here is
 * saved or scored. The sounds use a local copy of sound.ts's `tone`, so they
 * move into `sfx` only once a direction is picked.
 */

let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
const on = () => { try { return getData().sound && typeof window !== 'undefined' } catch { return false } }
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  const c = ac()
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}

type Dir = 'chime' | 'sing' | 'encore'
type NoteMap = 'pattern' | 'wide'
const SCALE = [0, 2, 4, 7, 9]
const NAMES = ['C', 'D', 'E', 'G', 'A']
/** Pattern's map: one step per column to the right and per row up. "Wide" climbs two steps per row, so no two bulbs in a column or row share a note. */
const step = (pos: number, n: number, map: NoteMap) => { const r = Math.floor(pos / n), c = pos % n; return c + (map === 'wide' ? 2 : 1) * (n - 1 - r) }
const semis = (p: number) => SCALE[p % 5] + 12 * Math.floor(p / 5)
const BASE = 261.63 // C4
const freqOf = (pos: number, n: number, map: NoteMap) => BASE * Math.pow(2, semis(step(pos, n, map)) / 12)
const nameOf = (pos: number, n: number, map: NoteMap) => { const p = step(pos, n, map); return `${NAMES[p % 5]}${4 + Math.floor(p / 5)}` }

/** The bulb's own note: a soft triangle, like Pattern's pads. */
const note = (pos: number, n: number, map: NoteMap, at = 0, vol = 0.11) => tone(freqOf(pos, n, map), at, 0.26, 'triangle', vol)
/** Today's darkness chime (sfx.correct), at a given volume. */
const chime = (level: number, at: number, vol: number) => { const base = 520 * Math.pow(2, Math.min(level, 12) / 12); tone(base, at, 0.12, 'triangle', vol); tone(base * 1.5, at + 0.06, 0.14, 'triangle', vol * 0.67) }
const darkLevel = (b: readonly number[]) => Math.max(0, 12 - Math.round((litCount(b) / b.length) * 12))

/** One press, as each direction would sound it. */
function pressSound(dir: Dir, map: NoteMap, before: readonly number[], after: readonly number[], pos: number, n: number) {
  if (!on()) return
  const land = LAND_MS / 1000
  note(pos, n, map)
  if (dir === 'sing') {
    // Sparks sing: each light that falls asleep as its spark lands rings its note an octave up; each one that wakes gives a low blip.
    reach(pos, n).filter(q => q !== pos).forEach((q, i) => {
      const f = freqOf(q, n, map)
      if (before[q] && !after[q]) tone(f * 2, land + i * 0.015, 0.2, 'sine', 0.05)
      else tone(f / 2, land + i * 0.015, 0.08, 'triangle', 0.04)
    })
  } else chime(darkLevel(after), land, 0.09)
}

/** The ending. Encore: each bulb that counted rings as its face winks in the good-job wave; the others play today's trio. */
function winSound(dir: Dir, map: NoteMap, odd: readonly number[], n: number) {
  if (!on()) return
  ;[523, 659, 784, 1046].forEach((f, i) => tone(f, LAND_MS / 1000 + 0.15 + i * 0.09, 0.22, 'triangle', 0.16))
  if (dir === 'encore') odd.forEach((v, pos) => { if (v) note(pos, n, map, (FACE_MS + (Math.floor(pos / n) + (pos % n)) * 70) / 1000, 0.13) })
  else [523, 659, 784].forEach((f, i) => { tone(f, FACE_MS / 1000 + i * 0.07, 0.12, 'triangle', 0.13); tone(f, FACE_MS / 1000 + 0.24, 0.45, 'triangle', 0.1) })
}

interface G { n: number; start: number[]; board: number[]; par: number; presses: number; last: number | null; odd: number[]; deal: number }
let deals = 0
const atStart = (x: G): G => ({ ...x, board: x.start, presses: 0, last: null, odd: Array(x.n * x.n).fill(0) })
const fresh = (n: number): G => { const b = scramble(Math.random, n as 3 | 4 | 5); return { n, start: b, board: b, par: par(b, n)!, presses: 0, last: null, odd: Array(n * n).fill(0), deal: ++deals } }

const DIRS: { v: Dir; label: string; say: string }[] = [
  { v: 'chime', label: 'A · Note + chime', say: 'Each tap plays its bulb\'s note. The chime that climbs as the board darkens still follows, a little softer.' },
  { v: 'sing', label: 'B · Sparks sing', say: 'Each tap plays its bulb\'s note, then every light its sparks put to sleep rings its own note higher, and every light that wakes gives a low blip. No darkness chime: a dark board sounds bright.' },
  { v: 'encore', label: 'C · Note + encore', say: 'As A while you play. On a solve, the bulbs that counted (the dots) sing again as the good-job wave reaches them. Order never matters in Glow, so a par solve always plays the same tune.' },
]

export default function GlowNotesProto() {
  const [dir, setDir] = useState<Dir>('encore')
  const [map, setMap] = useState<NoteMap>('pattern')
  const [g, setGState] = useState(() => fresh(4))
  // The board is kept in a ref too, so timed presses read the latest one and sounds never run inside a state updater.
  const gRef = useRef(g)
  const setG = (x: G) => { gRef.current = x; setGState(x) }
  const [playing, setPlaying] = useState(false)
  const timers = useRef<number[]>([])
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; setPlaying(false) }
  useEffect(() => stop, [])
  const solved = isDark(g.board) && g.presses > 0

  const tapOn = (x: G, pos: number): G => {
    const board = press(x.board, x.n, pos)!
    const odd = x.odd.slice(); odd[pos] ^= 1
    pressSound(dir, map, x.board, board, pos, x.n)
    if (isDark(board)) winSound(dir, map, odd, x.n)
    return { ...x, board, presses: x.presses + 1, last: pos, odd }
  }
  const tap = (pos: number) => { if (solved || playing) return; setG(tapOn(gRef.current, pos)) }

  /** Plays presses one by one from the start of this board. */
  const play = (seq: number[]) => {
    stop(); setPlaying(true)
    setG(atStart(gRef.current))
    seq.forEach((pos, i) => timers.current.push(window.setTimeout(() => setG(tapOn(gRef.current, pos)), 500 + i * 420)))
    timers.current.push(window.setTimeout(() => setPlaying(false), 500 + seq.length * 420 + FACE_MS + 1200))
  }
  const parWay = () => solve(g.start, g.n) ?? []
  /** The par presses plus two extra lights pressed twice each, all shuffled: still dark at the end, but it rambles. */
  const longWay = () => {
    const s = parWay(), extra = [0, 1].map(() => Math.floor(Math.random() * g.n * g.n))
    // Shuffle until no press before the last one leaves the board dark; failing that, the extra pairs go first (they cancel, and no part of a par solve is dark).
    for (let tries = 0; tries < 60; tries++) {
      const seq = [...s, ...extra, ...extra]
      for (let i = seq.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [seq[i], seq[j]] = [seq[j], seq[i]] }
      let b: number[] = g.start, early = false
      seq.forEach((pos, i) => { b = press(b, g.n, pos)!; if (i < seq.length - 1 && isDark(b)) early = true })
      if (!early) return seq
    }
    return [...extra, ...extra, ...s]
  }
  const scale = () => {
    stop()
    if (!on()) return
    for (let r = g.n - 1, k = 0; r >= 0; r--) for (let c = 0; c < g.n; c++, k++) note(r * g.n + c, g.n, map, k * 0.16)
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Glow: bulb notes" sub="glow-2. Turn sound on, then tap, or let it play a par solve and a long one." back="/lab" />
      <div className="mb-3 flex flex-wrap justify-center gap-2">
        <Segmented value={dir} onChange={v => { stop(); setDir(v) }} options={DIRS.map(d => ({ v: d.v, label: d.label }))} />
      </div>
      <Card tone="sky" className="mb-4 text-sm font-bold">{DIRS.find(d => d.v === dir)!.say}</Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={g.n} onChange={v => { stop(); setG(fresh(v)) }} options={[{ v: 3, label: '3×3' }, { v: 4, label: '4×4' }, { v: 5, label: '5×5' }]} />
        <span className="num rounded-2xl bg-card px-3 py-1.5 text-sm font-bold text-muted shadow-[0_3px_0_var(--color-side)]">{g.presses} presses · par {g.par}</span>
      </div>
      <Card className="p-4">
        <GlowBoard n={g.n} board={g.board} last={g.last} presses={g.presses} solved={solved} perfect={solved && g.presses <= g.par}
          odd={dir === 'encore' || solved ? g.odd : null} deal={g.deal} onTap={tap} disabled={solved || playing} />
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Btn tone="mint" onClick={() => play(parWay())} disabled={playing} className="px-3 text-base">Play par solve</Btn>
          <Btn tone="sun" onClick={() => play(longWay())} disabled={playing} className="px-3 text-base">Play a long way</Btn>
          <Btn tone="white" onClick={() => { stop(); setG(atStart(g)) }} className="px-3 text-base">Restart</Btn>
          <Btn tone="violet" onClick={() => { stop(); setG(fresh(g.n)) }} className="px-3 text-base">New board</Btn>
        </div>
        {solved && dir === 'encore' && (
          <p className="mt-3 text-center text-sm font-bold text-muted">
            You pressed {g.presses}; the {g.odd.filter(Boolean).length} with dots are the ones that counted, and they sang the encore.
          </p>
        )}
      </Card>
      <Card className="mt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="font-display text-lg font-bold">Which note is where</span>
          <Segmented value={map} onChange={setMap} options={[{ v: 'pattern', label: "Pattern's" }, { v: 'wide', label: 'Wider' }]} />
        </div>
        <div className="mx-auto grid max-w-64 gap-1" style={{ gridTemplateColumns: `repeat(${g.n}, minmax(0, 1fr))` }}>
          {g.board.map((_, pos) => (
            <span key={pos} className="num rounded-lg bg-soft py-1 text-center text-xs font-bold text-body">{nameOf(pos, g.n, map)}</span>
          ))}
        </div>
        <p className="mt-2 text-center text-xs font-semibold text-muted">
          {map === 'pattern' ? 'As in Pattern: a step up for each column right and each row up, on C D E G A.' : 'Two steps per row up, so every bulb in a row or a column has its own note; 5×5 spans over two octaves.'}
        </p>
        <div className="mt-3 flex justify-center"><Btn tone="white" onClick={scale} className="px-4 text-base">Hear every bulb</Btn></div>
      </Card>
    </div>
  )
}
