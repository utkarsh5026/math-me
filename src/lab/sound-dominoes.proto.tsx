import { useMemo, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { DominoBoard, TONES, TOPPLE_GAP, type Piece } from '../components/DominoesPieces'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { deal, waveIndex } from '../lib/dominoes'
import { useData } from '../lib/storage'
import { TODAY, VOICES, type Voice } from './dominoVoices'
import { Hundred, Quiz, SoundOff, useCues, type Cue } from './SoundBench'

/** Seconds until wave `w` falls: a slow start, then quicker and quicker. */
const rush = (w: number) => (0.13 * (1 - 0.88 ** w)) / 0.12
/** A topple is at its lowest this long after it starts, in ms. */
const HIT = 60
const ALL = [...VOICES, TODAY]

export default function SoundDominoes() {
  const on = useData().sound, reduce = !!useReducedMotion()
  const [name, setName] = useState(VOICES[0].name)
  const v = ALL.find(x => x.name === name)!, today = v === TODAY
  const { board, full } = useMemo(() => {
    let d = deal('Easy')
    while (!d.tiling) d = deal('Easy')
    const full: Piece[] = d.tiling.map(([a, b], id) => ({ a, b, id, tone: TONES[id % TONES.length] }))
    return { board: d.board, full: full.sort((x, y) => Math.min(x.a, x.b) - Math.min(y.a, y.b)) }
  }, [])
  const [laid, setLaid] = useState(full.length)
  const [falling, setFalling] = useState<'no' | 'on' | 'back'>('no')
  const { run, stop } = useCues()

  const waves = useMemo(() => [...new Set(full.map(p => waveIndex(board, Math.min(p.a, p.b))))].sort((x, y) => x - y), [board, full])
  const last = waves[waves.length - 1]
  const at = today ? (w: number) => w * TOPPLE_GAP : falling === 'back' ? (w: number) => rush(last - w) : rush

  const quiet = (f: () => void) => () => { if (on) f() }
  /** The end of a board as the page would play it: the chain, then where it comes to rest. */
  const ending = (x: Voice, how: 'solved' | 'perfect' | 'best'): Cue[] => {
    const full = how !== 'solved', of = waves.length - 1
    const start: Cue = [0, () => { setLaid(99); setFalling('on') }], rest = (ms: number): Cue => [ms, () => setFalling('no')]
    if (x === TODAY) {
      const chain = (board.w + board.h) * TOPPLE_GAP * 1000 + 300
      return [start, [0, quiet(x.solved)], ...waves.map((w, k): Cue => [w * TOPPLE_GAP * 1000 + HIT, quiet(() => x.tip(k, of, false))]),
        ...(full ? [[chain + 2200, quiet(how === 'best' ? x.best : x.perfect)] as Cue] : []), rest(chain + 2600)]
    }
    // With reduced motion nothing falls, so there is only the moment it comes to rest.
    if (reduce) return [[0, quiet(full ? x.perfect : x.solved)], ...(how === 'best' ? [[900, quiet(x.best)] as Cue] : [])]
    const run1 = rush(last) * 1000 + HIT, back = run1 + 620, end = full ? back + rush(last - waves[0]) * 1000 + HIT : run1
    return [start, ...waves.slice(0, -1).map((w, k): Cue => [rush(w) * 1000 + HIT, quiet(() => x.tip(k, of, false))]),
      ...(full ? [
        [run1, quiet(() => x.tip(of, of, false))] as Cue, [back - 40, () => setFalling('no')] as Cue, [back, () => setFalling('back')] as Cue,
        ...[...waves].reverse().slice(0, -1).map((w, k): Cue => [back + rush(last - w) * 1000 + HIT, quiet(() => x.tip(k, of, true))]),
      ] : []),
      [end, quiet(full ? x.perfect : x.solved)], rest(end + 700), ...(how === 'best' ? [[end + 1800, quiet(x.best)] as Cue] : [])]
  }
  const lay = (i: number) => { stop(); setFalling('no'); const n = (i % full.length) + 1; setLaid(n); if (on) v.place(n) }
  const pick = (n: string) => { stop(); setFalling('no'); setLaid(full.length); setName(n) }
  const reset = () => { stop(); setFalling('no') }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageTitle title="Dominoes: three voices" sub="What are they made of? Listen on a phone speaker first." back="/lab" />
      <SoundOff />
      <Segmented value={name} onChange={pick} options={ALL.map(x => ({ v: x.name, label: x.name }))} />
      <p className="font-semibold text-muted">{v.made}</p>
      <Card><DominoBoard board={board} pieces={full.slice(0, laid)} won={falling !== 'no'} toppleAt={at} maxCell={44} /></Card>
      <Card>
        <h2 className="font-display text-lg font-bold">Playing</h2>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <Btn silent tone="white" className="px-2" onClick={() => lay(laid)}>Lay</Btn>
          <Btn silent tone="white" className="px-2" disabled={!laid} onClick={() => { reset(); setLaid(n => Math.min(n, full.length) - 1); if (on) v.lift() }}>Lift</Btn>
          <Btn silent tone="white" className="px-2" onClick={() => { reset(); if (on) v.stuck() }}>Stuck</Btn>
        </div>
        <div className="mt-3"><Hundred key={name} name="Lay" gap={600} play={lay} /></div>
      </Card>
      <Card>
        <h2 className="font-display text-lg font-bold">Endings</h2>
        <p className="font-semibold text-muted">{today ? 'The second tune comes with the results screen.' : 'Solved: the chain runs once. Perfect: it runs back again. New best comes with the results screen.'}</p>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <Btn silent tone="sun" className="px-2" onClick={() => run(ending(v, 'solved'))}>Solved</Btn>
          <Btn silent tone="sun" className="px-2" onClick={() => run(ending(v, 'perfect'))}>Perfect</Btn>
          <Btn silent tone="sun" className="px-2" onClick={() => run(ending(v, 'best'))}>Best</Btn>
        </div>
      </Card>
      <Quiz key={name} note="Only the last notes, without the chain, so it's harder than in the game." sounds={{ Solved: quiet(v.solved), Perfect: quiet(v.perfect), 'New best': quiet(v.best), Stuck: quiet(v.stuck) }} />
    </div>
  )
}
