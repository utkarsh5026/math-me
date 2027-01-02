import { useCallback, useRef } from 'react'
import { sayMs, talk, type Line, type Moment } from '../lib/rollTalk'
import { sfx } from '../lib/sound'
import { mayPlay } from './show/stage'
import { useSpeech } from './useSpeech'

/** A line that is up now. */
export type Said = Line & { id: number }
const voice = (l: Line) => { if (mayPlay()) sfx.curtainSay('pi', l.text.length) }
/** What Pi says in Roll. `say` drops whatever was still being said; `chat` is for small talk, and keeps quiet until `gap` ms after the last line. Neither ever holds up a roll. */
export function useRollTalk() {
  const { said, run, hush } = useSpeech<Line>(voice, sayMs), heard = useRef<string[]>([]), until = useRef(0)
  const say = useCallback((m: Moment, wait = 0) => { const l = talk(m, Math.random, heard.current); heard.current = [...heard.current, l.text].slice(-14); until.current = Date.now() + wait + sayMs(l.text); run([l], wait) }, [run])
  const chat = useCallback((m: Moment, gap: number) => { if (Date.now() > until.current + gap) say(m) }, [say])
  return { said, say, chat, hush }
}
