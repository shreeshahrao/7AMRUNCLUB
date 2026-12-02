import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthLayout, FormIntro } from '../../components/AuthLayout'
import { GoogleButton, OrDivider } from '../../components/GoogleAuth'
import { FormBanner, PasswordField, PhoneField, TextField, isEmail } from '../../components/forms'
import { Button } from '../../components/ui'
import { batchLabel, clubStats, formatDay, nextEvent, signupPhotos } from '../../data/site'
import { signUp } from '../../lib/auth'

type Field = 'name' | 'age' | 'phone' | 'email' | 'password'

export default function SignUp() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [v, setV] = useState({ name: '', age: '', phone: '', email: '', password: '' })
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({})
  const [busy, setBusy] = useState(false)
  const [banner, setBanner] = useState('')
  const [emailTaken, setEmailTaken] = useState(false)

  const errors: Record<Field, string> = {
    name: v.name.trim().length < 2 ? 'Enter your full name' : '',
    age: !/^\d{1,2}$/.test(v.age) || +v.age < 10 || +v.age > 90 ? 'Enter your age (10–90)' : '',
    phone: !v.phone ? 'Enter your phone number' : v.phone.length !== 10 ? 'Enter a 10-digit phone number' : '',
    email: !isEmail(v.email) ? 'Enter a valid email ID' : emailTaken ? 'This email already has an account. Log in instead' : '',
    password: v.password.length < 8 ? 'Use at least 8 characters' : '',
  }
  const show = (f: Field) => (touched[f] ? errors[f] : '')
  const touch = (f: Field) => () => setTouched((t) => ({ ...t, [f]: true }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched({ name: true, age: true, phone: true, email: true, password: true })
    if (Object.values(errors).some(Boolean)) return
    setBusy(true)
    setBanner('')
    const res = await signUp({ ...v, age: +v.age, email: v.email.trim().toLowerCase() })
    setBusy(false)
    if (!res.ok) {
      if (res.error === 'exists') return setEmailTaken(true)
      return setBanner("Couldn't create your account. Check your internet and try again.")
    }
    navigate(params.get('next') ?? '/profile')
  }

  const tag = (
    <span className="rounded-full bg-ink/55 px-3.5 py-1.5 text-[13px] text-page backdrop-blur-md">
      Next run · <b className="font-display font-semibold">{formatDay(nextEvent.date)}</b> · 7:00 AM
    </span>
  )

  return (
    <AuthLayout
      mirrored
      photos={[...signupPhotos].reverse()}
      wordmark="Join the club"
      tag={tag}
      subline={
        <>
          <b className="font-display font-semibold">{clubStats.runners}+</b> runners ·{' '}
          <b className="font-display font-semibold">{clubStats.runs}</b> runs ·{' '}
          <b className="font-display font-semibold">{clubStats.km.toLocaleString('en-IN')}</b> km together
        </>
      }
    >
      <FormIntro eyebrow="Join 7AM Run Club" title="Create your account" sub="It takes a minute. Then register for runs and track your km." />
      <GoogleButton returnTo={params.get('next') ?? '/profile'} label="Sign up with Google" />
      <OrDivider />
      <form noValidate onSubmit={onSubmit} className="space-y-5">
        <TextField
          label="Full name"
          autoComplete="name"
          autoFocus
          placeholder="Your full name"
          value={v.name}
          onChange={(e) => setV({ ...v, name: e.target.value })}
          onBlur={touch('name')}
          error={show('name')}
        />
        <div>
          <div className="grid grid-cols-[112px_1fr] gap-4">
            <TextField
              label="Age"
              inputMode="numeric"
              placeholder="Age"
              maxLength={2}
              value={v.age}
              onChange={(e) => setV({ ...v, age: e.target.value.replace(/\D/g, '') })}
              onBlur={touch('age')}
            />
            <div onBlur={touch('phone')}>
              <PhoneField label="Phone number" value={v.phone} onChange={(phone) => setV({ ...v, phone })} />
            </div>
          </div>
          {(show('age') || show('phone')) && (
            <p role="alert" className="mt-2 text-[13px] font-normal">
              ! {show('age') || show('phone')}
            </p>
          )}
        </div>
        <TextField
          label="Email ID"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={v.email}
          onChange={(e) => {
            setEmailTaken(false)
            setV({ ...v, email: e.target.value })
          }}
          onBlur={touch('email')}
          error={show('email')}
        />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          showStrength
          value={v.password}
          onChange={(e) => setV({ ...v, password: e.target.value })}
          onBlur={touch('password')}
          error={show('password')}
        />
        <div className="pt-3">
          {banner && <FormBanner>{banner}</FormBanner>}
          <Button type="submit" arrow={!busy} disabled={busy} className="w-full">
            {busy ? 'Creating account…' : 'Create account'}
          </Button>
        </div>
        <p className="text-center text-sm text-muted">
          Already a member?{' '}
          <Link to="/login" className="font-normal text-ink underline underline-offset-4">
            Log in
          </Link>
        </p>
        <p className="sr-only">Next run is batch {batchLabel(nextEvent.batch)}.</p>
      </form>
    </AuthLayout>
  )
}
