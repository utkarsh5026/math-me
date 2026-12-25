import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { PALETTE } from '../components/ui'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { HEARTS, makeFork, makeRiver, MIST_MS, riverAt, riverMs, safeAt, WATERS, WIDE, type River, type Start } from './pattern-rules'
import { Coach, Hud, Over, Ready } from './pattern-kit'

/**
 * Version 2, the River. A path of stones lights up from bank to bank, then
 * goes dark, and Pi hops it from your memory. After every crossing you choose
 * the next river: a steady one, or a wild one that pays double.
 */

type Phase = 'ready' | 'look' | 'dark' | 'hop' | 'fork' | 'over'
/** Where the run is by its look: each two crossings the river runs somewhere new. */
const PLACES = [
  { name: 'Lily pond', water: ['#2a9fd6', '#1b6fa8'], bank: '#7cc24a', stone: ['#9be27a', '#5aa53a'], lit: '#fff3a6' },
  { name: 'Sunset bay', water: ['#d65a8a', '#7a3fb0'], bank: '#ffc83d', stone: ['#ffc9a3', '#d6702e'], lit: '#fff7c9' },
  { name: 'Lava field', water: ['#ff6b3d', '#a8231b'], bank: '#4a3a5c', stone: ['#8a7fa8', '#54496e'], lit: '#ffe066' },
  { name: 'Ice sea', water: ['#6fd3ff', '#3a6fd0'], bank: '#eaf6ff', stone: ['#ffffff', '#a9cdf0'], lit: '#ffe58a' },
  { name: 'Deep space', water: ['#2a1f5c', '#0c0920'], bank: '#7b61ff', stone: ['#c9b8ff', '#7a63d0'], lit: '#ffe066' },
] as const
const placeAt = (i: number) => PLACES[Math.floor(i / 2) % PLACES.length]
const BANK = 56

