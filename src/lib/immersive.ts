import { useEffect, useSyncExternalStore } from 'react'

/** While a game is being played, the bottom tab bar hides so nothing distracts. */
let on = false
const subs = new Set<() => void>()
export const useIsImmersive = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb) }, () => on)
export const isImmersive = () => on
/** Calls back whenever a game starts or ends. */
export const onImmersive = (cb: () => void) => { subs.add(cb) }
export function useImmersive(active: boolean) {
  useEffect(() => {
    on = active; subs.forEach(f => f())
    return () => { on = false; subs.forEach(f => f()) }
  }, [active])
}
