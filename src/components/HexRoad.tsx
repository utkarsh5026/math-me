import { useEffect, useRef, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Btn, Card } from './ui'
import Buddy, { BuddyFace } from './buddies/Buddy'
import type { Feel } from './buddies/body'
import { CREW, Folk, Portrait, TRICK_ART, type CrewId, type FolkMood } from './HexFolk'
import { HEARTS, RIVALS, TRICKS, type Gift, type Rival, type Road, type Trick } from '../lib/hexRivals'

/** Everything around Hex's pond: the road of rivals, meeting one, the corner faces, the trick buttons and the choice after a win. */

const IP_FEEL: Partial<Record<FolkMood, Feel>> = { joy: 'gloat', gasp: 'shock', sad: 'sad', sleep: 'sleep', sly: 'cheeky', think: 'think', dizzy: 'dizzy' }
/** A rival's big face. Ip comes in person. */
export const RivalFace = ({ crew, mood, size = 72, lx = 0, ly = 0 }: { crew: CrewId; mood: FolkMood; size?: number; lx?: number; ly?: number }) =>
  crew === 'pi' ? <BuddyFace who="ip" feel={IP_FEEL[mood] ?? 'wait'} size={Math.round(size * 1.15)} /> : <Portrait crew={crew} mood={mood} size={size} lx={lx} ly={ly} />

const need = (k: number) => (k === Infinity ? 'cut off' : k === 0 ? 'home!' : `${k} to go`)
const Tag = ({ k, crew }: { k: number; crew: CrewId }) => (
  <motion.span key={k} initial={{ scale: 1.35 }} animate={{ scale: 1 }} className="num inline-block rounded-full px-2 py-0.5 text-sm font-bold" style={{ background: CREW[crew].face, color: crew === 'pi' ? '#ffffff' : '#2a1f5c', boxShadow: `0 2px 0 ${CREW[crew].side}` }}>{need(k)}</motion.span>
)

/** How far your star still has to go, top left; the rival's face and how far theirs has, top right. */
export function Corners({ you, them, crew, mood, thinking }: { you: number; them: number; crew: CrewId; mood: FolkMood; thinking: boolean }) {
  return (
    <>
      <div className="pointer-events-none absolute left-2 top-2 flex w-20 flex-col items-center gap-1" role="img" aria-label={`You: ${need(you)}`}>
        <svg width="52" height="52" viewBox="-24 -29 48 52" overflow="visible" aria-hidden><g className="hx-breath"><Folk crew="you" look={0} mood={them === 0 ? 'sad' : you === 0 ? 'joy' : them === 1 ? 'gasp' : 'calm'} lx={thinking ? 1 : 0.4} ly={thinking ? 0 : 0.8} /></g></svg>
        <Tag k={you} crew="you" />
      </div>
      <div className="pointer-events-none absolute right-2 top-2 flex w-20 flex-col items-center gap-1" role="img" aria-label={`${RIVALS.find(r => r.id === crew)?.name ?? 'Rival'}: ${need(them)}`}>
        <RivalFace crew={crew} mood={thinking ? 'think' : mood} size={58} lx={thinking ? -0.8 : -1} ly={thinking ? 0.8 : 0} />
        {thinking ? <span className="hx-dotdot font-display text-lg font-bold leading-none text-deep"><i>•</i><i>•</i><i>•</i></span> : <Tag k={them} crew={crew} />}
      </div>
    </>
  )
}

export const Says = ({ children }: { children: ReactNode }) => (
  <p className="mb-2 flex min-h-11 items-center justify-center rounded-2xl bg-soft px-3 py-1.5 text-center text-[15px] font-bold leading-snug" aria-live="polite"><span>{children}</span></p>
)

