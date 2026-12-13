import { describe, expect, it } from 'vitest'
import { MAX_ATTEMPTS, metaFor, newMeta, syncOnce, type Local, type Remote, type SyncMeta } from './cloud'
import { empty, type Data, type Session } from './storage'
import { sessionKey, type SyncedState } from './sync'

/** An in-memory stand-in for the Supabase tables, with the same rules. */
class FakeServer {
  row: { rev: number; state: SyncedState } | null = null
  games: { s: Session; device: string; t: number }[] = []
  clock = 0
  calls = { rev: 0, load: 0, save: 0, push: 0, pull: 0 }
  /** Runs once just before the next save, to let "another device" write first. */
  beforeSave: (() => void) | null = null

  remote(): Remote {
    return {
      rev: async () => { this.calls.rev++; return this.row?.rev ?? 0 },
      load: async () => { this.calls.load++; return this.row && structuredClone(this.row) },
      save: async (state, rev) => {
        this.calls.save++
        const hook = this.beforeSave; this.beforeSave = null; hook?.()
        if ((this.row?.rev ?? 0) !== rev) return false
        this.row = { rev: rev + 1, state: structuredClone(state) }
        return true
      },
      push: async (sessions, device) => {
        this.calls.push++
        for (const s of sessions) {
          if (!this.games.some(g => sessionKey(g.s) === sessionKey(s))) this.games.push({ s: structuredClone(s), device, t: ++this.clock })
        }
      },
      pull: async (cursor, device) => {
        this.calls.pull++
        const after = cursor === null ? 0 : Number(cursor)
        const rows = this.games.filter(g => g.device !== device && g.t > after)
        return { sessions: rows.map(g => structuredClone(g.s)), cursor: rows.length ? String(Math.max(...rows.map(g => g.t))) : cursor }
      },
      wipe: async () => { this.row = null; this.games = [] },
    }
  }
}

/** A browser: its saved data, and what it remembers about syncing. */
class Device implements Local {
  data: Data
  meta: SyncMeta
  writes = 0
  constructor(id: string, over: Partial<Data> = {}) {
    this.data = { ...empty(), ...over }
    this.meta = newMeta(id)
  }
  read() { return this.data }
  write(next: Data) { this.writes++; this.data = next }
  play(at: string, xp: number, mode: Session['mode'] = 'sprint') {
    this.data = {
      ...this.data, xp: this.data.xp + xp,
      sessions: [...this.data.sessions, { mode, at, day: at.slice(0, 10), durationMs: 60000, attempted: 10, correct: 10, score: 10 }],
    }
  }
  async sync(server: FakeServer) { this.meta = await syncOnce(this, server.remote(), this.meta) }
}

const T = (d: number, h = 10) => `2026-12-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00.000Z`

