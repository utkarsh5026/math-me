import { PALETTE, type Tone } from './ui'

/**
 * Tiny still pictures for the Training banners on Home, in the same plain
 * shapes as the puzzles' (MiniArt): Sprint's ticking card, Survival's last
 * heart, Adaptive's staircase, Bigger?'s two sides, Memory's flashing digits,
 * Gate Runner's two gates, Checkout's dartboard, Shopkeeper's coins and bill, Boss Battle's blob, Deck Run's line of cards and a Tricks shortcut worked out, plus the Daily Mix's calendar page.
 * Kept apart from the modes so Home doesn't load them.
 */

const WHITE = { background: 'rgba(255,255,255,.9)', boxShadow: '0 1.5px 0 rgba(0,0,0,.15)' }
const DIM = { background: 'rgba(0,0,0,.14)' }
const tile = (t: Tone) => ({ background: PALETTE[t][0], boxShadow: `0 1.5px 0 ${PALETTE[t][1]}` })
const chip = 'num grid place-items-center rounded-[5px] px-1 text-[11px] font-bold leading-none text-deep'

/** A stopwatch two-thirds run down, around a problem card. */
export const MiniSprint = () => {
  const r = 22, c = 2 * Math.PI * r
  return (
    <span className="relative grid size-[52px] shrink-0 place-items-center">
      <svg viewBox="0 0 52 52" className="absolute inset-0 size-full -rotate-90">
        <circle cx={26} cy={26} r={r} fill="none" stroke="rgba(0,0,0,.14)" strokeWidth={4} />
        <circle cx={26} cy={26} r={r} fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" strokeDasharray={`${c * 0.65} ${c}`} />
      </svg>
      <span className={`${chip} h-[18px]`} style={WHITE}>7×8</span>
    </span>
  )
}

const Heart = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 22" width={15} height={14}>
    <path d="M12 21C5 15.5 1 12 1 7a5.5 5.5 0 0 1 11-1 5.5 5.5 0 0 1 11 1c0 5-4 8.5-11 14z"
      fill={on ? '#fff' : 'rgba(0,0,0,.16)'} stroke={on ? 'rgba(0,0,0,.12)' : 'none'} strokeWidth={1.2} />
  </svg>
)
/** Two hearts left of three, over the problem that took the third. */
export const MiniSurvival = () => (
  <span className="flex shrink-0 flex-col items-center gap-1.5">
    <span className="flex gap-[3px]"><Heart on /><Heart on /><Heart on={false} /></span>
    <span className={`${chip} h-[18px]`} style={WHITE}>13+9</span>
  </span>
)

/** A staircase of levels, the player's marker on the top step reached so far. */
export const MiniAdaptive = () => (
  <span className="relative flex shrink-0 items-end gap-[3px]">
    {[12, 20, 28, 36, 44].map((h, i) => (
      <span key={h} className="w-[8px] rounded-[3px]" style={{ height: h, ...(i < 4 ? WHITE : DIM) }} />
    ))}
    <span className="absolute size-[10px] rounded-full" style={{ left: 33, bottom: 39, ...tile('sun') }} />
  </span>
)

/** Two close expressions and the sign between them. */
export const MiniCompare = () => (
  <span className="flex shrink-0 flex-col items-center gap-[3px]">
    <span className={`${chip} h-[17px]`} style={tile('sun')}>3×9</span>
    <span className="font-display text-[13px] font-bold leading-none text-white">&gt;</span>
    <span className={`${chip} h-[17px]`} style={WHITE}>26</span>
  </span>
)

/** Three number bubbles drifting up. */
const bubble = (t: Tone, size: number) => ({ width: size, height: size, background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,.9) 0 14%, rgba(255,255,255,0) 15%), ${PALETTE[t][0]}`, boxShadow: `inset 0 -2px 0 ${PALETTE[t][1]}` })
export const MiniPop = () => (
  <span className="relative block h-[46px] w-[50px] shrink-0">
    <span className={`${chip} absolute rounded-full`} style={{ left: 0, top: 14, ...bubble('sky', 22) }}>7</span>
    <span className={`${chip} absolute rounded-full`} style={{ right: 0, top: 0, ...bubble('sun', 26) }}>14</span>
    <span className={`${chip} absolute rounded-full !text-[9px]`} style={{ left: 22, bottom: 0, ...bubble('lime', 17) }}>9</span>
  </span>
)

/** Beat Tables: three xylophone keys under a falling answer bar. */
export const MiniBeat = () => (
  <span className="relative block h-[46px] w-[50px] shrink-0">
    <span className={`${chip} absolute h-[13px] w-[15px] !text-[9px]`} style={{ left: 17, top: 2, ...tile('mint') }}>12</span>
    {(['pink', 'mint', 'sky'] as Tone[]).map((t, i) => (
      <span key={t} className="absolute bottom-0 w-[14px] rounded-[4px]" style={{ left: i * 17 + 1, height: 20 - i * 3, ...tile(t) }} />
    ))}
  </span>
)

/** Gate Runner: two candy gates side by side, ×3 and +40. */
const arch = (t: Tone) => ({ background: PALETTE[t][0], color: PALETTE[t][2], borderRadius: '13px 13px 5px 5px', boxShadow: `0 2px 0 ${PALETTE[t][1]}` })
export const MiniGates = () => (
  <span className="flex shrink-0 items-end gap-1">
    <span className="num grid h-[30px] w-[26px] place-items-center text-[11px] font-bold" style={arch('sun')}>×3</span>
    <span className="num grid h-[30px] w-[26px] place-items-center text-[11px] font-bold" style={arch('sky')}>+40</span>
  </span>
)

/** Checkout: a candy dartboard with a dart in the double ring, and the D20 it scored. */
export const MiniCheckout = () => (
  <span className="relative block h-[46px] w-[52px] shrink-0">
    <span className="absolute left-0 top-0 block size-[44px] rounded-full" style={{
      background: `radial-gradient(circle, ${PALETTE.coral[0]} 0 9%, ${PALETTE.mint[0]} 10% 19%, #fff 20% 47%, ${PALETTE.mint[0]} 48% 60%, #fff 61% 79%, ${PALETTE.coral[0]} 80% 92%, #4a2fc4 93%)`,
      boxShadow: '0 2px 0 #2a1f5c',
    }} />
    <span className="absolute left-[19px] top-[1px] block size-[6px] rounded-full border-[1.5px] border-[#2a1f5c] bg-white" />
    <span className={`${chip} absolute bottom-0 right-0 h-[16px] text-[10px]`} style={tile('sun')}>D20</span>
  </span>
)

