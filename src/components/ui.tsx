import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function Button({ variant = 'primary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'quiet' }) {
  const v = {
    primary: 'bg-accent text-accent-ink hover:brightness-110 font-semibold',
    ghost: 'border border-line text-ink hover:bg-raised',
    quiet: 'text-muted hover:text-ink',
  }[variant]
  return <button {...p} className={`rounded-lg px-4 py-2.5 text-sm transition disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-accent ${v} ${className}`} />
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-surface p-5 ${className}`}>{children}</div>
}

export function PageTitle({ title, sub, back }: { title: string; sub?: ReactNode; back?: string }) {
  return (
    <div className="mb-6">
      {back && <Link to={back} className="text-sm text-muted hover:text-ink">← Back</Link>}
      <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
      {sub && <p className="mt-1.5 max-w-2xl text-muted">{sub}</p>}
    </div>
  )
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3">
      <div className="text-xs uppercase tracking-wider text-muted">{label}</div>
      <div className="num mt-1 text-2xl font-semibold">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  )
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`rounded-full border px-3.5 py-1.5 text-sm transition ${on ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:text-ink'}`}>
      {children}
    </button>
  )
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-line p-0.5">
      {options.map(o => (
        <button key={String(o.v)} type="button" onClick={() => onChange(o.v)} aria-pressed={o.v === value}
          className={`rounded-md px-3 py-1.5 text-sm ${o.v === value ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}>{o.label}</button>
      ))}
    </div>
  )
}
