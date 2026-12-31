import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, PageTitle } from '../components/ui'
import { loadModels } from '../components/buddies/painter'
import { unpack } from '../components/buddies/pack'
import type { Feel } from '../components/buddies/body'
import packed from '../components/buddies/buddies.bin?url'
import { sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { addSmooth, readFall, SmoothToy } from './blender/smoothToy'
import extra from './blender/smooth.bin?url'
import pour from './blender/pour.bin?url'

/** The smooth look against today's, for the user to choose: see smoothToy.ts. */
const ACTS: readonly { label: string; pi: Feel; ip: Feel }[] = [{ label: 'Party', pi: 'party', ip: 'fume' }, { label: 'Giggle', pi: 'giggle', ip: 'cross' }, { label: 'Love', pi: 'love', ip: 'tease' }, { label: 'Ip wins', pi: 'sad', ip: 'gloat' }, { label: 'Sleep', pi: 'sleep', ip: 'sleep' }]
const get = async (u: string) => (await fetch(u)).arrayBuffer()

export default function Smooth() {
  const cv = useRef<HTMLCanvasElement>(null), [toy, setToy] = useState<SmoothToy | null>(null), [bad, setBad] = useState(false), [crown, setCrown] = useState(false), dark = useTheme() === 'dark', calm = !!useReducedMotion()
  useEffect(() => {
    let on = true
    void (async () => {
      const own = unpack(await new Response((await fetch(packed)).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), [e, p] = await Promise.all([get(extra), get(pour), loadModels(packed, true)])
      addSmooth(own); addSmooth(e)
      if (on) { const t = new SmoothToy(readFall(p)); t.onPop = i => { if (i % 3 === 0) sfx.pick() }; setToy(t) }
    })().catch(() => { if (on) setBad(true) })
    return () => { on = false }
  }, [])
  useEffect(() => { if (toy) { toy.dark = dark; toy.calm = calm; toy.crown(crown) } }, [toy, dark, calm, crown])
  useEffect(() => {
    const c = cv.current; if (!toy || !c) return
    let was = 0, id = requestAnimationFrame(function loop(now) {
      const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(h * d)
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
      const x = c.getContext('2d')!; x.setTransform(d, 0, 0, d, 0, 0)
      for (let left = Math.min(0.1, was ? (now - was) / 1000 : 0); left > 0; left -= 1 / 60) toy.update(Math.min(left, 1 / 60))
      was = now; toy.draw(x, w, h, true)
      x.fillStyle = '#fff'; x.fillRect(w * toy.line - 1.5, 0, 3, h); x.beginPath(); x.arc(w * toy.line, h - 34, 18, 0, 7); x.fill()
      id = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(id)
  }, [toy])
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width / r.height] as const }
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="The smooth look" sub="Today on the left, smooth on the right. Drag the line, drag the stage, tap Pi or Ip." back="/lab" />
      {bad && <p className="mb-3 font-semibold text-muted" role="status">This browser can't show them.</p>}
      <canvas ref={cv} role="img" aria-label="Pi and Ip on a stage, in today's look and in the smooth one" className="aspect-[5/4] w-full cursor-grab touch-none rounded-[28px]"
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const [x, y] = at(e); toy?.down(x, y) }} onPointerMove={e => { const [x, y] = at(e); toy?.drag(x, y) }} onPointerUp={e => { if (toy?.up(at(e)[2])) sfx.squish() }} onPointerCancel={() => toy?.up(0)} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn tone="sun" onClick={() => toy?.pour()}>Pour sweets</Btn>
        {ACTS.map(a => <Btn key={a.label} tone="white" depth={4} className="!px-4 !py-2 text-base" onClick={() => toy?.feel(a.pi, a.ip)}>{a.label}</Btn>)}
        <Btn tone="white" depth={4} className="!px-4 !py-2 text-base" onClick={() => setCrown(!crown)}>{crown ? 'Crown off' : 'Crown on'}</Btn>
      </div>
    </div>
  )
}
