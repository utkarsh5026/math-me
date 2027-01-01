import { useEffect, useMemo, useRef } from 'react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { ChimeShow, H, W } from './chimeShow'
import { makeCanvas, paint, useShow, type Show } from './show/stage'
import { noteAt } from '../lib/chime'
import type { Shot } from '../lib/howto'
import { CHIME_HOWTO, STEP, type ChimeDemo, type ChimeStep, type ChimeTarget } from '../lib/chimeHowto'
import { useTheme } from '../lib/theme'

/** Chime's How to play: the steps in src/lib/chimeHowto.ts, played on the game's own tower. */
export default function ChimeHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<ChimeDemo, ChimeTarget, ChimeStep> title="Chime" steps={CHIME_HOWTO} board={Board} onClose={onClose} />
}

/** The tower following a demo. The script has its own beat (`STEP`), so this keeps the time and tells the show what comes next. */
export class DemoTower implements Show {
  readonly show: ChimeShow
  private d: ChimeDemo
  private t = 0
  /** When the hand came to the step it is on. */
  private since = 0
  private planned = -1
  constructor(d: ChimeDemo, dark: boolean, calm: boolean) {
    this.show = new ChimeShow({ bells: d.groove.bells, now: () => this.t, dark, calm, make: makeCanvas })
    // It opens with the notes the step starts with, and nothing playing.
    this.d = { ...d, step: null, pegs: [], ring: null, slip: null, pi: 'idle' }
    if (d.loop) { this.show.begin(); this.show.turn(); for (const i of d.locked) this.show.peg(d.groove.notes[i].step, d.groove.notes[i].bell, true) }
    this.show.hub = d.loop ? String(d.loop) : '♪'
    this.go(d)
  }
  /** The next moment of the script. */
  go(d: ChimeDemo) {
    const { show, d: was } = this, { notes } = d.groove, s = d.step
    this.d = d
    if (d.pi === 'memorize' && was.pi !== 'memorize') { show.begin(); show.hub = '♪' }
    for (const i of d.pegs) if (!was.pegs.includes(i)) show.peg(notes[i].step, notes[i].bell, false)
    if (was.pegs.length && !d.pegs.length) show.clear()
    if (s === was.step) return
    this.since = this.t
    if (s === null) return
    if (s % 2 === 0) show.beat(s % 4 === 0)
    const won = d.locked.find(i => !was.locked.includes(i))
    if (won !== undefined) { show.strike(notes[won].bell, 'lock'); show.peg(notes[won].step, notes[won].bell, true) }
    else if (d.slip !== null) { show.strike(d.slip, 'empty'); show.miss(s, d.slip, 'empty') }
    else if (d.ring !== null && this.planned !== s) show.strike(d.ring, 'ring')
    if (d.full && !was.full) show.full()
    // A note that rings by itself next: its bell swings back for it now.
    const next = noteAt(d.groove, s + 1)
    if (next >= 0 && (d.loop === 0 || d.locked.includes(next))) { this.planned = s + 1; show.plan(Math.round(this.t * 1000), notes[next].bell, this.t + STEP / 1000) }
  }
  update(dt: number) { this.t += dt; const s = this.d.step; this.show.hand = s === null ? null : s + Math.min(0.99, (this.t - this.since) / (STEP / 1000)); this.show.update(dt) }
  draw(c: CanvasRenderingContext2D, w: number, h: number) { this.show.draw(c, w, h) }
}

type Part = { step: ChimeStep; demo: ChimeDemo; dark: boolean }
function Moving({ step, demo: d, dark }: Part) {
  const tower = useRef<DemoTower | null>(null), cv = useShow(tower)
  useEffect(() => {
    // A loop starting over puts everything back.
    if (!tower.current || d === step.start) tower.current = new DemoTower(d, dark, false)
    else tower.current.go(d)
    tower.current.show.setLook(dark, false)
  }, [d, dark, step])
  return <canvas ref={cv} className="block size-full" />
}
/** One moment of it, for reduced motion. */
function Still({ demo: d, dark }: Omit<Part, 'step'>) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const s = new DemoTower(d, dark, true)
    for (let t = 0; t < 0.11; t += 0.02) s.update(0.02)
    paint(cv.current, s)
  }, [d, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: ChimeStep, { demo }: Shot<ChimeDemo, ChimeTarget>, aim: Aim<ChimeTarget>, still: boolean) {
  return <Yard step={step} demo={demo} aim={aim} still={still} />
}
function Yard({ step, demo: d, aim, still }: { step: ChimeStep; demo: ChimeDemo; aim: Aim<ChimeTarget>; still: boolean }) {
  const dark = useTheme() === 'dark', spots = useMemo(() => ChimeShow.spots(d.groove.bells), [d.groove.bells])
  return (
    <div>
      <div className="mb-1 flex min-h-8 items-center justify-between">
        <Mascot mood={d.pi} size={44} />
        <span className="text-sm font-extrabold text-muted">{d.loop === 0 ? 'Pi plays' : `Loop ${d.loop} of 3`}</span>
      </div>
      <div className="relative mx-auto w-full max-w-[min(270px,36svh)] overflow-hidden rounded-3xl" style={{ aspectRatio: `${W} / ${H}` }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still demo={d} dark={dark} /> : <Moving key={step.caption} step={step} demo={d} dark={dark} />}
        {spots.map((s, b) => <span key={b} ref={aim(`bell${b}`)} className="absolute" style={s} />)}
        {step.button && (still || d.pi === 'idle') && <span className="absolute inset-x-0 top-[74%] grid -translate-y-1/2 place-items-center"><span ref={aim('play')}><Btn tone="mint" depth={5} silent className="px-8 text-base">Play</Btn></span></span>}
      </div>
    </div>
  )
}
