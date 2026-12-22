import type { Ref } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn } from './ui'
import { DIALS, type Asked } from '../lib/code'

/**
 * Code's pieces, shared by the page (src/pages/Code.tsx) and its How to play
 * (CodeHowTo.tsx): the owls with their looks and lines, an owl's card (its
 * topic, rule chips and Ask button) and one dial. `size="sm"` draws a
 * compact version for the How to play's mini board.
 */

export const GRN = 'light-dark(#138a66,#5fe0b0)', GRN_BG = 'light-dark(#dcf8ee,#123d33)', RED = 'light-dark(#d64545,#ff8a8a)', RED_BG = 'light-dark(#ffe3e3,#4a1f33)', INK = '#2a1f5c'
export const DIAL_TONE = [['#ff8a8a', '#d64545'], ['#6fd3ff', '#2a9fd6'], ['#ffc83d', '#d99a00']]

export type Extra = 'glasses' | 'brows' | 'blush' | 'flower' | 'tuft' | 'nightcap'
export const OWLS: { name: string; col: string; side: string; extra: Extra; yes: string[]; no: string[]; again: string; pester: string; doze: string; wake: string; win: string; wave: string; caught: string }[] = [
  { name: 'Olive', col: '#a58bff', side: '#6d53d6', extra: 'glasses', yes: ['Indeed, yes.', 'Quite right.'], no: ['I’m afraid not.', 'No, dear.'], again: 'As I said before…', pester: 'Ask the others, dear.', doze: 'Mm, a little rest…', wake: 'Hm? Oh!', win: 'Well reasoned!', wave: 'Ask me, dear.', caught: 'That breaks my rule!' },
  { name: 'Hugo', col: '#6fd3ff', side: '#2a9fd6', extra: 'brows', yes: ['Yes. Fine.', 'Hmph, yes.'], no: ['No.', 'Nope. Next.'], again: 'I ALREADY said.', pester: 'Bother someone else!', doze: 'Wake me when it’s good.', wake: 'What?! I’m up.', win: 'Not bad. Not bad.', wave: 'Fine, ask me.', caught: 'Wrong! My rule says no.' },
  { name: 'Wren', col: '#22c493', side: '#138a66', extra: 'blush', yes: ['Um, yes!', 'Yes… I think so!'], no: ['Sorry, no…', 'N-no.'], again: 'I said that already…', pester: 'Maybe ask the others?', doze: 'So sleepy…', wake: 'Eep! Sorry!', win: 'We did it!', wave: 'M-me?', caught: 'Um, that breaks my rule…' },
  { name: 'Juno', col: '#ff9f43', side: '#d9761a', extra: 'flower', yes: ['Yes yes yes!', 'Totally yes!'], no: ['Nope, sorry!', 'Nuh-uh!'], again: 'Same answer, silly!', pester: 'Share the questions!', doze: 'Five more minutes…', wake: 'I’m awake!', win: 'Woohoo!', wave: 'Ooh, ask me!', caught: 'Nope! Not my rule!' },
  { name: 'Pip', col: '#ff7ac6', side: '#d14b97', extra: 'tuft', yes: ['Yes! Yes!', 'Yep yep!'], no: ['No no no!', 'Nopey!'], again: 'Again? Still the same!', pester: 'Pip is tired of you!', doze: 'Zzz… cookies…', wake: 'Wha? Pip’s up!', win: 'Pip helped!', wave: 'Pick Pip!', caught: 'No! Pip says no!' },
  { name: 'Sage', col: '#b4e05a', side: '#7ea82a', extra: 'nightcap', yes: ['Yes… yes.', 'Mm, yes.'], no: ['Mm… no.', 'Not that one.'], again: '…As before.', pester: 'Others know things too.', doze: 'Zzz…', wake: '…I was listening.', win: 'Splendid… zzz.', wave: '…Me?', caught: 'Mm, my rule says no.' },
]

/** An owl's look for a moment. */
export type Mood = 'idle' | 'think' | 'yes' | 'no' | 'again' | 'doze' | 'gasp' | 'puff' | 'wave' | 'win'