export function Hearts({ n, of = HEARTS }: { n: number; of?: number }) {
  return (
    <span className="flex gap-1" role="img" aria-label={`${n} of ${of} hearts left`}>
      {Array.from({ length: of }, (_, i) => (
        <motion.svg key={i} width="24" height="22" viewBox="0 0 24 22" aria-hidden initial={false} animate={i < n ? { scale: 1, opacity: 1 } : { scale: 0.75, opacity: 0.25 }} transition={{ type: 'spring', stiffness: 500, damping: 13 }}>
          <path d="M12 20C-6 9 3-3 12 5c9-8 18 4 0 15z" fill="#ff6b6b" stroke="#d64545" strokeWidth="1.5" strokeLinejoin="round" />
        </motion.svg>
      ))}
    </span>
  )
}

/** The six in a row: beaten ones dizzy, the next one ready, the rest asleep. */
export function RoadBar({ road }: { road: Road }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2 rounded-3xl bg-card px-3 py-2 shadow-[0_4px_0_var(--color-side)]">
      <div className="flex flex-1 items-center justify-between" role="img" aria-label={`Rival ${road.at + 1} of ${RIVALS.length}`}>
        {RIVALS.map((r, k) => (
          <motion.span key={r.id} initial={false} animate={{ scale: k === road.at ? 1.25 : 0.92, opacity: k > road.at ? 0.45 : 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }} className="grid size-9 place-items-center">
            <Portrait crew={r.id} mood={k < road.at ? 'dizzy' : k === road.at ? 'sly' : 'sleep'} size={34} />
          </motion.span>
        ))}
      </div>
      <Hearts n={road.hearts} />
    </div>
  )
}

export const TrickIcon = ({ t, size = 28 }: { t: Trick; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={TRICKS[t].name}>{TRICK_ART[t]}</svg>

/** Meeting the next rival: who, and the one rule they bend. */
export function Meet({ r, road, onGo, children }: { r: Rival; road: Road; onGo: () => void; children?: ReactNode }) {
  return (
    <motion.div initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 24 }}>
      <Card className="overflow-hidden text-center">
        <div className="-mx-5 -mt-5 grid place-items-center pb-2 pt-5" style={{ background: CREW[r.id].light }}>{r.id === 'pi' ? <Buddy who="ip" feel="cheeky" back={CREW.pi.light} className="size-40" /> : <div className="hx-bounce"><RivalFace crew={r.id} mood="sly" size={124} /></div>}</div>
        <div className="mt-3 font-display text-3xl font-bold">{r.name}</div>
        <p className="mt-1 font-semibold text-muted">“{r.hello}”</p>
        <p className="mt-3 rounded-2xl bg-soft px-3 py-2.5 font-display text-lg font-semibold">{r.rule}</p>
        {road.bag.length > 0 && <div className="mt-3 flex items-center justify-center gap-2 text-sm font-extrabold text-muted">In your bag {road.bag.map((t, k) => <TrickIcon key={k} t={t} />)}</div>}
        <Btn tone="violet" className="mt-4 w-full" onClick={onGo}>Play {r.name}</Btn>
        {children}
      </Card>
    </motion.div>
  )
}

function GiftCard({ g, k, onTake }: { g: Gift; k: number; onTake: () => void }) {
  const [name, line] = g === 'heart' ? ['A heart', 'Get one heart back.'] : [TRICKS[g].name, TRICKS[g].line]
  return (
    <motion.div initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 0.15 + 0.14 * k, type: 'spring', stiffness: 260, damping: 18 }}>
      <Btn tone={k ? 'sky' : 'sun'} silent className="flex h-full w-full flex-col items-center px-3 py-3" onClick={onTake}>
        {g === 'heart' ? <Hearts n={1} of={1} /> : <TrickIcon t={g} size={44} />}
        <span className="mt-1 block text-lg">{name}</span>
        <span className="block font-sans text-sm font-bold leading-snug">{line}</span>
        {g !== 'heart' && <span className="mt-1 block font-sans text-xs font-bold opacity-75">Once a match</span>}
      </Btn>
    </motion.div>
  )
}