describe('syncOnce', () => {
  it('backs up a device that has never synced', async () => {
    const server = new FakeServer()
    const a = new Device('A', { gems: 3, badges: { first: '2026-12-01' } })
    a.play(T(1), 20); a.play(T(2), 30)
    await a.sync(server)

    expect(server.row?.rev).toBe(1)
    expect(server.row?.state.xp).toBe(50)
    expect(server.row?.state.badges).toEqual({ first: '2026-12-01' })
    expect(server.games.map(g => g.s.at)).toEqual([T(1), T(2)])
    expect(a.meta).toMatchObject({ rev: 1, pushedUpTo: T(2) })
    expect(a.writes).toBe(0) // nothing new to bring down
  })

  it('makes two devices that played offline agree, keeping both sides\' progress', async () => {
    const server = new FakeServer()
    const a = new Device('A'), b = new Device('B')
    a.play(T(1), 20)
    await a.sync(server)
    b.play(T(2), 50)
    b.data.dailyGoal = 5
    await b.sync(server) // B's first round: its 50 XP adds to A's 20
    a.play(T(3), 10)
    await a.sync(server)
    await b.sync(server)

    for (const d of [a, b]) {
      expect(d.data.xp).toBe(80)
      expect(d.data.dailyGoal).toBe(5)
      expect(d.data.sessions.map(s => s.at)).toEqual([T(1), T(2), T(3)])
    }
    expect(server.row?.state.xp).toBe(80)
  })

  it('does not download the full save when nobody else wrote', async () => {
    const server = new FakeServer()
    const a = new Device('A')
    a.play(T(1), 20)
    await a.sync(server)
    a.play(T(2), 5)
    await a.sync(server)
    expect(server.calls.load).toBe(0)
    expect(server.row).toMatchObject({ rev: 2, state: { xp: 25 } })
  })

  it('writes nothing anywhere when nothing changed', async () => {
    const server = new FakeServer()
    const a = new Device('A')
    a.play(T(1), 20)
    await a.sync(server)
    const saves = server.calls.save, pushes = server.calls.push
    await a.sync(server)
    expect(server.calls.save).toBe(saves)
    expect(server.calls.push).toBe(pushes)
    expect(a.writes).toBe(0)
    expect(a.meta.rev).toBe(1)
  })

  it('never downloads its own games back', async () => {
    const server = new FakeServer()
    const a = new Device('A')
    a.play(T(1), 20)
    await a.sync(server)
    await a.sync(server)
    expect(a.data.sessions).toHaveLength(1)
    expect(a.meta.cursor).toBeNull()
  })

  it('starts over with the other copy when another device saved first', async () => {
    const server = new FakeServer()
    const a = new Device('A'), b = new Device('B')
    a.play(T(1), 20)
    await a.sync(server)
    await b.sync(server)
    a.play(T(2), 10)
    // B saves 100 XP while A is mid-round.
    server.beforeSave = () => { server.row = { rev: server.row!.rev + 1, state: { ...server.row!.state, xp: server.row!.state.xp + 100 } } }
    await a.sync(server)
    expect(server.calls.load).toBeGreaterThan(0)
    expect(a.data.xp).toBe(130)
    expect(server.row?.state.xp).toBe(130)
  })

  it('gives up for now, changing nothing here, if other devices keep saving first', async () => {
    const server = new FakeServer()
    const a = new Device('A')
    a.play(T(1), 20)
    const remote = server.remote()
    remote.save = async () => false
    await expect(syncOnce(a, remote, a.meta)).rejects.toThrow(/busy/)
    expect(a.writes).toBe(0)
    expect(a.data.xp).toBe(20)
    expect(MAX_ATTEMPTS).toBeGreaterThan(1)
  })

  it('keeps games and XP earned while a round was running', async () => {
    const server = new FakeServer()
    const a = new Device('A'), b = new Device('B')
    b.play(T(1), 40)
    await b.sync(server)
    const remote = server.remote()
    const pull = remote.pull
    remote.pull = async (c, d) => { a.play(T(5), 7); return pull(c, d) } // the player finishes a game mid-round
    a.meta = await syncOnce(a, remote, a.meta)
    expect(a.data.xp).toBe(47)
    expect(a.data.sessions.map(s => s.at)).toEqual([T(1), T(5)])
    // The mid-round game goes up next round.
    await a.sync(server)
    await b.sync(server)
    expect(b.data.xp).toBe(47)
    expect(b.data.sessions.map(s => s.at)).toEqual([T(1), T(5)])
  })

  it('uploads everything again after the cloud copy was wiped', async () => {
    const server = new FakeServer()
    const a = new Device('A')
    a.play(T(1), 20)
    await a.sync(server)
    await server.remote().wipe()
    a.play(T(2), 5)
    await a.sync(server)
    expect(server.row?.state.xp).toBe(25)
    expect(server.row?.rev).toBe(1)
  })

  it('copes with the cloud copy vanishing between checking and loading it', async () => {
    const server = new FakeServer()
    const a = new Device('A'), b = new Device('B')
    a.play(T(1), 20)
    await a.sync(server)
    b.play(T(2), 5)
    const remote = server.remote()
    remote.load = async () => { server.row = null; return null } // wiped by a reset elsewhere
    b.meta = await syncOnce(b, remote, b.meta)
    expect(server.row).toMatchObject({ rev: 1, state: { xp: 5 } })
  })

  it('re-uploads old games when told to forget what it pushed (after an import)', async () => {
    const server = new FakeServer()
    const a = new Device('A')
    a.play(T(5), 20)
    await a.sync(server)
    a.play(T(1), 0) // an imported backup brings an older game
    a.meta = { ...a.meta, pushedUpTo: null }
    await a.sync(server)
    expect(server.games.map(g => g.s.at).sort()).toEqual([T(1), T(5)])
  })
})

describe('metaFor: switching accounts', () => {
  const synced = { ...newMeta('dev', 'U'), rev: 4, base: null, pushedUpTo: '2026-12-01T10:00:00.000Z', cursor: '9' }
  it('carries on with the same account', () => {
    expect(metaFor(synced, 'U')).toBe(synced)
  })
  it('adopts the account for state saved before sign-in existed', () => {
    const old = { ...synced, uid: undefined }
    expect(metaFor(old, 'U')).toEqual({ ...old, uid: 'U' })
  })
  it('starts over, keeping the device id, for another account', () => {
    expect(metaFor(synced, 'G')).toEqual(newMeta('dev', 'G'))
  })

  it('adds a second device\'s own progress to the account it signs in to, once', async () => {
    const account = new FakeServer() // the account Google belongs to, already synced from device A
    const a = new Device('A')
    a.play(T(1), 100)
    a.data.badges = { first: '2026-12-01' }
    await a.sync(account)

    // Device B played on its own anonymous account first.
    const anon = new FakeServer()
    const b = new Device('B')
    b.play(T(2), 40)
    await b.sync(anon)

    // B signs in with Google: a different account, so its sync state starts over.
    b.meta = metaFor({ ...b.meta, uid: 'anon-B' }, 'google-A')
    await b.sync(account)
    await a.sync(account)

    for (const d of [a, b]) {
      expect(d.data.xp).toBe(140)
      expect(d.data.badges).toEqual({ first: '2026-12-01' })
      expect(d.data.sessions.map(s => s.at)).toEqual([T(1), T(2)])
    }
    // Syncing again counts nothing twice.
    await b.sync(account)
    await a.sync(account)
    expect(account.row?.state.xp).toBe(140)
  })
})
