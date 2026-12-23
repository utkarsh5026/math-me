import { useState } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { FREE_NETS, type FreeNet } from '../lib/untangleFree'
import Toy, { BallArt } from './untangle-free/Toy'
import { MOODS, type Mood } from './untangle-free/faces'
import type { Tune } from './untangle-free/music'

/**
 * Untangle, Free play again: nothing to wait for, new faces and real music.
 *
 * Two choices to make here. "Free" could mean three things, and the music is
 * one of three tunes. In all of them any ball can be caught at any moment
 * (also mid-flight, and with several fingers), a touch near a ball is enough,
 * and the balls start in place.
 */
type Idea = 'make' | 'stay' | 'boing'
const IDEAS: { v: Idea; label: string; about: string }[] = [
  { v: 'make', label: 'Make your own', about: 'Tap an empty spot to add a ball. Put balls anywhere and they stay. Throw them. Drag one off the board to pop it.' },
  { v: 'stay', label: 'Stay put', about: 'The same, with five ready-made shapes and no adding: bend them into anything, and they keep the shape.' },
  { v: 'boing', label: 'Boing', about: 'Like today, the balls snap back to their shape, but in about a second, and you can catch them on the way.' },
]
const TUNES: { v: Tune; label: string; about: string }[] = [
  { v: 'choir', label: 'Ball choir', about: 'The balls sing: doo-wop underneath, and the ball you pull sings lead.' },
  { v: 'box', label: 'Music box', about: 'A slow waltz. Pulling runs up and down a kalimba.' },
  { v: 'groove', label: 'Groove', about: 'A lazy beat with bass and warm keys. Pulling plays marimba in time.' },
]
/** What Make your own starts from. */
const START: FreeNet = { home: [{ x: 300, y: 330 }, { x: 640, y: 250 }, { x: 480, y: 610 }], edges: [[0, 1], [1, 2], [0, 2]] }

export default function UntangleFreeProto() {
  const [idea, setIdea] = useState<Idea>('make'), [tune, setTune] = useState<Tune>('choir'), [n, setN] = useState(0)
  const make = idea === 'make'
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Untangle" sub="Free play, freer. Prototype." back="/lab" />
      <p className="mb-1 text-xs font-extrabold text-muted">WHAT "FREE" MEANS</p>
      <Segmented value={idea} onChange={v => { setIdea(v); setN(0) }} options={IDEAS} tight />
      <p className="mb-3 mt-1.5 text-sm font-semibold text-body">{IDEAS.find(i => i.v === idea)!.about}</p>
      <p className="mb-1 text-xs font-extrabold text-muted">MUSIC (turn your sound up)</p>
      <Segmented value={tune} onChange={setTune} options={TUNES} tight />
      <p className="mb-3 mt-1.5 text-sm font-semibold text-body">{TUNES.find(i => i.v === tune)!.about}</p>
      <Toy key={`${idea}-${n}`} net={make && n % 6 === 0 ? START : FREE_NETS[(make ? n - 1 : n) % FREE_NETS.length]} feel={idea === 'boing' ? 'boing' : 'stay'} make={make} tune={tune} />
      <Btn tone="white" depth={5} className="mt-3 w-full text-base" onClick={() => setN(n + 1)}>New bands</Btn>
      <p className="mt-3 text-sm font-semibold text-muted">Try: two balls with two fingers, a fast tap on one ball again and again, a swipe across the bands like a harp, two balls side by side, a hard throw at the edge, and leaving them alone for half a minute.</p>
      <Card className="mt-4">
        <h2 className="font-display text-lg font-bold">Every face</h2>
        <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5">
          {(Object.keys(MOODS) as Mood[]).map((m, i) => (
            <figure key={m} className="text-center">
              <svg viewBox="-85 -80 170 170" className="block w-full" aria-hidden="true"><BallArt id={i} x={0} y={0} look={MOODS[m]} /></svg>
              <figcaption className="text-xs font-bold text-muted">{m}</figcaption>
            </figure>
          ))}
        </div>
      </Card>
    </div>
  )
}
