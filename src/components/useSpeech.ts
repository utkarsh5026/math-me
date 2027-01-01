import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Who is talking now, for games whose characters speak. `run` says some lines
 * one after another and drops whatever was still being said, so talk never
 * holds up the game. `hold` says one that stays until something else is said.
 */
export function useSpeech<L extends { text: string }>(voice: (l: L) => void, ms: (text: string) => number) {
  const [said, setSaid] = useState<(L & { id: number }) | null>(null), timers = useRef<number[]>([]), id = useRef(0)
  const hush = useCallback(() => { timers.current.forEach(clearTimeout); timers.current = []; setSaid(null) }, [])
  useEffect(() => () => { timers.current.forEach(clearTimeout) }, [])
  const hold = useCallback((l: L) => { hush(); setSaid({ ...l, id: ++id.current }) }, [hush])
  const run = useCallback((lines: readonly L[], wait = 0) => {
    hush(); let at = wait
    for (const l of lines) {
      const from = at; at += ms(l.text)
      timers.current.push(window.setTimeout(() => { setSaid({ ...l, id: ++id.current }); voice(l) }, from), window.setTimeout(() => { setSaid(null) }, at)); at += 180
    }
  }, [hush, voice, ms])
  return { said, run, hold, hush }
}
