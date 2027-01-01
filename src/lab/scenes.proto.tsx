import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Btn, PageTitle } from '../components/ui'
import { SCENES, type Scene } from '../components/buddies/scenes'
import { useBuddies } from '../components/buddies/useBuddies'
import { setThemePref, useTheme } from '../lib/theme'
import { sfx } from '../lib/sound'
import { MORE, WHAT } from './idleScenes'
import props from './blender/scenes.bin?url'

/** The new scenes' own models (blender/scenes.py), fetched with Pi and Ip. */
const extra = () => import('../components/buddies/painter').then(p => p.loadModels(props))

/**
 * A bench for Home's idle scenes: play any of them at once while writing a new
 * one. The seven on Home are in src/components/buddies/scenes.ts; the ten new
 * drafts are in ./idleScenes.ts and play only here until they're picked.
 * `?play=kite` (or any scene's name) opens the page and plays that one.
 */
export default function Scenes() {
  const dark = useTheme() === 'dark', { canvas, show, failed } = useBuddies(b => new b.HomeShow(), { dark, now: true, also: extra }), [on, setOn] = useState(''), [ask] = useSearchParams()
  useEffect(() => { if (show) show.onBusy = b => { if (!b) setOn('') } }, [show])
  const play = (s: Scene) => {
    // Some belong to the day or the night, so the sky changes first and the scene waits for it.
    const night = s.when === 'night'; if (s.when && night !== dark) setThemePref(night ? 'dark' : 'light')
    setOn(s.name); window.setTimeout(() => show?.play(s), 50); sfx.pick()
  }
  // Opened with ?play=<name>: that scene, once the two of them are ready.
  const asked = ask.get('play')
  useEffect(() => { const s = [...MORE, ...SCENES].find(x => x.name === asked); if (show && s) play(s) }, [show, asked])
  const button = (s: Scene) => <Btn key={s.name} tone={on === s.name ? 'sun' : 'white'} depth={4} className="!px-4 !py-2 shrink-0 text-base" onClick={() => play(s)}>{s.label}{s.when === 'night' ? ' (night)' : ''}</Btn>
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Idle scenes" sub="What Pi and Ip get up to on Home while nobody touches anything." back="/lab" />
      {failed && <p className="mb-3 font-semibold text-muted" role="status">This browser can't show them.</p>}
      <canvas ref={canvas} role="img" aria-label="Pi and Ip on Home's hills" className="h-[288px] w-full rounded-[28px] sm:h-[320px]" />
      <h2 className="mt-5 mb-2 font-display text-lg font-bold">New: pick the ones to put on Home</h2>
      <ul className="grid gap-2">
        {MORE.map((s, i) => (
          <li key={s.name} className="flex items-center gap-3 rounded-2xl bg-card p-2 pr-3">
            <span className="w-5 shrink-0 text-center font-display font-bold text-muted">{i + 1}</span>
            {button(s)}
            <span className="text-sm font-semibold text-muted">{WHAT[s.name]}</span>
          </li>
        ))}
      </ul>
      <h2 className="mt-5 mb-2 font-display text-lg font-bold">On Home now</h2>
      <div className="flex flex-wrap gap-2">
        {SCENES.map(button)}
        <Btn tone="violet" depth={4} className="!px-4 !py-2 text-base" onClick={() => setThemePref(dark ? 'light' : 'dark')}>{dark ? 'Sunrise' : 'Sunset'}</Btn>
      </div>
    </div>
  )
}
