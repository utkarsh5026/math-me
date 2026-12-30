import { useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { CoinFlight, Dweller, Lines, MoneySum, moodOf, VB_H, VB_TOP, type Mood } from '../components/DollarPieces'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { generate, layout, solved, tap } from '../lib/dollar'
import { sfx } from '../lib/sound'
import { useData } from '../lib/storage'
import { TODAY, VOICES } from './dollarVoices'
import { Hundred, Quiz, SoundOff, useCues, type Cue } from './SoundBench'

/** As in the game: how long a coin flies, the gap between coins, and the breath before the ending. */
const FLY = 420, COIN = 45, BREATH = 300
const NAMES = [...VOICES.map(v => v.name), TODAY.name]
type End = null | 'solved' | 'perfect' | 'proved'

export default function SoundDollar() {
  const on = useData().sound, reduce = !!useReducedMotion()
  const [name, setName] = useState(NAMES[0])
  const voice = VOICES.find(x => x.name === name) ?? null
  const [b] = useState(() => generate(4, Math.random, undefined, false))
  const [stuck] = useState(() => generate(4, Math.random, undefined, true))
  const pts = layout(b.n)
  /** The shortest finish as a list of taps. */
  const best = b.sigma.flatMap((k, v) => Array<number>(k).fill(v))
  const [money, setMoney] = useState<readonly number[]>(b.money)
  const [shown, setShown] = useState<readonly number[]>(b.money)
  const [taps, setTaps] = useState(0)
  const [moods, setMoods] = useState<Record<number, Mood>>({})
  const [bounce, setBounce] = useState<number[]>(() => b.money.map(() => 0))
  const [flights, setFlights] = useState<{ id: number; from: number; to: number; i: number }[]>([])
  const [ended, setEnded] = useState<End>(null)
  const ids = useRef(0)
  const { run, stop } = useCues()

  const play = (f: () => void) => { if (on) f() }
  const hop = (v: number) => setBounce(a => a.map((x, j) => (j === v ? x + 1 : x)))
  const show = (m: readonly number[]) => { stop(); setEnded(null); setMoney(m); setShown(m); setMoods({}); setFlights([]) }
  const reset = () => { show(b.money); setTaps(0) }

  /** One tap, as the page plays it: the giver at once, then each coin as it lands. */
  const tapCues = (v: number, before: readonly number[], after: readonly number[]): Cue[] => {
    const nb = b.adj[v], at = reduce ? 0 : FLY
    return [
      [0, () => {
        play(() => (voice ? voice.give(v, nb.length) : TODAY.give(nb.length)))
        if (!voice && Math.random() < 0.4) play(() => TODAY.chat(v))
        setShown(before.map((x, j) => (j === v ? x - nb.length : x))); setMoods({ [v]: 'give' }); hop(v)
        if (!reduce) setFlights(nb.map((to, i) => ({ id: ++ids.current, from: v, to, i })))
      }],
      ...(before[v] >= 0 && after[v] < 0 ? [[260, () => { play(() => (voice ?? TODAY).debt(v, true)); setMoods({}) }] as Cue] : []),
      ...nb.map((u, i): Cue => [at + i * COIN, () => {
        play(() => (voice ? voice.land(u, i) : TODAY.land(i)))
        setShown(s => s.map((x, j) => (j === u ? x + 1 : x))); hop(u); setMoods(m => ({ ...m, [u]: 'got' }))
      }]),
      ...nb.flatMap((u, i): Cue[] => (before[u] < 0 && after[u] >= 0 ? [[at + i * COIN + 60, () => play(() => (voice ?? TODAY).debt(u, false))]] : [])),
      [at + nb.length * COIN + 350, () => setMoods({})],
    ]
  }
  /** Nobody in debt: they hop one after another, then all together. Perfect takes each turn a little slower, so every voice is heard. */
  const endCues = (full: boolean): Cue[] => {
    const at = (reduce ? 0 : FLY) + BREATH, gap = voice && full ? 170 : 110
    const each = b.money.map((_, v): Cue => [at + v * gap, () => { if (voice) play(() => voice.hop(v, full)); setMoods(m => ({ ...m, [v]: 'win' })); hop(v) }])
    if (!voice) return [[at, () => play(full ? TODAY.perfect : TODAY.solved)], ...each]
    return [...each, [at + b.n * gap + 60, () => { play(full ? voice.perfect : voice.solved); setBounce(a => a.map(x => x + 1)) }]]
  }
  const press = (v: number, m = money, count = taps) => {
    const after = tap(m, b.adj, v), won = solved(after), full = count + 1 <= best.length
    setMoney(after); setTaps(count + 1)
    if (won) setEnded(full ? 'perfect' : 'solved')
    run([...tapCues(v, m, after), ...(won ? endCues(full) : [])])
  }
  /** Straight to the last tap of the shortest finish, and the ending. */
  const finish = (full: boolean) => {
    const last = best[best.length - 1], m = best.slice(0, -1).reduce<number[]>((x, v) => tap(x, b.adj, v), [...b.money])
    show(m)
    run([[400, () => press(last, m, full ? best.length - 1 : best.length)]])
  }
  /** Each amount ticks as it appears in the sum, then the total (the delays are MoneySum's own). */
  const proved = () => {
    show(b.money); setTaps(0)
    run([[60, () => setEnded('proved')], ...(voice
      ? [...stuck.money.map((_, i): Cue => [60 + 150 + i * 120, () => play(() => voice.count(i))]), [60 + 300 + stuck.n * 120, () => play(voice.proved)] as Cue]
      : [[60, () => play(TODAY.proved)] as Cue])])
  }
  const hundred = (i: number) => {
    // There and back: everyone giving once changes nothing, so the money never drifts far.
    const v = i % b.n, m = Array.from({ length: i % b.n }, (_, k) => k).reduce<number[]>((x, k) => tap(x, b.adj, k), [...b.money])
    setEnded(null); run(tapCues(v, m, tap(m, b.adj, v)))
  }
  const only = (f: () => void) => () => play(f)

  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageTitle title="Dollar Game: three voices" sub="What does this village sound like? Listen on a phone speaker first." back="/lab" />
      <SoundOff />
      <Segmented value={name} onChange={n => { reset(); setName(n) }} options={NAMES.map(n => ({ v: n, label: n }))} />
      <p className="font-semibold text-muted">{voice?.made ?? TODAY.made}</p>
      <Card>
        <svg viewBox={`0 ${VB_TOP} 100 ${VB_H}`} className="block h-auto w-full overflow-visible" role="group" aria-label={`Village of ${b.n}`}>
          <Lines pts={pts} edges={b.edges} />
          {flights.map(f => <CoinFlight key={f.id} a={pts[f.from]} b={pts[f.to]} i={f.i} onDone={() => setFlights(a => a.filter(x => x.id !== f.id))} />)}
          {pts.map(([x, y], v) => <Dweller key={v} v={v} x={x} y={y} money={shown[v]} mood={moods[v] ?? moodOf(shown[v])} blink={false} px={0} py={0}
            bounce={bounce[v]} nudge={false} reduce={reduce} settled={ended !== null} onPress={() => { if (!ended) press(v) }} />)}
        </svg>
        <p className="mt-2 text-center font-semibold text-muted">Tap a villager. {voice ? 'Going into debt and getting out of it are two small sounds of the same size.' : 'Leaving debt gets a cheer, even when that tap is no help.'}</p>
      </Card>
      <Card>
        <h2 className="font-display text-lg font-bold">Endings</h2>
        <p className="font-semibold text-muted">{voice ? 'One after another, then all together. Perfect gives everyone their own turn first.' : 'The win tune plays while they hop.'}</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Btn silent tone="sun" className="px-2" onClick={() => finish(false)}>Solved</Btn>
          <Btn silent tone="sun" className="px-2" onClick={() => finish(true)}>Perfect</Btn>
          <Btn silent tone="white" className="px-2" onClick={proved}>Proved</Btn>
          <Btn silent tone="white" className="px-2" onClick={reset}>Start again</Btn>
        </div>
        <div className="mt-2 min-h-20" aria-live="polite">{ended === 'proved' && <><MoneySum money={stuck.money} still={reduce} /><p className="mt-1 text-center font-semibold text-muted">Another village, whose money adds up to less than $0.</p></>}</div>
      </Card>
      <Card><Hundred key={name} name="Tap" gap={800} play={hundred} /></Card>
      <Quiz key={`quiz-${name}`} note="Only the last part of each ending. Wrong is the same in every game." sounds={{
        Solved: only((voice ?? TODAY).solved), Perfect: only((voice ?? TODAY).perfect), Proved: only((voice ?? TODAY).proved), Wrong: () => sfx.wrong(),
      }} />
    </div>
  )
}
