import { useEffect, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { blast } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot from '../components/Mascot'
import { Btn, Card, PageTitle } from '../components/ui'
import { accountsOn, deleteAccount, enterCode, openAccount, sendCode, signOut, syncNow, useAccount } from '../lib/account'
import { sfx } from '../lib/sound'

/** Optional sign-in: an email, then the code it receives. No password to make up or forget. */
export default function Account() {
  const a = useAccount()
  useEffect(() => { if (accountsOn) void openAccount() }, [])

  return (
    <div>
      <PageTitle title={a.status === 'in' ? 'Your account' : 'Play on all your devices'} back="/stats" />
      {!accountsOn ? <Card className="font-semibold text-muted">Accounts aren’t switched on here. Your progress is saved in this browser.</Card>
        : a.status === 'in' ? <SignedIn /> : <SignIn loading={a.status === 'loading'} />}
    </div>
  )
}

const FIELD = 'w-full rounded-2xl border-2 border-line bg-soft px-4 py-3 font-display text-xl font-bold text-ink outline-none focus:border-violet'

function SignIn({ loading }: { loading: boolean }) {
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  // A used or expired link in the email comes back with its error in the address.
  const [error, setError] = useState<string | null>(() => (/[?&#]error=/.test(location.search + location.hash) ? 'That link has already been used or is too old. Ask for a new code.' : null))

  const attempt = async (fn: () => Promise<string | null>, ok: () => void) => {
    setBusy(true); setError(null)
    const problem = await fn()
    setBusy(false)
    if (problem) { sfx.wrong(); setError(problem) } else ok()
  }
  const askForCode = (e: FormEvent) => {
    e.preventDefault()
    const to = email.trim()
    void attempt(() => sendCode(to), () => { sfx.pick(); setCode(''); setSentTo(to) })
  }
  const useCode = (e: FormEvent) => {
    e.preventDefault()
    void attempt(() => enterCode(sentTo!, code), () => { sfx.win(); blast(0.6) })
  }

  return (
    <>
      <div className="mb-5 flex items-center gap-3">
        <Mascot mood={error ? 'encourage' : sentTo ? 'think' : 'greet'} size={92} tappable />
        <p className="flex-1 rounded-3xl bg-card px-4 py-3.5 font-semibold text-muted shadow-[0_4px_0_var(--color-side)]">
          {sentTo ? <>I sent an email to <b className="break-all text-ink">{sentTo}</b>. Type the code from it here, or tap its link.</>
            : 'Your XP, stars and streak will follow you to every device. What you’ve done so far comes along too.'}
        </p>
      </div>
      <Card>
        <AnimatePresence mode="wait" initial={false}>
          <motion.form key={sentTo ? 'code' : 'email'} onSubmit={sentTo ? useCode : askForCode} className="flex flex-col gap-4"
            initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 34 }}>
            {sentTo ? (
              <label className="font-display text-lg font-bold">Your code
                <input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" autoComplete="one-time-code" autoFocus required minLength={6}
                  className={`${FIELD} num mt-2 text-center text-3xl tracking-[0.3em]`} />
              </label>
            ) : (
              <label className="font-display text-lg font-bold">Your email
                <input value={email} onChange={e => setEmail(e.target.value)} type="email" autoComplete="email" required placeholder="you@example.com" className={`${FIELD} mt-2 placeholder:text-lilac-d`} />
              </label>
            )}
            {error && <p role="alert" className="font-bold text-bad">{error}</p>}
            <Btn type="submit" tone="mint" disabled={busy || loading}>{busy ? 'One moment…' : sentTo ? 'Sign in' : 'Email me a code'}</Btn>
            {sentTo && <button type="button" className="font-bold text-muted underline" onClick={() => { sfx.tap(); setError(null); setSentTo(null) }}>Use another email, or get a new code</button>}
          </motion.form>
        </AnimatePresence>
      </Card>
      <p className="mt-4 px-2 text-sm font-semibold text-muted">You don’t need an account to play. We only use your email to sign you in.</p>
    </>
  )
}

const STATUS = {
  busy: { icon: 'refresh', text: 'Saving…', mood: 'focus' },
  saved: { icon: 'check', text: 'Everything is saved', mood: 'proud' },
  offline: { icon: 'x', text: 'Can’t reach the server. Your progress is safe here and will be saved when you’re back online.', mood: 'worried' },
  error: { icon: 'x', text: 'Saving didn’t work. Your progress is safe here. Try again in a minute.', mood: 'worried' },
} as const

function SignedIn() {
  const a = useAccount()
  const [unsaved, setUnsaved] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const s = STATUS[a.sync]

  const out = async (anyway: boolean) => { setLeaving(true); if (!(await signOut(anyway))) { setUnsaved(true); setLeaving(false) } }
  const remove = async () => {
    if (!confirm('Delete your account and everything saved in it? The progress on this device stays. This cannot be undone.')) return
    setLeaving(true)
    if (!(await deleteAccount())) { setLeaving(false); alert('Your account was not deleted: the server can’t be reached. Try again when you’re online.') }
  }

  return (
    <>
      <div className="mb-5 flex items-center gap-3">
        <Mascot mood={s.mood} size={92} tappable />
        <div className="min-w-0 flex-1 rounded-3xl bg-card px-4 py-3.5 shadow-[0_4px_0_var(--color-side)]">
          <div className="break-all font-display text-lg font-bold leading-tight">{a.email}</div>
          <div role="status" className="mt-1 flex items-start gap-1.5 font-semibold text-muted">
            <span className={`mt-0.5 shrink-0 ${a.sync === 'saved' ? 'text-mint-d' : a.sync === 'busy' ? '' : 'text-bad'}`}><Icon name={s.icon} size={18} /></span>{s.text}
          </div>
        </div>
      </div>
      <Card className="flex flex-col gap-4">
        <Btn tone="mint" disabled={a.sync === 'busy' || leaving} onClick={() => void syncNow()}>Save now</Btn>
        {unsaved ? (
          <div role="alert" className="flex flex-col gap-3">
            <p className="font-bold text-bad">Your latest games aren’t saved to your account yet. If you sign out now, they may be lost.</p>
            <Btn tone="coral" disabled={leaving} onClick={() => void out(true)}>Sign out anyway</Btn>
          </div>
        ) : <Btn tone="white" disabled={leaving} onClick={() => void out(false)}>Sign out</Btn>}
        <p className="text-sm font-semibold text-muted">Signing out clears the progress from this device. It stays in your account.</p>
      </Card>
      <div className="mt-5 text-center"><button disabled={leaving} className="font-bold text-muted underline" onClick={() => void remove()}>Delete my account</button></div>
    </>
  )
}