export function RiverGame() {
  const reduce = !!useReducedMotion()
  const [phase, setPhase] = useState<Phase>('ready')
  const [i, setI] = useState(0)
  const [first, setFirst] = useState(0)
  const [river, setRiver] = useState<River>(() => makeRiver(Math.random, 0, 'calm', false))
  const [fork, setFork] = useState<[River, River] | null>(null)
  /** Mist: the one row that is lit. */
  const [mist, setMist] = useState(-1)
  const [moved, setMoved] = useState(false)
  /** The last safe row Pi stands on: −1 the near bank, `rows` the far one. */
  const [row, setRow] = useState(-1)
  const [home, setHome] = useState(false)
  const [splash, setSplash] = useState<null | { row: number; col: number; n: number }>(null)
  const [sunk, setSunk] = useState<string[]>([])
  const [hearts, setHearts] = useState(HEARTS)
  const [slips, setSlips] = useState(0)
  const [gems, setGems] = useState(0)
  const [pi, react] = usePi(phase === 'look' ? 'memorize' : phase === 'hop' ? 'focus' : 'idle')
  useImmersive(phase !== 'ready' && phase !== 'over')
  const timers = useRef<number[]>([]), busy = useRef(false)
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }

  const enter = (r: River, n: number) => {
    timers.current.forEach(clearTimeout); timers.current = []
    busy.current = false
    setI(n); setRiver(r); setFork(null); setRow(-1); setHome(false); setSunk([]); setSplash(null); setSlips(0); setMist(-1); setMoved(false); setPhase('look')
    const lead = 700, sing = (k: number) => sfx.patternNote(r.rows - 1 - k, r.path[k], r.rows)
    const total = r.water === 'mist' ? lead + MIST_MS * r.rows : lead + riverMs(r.rows)
    r.path.forEach((_, k) => later(() => { sing(k); if (r.water === 'mist') setMist(k) }, lead + (r.water === 'mist' ? MIST_MS : 90) * k))
    later(() => { setMist(-1); setPhase('dark'); sfx.patternHush() }, total)
    // The lights are out before anything drifts, so a drifting row has to be followed in your head.
    if (r.water === 'current') later(() => { setMoved(true); sfx.whirr(4) }, total + 350)
    later(() => setPhase('hop'), total + (r.water === 'current' ? 1000 : 200))
  }
  const start = (s: Start) => {
    sfx.pick()
    setHearts(HEARTS); setGems(0); setFirst(riverAt(s))
    enter(makeRiver(Math.random, riverAt(s), 'calm', false), riverAt(s))
  }

  const next = home ? row - 1 : row + 1
  const arrive = () => {
    // The far bank, or home with the gem.
    if (river.water === 'back' && !home) { setHome(true); setRow(river.rows); sfx.coinLand(4); react('starstruck'); return }
    busy.current = true
    const clean = slips === 0, bonus = clean ? river.rows * river.worth : 0
    setRow(home ? -1 : river.rows); setGems(g => g + bonus)
    if (clean && river.worth > 1) setHearts(h => Math.min(HEARTS, h + 1))
    react(clean ? 'party' : 'cheer'); if (clean) blast(0.35); sfx.win()
    later(() => { setFork(makeFork(Math.random, i + 1)); setPhase('fork') }, 1100)
  }
  const hop = (r: number, col: number) => {
    if (phase !== 'hop' || busy.current || r !== next || sunk.includes(`${r}:${col}`)) return
    if (col === safeAt(river, r)) {
      buzz(8); sfx.patternNote(river.rows - 1 - r, col, river.rows); setRow(r); setGems(g => g + river.worth)
      const last = home ? r === 0 : r === river.rows - 1
      if (last) { busy.current = true; later(() => { busy.current = false; arrive() }, 380) }
      return
    }
    // The wrong stone: it sinks under Pi, who scrambles back. The stone stays sunk, so the slip has taught you something.
    busy.current = true
    setSplash({ row: r, col, n: Date.now() }); buzz(40)
    later(() => { sfx.gulp(); react('oops'); setSunk(s => [...s, `${r}:${col}`]) }, 200)
    later(() => {
      setSplash(null); setSlips(n => n + 1); setHearts(hearts - 1); busy.current = false
      if (hearts <= 1) { setPhase('over'); sfx.womp() }
    }, 620)
  }

  if (phase === 'ready') return (
    <Ready go="To the river" onGo={start}
      note={{ 'Warm-up': 'Short rivers first: 4 stones.', Normal: 'From 5 stones, with wild rivers to choose.', Tough: 'From 7 stones. Rows drift, mist rolls in.' }}
      steps={[
        [<svg key="a" width={42} height={42} viewBox="0 0 42 42">{[[8, 33], [21, 21], [33, 9]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx={8} ry={5.5} fill="#ffe066" />)}</svg>, 'A path lights up', 'One stone in each row, bank to bank.'],
        [<Mascot key="b" mood="focus" size={46} />, 'Hop it in the dark', 'A wrong stone sinks and costs a heart.'],
        [<Icon key="c" name="gem" size={30} className="text-sky" />, 'Pick your next river', 'Steady, or wild for double gems. A clean wild one wins a heart back.'],
      ]} />
  )

  const place = placeAt(i), rowH = river.rows > 7 ? 42 : 50, high = river.rows * rowH + BANK * 2
  const x = (col: number) => `${((col + 0.5) / WIDE) * 100}%`
  const y = (r: number) => (r < 0 ? high - BANK / 2 : r >= river.rows ? BANK / 2 : high - BANK - (r + 0.5) * rowH)
  const stand = splash ?? { row, col: row < 0 || row >= river.rows ? 2 : safeAt(river, row) }
  const msg = phase === 'look' ? (river.water === 'calm' ? 'Remember the path.' : WATERS[river.water].rule)
    : phase === 'dark' ? (river.water === 'current' ? 'The arrows push their rows along.' : 'Lights out.')
    : phase === 'fork' ? (slips ? 'Across! Where next?' : 'Not one splash! Where next?')
    : phase === 'over' ? 'Pi is soaked. The lit stones were the way.'
    : home ? 'Got the gem. Now the same stones home.' : river.water === 'back' ? 'Hop across to the gem.' : row < 0 ? 'Tap a stone in the first row.' : 'Next row.'
  return (
    <div>
      <Hud hearts={hearts} items={[['River', i - first + 1], ['Gems', gems]]} />
      <div className="relative mt-3 overflow-hidden rounded-3xl" style={{ height: high, background: `linear-gradient(${place.water[0]},${place.water[1]})`, boxShadow: `0 5px 0 ${place.water[1]}` }}>
        <Ripples high={high} />
        {[0, 1].map(k => (
          <div key={k} aria-hidden className="absolute inset-x-0" style={{ height: BANK - 10, [k ? 'bottom' : 'top']: 0, background: place.bank, borderRadius: k ? '40% 55% 0 0 / 16px 22px 0 0' : '0 0 50% 45% / 0 0 20px 14px' }} />
        ))}
        <span className="absolute left-3 top-2 text-xs font-extrabold text-deep" style={{ background: '#ffffffb0', borderRadius: 8, padding: '1px 7px' }}>{place.name}</span>
        {river.water === 'back' && !home && phase !== 'fork' && <motion.span aria-hidden className="pt-bob absolute text-sky" style={{ left: '50%', top: 8, marginLeft: -15 }} exit={{ scale: 0 }}><Icon name="gem" size={30} fill="#fff" /></motion.span>}

        <AnimatePresence mode="wait">
          <motion.div key={i} className="absolute inset-0" initial={reduce ? false : { y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduce ? undefined : { y: 90, opacity: 0 }} transition={{ duration: 0.3 }}>
            {river.path.map((lit, r) => {
              const d = river.drift[r], live = phase === 'hop' && r === next
              return (
                <div key={r} className="absolute inset-x-0" style={{ top: y(r) - rowH / 2, height: rowH }}>
                  {/* A row that drifts sits in its own streak of current. */}
                  {d !== 0 && phase !== 'fork' && <span aria-hidden className="absolute inset-x-0 inset-y-1" style={{ background: `linear-gradient(${d > 0 ? 90 : 270}deg,#ffffff0a,#ffffff52)` }} />}
                  {live && <motion.span aria-hidden layoutId="river-row" className="absolute inset-x-1 inset-y-0.5 rounded-2xl" style={{ background: '#ffffff2e' }} />}
                  {/* One spare stone past each edge drifts in when the row moves. */}
                  {Array.from({ length: WIDE + 2 }, (_, k) => k - 1).map(s => {
                    const col = s + (moved ? d : 0), id = `${r}:${col}`, gone = sunk.includes(id), inside = col >= 0 && col < WIDE
                    const shine = s === lit && ((phase === 'look' && (river.water === 'mist' ? mist === r : true)) || phase === 'over')
                    const walked = phase !== 'look' && s === lit && moved === (river.water === 'current') && (home ? r >= row : r <= row)
                    return (
                      <motion.div key={s} className="absolute grid place-items-center" style={{ width: `${100 / WIDE}%`, height: '100%' }} initial={false}
                        animate={{ left: `${(col / WIDE) * 100}%`, opacity: inside ? 1 : 0 }} transition={{ duration: reduce ? 0 : 0.45, ease: 'easeInOut' }}>
                        <Stone shine={shine} walked={walked} gone={gone} live={live && inside && !gone} delay={(r * 0.37 + s * 0.61) % 2.6} order={phase === 'look' && river.water !== 'mist' ? r * 0.09 + 0.7 : 0}
                          face={place.stone} glow={place.lit} label={`Row ${r + 1}, stone ${col + 1}${gone ? ', sunk' : ''}`} onHop={() => hop(r, col)} size={rowH} reduce={reduce} />
                      </motion.div>
                    )
                  })}
                  {d !== 0 && phase !== 'fork' && (
                    <motion.span aria-hidden className="pointer-events-none absolute text-white" style={{ top: rowH / 2 - 14, [d > 0 ? 'right' : 'left']: -2, rotate: d > 0 ? 180 : 0, filter: 'drop-shadow(0 0 2px #1a1240)' }} animate={reduce || moved ? { opacity: 0.8 } : { opacity: [1, 0.35, 1] }} transition={{ duration: 0.8, repeat: moved ? 0 : Infinity }}><Icon name="back" size={28} weight={4} /></motion.span>
                  )}
                </div>
              )
            })}
          </motion.div>
        </AnimatePresence>

        {/* Pi: the slide takes it to the stone, the inner jump gives it the arc. */}
        <motion.div className="pointer-events-none absolute z-10" style={{ width: 52, height: 52, marginLeft: -26, marginTop: -40 }} initial={false} animate={{ left: x(stand.col), top: y(stand.row) }} transition={reduce ? { duration: 0 } : { duration: 0.24, ease: 'linear' }}>
          <motion.div key={`${stand.row}:${stand.col}:${home}`} initial={reduce ? false : { y: 0, scaleY: 0.8 }} animate={splash ? { y: [0, -30, 6], scale: [1, 1.05, 0.55], opacity: [1, 1, 0.5] } : { y: [0, -30, 0], scaleY: [0.85, 1.12, 1] }} transition={{ duration: splash ? 0.42 : 0.26, times: splash ? [0, 0.45, 1] : [0, 0.5, 1] }}>
            <Mascot {...pi} size={52} />
            {home && <span className="absolute -right-1 -top-1 text-sky"><Icon name="gem" size={20} fill="#fff" /></span>}
          </motion.div>
        </motion.div>
        {splash && !reduce && <Splash key={splash.n} left={x(splash.col)} top={y(splash.row)} />}
      </div>

      <Coach pi={pi}>{msg}</Coach>
      <AnimatePresence>
        {phase === 'fork' && fork && (
          <motion.div key="fork" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 460, damping: 24 }} className="mt-3 grid grid-cols-2 gap-3">
            {fork.map((r, k) => {
              const [face, side, ink] = PALETTE[k ? 'coral' : 'mint']
              return (
                <motion.button key={k} type="button" onClick={() => { sfx.pick(); enter(r, i + 1) }} whileTap={{ y: 5, boxShadow: `0 1px 0 ${side}` }} className="rounded-3xl p-3 text-left" style={{ background: face, color: ink, boxShadow: `0 6px 0 ${side}` }}>
                  <span className="block text-xs font-extrabold">{k ? 'WILD, DOUBLE GEMS' : 'STEADY'}</span>
                  <span className="block font-display text-xl font-bold">{WATERS[r.water].name}</span>
                  <span className="mt-0.5 block text-sm font-bold">{r.rows} rows, up to {r.rows * r.worth * (r.water === 'back' ? 3 : 2)} gems</span>
                </motion.button>
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>
      <Over show={phase === 'over'} big={gems} unit={gems === 1 ? 'gem' : 'gems'} onAgain={() => setPhase('ready')}
        line={i === first ? 'The first river got you. The path never goes straight up twice in a row, if that helps.' : `You crossed ${i - first} ${i - first === 1 ? 'river' : 'rivers'}.`} />
    </div>
  )
}

function Stone({ shine, walked, gone, live, delay, order, face, glow, label, onHop, size, reduce }: {
  shine: boolean; walked: boolean; gone: boolean; live: boolean; delay: number; order: number; face: readonly [string, string]; glow: string; label: string; onHop: () => void; size: number; reduce: boolean
}) {
  return (
    <motion.button type="button" aria-label={label} disabled={!live} tabIndex={live ? 0 : -1} onClick={onHop} className="grid h-full w-full place-items-center disabled:cursor-default" whileTap={live && !reduce ? { scale: 0.9 } : undefined}>
      <span className={gone ? '' : 'pt-bob'} style={{ animationDelay: `${-delay}s` }}>
        <motion.span className="block" initial={false} animate={gone ? { scale: 0.3, opacity: 0, y: 14 } : { scale: shine ? 1.1 : 1, opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 18, delay: shine && !reduce ? order : 0 }}>
          <motion.span className="block rounded-[50%]" initial={false} transition={{ duration: 0.16, delay: shine && !reduce ? order : 0 }}
            animate={{ backgroundColor: shine ? glow : face[0], boxShadow: shine ? `0 5px 0 ${face[1]}, 0 0 26px 6px ${glow}` : `0 5px 0 ${face[1]}, 0 0 0px 0px ${glow}` }} style={{ width: 54, height: size * 0.6 }}>
            <svg aria-hidden viewBox="0 0 54 30" className="h-full w-full">
              {walked ? <path d="M20 15l5 5 10-10" fill="none" stroke={face[1]} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M14 11q7-5 15-3M36 20q-5 3-10 2" fill="none" stroke="#ffffff90" strokeWidth="3" strokeLinecap="round" />}
            </svg>
          </motion.span>
        </motion.span>
      </span>
    </motion.button>
  )
}

/** The water keeps moving: rows of small waves sliding past. */
function Ripples({ high }: { high: number }) {
  return (
    <svg aria-hidden className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
      {Array.from({ length: Math.ceil(high / 34) }, (_, k) => (
        <path key={k} className="pt-flow" style={{ animationDuration: `${6 + (k % 3) * 2}s`, animationDirection: k % 2 ? 'reverse' : 'normal' }} d={`M-60 ${k * 34 + 14}${'q15-7 30 0t30 0'.repeat(12)}`} fill="none" stroke="#fff" strokeOpacity="0.16" strokeWidth="3" />
      ))}
    </svg>
  )
}

function Splash({ left, top }: { left: string; top: number }) {
  return (
    <span aria-hidden className="pointer-events-none absolute z-20" style={{ left, top }}>
      {[0, 1].map(k => <motion.span key={k} className="absolute rounded-[50%] border-4 border-white" style={{ width: 60, height: 30, marginLeft: -30, marginTop: -15 }} initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: 1.5 + k * 0.6, opacity: [0, 0.9, 0] }} transition={{ duration: 0.6, delay: 0.18 + k * 0.1 }} />)}
      {Array.from({ length: 8 }, (_, k) => {
        const a = (k / 8) * Math.PI * 2
        return <motion.span key={`d${k}`} className="absolute size-2.5 rounded-full bg-white" initial={{ x: 0, y: 0, opacity: 0 }} animate={{ x: Math.cos(a) * 44, y: [0, -34 + Math.sin(a) * 14, 14], opacity: [0, 1, 0] }} transition={{ duration: 0.55, delay: 0.18 }} />
      })}
    </span>
  )
}
