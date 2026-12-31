import { useCallback, useEffect, useRef, useState } from 'react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { useBuddies } from '../components/buddies/useBuddies'
import { loadModels, loadPicture } from '../components/buddies/painter'
import { useTheme } from '../lib/theme'
import type { Dir, Size } from '../lib/slide'
import { SlideShow, type Look } from './blender/slideShow'
import { noise } from './blender/slideNoise'
import models from './blender/slideLab.bin?url'
import wood from './blender/slide-wood.webp'
import grain from './blender/slide-grain.webp'
import sponge from './blender/slide-sponge.webp'
import gingham from './blender/slide-gingham.webp'

/** Lab: three looks for Slide made in Blender, playable on its real rules. Nothing here is saved. Delete it once one is built. */
const LOOKS: { v: Look; label: string; says: string }[] = [
  { v: 'wood', label: 'Toy tray', says: 'Wooden blocks that knock into each other one by one. Pi lives in the gap and ducks when a block comes.' },
  { v: 'bake', label: 'Bakery', says: 'Glazed cakes that squash as they bump. A finished row gets its icing and a cherry.' },
  { v: 'music', label: 'Music box', says: 'Every block holds one note of a tune. Put the numbers in order and the tune is in order too.' },
]
const KEYS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
const need = () => Promise.all([loadModels(models, true), loadPicture('wood', wood), loadPicture('grain', grain), loadPicture('sponge', sponge), loadPicture('gingham', gingham)])

function Tray({ look, n, onShow }: { look: Look; n: Size; onShow: (s: SlideShow) => void }) {
  const dark = useTheme() === 'dark', { canvas, show, live, failed } = useBuddies(() => new SlideShow(look, n), { dark, now: true, also: need })
  useEffect(() => { if (show) { show.on = (what, v, k) => noise(look, show.n, what, v, k); onShow(show) } }, [show, look, onShow])
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const }
  if (failed) return <p className="py-20 text-center font-semibold">This browser can’t draw it.</p>
  return (
    <canvas
      ref={canvas} tabIndex={0} role="application" aria-label="Sliding tray. Arrow keys push a block into the gap." className={`block h-[min(66dvh,620px)] w-full touch-none rounded-3xl transition-opacity ${live ? '' : 'opacity-0'}`}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); show?.press(...at(e), e.timeStamp) }} onPointerMove={e => show?.drag(...at(e), e.timeStamp)} onPointerUp={e => show?.drop(...at(e))} onPointerCancel={() => show?.cancel()}
      onKeyDown={e => { const d = KEYS[e.key]; if (d) { e.preventDefault(); show?.go(d) } }}
    />
  )
}

export default function SlideBlender() {
  const [look, setLook] = useState<Look>('wood'), [n, setN] = useState<Size>(4), show = useRef<SlideShow | null>(null), keep = useCallback((s: SlideShow) => { show.current = s }, [])
  return (
    <div className="mx-auto max-w-2xl space-y-3 pb-24">
      <PageTitle title="Slide in Blender" sub={LOOKS.find(l => l.v === look)!.says} back="/lab" />
      <Segmented value={look} onChange={setLook} options={LOOKS} />
      <Tray key={look} look={look} n={n} onShow={keep} />
      <Segmented value={n} onChange={v => { setN(v); show.current?.deal(v) }} options={[3, 4, 5].map(v => ({ v: v as Size, label: `${v}×${v}` }))} />
      <div className="flex flex-wrap gap-2">
        <Btn onClick={() => show.current?.deal()}>Shuffle</Btn>
        <Btn onClick={() => show.current?.nearly()}>3 moves to go</Btn>
        <Btn onClick={() => show.current?.nearly(true)}>Nearly a row</Btn>
      </div>
    </div>
  )
}
