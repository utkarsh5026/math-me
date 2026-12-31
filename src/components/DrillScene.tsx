import { memo, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { useReducedMotion } from 'motion/react'
import { useTheme } from '../lib/theme'
import { HEIGHT, type MakeScene, type Scene, type SceneEvents } from './runStrip'
import { useShow } from './show/stage'

/**
 * The strip above a drill's question. The play screen keeps a ref to it and
 * tells it what was scored; which strip it is, only the page knows.
 *
 * It always takes the same room, so nothing below it ever moves. The screen
 * leaves it out when it's short (`useRoomy`), where the keypad needs the room.
 */
export default function DrillScene({ make, ref, quiet, children }: { make: MakeScene; /** The run is over: the chips fade, so the finish can be seen. */ quiet?: boolean; ref: Ref<SceneEvents>; /** Chips that lie over the sky. */ children?: ReactNode }) {
  return (
    <div className="relative mt-2 overflow-hidden rounded-3xl" style={{ height: HEIGHT }} data-testid="scene">
      <Strip make={make} ref={ref} />
      <div className={`pointer-events-none absolute inset-x-2 top-2 flex h-6 items-center justify-between gap-2 text-xs font-extrabold whitespace-nowrap transition-opacity duration-300 ${quiet ? 'opacity-0' : ''}`}>{children}</div>
    </div>
  )
}

/** The canvas alone, so a screen that repaints ten times a second doesn't touch it. Everything it shows is also said in the chips, so a screen reader skips it. */
const Strip = memo(function Strip({ make, ref }: { make: MakeScene; ref: Ref<SceneEvents> }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const [scene] = useState(() => make({ dark, calm }))
  const show = useRef<Scene | null>(scene)
  useImperativeHandle(ref, () => scene, [scene])
  useEffect(() => { scene.setLook({ dark, calm }) }, [scene, dark, calm])
  const cv = useShow(show)
  return <canvas ref={cv} aria-hidden="true" className="block size-full" />
})
