import { Btn, Card, PageTitle } from '../components/ui'
import { hiss, tone } from '../lib/audio'
import { sfx } from '../lib/sound'
import { useData } from '../lib/storage'
import { Hundred, Quiz, SoundOff } from './SoundBench'

/** The shared sounds changed in wave 0 of docs/sound, as they were and as they are. */
const CHANGED: { name: string; note: string; before: () => void; now: () => void }[] = [
  { name: 'Wrong answer', note: 'Was two harsh square waves. Now two soft notes that sag.', before: () => { tone(180, 0, 0.18, 'square', 0.08); tone(140, 0.09, 0.22, 'square', 0.08) }, now: sfx.wrong },
  { name: 'Hex: the heartbeat', note: 'Was 45 to 78 Hz, too low for a phone speaker.', before: () => [0, 0.18, 0.75, 0.93].forEach((t, i) => tone(i % 2 ? 62 : 78, t, 0.13, 'sine', 0.3, 45)), now: sfx.hexHeartbeat },
  { name: 'Roll: the die lands', note: 'The same thump, with a part a phone can play.', before: () => { tone(105, 0, 0.26, 'sine', 0.36, 36); hiss(0, 0.13, 0.2, 800, 130); tone(420, 0, 0.04, 'triangle', 0.08) }, now: sfx.rollLand },
  { name: 'Chaser: the slam', note: 'The same slam, with a part a phone can play.', before: () => { tone(95, 0, 0.3, 'sine', 0.42, 34); hiss(0, 0.14, 0.4, 4200, 250); tone(210, 0, 0.07, 'square', 0.09); tone(620, 0.12, 0.45, 'sine', 0.05, 180) }, now: sfx.chaseSlam },
  { name: 'Pancakes: the biggest one is home', note: 'The same thud, with a part a phone can play.', before: () => { tone(82, 0, 0.36, 'sine', 0.36, 34); tone(1180, 0.02, 0.2, 'sine', 0.05); tone(1760, 0.02, 0.12, 'sine', 0.025) }, now: sfx.pancakeHome },
]
const pile = () => { for (let k = 0; k < 4; k++) { sfx.chaseSlam(); sfx.newBest(); sfx.rollHome(3) } }

export default function SoundShared() {
  const on = useData().sound
  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageTitle title="Shared sounds" sub="Before and now. Listen on phone speakers first, then headphones." back="/lab" />
      <SoundOff />
      {CHANGED.map(m => (
        <Card key={m.name}>
          <h2 className="font-display text-lg font-bold">{m.name}</h2>
          <p className="font-semibold text-muted">{m.note}</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Btn silent tone="white" aria-label={`${m.name}, before`} disabled={!on} onClick={m.before}>Before</Btn>
            <Btn silent tone="mint" aria-label={`${m.name}, now`} onClick={m.now}>Now</Btn>
          </div>
        </Card>
      ))}
      <Card>
        <h2 className="font-display text-lg font-bold">The hundredth time</h2>
        <p className="font-semibold text-muted">The tap now differs a little each time. Nothing here should start to annoy you.</p>
        <div className="mt-3 space-y-3">
          <Hundred name="Tap" gap={280} play={sfx.tap} />
          <Hundred name="Wrong" gap={900} play={sfx.wrong} />
        </div>
      </Card>
      <Card>
        <h2 className="font-display text-lg font-bold">Twelve big sounds at once</h2>
        <p className="font-semibold text-muted">More than any game plays. It should be loud, not crackling.</p>
        <Btn silent tone="orange" className="mt-3 w-full" onClick={pile}>Pile them up</Btn>
      </Card>
      <Quiz sounds={{ Solved: sfx.win, Perfect: sfx.perfect, 'New best': sfx.newBest, 'Round over': sfx.roundOver, Wrong: sfx.wrong }} />
    </div>
  )
}
