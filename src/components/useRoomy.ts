import { useSyncExternalStore } from 'react'

/** The same line as `short:` in src/index.css: under it, the keypad needs the room a strip would take. */
const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-height: 760px)') : null
const watch = (go: () => void) => { media?.addEventListener('change', go); return () => media?.removeEventListener('change', go) }

/** Whether the screen is tall enough for a strip above the question. Asked in code and not in CSS, so only one of the two layouts is ever built. */
export const useRoomy = () => useSyncExternalStore(watch, () => !media?.matches)
