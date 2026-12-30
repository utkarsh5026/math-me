import { useEffect, useRef, useState } from 'react'
import { Btn, Card } from '../components/ui'
import { useData } from '../lib/storage'

/**
 * The sound bench: the parts every sound prototype needs (S7 in docs/sound).
 * Moments at their real timing, a button that plays the most frequent sound a
 * hundred times, and a quiz on whether the endings can be told apart by ear.
 */

/** Something to do, and when, in ms from the start. */
export type Cue = readonly [ms: number, play: () => void]

/** Plays cues at their real times. A new run stops the one before; so does leaving the page. */
export function useCues() {
  const timers = useRef<number[]>([])
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => stop, [])
  return { stop, run: (cues: readonly Cue[]) => { stop(); timers.current = cues.map(([ms, play]) => window.setTimeout(play, ms)) } }
}

export function SoundOff() {
  return useData().sound ? null : <p className="font-bold text-bad" role="status">Sound is off. Turn it on from Home to hear these.</p>
}

/** A hundred of one sound at the speed a quick player makes it, with a count and a way out. */
export function Hundred({ name, gap, play }: { name: string; gap: number; play: (i: number) => void }) {
  const [n, setN] = useState(0)
  const { run, stop } = useCues()
  const going = n > 0 && n < 100
  const start = () => { setN(1); run(Array.from({ length: 100 }, (_, i) => [i * gap, () => { play(i); setN(i + 1) }] as const)) }
  return <Btn silent tone="white" className="w-full" onClick={going ? () => { stop(); setN(0) } : start}>{going ? `Stop (${n} of 100)` : `${name} ×100`}</Btn>
}

/** Plays one of the sounds without saying which; you say which it was. */
export function Quiz({ sounds, note }: { sounds: Record<string, () => void>; note?: string }) {
  const names = Object.keys(sounds)
  const [asked, setAsked] = useState<string | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const [score, setScore] = useState({ right: 0, of: 0 })
  const ask = () => { const e = names[Math.floor(Math.random() * names.length)]; setAsked(e); setSaid(null); sounds[e]() }
  const answer = (e: string) => {
    if (!asked || said) return
    setSaid(e); setScore(s => ({ right: s.right + (e === asked ? 1 : 0), of: s.of + 1 }))
  }
  return (
    <Card>
      <h2 className="font-display text-xl font-bold">Can you tell them apart?</h2>
      <p className="font-semibold text-muted">{note ?? 'Play one without looking, then say which it was.'}</p>
      <Btn silent tone="violet" className="mt-3 w-full" onClick={asked && !said ? () => sounds[asked]() : ask}>{asked && !said ? 'Hear it again' : 'Play a mystery sound'}</Btn>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {names.map(e => <Btn key={e} silent tone="white" disabled={!asked || !!said} onClick={() => answer(e)}>{e}</Btn>)}
      </div>
      <p className="mt-3 min-h-6 font-bold" role="status">{said && asked ? `${said === asked ? 'Yes' : 'No'}, that was ${asked}. ${score.right} of ${score.of} right.` : ''}</p>
    </Card>
  )
}