/** A speech bubble over an owl, and the yes/no badge after an answer. */
export type Bubble = { id: number; j: number; text: string }
export type Badge = { j: number; yes: boolean; id: number }

/** One dial: its shape on top, the digit (tap to turn it up), and − and + under it. */
export function Dial({ i, value, disabled, reduce, onTurn, size, upRef }: {
  i: number; value: number; disabled: boolean; reduce: boolean; onTurn: (step: number) => void; size?: 'sm'; upRef?: Ref<HTMLButtonElement>
}) {
  const sm = size === 'sm'
  return (
    <div className={`flex ${sm ? 'max-w-14' : 'max-w-24'} flex-1 flex-col items-center gap-1`}>
      <span className={`font-display ${sm ? 'text-base leading-tight' : 'text-lg'} font-bold`} style={{ color: DIAL_TONE[i][1] }}>{DIALS[i]}</span>
      <button type="button" aria-label={`${DIALS[i]} is ${value}. Tap to turn it up.`} disabled={disabled} onClick={() => onTurn(1)}
        className={`relative grid aspect-square w-full place-items-center overflow-hidden rounded-2xl font-display ${sm ? 'text-4xl' : 'text-5xl'} font-bold text-deep`}
        style={{ background: DIAL_TONE[i][0], boxShadow: `0 ${sm ? 4 : 5}px 0 ${DIAL_TONE[i][1]}` }}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span key={value} initial={reduce ? false : { y: '70%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduce ? undefined : { y: '-70%', opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 30 }}>{value}</motion.span>
        </AnimatePresence>
      </button>
      <div className="flex w-full gap-1.5">
        <button type="button" aria-label={`${DIALS[i]} down`} disabled={disabled} onClick={() => onTurn(-1)} className={`${sm ? 'min-h-7 text-lg' : 'min-h-10 text-xl'} flex-1 rounded-xl bg-soft font-display font-bold`}>−</button>
        <button ref={upRef} type="button" aria-label={`${DIALS[i]} up`} disabled={disabled} onClick={() => onTurn(1)} className={`${sm ? 'min-h-7 text-lg' : 'min-h-10 text-xl'} flex-1 rounded-xl bg-soft font-display font-bold`}>+</button>
      </div>
    </div>
  )
}

/**
 * An owl's card: speech bubbles and the yes/no badge over it, the owl (which
 * hops when `hop` changes), its name and topic, its rules as chips the player
 * can cross out, and the Ask button, which reads "Said yes ✓" or "Said no ✗"
 * once it has answered about the code on the dials (`again`). The compact
 * size lays the card out as one row, without the topic (the chips show it),
 * and gives the Ask button a fixed width so the row doesn't reflow when it
 * changes to "Said yes ✓".
 */
export function OwlCard({ j, topic, rules, struck, onStrike, mood, blink, eye, reduce, hop, bubbles, badge, nudge, again, code, disabled, onAsk, size, askRef }: {
  j: number; topic: string; rules: readonly string[]; struck: (k: number) => boolean; onStrike: (k: number) => void
  mood: Mood; blink: boolean; eye: { x: number; y: number } | null; reduce: boolean; hop: number
  bubbles: readonly Bubble[]; badge: Badge | null; nudge: boolean; again: Asked | undefined; code: string
  disabled: boolean; onAsk: () => void; size?: 'sm'; askRef?: Ref<HTMLSpanElement>
}) {
  const sm = size === 'sm'
  const pops = (
    <AnimatePresence>
      {bubbles.map(x => (
        <motion.span key={x.id} initial={{ opacity: 0, scale: 0.6, y: 6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
          className="absolute -top-4 left-14 z-20 max-w-[9.5rem] rounded-xl bg-soft px-2 py-1 font-display text-[13px] font-semibold leading-tight text-ink shadow-[0_3px_0_var(--color-side)]">
          <span className="sr-only">{OWLS[j].name}: </span>{x.text}
        </motion.span>
      ))}
      {badge && (
        <motion.span key={badge.id} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 16 }}
          className="absolute -top-2 right-2 z-10 rounded-full px-2.5 py-0.5 font-display text-sm font-bold" style={{ background: badge.yes ? GRN_BG : RED_BG, color: badge.yes ? GRN : RED }}>
          {badge.yes ? 'Yes ✓' : 'No ✗'}
        </motion.span>
      )}
    </AnimatePresence>
  )
  const owl = (
    <motion.div key={hop} initial={reduce || !hop ? false : { y: -6, scale: 1.06 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 12 }} className="shrink-0">
      <Owl j={j} mood={mood} blink={blink} eye={eye} reduce={reduce} size={size} />
    </motion.div>
  )
  const chips = (
    <div className="flex flex-wrap gap-1">
      {rules.map((rule, k) => {
        const x = struck(k)
        return <button key={k} type="button" aria-pressed={x} aria-label={`${rule}${x ? ', crossed out' : ''}`} onClick={() => onStrike(k)}
          className={`${sm ? 'min-h-6 px-1 text-[11.5px]' : 'min-h-7 px-2 text-[12.5px]'} rounded-full bg-soft font-display font-semibold transition-opacity ${x ? 'line-through opacity-40' : ''}`}>{rule}</button>
      })}
    </div>
  )
  const ask = (
    <Btn tone={nudge ? 'sun' : again ? 'white' : 'violet'} depth={4} className={sm ? 'min-h-9 w-[6.5rem] whitespace-nowrap px-1 py-1.5 text-[13px]' : 'mt-auto min-h-10 px-2 text-[15px]'} disabled={disabled} onClick={onAsk}>
      {again ? (again.yes ? 'Said yes ✓' : 'Said no ✗') : <>Ask about <span className="num tracking-wider">{code}</span></>}
    </Btn>
  )
  const ring = nudge ? { boxShadow: '0 0 0 3px #ffc83d, 0 5px 0 var(--color-side)' } : undefined
  if (sm) return (
    <div className="relative flex items-center gap-1.5 rounded-2xl bg-card p-1.5 pr-2 shadow-[0_4px_0_var(--color-side)]" style={ring}>
      {pops}
      {owl}
      <div className="min-w-0 flex-1">
        <div className="font-display text-[15px] font-bold leading-tight">{OWLS[j].name}</div>
        <div className="mt-0.5">{chips}</div>
      </div>
      <span ref={askRef} className="shrink-0">{ask}</span>
    </div>
  )
  return (
    <div className="relative flex flex-col gap-1.5 rounded-3xl bg-card p-2.5 pt-1 shadow-[0_5px_0_var(--color-side)]" style={ring}>
      {pops}
      <div className="flex items-end gap-1.5">
        {owl}
        <div className="min-w-0 pb-1">
          <div className="font-display font-bold leading-tight">{OWLS[j].name}</div>
          <div className="text-[12.5px] font-semibold leading-tight text-muted">{topic}</div>
        </div>
      </div>
      {chips}
      {ask}
    </div>
  )
}

/**
 * An owl: body, wings, feet, and a head with ear tufts whose eyes follow `eye`
 * and whose face follows the mood. Nods for yes, shakes for no, leans in to
 * think, rolls its eyes when asked twice, droops when dozing, puffs up when it
 * catches a wrong guess, waves when the hint picks it, and flaps when it wins.
 */
export function Owl({ j, mood, blink, eye, reduce, size }: { j: number; mood: Mood; blink: boolean; eye: { x: number; y: number } | null; reduce: boolean; size?: 'sm' }) {
  const O = OWLS[j], ink = { fill: 'none', stroke: INK, strokeWidth: 1.6, strokeLinecap: 'round' } as const
  const happy = mood === 'yes' || mood === 'win'
  const lids = mood === 'doze' ? 0.8 : mood === 'think' ? 0.4 : mood === 'no' || mood === 'puff' ? 0.3 : 0
  const wide = mood === 'gasp' || mood === 'wave'
  const px = mood === 'again' ? 0 : (eye?.x ?? 0) * 1.6, py = mood === 'again' ? -2.4 : mood === 'think' ? 1 : (eye?.y ?? 0) * 1.2
  const head = reduce ? {} : mood === 'think' ? { rotate: -10, y: 2 } : mood === 'yes' ? { y: [0, 4, -1, 4, 0], rotate: 0 } : mood === 'no' ? { rotate: [0, -16, 14, -10, 5, 0], y: 0 } : mood === 'again' ? { rotate: [0, 8, 8, 0], y: 0 } : mood === 'doze' ? { rotate: 10, y: [2, 3, 2] } : mood === 'gasp' ? { y: -2, rotate: 0 } : mood === 'wave' ? { rotate: [0, 6, -4, 0], y: 0 } : { rotate: 0, y: 0 }
  const headT = mood === 'doze' ? { duration: 2.4, repeat: Infinity } : mood === 'think' ? { duration: 0.25 } : { duration: 0.6 }
  const wingL = reduce ? {} : mood === 'win' ? { rotate: [0, 40, 0, 40, 0] } : mood === 'yes' ? { rotate: [0, 30, 0] } : mood === 'gasp' ? { rotate: 25 } : { rotate: 0 }
  const wingR = reduce ? {} : mood === 'win' ? { rotate: [0, -40, 0, -40, 0] } : mood === 'yes' ? { rotate: [0, -30, 0] } : mood === 'wave' ? { rotate: [0, -70, -50, -70, -50, 0] } : mood === 'gasp' ? { rotate: -25 } : { rotate: 0 }
  const body = reduce ? {} : mood === 'puff' ? { scale: [1, 1.14, 1.1] } : mood === 'win' ? { y: [0, -8, 0, -8, 0] } : mood === 'doze' ? { scale: [1, 1.03, 1] } : { scale: 1, y: 0 }
  const bodyT = mood === 'doze' ? { duration: 2.4, repeat: Infinity } : mood === 'win' ? { duration: 1, delay: j * 0.08 } : { duration: 0.35 }
  return (
    <motion.svg viewBox="-30 -36 60 64" className={`block ${size === 'sm' ? 'h-[43px] w-[40px]' : 'h-[68px] w-[64px]'} overflow-visible`} aria-hidden animate={body} transition={bodyT} style={{ transformOrigin: '50% 90%' }}>
      {/* Feet */}
      <path d="M-8 24 l-2 3 M-8 24 v3.4 M-8 24 l2 3 M8 24 l-2 3 M8 24 v3.4 M8 24 l2 3" stroke="#ff9f43" strokeWidth={1.6} strokeLinecap="round" />
      {/* Wings: separate so they can flap and wave, pivoting at the shoulder */}
      <motion.g animate={wingL} transition={{ duration: mood === 'win' ? 0.9 : 0.5 }} style={{ originX: '90%', originY: '10%', transformBox: 'fill-box' }}>
        <path d="M-15 0 Q-24 10 -16 22 Q-11 14 -12 2 Z" fill={O.side} />
      </motion.g>
      <motion.g animate={wingR} transition={{ duration: mood === 'wave' ? 1.3 : mood === 'win' ? 0.9 : 0.5 }} style={{ originX: '10%', originY: '10%', transformBox: 'fill-box' }}>
        <path d="M15 0 Q24 10 16 22 Q11 14 12 2 Z" fill={O.side} />
      </motion.g>
      {/* Body and belly */}
      <ellipse cy={12} rx={15} ry={14} fill={O.col} />
      <ellipse cy={15} rx={9} ry={9} fill="#fff" opacity={0.4} />
      <path d="M-4 12 q2 2 4 0 q2 2 4 0 M-6 17 q2 2 4 0 q2 2 4 0 q2 2 4 0" fill="none" stroke={O.side} strokeWidth={0.9} opacity={0.6} />
      {/* Head */}
      <motion.g animate={head} transition={headT} style={{ originX: '50%', originY: '95%', transformBox: 'fill-box' }}>
        <path d="M-15 -14 L-12 -29 L-5 -19Z M15 -14 L12 -29 L5 -19Z" fill={O.side} />
        {O.extra === 'tuft' && <path d="M-2 -23 q2 -7 5 -4 q-2 0 -3 4z" fill={O.side} />}
        <ellipse cy={-12} rx={17} ry={14} fill={O.col} />
        {O.extra === 'nightcap' && <g><path d="M-14 -19 Q0 -32 14 -19 Z" fill="#6d53d6" /><path d="M10 -24 Q22 -26 20 -12" fill="none" stroke="#6d53d6" strokeWidth={3} strokeLinecap="round" /><circle cx={20} cy={-11} r={2.4} fill="#fff" /></g>}
        {O.extra === 'flower' && <g transform="translate(-12 -22)">{[0, 72, 144, 216, 288].map(a => <ellipse key={a} rx={1.6} ry={2.8} cy={-2.2} fill="#fff" transform={`rotate(${a})`} />)}<circle r={1.6} fill="#ffc83d" /></g>}
        {/* Eye discs, eyes, lids */}
        {[-7, 7].map(ex => (
          <g key={ex}>
            <circle cx={ex} cy={-12} r={7} fill="#fff" />
            {happy ? <path d={`M${ex - 4} -11 Q${ex} -16 ${ex + 4} -11`} {...ink} />
              : <>
                <circle cx={ex + px} cy={-12 + py} r={wide ? 2.6 : 3.4} fill={INK} style={{ transition: 'cx .18s, cy .18s' }} />
                <circle cx={ex + px + 1.1} cy={-13.2 + py} r={1} fill="#fff" />
                {(lids > 0 || blink) && <rect x={ex - 7.5} y={-19.5} width={15} height={blink ? 15 : 15 * lids} fill={O.col} />}
              </>}
          </g>
        ))}
        {O.extra === 'glasses' && <g fill="none" stroke={INK} strokeWidth={0.9}><circle cx={-7} cy={-12} r={7.6} /><circle cx={7} cy={-12} r={7.6} /></g>}
        {(O.extra === 'brows' || mood === 'no' || mood === 'puff') && !happy && <g {...ink} strokeWidth={2}><path d={mood === 'no' || mood === 'puff' || O.extra === 'brows' ? 'M-13 -21 L-3 -18' : 'M-12 -20 L-3 -20'} /><path d={mood === 'no' || mood === 'puff' || O.extra === 'brows' ? 'M13 -21 L3 -18' : 'M12 -20 L3 -20'} /></g>}
        {(O.extra === 'blush' || happy) && <><ellipse cx={-12} cy={-4} rx={2.6} ry={1.4} fill="#ff8fb8" opacity={0.75} /><ellipse cx={12} cy={-4} rx={2.6} ry={1.4} fill="#ff8fb8" opacity={0.75} /></>}
        {/* Beak: opens to hoot */}
        <path d={mood === 'yes' || mood === 'win' || mood === 'gasp' || mood === 'wave' ? 'M-3 -5 L3 -5 L0 1Z M-2.4 -3 L2.4 -3' : 'M-3 -5 L3 -5 L0 0Z'} fill="#ff9f43" stroke="#d9761a" strokeWidth={0.5} strokeLinejoin="round" />
      </motion.g>
      {/* Extras around the owl */}
      {mood === 'think' && !reduce && [0, 1, 2].map(k => <motion.circle key={k} cx={-18 + k * 4} cy={-30 - k * 3} r={1.2 + k * 0.4} fill="var(--color-muted)" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 0.6, repeat: Infinity, delay: k * 0.15 }} />)}
      {mood === 'doze' && !reduce && <motion.text x={14} y={-28} fontSize={8} fontWeight={700} fill="var(--color-muted)" className="font-display" animate={{ y: [-26, -36], opacity: [0, 1, 0] }} transition={{ duration: 2, repeat: Infinity }}>z</motion.text>}
      {mood === 'again' && <text x={-25} y={-26} fontSize={9} fontWeight={700} fill={INK} className="font-display">…</text>}
      {mood === 'gasp' && <text x={17} y={-24} fontSize={10} fontWeight={800} fill={RED} className="font-display">!</text>}
      {(mood === 'yes' || mood === 'win') && !reduce && <motion.path d="M19 -26 l1 2.2 2.2 1 -2.2 1 -1 2.2 -1 -2.2 -2.2 -1 2.2 -1z" fill="#ffc83d" animate={{ scale: [0.4, 1.3, 0.4], opacity: [0, 1, 0] }} transition={{ duration: 0.8, repeat: mood === 'win' ? Infinity : 0 }} />}
    </motion.svg>
  )
}
