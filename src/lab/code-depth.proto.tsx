import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import CodeStage from '../components/CodeStage'
import { GUESTS } from '../components/owlArt'
import type { Depth, OwlShow, Tell } from '../components/owlShow'
import { Card, Chip, PageTitle, Segmented } from '../components/ui'
import { answer, digits, generate, whoSaysNo } from '../lib/code'

/**
 * Lab: what makes Code's tree look deep, one idea at a time (docs/feel, Code).
 * It is the real stage with the real rules; only how deep it is drawn changes,
 * and nothing is saved.
 */
type Idea = keyof Depth
/** Off, as the game has it, and pushed further. */
const HOW: Record<Idea, readonly [number, number, number]> = { camera: [0, 1, 1.8], size: [0, 1, 1.8], thick: [0, 1, 2], light: [0, 1, 1.8] }
const IDEAS: { k: Idea; name: string; watch: string }[] = [
  { k: 'camera', name: '1. Moving camera', watch: 'Near things slide more than far ones, and it moves in when the door opens.' },
  { k: 'size', name: '2. Size', watch: 'An owl grows as it flies at you and shrinks behind the tree.' },
  { k: 'thick', name: '3. Thickness', watch: 'The round trunk, the edge of the lock and the room behind the door.' },
  { k: 'light', name: '4. Light and shadow', watch: 'Each owl’s shadow on the tree: the gap says how far out it is.' },
]
const LEVELS = [{ i: 0, label: 'Off' }, { i: 1, label: 'On' }, { i: 2, label: 'Extra' }]
type Pick = Record<Idea, number>
const all = (i: number): Pick => ({ camera: i, size: i, thick: i, light: i })
const MOMENTS = [['look', 'Look round'], ['ask', 'Ask an owl'], ['wrong', 'Wrong try'], ['open', 'Open the door']] as const
type Moment = (typeof MOMENTS)[number][0]
const START = [1, 2, 3]
const deal = () => generate('Medium')

/** How far a phone has to turn, in radians, to look all the way round. */
const FULL = 0.32
const near = (n: number) => Math.max(-1, Math.min(1, n))
/** Which way is down, as seen by the phone. It goes smoothly past upright, where the plain angles jump. */
const down = (beta: number, gamma: number) => { const b = (beta * Math.PI) / 180, g = (gamma * Math.PI) / 180; return { side: Math.asin(near(Math.cos(b) * Math.sin(g))), nod: Math.atan2(Math.sin(b), Math.cos(b) * Math.cos(g)) } }
type AsksFirst = { requestPermission?: () => Promise<'granted' | 'denied'> }

