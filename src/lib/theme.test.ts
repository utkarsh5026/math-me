import { describe, expect, it } from 'vitest'
import html from '../../index.html?raw'
import { resolveTheme, THEME_COLOR, THEME_KEY } from './theme'

describe('theme', () => {
  it('resolves system to the device setting and keeps explicit choices', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })

  it('keeps the pre-paint script in index.html in step with theme.ts', () => {
    expect(html).toContain(`'${THEME_KEY}'`)
    expect(html).toContain(THEME_COLOR.dark)
    expect(html).toContain(`content="${THEME_COLOR.light}"`)
  })
})
