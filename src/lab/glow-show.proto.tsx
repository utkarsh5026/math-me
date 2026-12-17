import { useEffect, useState } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import GlowBoard, { FACE_MS, LAND_MS } from '../components/GlowBoard'
import { darkBoard, litCount, press, scramble } from '../lib/glow'
import { buzz, sfx } from '../lib/sound'

/**
 * Glow's animation showcase: every animation the real board plays, on demand,
 * without having to solve a board. It draws the same `GlowBoard` the game
 * uses, so what you see here is what players see.
 *
 * Nothing here is scored or saved: taps just flip lights. "Play ending" jumps
 * straight to the solved board and plays the "good job" face (with its sounds);
 * press it again to replay.
 */
type N = 3 | 4 | 5

export default function GlowShow() {
  const [n, setN] = useState<N>(4)
  const [board, setBoard] = useState(() => scramble(Math.random, 4))
  const [last, setLast] = useState<number | null>(null)
  const [presses, setPresses] = useState(0)
  const [solved, setSolved] = useState(false)
  const [run, setRun] = useState(0) // remounts the board so the ending replays from the start
  const [perfect, setPerfect] = useState(true)
  const [extras, setExtras] = useState(false)
  const [auto, setAuto] = useState(false)

  const reset = (size: N = n) => { setN(size); setBoard(scramble(Math.random, size)); setLast(null); setPresses(0); setSolved(false); setAuto(false); setRun(r => r + 1) }

  const tap = (pos: number) => {
    const next = press(board, n, pos)
    if (!next) return
    setBoard(next); setLast(pos); setPresses(p => p + 1)
    sfx.tap(); buzz(15)
    const level = Math.max(0, 12 - Math.round((litCount(next) / next.length) * 12))
    window.setTimeout(() => sfx.correct(level), LAND_MS)
  }

  const ending = () => {
    setAuto(false); setBoard(darkBoard(n)); setLast(null); setSolved(true); setRun(r => r + 1)
    window.setTimeout(() => sfx.win(), LAND_MS + 150)
    window.setTimeout(() => sfx.trio(), FACE_MS)
    window.setTimeout(() => sfx.clink(), FACE_MS + 550)
  }

  // Auto-tap: a random light every 700ms, to watch lights wake and nod off hands-free.
  useEffect(() => {
    if (!auto || solved) return
    const id = window.setTimeout(() => tap(Math.floor(Math.random() * n * n)), 700)
    return () => clearTimeout(id)
  })

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Glow: animation showcase" sub="Every animation the real board plays, without solving it. Nothing here is scored or saved." back="/lab" />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={n} onChange={v => reset(v)} options={[{ v: 3, label: '3×3' }, { v: 4, label: '4×4' }, { v: 5, label: '5×5' }]} />
        <span className="num rounded-2xl bg-card px-3 py-1.5 text-sm font-bold text-muted shadow-[0_3px_0_var(--color-side)]">{litCount(board)} awake</span>
      </div>
      <Card className="p-4">
        <GlowBoard key={run} n={n} board={board} last={last} presses={presses} solved={solved} perfect={perfect}
          ring={extras && !solved ? Math.floor((n * n) / 2) : null} ringLabel="hint ring"
          band={extras && !solved ? Math.floor(n / 2) : null}
          odd={extras && !solved ? board.map((_, i) => (i % 3 === 0 ? 1 : 0)) : null}
          onTap={tap} disabled={solved} />
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Btn tone="sun" onClick={ending} className="px-3 text-base">{solved ? 'Replay ending' : 'Play ending'}</Btn>
          <Btn tone="white" onClick={() => reset()} className="px-3 text-base">{solved ? 'Back to a board' : 'New board'}</Btn>
          <Btn tone="white" onClick={() => setAuto(a => !a)} disabled={solved} className="px-3 text-base">{auto ? 'Stop auto-tap' : 'Auto-tap'}</Btn>
          <Btn tone="white" onClick={() => setExtras(x => !x)} disabled={solved} className="px-3 text-base">{extras ? 'Hide hint look' : 'Show hint look'}</Btn>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm font-bold text-muted">
          <input type="checkbox" checked={perfect} onChange={e => setPerfect(e.target.checked)} />
          Ending at par (the bubble says "Perfect par! Good job!")
        </label>
      </Card>
      <Card className="mt-4 text-sm font-semibold leading-relaxed text-body">
        <p><b>Tap a light</b> or use <b>Auto-tap</b>: sparks run down the threads, a woken light hops with "!", a light nodding off squashes with "z". Hover a light (mouse) or Tab to it to see its threads.</p>
        <p className="mt-2"><b>Play ending</b>: everyone falls asleep, then every sleepy face in turn opens one eye, winks the other (a ^), grins and hops with a sparkle, and "Good job!" pops up.</p>
        <p className="mt-2"><b>Show hint look</b>: the shaded row, the ringed light and the odd-tap dots that hints and Pi's solve use (placed at random here, not a real hint).</p>
        <p className="mt-2">Turn on your system's reduced motion setting to check the calm version.</p>
      </Card>
    </div>
  )
}
