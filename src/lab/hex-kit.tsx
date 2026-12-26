import { useEffect, useRef, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Card } from '../components/ui'
import Mascot, { type Mood } from '../components/Mascot'
import { CREW, Folk, Portrait, Star, type CrewId, type FolkMood } from './hex-art'

/** The pieces the three Hex versions share around the pond: the corner faces, the speech line, hearts and panels. */

const PI_MOOD: Record<FolkMood, Mood> = { calm: 'idle', joy: 'party', gasp: 'oops', sad: 'oops', sleep: 'sleepy', sly: 'smug', think: 'think', dizzy: 'dizzy' }
export const RivalFace = ({ crew, mood, size = 72, lx = 0, ly = 0 }: { crew: CrewId; mood: FolkMood; size?: number; lx?: number; ly?: number }) =>
  crew === 'pi' ? <Mascot mood={PI_MOOD[mood]} size={size} loop /> : <Portrait crew={crew} mood={mood} size={size} lx={lx} ly={ly} />

const need = (k: number) => (k === Infinity ? 'cut off' : k === 0 ? 'home!' : `${k} to go`)
const Tag = ({ k, crew }: { k: number; crew: CrewId }) => (
  <motion.span key={k} initial={{ scale: 1.35 }} animate={{ scale: 1 }} className="num inline-block rounded-full px-2 py-0.5 text-sm font-bold" style={{ background: CREW[crew].face, color: crew === 'pi' ? '#ffffff' : '#2a1f5c', boxShadow: `0 2px 0 ${CREW[crew].side}` }}>{need(k)}</motion.span>
)

/** Your star and how far it still has to go, top left; the rival's face and theirs, top right. */
export function Corners({ you, them, crew, mood, thinking }: { you: number; them: number; crew: CrewId; mood: FolkMood; thinking: boolean }) {
  return (
    <>
      <div className="pointer-events-none absolute left-2 top-2 flex w-20 flex-col items-center gap-1" role="img" aria-label={`You: ${need(you)}`}>
        <svg width="52" height="52" viewBox="-24 -29 48 52" overflow="visible" aria-hidden><Folk crew="you" look={0} mood={them === 1 ? 'gasp' : 'calm'} /></svg>
        <Tag k={you} crew="you" />
      </div>
      <div className="pointer-events-none absolute right-2 top-2 flex w-20 flex-col items-center gap-1" role="img" aria-label={`Rival: ${need(them)}`}>
        <RivalFace crew={crew} mood={thinking ? 'think' : mood} size={58} lx={thinking ? -0.8 : 0} ly={thinking ? 0.8 : 0} />
        {thinking ? <span className="hx-dotdot font-display text-lg font-bold leading-none text-ink"><i>•</i><i>•</i><i>•</i></span> : <Tag k={them} crew={crew} />}
      </div>
    </>
  )
}

export const Says = ({ children }: { children: ReactNode }) => (
  <p className="mb-2 flex min-h-11 items-center justify-center rounded-2xl bg-soft px-3 py-1.5 text-center text-[15px] font-bold leading-snug" aria-live="polite"><span>{children}</span></p>
)

export function Hearts({ n, of }: { n: number; of: number }) {
  return (
    <span className="flex gap-1" role="img" aria-label={`${n} of ${of} hearts left`}>
      {Array.from({ length: of }, (_, i) => (
        <motion.svg key={i} width="24" height="22" viewBox="0 0 24 22" aria-hidden animate={i < n ? { scale: 1, opacity: 1 } : { scale: 0.75, opacity: 0.25 }} transition={{ type: 'spring', stiffness: 500, damping: 13 }}>
          <path d="M12 20C-6 9 3-3 12 5c9-8 18 4 0 15z" fill="#ff6b6b" stroke="#d64545" strokeWidth="1.5" strokeLinejoin="round" />
        </motion.svg>
      ))}
    </span>
  )
}

/** A card that springs up under the pond, and into view on a small phone. */
export function Panel({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' }) }, [])
  return (
    <div ref={box} className="pb-3 pt-3">
      <motion.div initial={{ y: 26, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 460, damping: 26 }}><Card className="p-4 text-center">{children}</Card></motion.div>
    </div>
  )
}
export const BigStar = ({ size = 56 }: { size?: number }) => <svg aria-hidden width={size} height={size} viewBox="-14 -14 28 28" className="hx-bounce mx-auto" overflow="visible"><Star crew="you" /></svg>

export type Turn = 'deal' | 'you' | 'them' | 'end'
