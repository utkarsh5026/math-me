import type { RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { sfx } from '../lib/sound'
import type { KeysShow } from './keysShow'
import { useTilt } from './show/tilt'

/** Keys: look round the room by tilting the phone. Only there where a phone can. */
export default function TiltBtn({ show, className }: { show: RefObject<KeysShow | null>; /** Where it goes. */ className: string }) {
  const tilt = useTilt(at => { if (show.current) show.current.tilt = at }, !!useReducedMotion())
  return tilt.can && <button type="button" onClick={() => { sfx.tap(); void tilt.toggle() }}
    className={`${className} min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]`}>
    <span role="status">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</span>
  </button>
}
