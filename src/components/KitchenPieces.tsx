import { motion } from 'motion/react'
import { busiest, chainOf, clock, FOOD, load, nextOf, STATION_NAME, STATIONS, stepsOf, workOf, type Food, type Job, type Kitchen, type Station } from '../lib/kitchen'
import { Card, PALETTE, type Tone } from './ui'

/** Kitchen off the canvas: a dish's ticket with its steps, the clocks, and the two pictures that say why. */

const FACE = ['#6fd3ff', '#ffa76b', '#ff8fb8'] as const
const ART = [
  'M2 6h13v11H7a5 5 0 0 1-5-5ZM15.5 6H21a1.7 1.7 0 0 1 0 4h-5.5Z',
  'M1 11h15v3a5 5 0 0 1-5 5H6a5 5 0 0 1-5-5ZM15 11h8v3h-8ZM4 9V5h2v4ZM8 8V3h2v5ZM12 9V5h2v4Z',
  'M3 3h18v18H3ZM6 10v8h12v-8ZM6 5.5v2h3v-2ZM15 5.5v2h3v-2Z',
] as const
export function StationIcon({ m, size = 18 }: { m: Station; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden className="shrink-0"><path fillRule="evenodd" d={ART[m]} /></svg>
}

/** A dish's ticket: its steps from left to right, struck out once they are finished. Green when it can go now. */
export function Ticket({ kitchen: k, d, log, now, ready, lit, off, onClick }: {
  kitchen: Kitchen; d: number; log: readonly Job[]
  /** The minute on the clock. */
  now: number; ready: boolean
  /** A hint points at everything this station has to do. */
  lit?: Station | null
  off?: boolean; onClick?: () => void
}) {
  const steps = stepsOf(k, d), mine = log.filter(j => j.d === d), next = nextOf(k, log, d), { name } = FOOD[k.dishes[d]], slim = k.dishes.length > 3
  return (
    <motion.button type="button" onClick={onClick} disabled={off} whileTap={off ? undefined : { y: 3 }} transition={{ type: 'spring', stiffness: 700, damping: 30 }}
      aria-label={`${name}: ${steps.map((m, i) => `${STATION_NAME[m]} ${k.mins[d][i]} minutes`).join(', then ')}. ${next === undefined ? 'Every step started' : `Next: ${STATION_NAME[next]}${ready ? ', free now' : ''}`}`}
      className="flex w-full flex-col items-center gap-1 rounded-2xl bg-card px-1 pb-1.5 pt-1" style={{ boxShadow: `0 4px 0 ${ready ? '#138a66' : 'var(--color-side)'}`, outline: ready ? '3px solid #22c493' : 'none', outlineOffset: -3 }}>
      <span className="font-display text-sm font-bold leading-tight text-ink">{name}</span>
      <span className={`flex items-center justify-center ${slim ? 'gap-0.5' : 'gap-1'}`}>
        {steps.map((m, i) => {
          const done = !!mine[i] && mine[i].to <= now
          return <span key={i} className={`num flex items-center rounded-lg px-1 py-0.5 text-base font-bold text-deep transition-opacity ${slim ? 'min-w-[23px] flex-col !leading-none' : 'gap-0.5'} ${done ? 'line-through opacity-30' : ''}`} style={{ background: FACE[m], outline: lit === m ? '3px solid #ffc83d' : 'none' }}><StationIcon m={m} size={slim ? 15 : 17} />{k.mins[d][i]}</span>
        })}
      </span>
    </motion.button>
  )
}

/** The time now, dinner, and the earliest it can be. */
export function Clocks({ kitchen: k, now, best }: { kitchen: Kitchen; now: number; best?: string }) {
  const one = (label: string, text: string, cls = 'text-ink') => <span className="flex-1">{label}<br /><b className={`num text-xl ${cls}`}>{text}</b></span>
  return (
    <div className="flex items-center justify-between gap-2 rounded-3xl bg-card px-4 py-1 text-center text-xs font-extrabold leading-tight text-muted shadow-[0_5px_0_var(--color-side)]">
      {one('Now', clock(k, now), now > k.time ? 'text-bad' : undefined)}{one('Dinner', '7:00')}{best !== undefined && one('Par', best)}
    </div>
  )
}

const TONE: Record<Food, Tone> = { pizza: 'coral', carrot: 'orange', pie: 'lime', bread: 'sun', steak: 'pink', potato: 'lilac', fish: 'sky' }
/** 7:00, as a line across a row. */
const Seven = ({ at }: { at: number }) => <i className="absolute -inset-y-1 z-[2] w-0.5 rounded bg-bad" style={{ left: `${at * 100}%` }} />

/** What each station did, minute by minute. The chain that decided the finish stands out. */
export function Strips({ kitchen: k, log }: { kitchen: Kitchen; log: readonly Job[] }) {
  const end = Math.max(...log.map(j => j.to)), wide = Math.max(end, k.time), chain = chainOf(log)
  const say = STATIONS.filter(m => load(k, m)).map(m => `${STATION_NAME[m]}: ${log.filter(j => j.m === m).sort((a, b) => a.from - b.from).map(j => `${FOOD[k.dishes[j.d]].name} from ${clock(k, j.from)} to ${clock(k, j.to)}`).join(', ')}`).join('. ')
  return (
    <div className="mt-3 grid gap-1.5" role="img" aria-label={say}>
      {STATIONS.filter(m => load(k, m)).map(m => (
        <div key={m} className="flex items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl text-deep" style={{ background: FACE[m] }}><StationIcon m={m} /></span>
          <div className="relative h-9 flex-1 rounded-xl bg-soft">
            {log.filter(j => j.m === m).map(j => {
              const [face, side] = PALETTE[TONE[k.dishes[j.d]]], hot = chain.includes(j)
              return (
                <motion.div key={j.d} initial={{ scaleX: 0, opacity: 0 }} animate={{ scaleX: 1, opacity: hot ? 1 : 0.38 }} transition={{ delay: 0.15 + (j.from / wide) * 0.7, type: 'spring', stiffness: 420, damping: 30 }}
                  className="absolute inset-y-0.5 grid origin-left place-items-center overflow-hidden rounded-lg" style={{ left: `${(j.from / wide) * 100}%`, width: `calc(${((j.to - j.from) / wide) * 100}% - 2px)`, background: face, boxShadow: hot ? `inset 0 -4px 0 ${side}, 0 0 0 2px var(--color-ink)` : 'none', zIndex: hot ? 1 : 0 }}>
                  <span className="num text-sm font-bold text-deep">{j.to - j.from}</span>
                </motion.div>
              )
            })}
            <Seven at={k.time / wide} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** After dinner: the strips, and what they say. */
export function Why({ kitchen: k, log, title }: { kitchen: Kitchen; log: readonly Job[]; title: string }) {
  const chain = chainOf(log), m = busiest(k), idle = chain[0].from
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <Strips kitchen={k} log={log} />
      <p className="mt-3 font-semibold leading-relaxed text-body">
        {idle > 0 ? <>The outlined steps ran one straight after the other, but the chain only began at {clock(k, idle)}. The wait before it cost you time.</>
          : chain.every(j => j.m === m) && chain.length > 1 ? <>The {STATION_NAME[m]} never stopped: <b>{load(k, m)} minutes</b> of work, one dish at a time. Hurrying anything else would change nothing.</>
            : <>The outlined steps ran one straight after the other. That chain decided when dinner was ready. The faded steps had time to spare, so hurrying them would change nothing.</>}
      </p>
    </Card>
  )
}

/** Why a kitchen can't be done: one station's work laid end to end runs past 7:00. */
export function Count({ kitchen: k }: { kitchen: Kitchen }) {
  const m = busiest(k), work = workOf(k, m), sum = load(k, m)
  return (
    <div>
      <div className="mt-3 flex items-center gap-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl text-deep" style={{ background: FACE[m] }}><StationIcon m={m} size={22} /></span>
        <div className="relative flex h-10 flex-1 gap-0.5 rounded-xl bg-soft" aria-hidden>
          {work.map((w, i) => {
            const [face, side] = PALETTE[TONE[k.dishes[w.d]]]
            return <motion.span key={w.d} initial={{ y: -26, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15 + i * 0.14, type: 'spring', stiffness: 520, damping: 22 }} className="num grid place-items-center rounded-lg text-lg font-bold text-deep" style={{ flex: w.mins, background: face, boxShadow: `inset 0 -4px 0 ${side}` }}>{w.mins}</motion.span>
          })}
          <Seven at={k.time / sum} />
        </div>
      </div>
      <p className="mt-3 font-semibold leading-relaxed text-body">The {STATION_NAME[m]} alone needs {work.map(w => w.mins).join(' + ')} = <b>{sum} minutes</b>, and dinner is in <b>{k.time}</b>. It takes one dish at a time, so no order can help.</p>
    </div>
  )
}
