import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { makeCanvas, mayPlay, useShow } from '../components/show/stage'
import { useTilt } from '../components/show/tilt'
import { hiss, tone } from '../lib/audio'
import { deal, goodnight, hint, isDark, litCount, par, press, SIZES, windDown, type Size } from '../lib/glow'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { NIGHTS, PLACE_NAMES, PLACES, type Look, type NightId } from './glow-art'
import { FACE, GlowShow, type Tell } from './glow-show'

/** Lab: three night boards for Glow, playable on its real rules and with its real music box. Nothing here is saved. Delete it once one is built. */

const LOOKS: Record<Look, { name: string; says: string }> = {
  lanterns: { name: 'Lanterns', says: 'Your note as written: lamps on strings in the sky, and their light falls on the clouds. Asleep, they hang their heads under a nightcap.' },
  windows: { name: 'Neighbours', says: 'Every light is somebody’s bedroom. The lamp shines out on the wall, and when it goes off the blind comes down.' },
  pond: { name: 'Pond', says: 'Water lilies, seen from above. Open ones light the water, so you can see what swims under them. Asleep, they shut.' },
}

/** New sounds, proposed. The notes, the goodnight and the last chord are Glow's own. */
function play(look: Look, e: Tell) {
  if (e === 'click') buzz(10)
  if (!getData().sound || !mayPlay()) return
  if (e === 'click') { if (look === 'pond') { tone(620, 0, 0.09, 'sine', 0.05, 980); hiss(0, 0.05, 0.02, 2400, 700) } else { hiss(0, 0.018, 0.05, 5200, 2400); hiss(0.045, 0.022, 0.06, 3600, 1500); if (look === 'windows') hiss(0.07, 0.12, 0.018, 1400, 3200) } }
  else if (e === 'land') sfx.glowLand()
  else if (e === 'stir') { hiss(0, 0.22, 0.018, 900, 1900); hiss(0.3, 0.26, 0.014, 1700, 800) }
  else if (e === 'shush') hiss(0, 0.32, 0.025, 4200, 2200)
}

interface Game { n: Size; start: number[]; board: number[]; odd: number[]; taps: number; best: number | null; key: number }
let deals = 0
const game = (n: Size, board: number[]): Game => ({ n, start: board, board, odd: Array(n * n).fill(0), taps: 0, best: par(board, n), key: ++deals })
/** A board that can be cleared: the lab leaves the impossible ones to the real game. */
const clearable = (n: Size) => { for (;;) { const b = deal(Math.random, n); if (par(b, n) !== null) return b } }
const oneLeft = (n: Size) => { const b = Array<number>(n * n).fill(0); b[Math.floor(n / 2) * n + 1] = 1; return b }

