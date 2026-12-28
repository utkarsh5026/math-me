import { useEffect, useRef, useState } from 'react'
import { Btn, Card, PageTitle } from '../components/ui'
import type { Ending } from '../lib/ending'
import { sfx } from '../lib/sound'
import { useData } from '../lib/storage'

/** The four endings, by name. */
const PLAY: Record<Ending, () => void> = { solved: sfx.win, perfect: sfx.perfect, best: sfx.newBest, over: sfx.roundOver }
const NAMES: Record<Ending, string> = { solved: 'Solved', perfect: 'Perfect', best: 'New best', over: 'Round over' }
const ALL = Object.keys(PLAY) as Ending[]

/** Real moments, with the sounds the game played before and plays now, each at its real time in ms. */
type Cue = readonly [ms: number, play: () => void]
const MOMENTS: { name: string; note: string; before: Cue[]; now: Cue[] }[] = [
  { name: 'Checkout: time runs out', note: 'No new best. It used to sound like a win, even on zero points.', before: [[0, sfx.win]], now: [[0, sfx.roundOver]] },
  { name: 'Checkout: time runs out on a new best', note: 'The win now waits for the results screen.', before: [[0, sfx.win], [900, sfx.win]], now: [[0, sfx.roundOver], [900, sfx.newBest]] },
  { name: 'Make 24: solved', note: 'The same tune used to play twice at the same instant.', before: [[0, sfx.win], [0, sfx.win]], now: [[0, sfx.win]] },
  { name: 'Slide: solved', note: 'The results screen no longer repeats it.', before: [[0, sfx.win], [1400, sfx.win]], now: [[0, sfx.win]] },
  { name: 'Slide: solved with a new best', note: 'The second sound now says something new.', before: [[0, sfx.win], [1400, sfx.win]], now: [[0, sfx.win], [1400, sfx.newBest]] },
  { name: 'Robots: home at par', note: 'Full marks used to sound like any other solve.', before: [[0, sfx.win], [2080, sfx.win]], now: [[0, sfx.perfect]] },
]

export default function SoundEndings() {
  const on = useData().sound
  const timers = useRef<number[]>([])
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => stop, [])
  const run = (cues: readonly Cue[]) => { stop(); timers.current = cues.map(([ms, play]) => window.setTimeout(play, ms)) }

  const [asked, setAsked] = useState<Ending | null>(null)
  const [said, setSaid] = useState<Ending | null>(null)
  const [score, setScore] = useState({ right: 0, of: 0 })
  const ask = () => { const e = ALL[Math.floor(Math.random() * ALL.length)]; setAsked(e); setSaid(null); run([[0, PLAY[e]]]) }
  const answer = (e: Ending) => {
    if (!asked || said) return
    setSaid(e); setScore(s => ({ right: s.right + (e === asked ? 1 : 0), of: s.of + 1 }))
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageTitle title="Endings" sub="Before and now, at their real timing. Listen on phone speakers first, then headphones." back="/lab" />
      {!on && <p className="font-bold text-bad" role="status">Sound is off. Turn it on from Home to hear these.</p>}
      <Card>
        <h2 className="font-display text-xl font-bold">The four endings</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {ALL.map(e => <Btn key={e} silent tone="sun" onClick={() => run([[0, PLAY[e]]])}>{NAMES[e]}</Btn>)}
        </div>
      </Card>
      {MOMENTS.map(m => (
        <Card key={m.name}>
          <h2 className="font-display text-lg font-bold">{m.name}</h2>
          <p className="font-semibold text-muted">{m.note}</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Btn silent tone="white" aria-label={`${m.name}, before`} onClick={() => run(m.before)}>Before</Btn>
            <Btn silent tone="mint" aria-label={`${m.name}, now`} onClick={() => run(m.now)}>Now</Btn>
          </div>
        </Card>
      ))}
      <Card>
        <h2 className="font-display text-xl font-bold">Can you tell them apart?</h2>
        <p className="font-semibold text-muted">Play one without looking, then say which it was. If most people can't, the sounds need work.</p>
        <Btn silent tone="violet" className="mt-3 w-full" onClick={asked && !said ? () => run([[0, PLAY[asked]]]) : ask}>{asked && !said ? 'Hear it again' : 'Play a mystery ending'}</Btn>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {ALL.map(e => <Btn key={e} silent tone="white" disabled={!asked || !!said} onClick={() => answer(e)}>{NAMES[e]}</Btn>)}
        </div>
        <p className="mt-3 min-h-6 font-bold" role="status">{said && asked ? `${said === asked ? 'Yes' : 'No'}, that was ${NAMES[asked]}. ${score.right} of ${score.of} right.` : ''}</p>
      </Card>
    </div>
  )
}
