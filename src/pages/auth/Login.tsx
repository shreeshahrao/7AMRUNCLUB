import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthLayout, FormIntro } from '../../components/AuthLayout'
import { GoogleButton, OrDivider } from '../../components/GoogleAuth'
import { FormBanner, PasswordField, TextField, isEmail } from '../../components/forms'
import { Button } from '../../components/ui'
import { loginPhotos } from '../../data/site'
import { signIn } from '../../lib/auth'

export default function Login() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [banner, setBanner] = useState('')
  const [shake, setShake] = useState(false)

  const emailError = !submitted ? '' : !email.trim() ? 'Enter your email' : !isEmail(email) ? 'Enter a valid email' : ''
  const passwordError = submitted && !password ? 'Enter your password' : ''

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    setBanner('')
    if (!email.trim() || !isEmail(email) || !password) return
    setBusy(true)
    const res = await signIn(email.trim().toLowerCase(), password)
    setBusy(false)
    if (!res.ok) {
      setBanner(
        res.error === 'locked'
          ? 'Too many attempts. Try again in 15 minutes, or reset your password.'
          : res.error === 'network'
            ? "Couldn't connect. Check your internet and try again."
            : 'Email or password is incorrect.',
      )
      setPassword('')
      setShake(true)
      window.setTimeout(() => setShake(false), 320)
      return
    }
    navigate(params.get('next') ?? '/profile')
  }

  return (
    <AuthLayout photos={loginPhotos} wordmark="7AM Run Club" subline="Every run starts at 7.">
      <div className="mt-12">
        <FormIntro title="Welcome back" sub="Log in to register for runs and see your km." />
      </div>
      <form noValidate onSubmit={onSubmit} className={shake ? 'animate-[shake_300ms]' : ''}>
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={emailError}
        />
        <PasswordField
          className="mt-5"
          label="Password"
          autoComplete="current-password"
          placeholder="Your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={passwordError}
        />
        <div className="mt-3 text-right">
          <Link
            to={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ''}`}
            className="text-sm font-normal underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <div className="mt-6">
          {banner && <FormBanner>{banner}</FormBanner>}
          <Button type="submit" arrow={!busy} disabled={busy} className="w-full">
            {busy ? 'Logging in…' : 'Log in'}
          </Button>
        </div>
      </form>
      <OrDivider />
      <GoogleButton returnTo={params.get('next') ?? '/profile'} />
      <p className="mt-6 text-center text-sm text-muted">
        New here?{' '}
        <Link to={`/signup${params.get('next') ? `?next=${params.get('next')}` : ''}`} className="font-normal text-ink underline underline-offset-4">
          Sign up
        </Link>
      </p>
    </AuthLayout>
  )
}