/** Deck Run: two number cards and a × token, fanned like a hand. */
export const MiniDeckRun = () => (
  <span className="flex shrink-0 items-center gap-[3px]">
    <span className={`${chip} h-[30px] w-[21px] -rotate-6 rounded-[6px] text-[13px]`} style={tile('lilac')}>6</span>
    <span className={`${chip} size-[17px] rounded-full text-[12px]`} style={tile('pink')}>×</span>
    <span className={`${chip} h-[30px] w-[21px] rotate-6 rounded-[6px] text-[13px]`} style={WHITE}>4</span>
  </span>
)

/** Shopkeeper: a little stack of candy coins beside a bill with its change. */
export const MiniShop = () => (
  <span className="relative block h-[46px] w-[54px] shrink-0">
    {([['sun', 0, 22], ['mint', 10, 14], ['orange', 20, 6]] as const).map(([t, x, y]) => (
      <span key={t} className="absolute block size-[20px] rounded-full" style={{ left: x, top: y, ...tile(t) }} />
    ))}
    <span className={`${chip} absolute bottom-0 right-0 h-[16px] text-[10px]`} style={WHITE}>+13</span>
  </span>
)

/** Boss Battle: a little candy blob boss with a dent in its health bar. */
export const MiniBoss = () => {
  const [face, side] = PALETTE.lime
  return (
    <span className="flex shrink-0 flex-col items-center gap-[3px]">
      <span className="block h-[5px] w-[34px] overflow-hidden rounded-full" style={DIM}><span className="block h-full w-[60%] rounded-full bg-[#ff5d73]" /></span>
      <svg width="40" height="34" viewBox="0 0 40 34" aria-hidden>
        <path d="M5 31 C1 18 9 3 20 3 C31 3 39 18 35 31 Q30 34 26 31 Q20 34 14 31 Q10 34 5 31Z" fill={side} transform="translate(0 2)" />
        <path d="M5 31 C1 18 9 3 20 3 C31 3 39 18 35 31 Q30 34 26 31 Q20 34 14 31 Q10 34 5 31Z" fill={face} />
        {[14, 26].map(x => <g key={x}><circle cx={x} cy="17" r="4" fill="#fff" /><circle cx={x} cy="18" r="2" fill="#2a1f5c" /></g>)}
      </svg>
    </span>
  )
}

/** Digits shown one at a time: one lit, the rest already gone. */
const SPAN: Tone[] = ['violet', 'pink', 'mint', 'orange']
export const MiniMemory = () => (
  <span className="grid shrink-0 grid-cols-2 gap-[3px]">
    {SPAN.map((t, i) => (
      <span key={t} className="num grid size-[20px] place-items-center rounded-[5px] text-[12px] font-bold leading-none text-white"
        style={i === 1 ? tile(t) : DIM}>{i === 1 ? '5' : ''}</span>
    ))}
  </span>
)

/** The ×11 shortcut: 23 × 11, the two digits spread and their sum in the middle. */
export const MiniTricks = () => (
  <span className="flex shrink-0 flex-col items-center gap-1">
    <span className={`${chip} h-[16px] text-[10px]`} style={WHITE}>23×11</span>
    <span className="flex gap-[2px]">
      {['2', '5', '3'].map((n, i) => (
        <span key={i} className="num grid size-[15px] place-items-center rounded-[4px] text-[10px] font-bold leading-none text-deep" style={i === 1 ? tile('sun') : WHITE}>{n}</span>
      ))}
    </span>
  </span>
)

/** A calendar page with today's date, ticked once today's mix is done. */
export const MiniDaily = ({ day, done }: { day: number; done: boolean }) => (
  <span className="relative flex w-[44px] shrink-0 flex-col overflow-hidden rounded-[7px]" style={WHITE}>
    <span className="h-[11px]" style={{ background: PALETTE.coral[0] }} />
    <span className="num grid h-[30px] place-items-center font-display text-[18px] font-bold leading-none text-deep">{day}</span>
    {done && <span className="absolute right-0 bottom-0 grid size-[16px] place-items-center rounded-tl-[6px] text-[11px] font-bold leading-none text-white" style={{ background: PALETTE.mint[0] }}>✓</span>}
  </span>
)
