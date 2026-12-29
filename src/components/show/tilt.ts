import { useEffect, useRef, useState } from 'react'
import { loadPref, savePref } from '../../lib/onboarding'
import { lookFrom } from '../../lib/tilt'

const KEY = 'mathme:tilt', WANT = ['on', 'off'] as const
/** iPhones share their tilt only after a yes, and only ask when it comes straight from a tap. */
type AsksFirst = { requestPermission?: () => Promise<string> }
const asker = () => (typeof window === 'undefined' ? undefined : (window as { DeviceOrientationEvent?: AsksFirst }).DeviceOrientationEvent)
/** The iPhone said yes since the app was opened. */
let granted = false

/**
 * Lets a show follow the phone's tilt (src/lib/tilt.ts). `onLook` gets where
 * the player looks from, or null when tilting is off. `can` says whether this
 * device can do it at all, so a computer never shows the switch. Where nobody
 * has to be asked it starts on; the choice is remembered.
 */
export function useTilt(onLook: (at: { x: number; y: number } | null) => void, calm: boolean) {
  const asks = !!asker()?.requestPermission
  const [on, setOn] = useState(() => (!asks || granted) && loadPref(KEY, 'on', WANT) === 'on')
  const [seen, setSeen] = useState(false)
  const [refused, setRefused] = useState(false)
  const tell = useRef(onLook)
  useEffect(() => { tell.current = onLook })
  useEffect(() => {
    if (calm || (asks && !on)) return
    const look = lookFrom()
    const hear = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return
      setSeen(true)
      if (on) tell.current(look(e.beta, e.gamma, window.screen?.orientation?.angle ?? 0))
    }
    window.addEventListener('deviceorientation', hear)
    return () => { window.removeEventListener('deviceorientation', hear); tell.current(null) }
  }, [on, calm, asks])
  const toggle = async () => {
    setRefused(false)
    if (on) { savePref(KEY, 'off'); setOn(false); return }
    if (asks && !granted) {
      try { granted = (await asker()!.requestPermission!()) === 'granted' } catch { granted = false }
      if (!granted) { setRefused(true); return }
    }
    savePref(KEY, 'on'); setOn(true)
  }
  return { can: !calm && (asks || seen), on, refused, toggle }
}
