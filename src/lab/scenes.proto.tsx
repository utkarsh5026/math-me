import { useEffect, useState } from 'react'
import { Btn, PageTitle } from '../components/ui'
import { SCENES } from '../components/buddies/scenes'
import { useBuddies } from '../components/buddies/useBuddies'
import { setThemePref, useTheme } from '../lib/theme'
import { sfx } from '../lib/sound'

/** A bench for Home's idle scenes: play any of them at once while writing a new one in src/components/buddies/scenes.ts. */
export default function Scenes() {
  const dark = useTheme() === 'dark', { canvas, show, failed } = useBuddies(b => new b.HomeShow(), { dark, now: true }), [on, setOn] = useState('')
  useEffect(() => { if (show) show.onBusy = b => { if (!b) setOn('') } }, [show])
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Idle scenes" sub="What Pi and Ip get up to on Home while nobody touches anything." back="/lab" />
      {failed && <p className="mb-3 font-semibold text-muted" role="status">This browser can't show them.</p>}
      <canvas ref={canvas} role="img" aria-label="Pi and Ip on Home's hills" className="h-[288px] w-full rounded-[28px] sm:h-[320px]" />
      <div className="mt-4 flex flex-wrap gap-2">
        {SCENES.map(s => <Btn key={s.name} tone={on === s.name ? 'sun' : 'white'} depth={4} className="!px-4 !py-2 text-base" onClick={() => {
          // Some belong to the day or the night, so the sky changes first and the scene waits for it.
          const night = s.when === 'night'; if (s.when && night !== dark) setThemePref(night ? 'dark' : 'light')
          setOn(s.name); window.setTimeout(() => show?.play(s.name), 50); sfx.pick()
        }}>{s.label}</Btn>)}
        <Btn tone="violet" depth={4} className="!px-4 !py-2 text-base" onClick={() => setThemePref(dark ? 'light' : 'dark')}>{dark ? 'Sunrise' : 'Sunset'}</Btn>
      </div>
    </div>
  )
}
