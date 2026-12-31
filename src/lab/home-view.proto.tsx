import { useEffect, useState, type MouseEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Segmented } from '../components/ui'
import type { Buddies } from '../components/buddies/load'
import { useBuddies } from '../components/buddies/useBuddies'
import { setThemePref, useTheme } from '../lib/theme'
import { sfx } from '../lib/sound'

/**
 * Home's hill on a phone, where Pi was too big to see the place round it:
 * today's framing beside three others. Open it on a phone, or in a narrow window.
 */
type View = 'today' | 'back' | 'tall' | 'follow'
const NOTE: Record<View, string> = {
  today: 'What the app has now.',
  back: 'Same card, but the camera stands further back.',
  tall: 'A bigger window, edge to edge, with the words up in the sky.',
  follow: 'Pi comes close to talk, then the camera pulls back to show the hills.',
}
const HEIGHT: Record<View, string> = { today: 'h-[288px] rounded-[28px]', back: 'h-[288px] rounded-[28px]', tall: '-mx-4 h-[400px]', follow: 'h-[300px] rounded-[28px]' }

/** Home's own show with another camera. */
const make = (b: Buddies, view: View) => new (class extends b.HomeShow {
  /** 1 is close to Pi, 0 is all of the hills. */
  private near = 1
  private talk = 3.4
  private doing = false
  watch(busy: boolean) { this.doing = busy }
  override say(...a: Parameters<InstanceType<Buddies['HomeShow']>['say']>) { this.talk = a[1] ?? 3; super.say(...a) }
  override get quiet() { return super.quiet && !this.moving }
  private get moving() { return view === 'follow' && Math.abs(this.near - this.want) > 0.01 }
  private get want() { return this.talk > 0 && !this.doing && !this.pi.calm ? 1 : 0 }
  override update(dt: number) { this.talk -= dt; const k = this.want; this.near = this.pi.calm ? k : this.near + (k - this.near) * (1 - Math.exp(-dt * 2.6)); super.update(dt) }
  protected override aim(aspect: number) {
    // Far enough for so much hill to either side, whatever the phone's shape.
    const wide = (half: number) => half / (Math.tan(0.26) * aspect)
    if (view === 'today' || aspect > 1.9) super.aim(aspect)
    else if (view === 'back') this.view(0.05, 0.42, 0.13, wide(3.05), aspect)
    else if (view === 'tall') this.view(0.05, 1.12, 0.12, wide(2.95), aspect)
    else { const q = this.near, k = q * q * (3 - 2 * q), m = (a: number, z: number) => a + (z - a) * k; this.view(m(0.05, -0.12), m(0.42, 0.4), m(0.13, 0.1), m(wide(3.05), 7.5), aspect) }
  }
})()

function Hero({ view }: { view: View }) {
  const dark = useTheme() === 'dark', { canvas, show, live, failed } = useBuddies(b => make(b, view), { dark, now: true })
  const [busy, setBusy] = useState<false | 'scene' | 'sky'>(false), tall = view === 'tall'
  useEffect(() => { if (show) show.onBusy = b => { setBusy(b); show.watch(!!b) } }, [show])
  const tap = (e: MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), who = show?.hit((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width / r.height)
    if (who) sfx.squish()
    if (who === 'ip') show?.poke(); else if (who === 'pi') show?.say('giggle')
  }
  return (
    <>
      <div className={`relative overflow-hidden shadow-[0_6px_0_var(--color-side)] sm:mx-0 sm:h-[320px] sm:rounded-[28px] ${HEIGHT[view]}`} style={{ background: dark ? '#4b3a72' : '#cfeaff' }}>
        <canvas ref={canvas} role="img" aria-label="Pi on a hill. Now and then Ip turns up." onClick={tap} className={`absolute inset-0 size-full cursor-pointer transition-opacity duration-300 ${live ? '' : 'opacity-0'}`} />
        {failed && <p className="absolute inset-0 grid place-items-center font-bold">This browser can't show them.</p>}
        <AnimatePresence mode="wait" initial={false}>
          {live && busy !== 'sky' && (
            <motion.div key={`${busy}`} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 320, damping: 19 }}
              className={`pointer-events-none absolute origin-bottom-left rounded-3xl bg-white px-4 py-2.5 text-[#2a1f5c] ${busy ? 'top-4 right-3' : tall ? 'top-[100px] left-[24%] right-5 sm:top-4 sm:right-3 sm:left-auto sm:w-[46%]' : view !== 'today' ? 'top-3 right-3 w-[56%] sm:w-[46%]' : 'top-4 right-3 w-[53%] sm:w-[46%]'}`}>
              {!busy && <span aria-hidden className={`absolute size-4 rotate-45 bg-white ${tall ? '-bottom-1.5 left-9 sm:hidden' : view !== 'today' ? '-bottom-1.5 left-6' : 'top-1/2 -left-1.5 -translate-y-1/2'}`} />}
              {busy ? <p className="font-display text-[15px] font-bold">Nice, keep going!</p>
                : <><h1 className="relative font-display text-xl font-bold leading-tight">Nice, keep going!</h1><p className="relative mt-1 text-[15px] font-semibold leading-snug text-[#5d5387]">2 more and today's chest opens!</p></>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        {([['Chase', 'chase'], ['Peekaboo', 'peek'], ['Stolen π', 'steal']] as const).map(([l, n]) => <Btn key={n} tone="white" depth={4} className="!px-4 !py-2 text-base" onClick={() => show?.play(n)}>{l}</Btn>)}
        <Btn tone="violet" depth={4} className="!px-4 !py-2 text-base" onClick={() => setThemePref(dark ? 'light' : 'dark')}>{dark ? 'Sunrise' : 'Sunset'}</Btn>
        <Btn tone="sun" depth={4} className="!px-4 !py-2 text-base" onClick={() => show?.say('hello')}>Pi talks</Btn>
      </div>
    </>
  )
}

export default function HomeView() {
  const [view, setView] = useState<View>('back')
  return (
    <div className="mx-auto max-w-2xl">
      <Segmented value={view} onChange={v => { sfx.tap(); setView(v) }} options={[{ v: 'today', label: 'Today' }, { v: 'back', label: 'Wide' }, { v: 'tall', label: 'Tall' }, { v: 'follow', label: 'Follow' }]} />
      <p className="mt-2 mb-4 min-h-10 text-sm font-semibold text-muted">{NOTE[view]}</p>
      <Hero key={view} view={view} />
      {/* Stands in for the first card of Home, to see how much of it still shows. */}
      <div aria-hidden className="mt-6 overflow-hidden rounded-3xl bg-card shadow-[0_6px_0_var(--color-side)]"><div className="bg-coral px-5 py-2 text-sm font-extrabold text-deep">TODAY'S PUZZLE</div><div className="h-32" /></div>
    </div>
  )
}
