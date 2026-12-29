import { useMemo, useState } from 'react'
import GlowBoard, { FACE_MS, LAND_MS, WAVE_MS } from '../components/GlowBoard'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { darkBoard, deal, encore, isDark, litCount, press, solve } from '../lib/glow'
import { sfx } from '../lib/sound'
import { useData } from '../lib/storage'
import { lightHz, TODAY, VOICES } from './glowVoices'
import { Hundred, Quiz, SoundOff, useCues, type Cue } from './SoundBench'

const N = 4
/** The goodnight slows down: each step of the wave takes a fifth longer than the one before. */
const slower = (step: number) => { let ms = 0; for (let k = 0; k < step; k++) ms += 90 * 1.2 ** k; return ms }
const NAMES = [...VOICES.map(v => v.name), TODAY.name]

export default function SoundGlow() {
  const on = useData().sound
  const [name, setName] = useState(NAMES[0])
  const v = VOICES.find(x => x.name === name) ?? null
  // A real board and its shortest solution: the lights that count.
  const { start, best } = useMemo(() => {
    for (;;) { const start = deal(Math.random, N), best = solve(start, N); if (best && best.length >= 5) return { start, best } }
  }, [])
  const [board, setBoard] = useState(start)
  const [odd, setOdd] = useState(darkBoard(N))
  const [last, setLast] = useState<number | null>(null)
  const [presses, setPresses] = useState(0)
  const [ended, setEnded] = useState<null | 'solved' | 'perfect'>(null)
  const { run, stop } = useCues()

  const play = (f: () => void) => { if (on) f() }
  const reset = () => { stop(); setEnded(null); setBoard(start); setOdd(darkBoard(N)); setLast(null); setPresses(0) }
  /** The sounds of one tap: at once, then as its sparks land. */
  const tapCues = (pos: number, after: readonly number[]): Cue[] => v
    ? [[0, () => play(() => v.tap(lightHz(pos, N), !!after[pos]))], [LAND_MS, () => play(v.land)]]
    : [[0, () => play(() => sfx.glowNote(Math.floor(pos / N), pos % N, N))], [LAND_MS, () => play(() => TODAY.chime(Math.max(0, 12 - Math.round((litCount(after) / after.length) * 12))))]]
  /** From the last tap to the results screen, as the page would play it. */
  const endCues = (counted: readonly number[], full: boolean): Cue[] => {
    const lights = encore(counted, N)
    if (!v) return [[LAND_MS + 150, () => play(full ? TODAY.perfect : TODAY.solved)], ...lights.map(({ pos, step }): Cue => [FACE_MS + step * WAVE_MS, () => play(() => sfx.glowNote(Math.floor(pos / N), pos % N, N))]), [FACE_MS + 550, () => play(TODAY.last)]]
    const end = lights[lights.length - 1].step
    return [...lights.map(({ pos, step }): Cue => [FACE_MS + slower(step), () => play(() => v.night(lightHz(pos, N), 1 - step / Math.max(1, end)))]),
      [FACE_MS + slower(end + 1) + 120, () => play(full ? v.perfect : v.solved)]]
  }
  const tap = (pos: number) => {
    const after = press(board, N, pos)!, counted = odd.slice()
    counted[pos] ^= 1
    setBoard(after); setOdd(counted); setLast(pos); setPresses(p => p + 1)
    if (isDark(after)) { const full = presses + 1 <= best.length; setEnded(full ? 'perfect' : 'solved'); run([...tapCues(pos, after), ...endCues(counted, full)]) }
    else run(tapCues(pos, after))
  }
  /** Straight to the last tap of the solution, and the ending. */
  const finish = (full: boolean) => {
    const pos = best[best.length - 1], counted = darkBoard(N).map((_, i) => (best.includes(i) ? 1 : 0)), dark = darkBoard(N)
    stop(); setEnded(null); setBoard(press(dark, N, pos)!); setLast(null)
    run([[350, () => { setBoard(dark); setOdd(counted); setLast(pos); setPresses(p => p + 1); setEnded(full ? 'perfect' : 'solved') }],
      ...[...tapCues(pos, dark), ...endCues(counted, full)].map(([ms, f]): Cue => [ms + 350, f])])
  }
  const hundred = (i: number) => {
    // Through the solution and back out of it, over and over.
    const pos = best[i % best.length], b = Array.from({ length: (i % (best.length * 2)) + 1 }, (_, k) => best[k % best.length]).reduce<number[]>((x, p) => press(x, N, p)!, start)
    setEnded(null); setBoard(b); setLast(pos); setPresses(p => p + 1); run(tapCues(pos, b))
  }
  const proved = () => { reset(); if (v) play(v.proved); else run([[0, () => play(TODAY.right)]]) }
  const only = (f: () => void) => () => play(f)

  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageTitle title="Glow: three bedtime voices" sub="Which one would you fall asleep to? Listen on a phone speaker first." back="/lab" />
      <SoundOff />
      <Segmented value={name} onChange={n => { reset(); setName(n) }} options={NAMES.map(n => ({ v: n, label: n }))} />
      <p className="font-semibold text-muted">{v?.made ?? TODAY.made}</p>
      <Card>
        <GlowBoard n={N} board={board} last={last} presses={presses} solved={ended !== null} perfect={ended === 'perfect'} waveAt={v ? slower : undefined} onTap={tap} disabled={ended !== null} />
        <p className="mt-3 text-center font-semibold text-muted">Tap the lights. {v ? 'A light going to sleep falls; one waking up rises.' : 'The chime climbs as the board gets darker, even when that is the wrong way.'}</p>
      </Card>
      <Card>
        <h2 className="font-display text-lg font-bold">Endings</h2>
        <p className="font-semibold text-muted">{v ? 'The lights that counted sing goodnight, slower and slower, and then it comes to rest.' : 'The win tune plays over the lights.'}</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Btn silent tone="sun" className="px-2" onClick={() => finish(false)}>Solved</Btn>
          <Btn silent tone="sun" className="px-2" onClick={() => finish(true)}>Perfect</Btn>
          <Btn silent tone="white" className="px-2" onClick={proved}>Proved</Btn>
          <Btn silent tone="white" className="px-2" onClick={() => { reset(); play(v?.circle ?? TODAY.circle) }}>In a circle</Btn>
        </div>
        <Btn silent tone="white" className="mt-3 w-full" onClick={reset}>Wake them all up</Btn>
      </Card>
      <Card><Hundred key={name} name="Tap" gap={550} play={hundred} /></Card>
      <Quiz key={`quiz-${name}`} note="Only where each ending comes to rest, without the lights." sounds={{
        Solved: only(v?.solved ?? TODAY.solved), Perfect: only(v?.perfect ?? TODAY.perfect), Proved: only(v?.proved ?? TODAY.right), 'In a circle': only(v?.circle ?? TODAY.circle),
      }} />
    </div>
  )
}
