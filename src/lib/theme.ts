import { useSyncExternalStore } from 'react'

/**
 * Light / dark theme.
 *
 * The preference lives in its own localStorage key (not the main data record)
 * so the tiny script in index.html can read it and set the `dark` class before
 * the first paint. Otherwise a dark-mode user would see a white flash on load.
 * Keep the key and the logic there in step with this file.
 */
export type ThemePref = 'system' | 'light' | 'dark'

export const THEME_KEY = 'mathme:theme'
/** Browser chrome colour (address bar on phones); matches --color-bg in each theme. */
export const THEME_COLOR = { light: '#f4f0ff', dark: '#14102b' } as const

export function resolveTheme(pref: ThemePref, systemDark: boolean): 'light' | 'dark' {
  return pref === 'system' ? (systemDark ? 'dark' : 'light') : pref
}

const hasDom = typeof window !== 'undefined'
const media = hasDom && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch { return 'system' }
}

let pref: ThemePref = hasDom ? readPref() : 'system'
const listeners = new Set<() => void>()

function apply() {
  if (!hasDom) return
  const theme = resolveTheme(pref, media?.matches ?? false)
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
}

/** Re-render subscribers and repaint when the OS setting flips while on "system". */
media?.addEventListener('change', () => { if (pref === 'system') { apply(); listeners.forEach(l => l()) } })
apply()

export function setThemePref(next: ThemePref) {
  pref = next
  try {
    if (next === 'system') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, next)
  } catch { /* storage disabled: still applies for this visit */ }
  apply()
  listeners.forEach(l => l())
}

const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb) } }

export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribe, () => pref, () => 'system')
}

/** The theme actually showing: the preference, with "system" resolved. */
export function useTheme(): 'light' | 'dark' {
  return useSyncExternalStore(subscribe, () => resolveTheme(pref, media?.matches ?? false), () => 'light')
}