export default function GlowNight() {
  const calm = !!useReducedMotion()
  const [look, setLook] = useState<Look>('windows'), [night, setNight] = useState<NightId>('dusk'), [round, setRound] = useState(0)
  const [moon, setMoon] = useState(true), [pools, setPools] = useState(true), [grey, setGrey] = useState(false)
  const [g, setG] = useState(() => game(4, clearable(4))), [phase, setPhase] = useState<'play' | 'ending' | 'done'>('play')
  const now = useRef({ g, phase }); now.current = { g, phase }
  const place = PLACES[round % PLACES.length], show = useRef<GlowShow | null>(null), cv = useShow(show), timers = useRef<number[]>([])
  const spots = useMemo(() => GlowShow.spots(g.n), [g.n])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const hold = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => hold, [])
  const tilt = useTilt(at => { if (show.current) show.current.tilt = at }, calm)

  // A new board, look or place is a new show; the night and the light only repaint it.
  useEffect(() => {
    hold(); setPhase('play')
    const s = new GlowShow({ look, night, place, n: now.current.g.n, board: now.current.g.board, calm, moon, pools, make: makeCanvas, tell: e => play(look, e) })
    show.current = s
    return () => { if (show.current === s) show.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look, place, g.key, calm])
  useEffect(() => { show.current?.repaint({ night, moon, pools }) }, [night, moon, pools])

  const fresh = (n: Size, board = clearable(n)) => { hold(); setPhase('play'); setG(game(n, board)) }
  const solve = (x: Game) => {
    const end = goodnight(x.odd, x.n), full = x.best !== null && x.taps <= x.best, f = FACE * 1000
    setPhase('ending')
    show.current?.solve({ notes: end.notes, rest: end.rest, wave: windDown, full })
    if (mayPlay()) { end.notes.forEach(o => later(() => sfx.glowNight(Math.floor(o.pos / x.n), o.pos % x.n, x.n, o.left), f + o.ms)); later(() => { sfx.glowRest(full); buzz(20) }, f + end.rest) }
    later(() => setPhase('done'), f + end.rest + (full ? 2300 : 1300))
  }
  const tap = (pos: number) => {
    const { g: x, phase: p } = now.current
    if (p !== 'play') { show.current?.hush(pos); return }
    const board = press(x.board, x.n, pos)
    if (!board) return
    const odd = x.odd.slice(); odd[pos] ^= 1
    const next = { ...x, board, odd, taps: x.taps + 1 }
    now.current = { g: next, phase: p }; setG(next); show.current?.tap(pos, board)
    if (mayPlay()) sfx.glowTap(Math.floor(pos / x.n), pos % x.n, x.n, board[pos] === 1)
    if (isDark(board)) solve(next)
  }
  const best = () => { const { g: x } = now.current, h = hint(x.board, x.n); if (h) tap(h.cell) }
  /** Plays best taps until one is left to do. */
  const nearly = () => {
    const x = { ...game(g.n, clearable(g.n)) }
    for (let h = hint(x.board, x.n); h && h.left > 1; h = hint(x.board, x.n)) { x.board = press(x.board, x.n, h.cell)!; x.odd = x.odd.map((v, i) => (i === h!.cell ? v ^ 1 : v)); x.taps++ }
    fresh(g.n); setG({ ...x, start: x.start, key: ++deals })
  }
  const lit = litCount(g.board), done = phase !== 'play', jumps: [string, () => void][] = [
    ['Best tap', best], ['One left awake', () => fresh(g.n, oneLeft(g.n))], ['One tap to go', nearly], ['Next place', () => setRound(r => r + 1)],
  ]
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Glow at night" sub="Three boards to try. Put every light to sleep." back="/lab" />
      <div className="grid gap-3">
        <Segmented value={look} onChange={setLook} options={(Object.keys(LOOKS) as Look[]).map(v => ({ v, label: LOOKS[v].name }))} />
        <Segmented value={night} onChange={setNight} options={(Object.keys(NIGHTS) as NightId[]).map(v => ({ v, label: NIGHTS[v].name }))} />
        <p className="text-center text-sm font-bold text-muted">{LOOKS[look].says}</p>
        <div className="flex items-center justify-between gap-3">
          <Segmented value={g.n} onChange={n => fresh(n)} options={SIZES.map(v => ({ v, label: `${v}×${v}` }))} />
          <span className="num text-sm font-bold text-muted">{lit} awake · {g.taps} taps · par {g.best ?? 'none'}</span>
        </div>
        <div className="relative mx-auto w-full max-w-[min(430px,56svh)] select-none">
          <canvas ref={cv} role="img" aria-label={done ? `Everyone is asleep, ${PLACE_NAMES[look][place]}` : `Lights, ${g.n} by ${g.n}, ${lit} awake`} className="block aspect-square w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={grey ? { filter: 'grayscale(1)' } : undefined}
            onPointerMove={e => { if (e.pointerType === 'mouse' && show.current && !calm) { const r = e.currentTarget.getBoundingClientRect(); show.current.tilt = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 } } }} />
          {phase === 'play' && spots.map((at, i) => (
            <button key={`${g.key}-${i}`} type="button" className="absolute rounded-2xl" style={at} aria-pressed={!!g.board[i]} onClick={() => tap(i)}
              aria-label={`Row ${Math.floor(i / g.n) + 1}, column ${(i % g.n) + 1}, ${g.board[i] ? 'awake' : 'asleep'}`}
              onPointerEnter={e => { if (e.pointerType === 'mouse' && show.current) show.current.aim = i }} onPointerLeave={() => { if (show.current) show.current.aim = null }}
              onFocus={e => { if (show.current && e.currentTarget.matches(':focus-visible')) show.current.aim = i }} onBlur={() => { if (show.current) show.current.aim = null }} />
          ))}
          {tilt.can && <button type="button" onClick={() => void tilt.toggle()} className="absolute -bottom-2.5 right-2 min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</button>}
        </div>
        <p aria-live="polite" className="min-h-12 text-center font-display text-lg font-bold">
          {phase === 'done' ? <>All along they were {PLACE_NAMES[look][place]}. Goodnight!</> : phase === 'ending' ? 'Everyone asleep…' : 'Tap a light: it and the ones joined to it swap between awake and asleep.'}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Btn tone="white" className="px-3 text-base" disabled={done || g.taps === 0} onClick={() => { setG({ ...g, board: g.start, odd: g.odd.map(() => 0), taps: 0 }); show.current?.set(g.start) }}>Restart</Btn>
          <Btn className="px-3 text-base" onClick={() => { fresh(g.n); if (done) setRound(r => r + 1) }}>{done ? 'Next board' : 'New board'}</Btn>
        </div>
        <Card className="grid gap-3">
          <p className="font-display font-bold">Jump to a moment</p>
          <div className="grid grid-cols-2 gap-2">{jumps.map(([name, go]) => <Btn key={name} tone="lilac" depth={4} className="px-2 py-2.5 text-sm" onClick={go} disabled={name === 'Best tap' && (done || g.best === null)}>{name}</Btn>)}</div>
          <p className="font-display font-bold">Check it yourself</p>
          <div className="grid gap-2">
            <Btn tone="white" depth={4} className="px-2 py-2.5 text-sm" aria-pressed={moon} onClick={() => setMoon(v => !v)}>{moon ? 'As pools close: moonlight comes up' : 'As pools close: it really gets dark'}</Btn>
            <div className="grid grid-cols-2 gap-2">
              <Btn tone="white" depth={4} className="px-2 py-2.5 text-sm" aria-pressed={pools} onClick={() => setPools(v => !v)}>{pools ? 'Pools: on' : 'Pools: off'}</Btn>
              <Btn tone="white" depth={4} className="px-2 py-2.5 text-sm" aria-pressed={grey} onClick={() => setGrey(v => !v)}>{grey ? 'Colour: off' : 'Colour: on'}</Btn>
            </div>
          </div>
          <p className="text-sm font-semibold text-muted">A darker board isn’t a closer one in this game: about 4 in 10 of the best taps wake more lights than they put to sleep. So by default the moon comes up where a lamp goes out.</p>
        </Card>
      </div>
    </div>
  )
}