/** A card that springs up under the pond, and into view on a small phone. */
function Panel({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), still = useReducedMotion()
  useEffect(() => { box.current?.scrollIntoView?.({ behavior: still ? 'auto' : 'smooth', block: 'end' }) }, [still])
  return (
    <div ref={box} className="pb-3 pt-3">
      <motion.div initial={{ y: 26, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 460, damping: 26 }}><Card className="p-4 text-center">{children}</Card></motion.div>
    </div>
  )
}
/** After a win: what they say, and two things to choose from. */
export const WonPanel = ({ r, gifts, onTake }: { r: Rival; gifts: readonly Gift[]; onTake: (g: Gift) => void }) => (
  <Panel>
    <div className="flex items-center justify-center gap-2"><RivalFace crew={r.id} mood="dizzy" size={48} /><p className="font-bold">“{r.lose}”</p></div>
    <div className="mt-2 font-display text-xl font-bold">Pick one to take with you</div>
    <div className="mt-3 grid grid-cols-2 gap-3">{gifts.map((g, k) => <GiftCard key={g} g={g} k={k} onTake={() => onTake(g)} />)}</div>
  </Panel>
)
/** After a loss with hearts to spare. */
export const LostPanel = ({ r, hearts, onAgain }: { r: Rival; hearts: number; onAgain: () => void }) => (
  <Panel>
    <div className="flex items-center justify-center gap-2"><RivalFace crew={r.id} mood="joy" size={52} /><p className="font-bold">“{r.win}”</p></div>
    <Btn tone="violet" className="mt-3 w-full" onClick={onAgain}>Again! {hearts} {hearts === 1 ? 'heart' : 'hearts'} left</Btn>
  </Panel>
)

/** Your tricks, bottom right. One waiting for its target has a ring. */
export function Bag({ left, aim, disabled, onUse }: { left: readonly Trick[]; aim: Trick | null; disabled: boolean; onUse: (t: Trick) => void }) {
  return (
    <div className="absolute bottom-2 right-2 flex w-[4.5rem] flex-col gap-1.5">
      {(Object.keys(TRICKS) as Trick[]).filter(t => left.includes(t)).map(t => { const k = left.filter(x => x === t).length; return (
        <button key={t} type="button" onClick={() => onUse(t)} disabled={disabled} aria-pressed={aim === t} title={TRICKS[t].line}
          className="flex flex-col items-center rounded-2xl bg-white px-1 pb-0.5 pt-1 text-xs font-extrabold text-deep active:translate-y-0.5" style={{ boxShadow: aim === t ? '0 0 0 3px #7b61ff' : '0 3px 0 rgb(42 31 92 / .25)' }}>
          <TrickIcon t={t} size={26} />{TRICKS[t].name}{k > 1 ? ` ×${k}` : ''}
        </button>
      ) })}
    </div>
  )
}

/** Bottom left: how many of their turns until the special one, or the tricks Ip has learned from you. */
export function Coming({ r, until, copied }: { r: Rival; until: number; copied: readonly Trick[] }) {
  const box = 'pointer-events-none absolute bottom-2 left-2 w-20 rounded-2xl px-1.5 py-1.5 text-center text-xs font-extrabold leading-tight text-deep'
  if (until) return (
    <motion.div key={until} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className={box} style={{ background: CREW[r.id].light, boxShadow: `0 2px 0 ${CREW[r.id].side}` }}>
      {r.id === 'swipe' ? (until === 1 ? 'Steals next turn!' : `Steals in ${until}`) : until === 1 ? 'Plays two next turn!' : `Plays two in ${until}`}
    </motion.div>
  )
  if (copied.length) return <div className={`${box} flex flex-wrap items-center justify-center gap-1`} style={{ background: CREW.pi.light }}>Ip can use{copied.map((t, k) => <TrickIcon key={k} t={t} size={22} />)}</div>
  return null
}
