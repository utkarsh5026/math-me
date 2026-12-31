import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { loadModels } from '../components/buddies/painter'
import packed from '../components/buddies/buddies.bin?url'
import { LEVELS, type Level } from '../lib/nim'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'
import { useTheme } from '../lib/theme'
import { NimTable, type Noise } from './blender/nimTable'
import table from './blender/table.bin?url'

/** Nim at a table with Ip, for the user to play: see nimTable.ts. Nothing here is saved, and there's no XP. */
const NOISE: Record<Noise, (n: number) => void> = {
  lift: () => sfx.pick(), swish: n => { sfx.swish(); buzz(12 + Math.min(n, 5) * 4) }, clack: () => sfx.take(1), aim: () => sfx.aim(), gulp: () => sfx.gulp(),
  munch: () => { sfx.squish(); buzz(20) }, won: () => sfx.win(), lost: () => { sfx.piWins(); buzz(60) }, shake: () => buzz(15), squish: () => sfx.squish(), nope: () => sfx.gulp(),
}

export default function NimTableProto() {
  const cv = useRef<HTMLCanvasElement>(null), [game, setGame] = useState<NimTable | null>(null), [bad, setBad] = useState(false), [level, setLevel] = useState<Level>('Easy'), [, redraw] = useState(0)
  useImmersive(true)
  const dark = useTheme() === 'dark', calm = !!useReducedMotion()
  useEffect(() => {
    let on = true
    Promise.all([loadModels(packed, true), loadModels(table)]).then(() => {
      if (!on) return
      const g = new NimTable(); let last = 0
      // A handful landing at once is a rattle, not a wall of noise.
      g.on = (what, n) => { if (what === 'clack') { const now = performance.now(); if (now - last < 45) return; last = now } NOISE[what](n) }
      g.onChange = () => redraw(k => k + 1); g.start('Easy'); setGame(g)
      if (import.meta.env.DEV) (window as unknown as { nim: NimTable }).nim = g
    }).catch(() => { if (on) setBad(true) })
    return () => { on = false }
  }, [])
  useEffect(() => { if (game) { game.dark = dark; game.calm = calm } }, [game, dark, calm])
  useEffect(() => {
    const c = cv.current; if (!game || !c) return
    let was = 0, id = requestAnimationFrame(function loop(now) {
      const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(h * d)
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
      const x = c.getContext('2d')!; x.setTransform(d, 0, 0, d, 0, 0)
      for (let left = Math.min(0.1, was ? (now - was) / 1000 : 0); left > 0; left -= 1 / 60) game.update(Math.min(left, 1 / 60))
      was = now; game.draw(x, w, h); id = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(id)
  }, [game])
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width / r.height] as const }
  const keys = (e: React.KeyboardEvent) => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key]
    if (d) { e.preventDefault(); game?.key(...d) } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); game?.up(false) } else if (e.key === 'Escape') game?.cancel()
  }
  const deal = (l: Level, ip = false) => { setLevel(l); game?.start(l, ip) }
  const over = game?.phase === 'won' || game?.phase === 'lost', aim = game?.aim
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Nim at the table" sub="Take the last macaron to beat Ip." back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={level} onChange={l => deal(l)} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
      {bad && <p className="mb-3 font-semibold text-muted" role="status">This browser can't show the table.</p>}
      <div className="relative">
        <canvas ref={cv} tabIndex={0} role="application" aria-label={`Nim table. Heaps: ${game?.heaps.join(', ') ?? ''}. Left and right choose a heap, up and down choose how many, Enter takes them.`}
          className="aspect-[4/5] max-h-[72dvh] w-full cursor-pointer touch-none rounded-[28px] outline-offset-4" onKeyDown={keys}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); game?.down(...at(e)) }} onPointerMove={e => { game?.move(...at(e)); if (e.pointerType === 'mouse' && !e.buttons) game?.hover(...at(e)) }}
          onPointerUp={e => game?.up(e.pointerType !== 'mouse')} onPointerCancel={() => game?.cancel()} onPointerLeave={() => game?.leave()} />
        {game && <div className={`pointer-events-none absolute top-3 max-w-[37%] rounded-2xl ${game.left ? 'right-3 rounded-bl-md' : 'left-3 rounded-br-md'} bg-white px-3 py-2 font-display font-bold leading-tight text-deep shadow-lg`} aria-live="polite">{game.say}</div>}
        {game?.tip && <div className="pointer-events-none absolute bottom-3 left-3 max-w-[48%] rounded-2xl rounded-tl-md bg-violet px-3 py-2 font-display font-bold leading-tight text-white shadow-lg" role="status">{game.tip}</div>}
      </div>
      <p className="sr-only" aria-live="polite">{aim && !aim.who ? `Take ${game.heaps[aim.heap] - aim.from} from heap ${aim.heap + 1}` : ''}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        {over ? <Btn tone="sun" onClick={() => deal(level)}>{game.phase === 'won' ? 'Next duel' : 'Rematch'}</Btn> : <>
          <Btn tone="white" depth={4} className="!px-4 !py-2 text-base" onClick={() => game?.coach()}>Pi, help!</Btn>
          <Btn tone="white" depth={4} className="!px-4 !py-2 text-base" onClick={() => deal(level)}>New table</Btn>
        </>}
        <Btn tone="white" depth={4} className="!px-4 !py-2 text-base" onClick={() => deal(level, true)}>Ip starts</Btn>
      </div>
    </div>
  )
}