export default function CodeDepth() {
  const calm = !!useReducedMotion(), show = useRef<OwlShow | null>(null)
  const [pick, setPick] = useState<Pick>(() => all(1))
  const [run, setRun] = useState(() => ({ id: 0, board: deal() }))
  const [dial, setDial] = useState<readonly number[]>(START)
  const [over, setOver] = useState(false)
  const [tilt, setTilt] = useState(false)
  const [note, setNote] = useState('')
  const [who, setWho] = useState(0)
  const wait = useRef<Moment | null>(null), sweep = useRef(0)
  const { board } = run

  const setTo = (p: Pick) => { const s = show.current; if (s) s.depth = { camera: HOW.camera[p.camera], size: HOW.size[p.size], thick: HOW.thick[p.thick], light: HOW.light[p.light] } }
  useEffect(() => setTo(pick), [pick, run])

  const fresh = (then: Moment | null = null) => { wait.current = then; setRun(r => ({ id: r.id + 1, board: deal() })); setDial(START); setOver(false) }
  const ask = (j: number) => { const s = show.current; s?.ask(j, answer(board.fams[j], board.truth[j], s.now())) }
  const guess = () => {
    const s = show.current
    if (!s || over) return
    const j = whoSaysNo(board, s.now()), no = j < 0 ? null : j
    if (no === null) { setOver(true); setWho(w => (w + 1) % GUESTS.length) }
    s.guess(no, 3, who)
  }
  const play = (m: Moment) => {
    const s = show.current
    if (!s) return
    if (m === 'look') {
      cancelAnimationFrame(sweep.current)
      const from = performance.now()
      const step = (now: number) => {
        const k = (now - from) / 3600, q = show.current
        if (!q || k >= 1) { if (q) q.tilt = null; return }
        q.tilt = { x: Math.sin(k * Math.PI * 4) * 0.95, y: Math.sin(k * Math.PI * 2) * 0.7 }
        sweep.current = requestAnimationFrame(step)
      }
      sweep.current = requestAnimationFrame(step)
    } else if (m === 'ask') ask(Math.floor(Math.random() * board.fams.length))
    else if (m === 'wrong') { if (whoSaysNo(board, s.now()) < 0) s.turn(0, 1); guess() }
    else { s.dial(digits(board.secret)); window.setTimeout(guess, calm ? 100 : 700) }
  }
  const moment = (m: Moment) => { if (over) fresh(m); else play(m) }
  // A new code first lets its owls land.
  const go = useRef(play)
  useEffect(() => { go.current = play })
  useEffect(() => { const m = wait.current; wait.current = null; if (!m) return; const t = window.setTimeout(() => go.current(m), 1100); return () => clearTimeout(t) }, [run])
  useEffect(() => () => cancelAnimationFrame(sweep.current), [])

  // Tilting: how the phone was held at first is straight on, and it slowly follows a new way of holding it.
  useEffect(() => {
    if (!tilt) return
    let rest: { side: number; nod: number } | null = null, seen = false
    const on = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return
      if (!seen) { seen = true; setNote('Tilt the phone to look round the tree.') }
      const at = down(e.beta, e.gamma)
      rest ??= at
      rest.side += (at.side - rest.side) * 0.004; rest.nod += (at.nod - rest.nod) * 0.004
      if (show.current) show.current.tilt = { x: near(-(at.side - rest.side) / FULL), y: near(-(at.nod - rest.nod) / FULL) }
    }
    const mouse = (e: PointerEvent) => { if (e.pointerType === 'mouse' && !seen && show.current) show.current.tilt = { x: near((e.clientX / window.innerWidth) * 2 - 1), y: near((e.clientY / window.innerHeight) * 2 - 1) } }
    window.addEventListener('deviceorientation', on); window.addEventListener('pointermove', mouse)
    const none = window.setTimeout(() => { if (!seen) setNote('No tilt from this device. On a computer, move the mouse instead.') }, 1200), s = show
    return () => { window.removeEventListener('deviceorientation', on); window.removeEventListener('pointermove', mouse); clearTimeout(none); if (s.current) s.current.tilt = null }
  }, [tilt])
  const setTilting = async (on: boolean) => {
    setNote('')
    if (!on) { setTilt(false); return }
    // An iPhone only answers this straight after a tap.
    const D = (window as { DeviceOrientationEvent?: AsksFirst }).DeviceOrientationEvent
    try { if (D?.requestPermission && (await D.requestPermission()) !== 'granted') { setNote('The phone said no to motion, so it stays still.'); return } } catch { setNote('This browser won’t share its tilt.'); return }
    cancelAnimationFrame(sweep.current); setTilt(true)
  }

  const tell = (e: Tell) => { if (e.k === 'value') setDial([...show.current!.value]) }
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="How deep is the tree?" sub="Five ideas, each with its own switch. Nothing is saved." back="/lab" />
      <div className="sticky top-0 z-10 -mx-2 bg-bg px-2 pb-3 pt-1">
        <CodeStage key={run.id} show={show} fams={board.fams} start={START} dial={dial} over={over} held={false} onTell={tell} onAsk={ask} onTry={guess} onDone={() => fresh()} />
        <div className="mt-3 flex flex-wrap justify-center gap-2">{MOMENTS.map(([m, label]) => <Chip key={m} on={false} onClick={() => moment(m)}>{label}</Chip>)}</div>
      </div>
      {calm && <p className="mb-3 text-center font-semibold text-muted">Reduced motion is on, so the camera and the tilt stay still.</p>}
      <div className="mb-3 flex justify-center gap-2">{([['All flat', 0], ['As in the game', 1], ['All extra', 2]] as const).map(([label, i]) => <Chip key={label} on={IDEAS.every(d => pick[d.k] === i)} onClick={() => setPick(all(i))}>{label}</Chip>)}</div>
      <div className="space-y-3">
        {IDEAS.map(d => <Card key={d.k}>
          <h2 className="font-display text-lg font-bold">{d.name}</h2>
          <p className="mb-2 text-[15px] font-semibold text-muted">{d.watch}</p>
          <Segmented value={`${d.k}${pick[d.k]}`} options={LEVELS.map(l => ({ v: `${d.k}${l.i}`, label: l.label }))} onChange={v => setPick(p => ({ ...p, [d.k]: +v.slice(-1) }))} />
        </Card>)}
        <Card>
          <h2 className="font-display text-lg font-bold">5. Tilt your phone</h2>
          <p className="mb-2 text-[15px] font-semibold text-muted">Turn the phone to look round the tree. An iPhone asks you first. Not in the game yet.</p>
          <Segmented value={tilt ? 'tilt1' : 'tilt0'} options={[{ v: 'tilt0', label: 'Off' }, { v: 'tilt1', label: 'On' }]} onChange={v => void setTilting(v === 'tilt1')} />
          <p role="status" className="mt-2 min-h-6 text-[15px] font-semibold">{note}</p>
        </Card>
      </div>
    </div>
  )
}
