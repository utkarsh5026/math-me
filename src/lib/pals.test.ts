import { describe, expect, it } from 'vitest'
import { BODIES, CAST_ROUTES, CHEERS, EYES, MOUTHS, palOf, TOPS } from './pals'
import { CATALOG } from './search'

describe('the cast', () => {
  it('has a character picked by hand for games that exist', () => {
    const routes = new Set(CATALOG.map(e => e.to))
    for (const to of CAST_ROUTES) expect(routes, to).toContain(to)
  })

  it('gives no two games the same face', () => {
    const seen = new Map<string, string>()
    for (const { to } of CATALOG) {
      const { body, top, eyes, mouth } = palOf(to), key = [body, top, eyes, mouth].join()
      expect(seen.get(key), `${to} looks like ${seen.get(key)}`).toBeUndefined()
      seen.set(key, to)
    }
  })

  it('never pairs the same eyes with the same mouth on the same body, so even the faces differ', () => {
    const faces = CATALOG.map(e => { const p = palOf(e.to); return [p.body, p.eyes, p.mouth].join() })
    expect(new Set(faces).size).toBe(faces.length)
  })

  it('deals a new game a face of its own that never changes', () => {
    const p = palOf('/not-built-yet')
    expect(palOf('/not-built-yet')).toEqual(p)
    expect(BODIES).toContain(p.body)
    expect(TOPS).toContain(p.top)
    expect(EYES).toContain(p.eyes)
    expect(MOUTHS).toContain(p.mouth)
    expect(CHEERS).toContain(p.cheer)
    expect(palOf('/another-new-one')).not.toEqual(p)
  })
})
