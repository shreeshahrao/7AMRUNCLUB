import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { cx } from './ui'

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="mt-2 flex animate-rise items-center gap-2 text-[13px] font-normal text-ink [animation-duration:150ms]">
      <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-ink text-[9px] leading-none">!</span>
      {message}
    </p>
  )
}

const inputClass =
  'h-14 w-full rounded-lg bg-band px-6 text-base font-normal text-ink placeholder:text-faint outline-none transition-[box-shadow,background-color] duration-150 hover:bg-pill focus:ring-2 focus:ring-ink/60'

export function TextField({
  label,
  error,
  className,
  ...rest
}: ComponentProps<'input'> & { label: string; error?: string }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-normal">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : undefined}
        className={cx(inputClass, error && 'shadow-[inset_2px_0_0_#2b2b2b]')}
        {...rest}
      />
      <FieldError id={`${id}-err`} message={error} />
    </div>
  )
}

/** A dropdown styled like TextField, with a chevron in place of the native arrow. */
export function SelectField({
  label,
  error,
  className,
  placeholder,
  options,
  ...rest
}: ComponentProps<'select'> & { label: string; error?: string; placeholder?: string; options: { value: string; label: string }[] }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-normal">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          className={cx(inputClass, 'cursor-pointer appearance-none pr-12', !rest.value && 'text-faint', error && 'shadow-[inset_2px_0_0_#2b2b2b]')}
          {...rest}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((o) => (
            <option key={o.value} value={o.value} className="text-ink">
              {o.label}
            </option>
          ))}
        </select>
        <svg className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <FieldError id={`${id}-err`} message={error} />
    </div>
  )
}

/** "+91" prefix segment, then 10 digits shown as "98765 43210". */
export function PhoneField({
  label,
  value,
  onChange,
  error,
  className,
}: {
  label: string
  value: string
  onChange: (digits: string) => void
  error?: string
  className?: string
}) {
  const id = useId()
  const display = value.length > 5 ? `${value.slice(0, 5)} ${value.slice(5)}` : value
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-normal">
        {label}
      </label>
      <div
        className={cx(
          'flex h-14 items-center rounded-lg bg-band transition-[box-shadow,background-color] duration-150 hover:bg-pill focus-within:ring-2 focus-within:ring-ink/60',
          error && 'shadow-[inset_2px_0_0_#2b2b2b]',
        )}
      >
        <span className="flex h-6 w-16 shrink-0 items-center justify-center border-r border-line font-display font-medium text-muted">
          +91
        </span>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="98765 43210"
          value={display}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          onChange={(e) => onChange(normalisePhone(e.target.value))}
          className="h-full w-full bg-transparent px-4 text-base font-normal outline-none placeholder:text-faint"
        />
      </div>
      <FieldError id={`${id}-err`} message={error} />
    </div>
  )
}

/** Clean pasted "+91 98765-43210" / "098765 43210" BEFORE any length check. */
export function normalisePhone(raw: string) {
  let d = raw.replace(/\D/g, '')
  if (d.length > 10 && d.startsWith('91')) d = d.slice(2)
  if (d.length > 10 && d.startsWith('0')) d = d.slice(1)
  return d.slice(0, 10)
}

export function PasswordField({
  label,
  error,
  showStrength,
  className,
  value,
  ...rest
}: ComponentProps<'input'> & { label: string; error?: string; showStrength?: boolean }) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const [caps, setCaps] = useState(false)
  const text = String(value ?? '')
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-normal">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          value={value}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))}
          className={cx(inputClass, 'pr-14', error && 'shadow-[inset_2px_0_0_#2b2b2b]')}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? 'Hide password' : 'Show password'}
          className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:text-ink"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {shown && <path d="M4 20 20 4" />}
          </svg>
        </button>
      </div>
      {caps && <p className="mt-2 text-[13px] text-muted">Caps Lock is on</p>}
      {showStrength && <StrengthBar password={text} />}
      <FieldError id={`${id}-err`} message={error} />
    </div>
  )
}

export function passwordScore(p: string) {
  if (p.length < 8) return 0
  let s = 1
  if (/\d/.test(p)) s++
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++
  if (/[^A-Za-z0-9]/.test(p) || p.length >= 12) s++
  return s
}

function StrengthBar({ password }: { password: string }) {
  const score = passwordScore(password)
  const words = ['', 'Weak', 'Okay', 'Good', 'Strong']
  return (
    <div className="mt-2 flex items-center gap-3">
      <div className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className="h-1 flex-1 overflow-hidden rounded-sm bg-line">
            <span className={cx('block h-full bg-ink transition-[width] duration-200', i <= score ? 'w-full' : 'w-0')} />
          </span>
        ))}
      </div>
      <span className="w-12 text-right text-xs text-faint">{words[score]}</span>
    </div>
  )
}

export function FormBanner({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="mb-4 rounded-lg bg-band px-4 py-3 text-sm font-normal shadow-[inset_2px_0_0_#2b2b2b]">
      {children}
    </div>
  )
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())
