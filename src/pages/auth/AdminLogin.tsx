import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthLayout, FormIntro } from '../../components/AuthLayout'
import { GoogleButton, OrDivider } from '../../components/GoogleAuth'
import { FormBanner, PasswordField, TextField, isEmail } from '../../components/forms'
import { Button } from '../../components/ui'
import { signInAdmin, signOut } from '../../lib/auth'
import { useSitePhotos } from '../../lib/content'
import { useAuthReady, useSession } from '../../lib/session'

/** Same design as Login; only the text changes and there are no extra links. */
export default function AdminLogin() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const session = useSession()
  const ready = useAuthReady()
  const loginPhotos = useSitePhotos('login') // edited in Admin → Media
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [banner, setBanner] = useState('')

  // Back from Google: let admins in, sign anyone else straight out again.
  useEffect(() => {
    if (params.get('via') !== 'google' || !ready || !session) return
    if (session.role === 'admin') navigate('/admin', { replace: true })
    else {
      signOut()
      setBanner("This account doesn't have admin access.")
      navigate('/admin/login', { replace: true })
    }
  }, [params, ready, session, navigate])

  const emailError = !submitted ? '' : !email.trim() ? 'Enter your email' : !isEmail(email) ? 'Enter a valid email' : ''
  const passwordError = submitted && !password ? 'Enter your password' : ''

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    setBanner('')
    if (!isEmail(email) || !password) return
    setBusy(true)
    const res = await signInAdmin(email, password)
    setBusy(false)
    if (!res.ok) {
      setBanner(
        res.error === 'not-admin'
          ? "This account doesn't have admin access."
          : res.error === 'locked'
            ? 'Too many attempts. Try again in 15 minutes.'
            : 'Email or password is incorrect.',
      )
      return
    }
    navigate('/admin')
  }

  return (
    <AuthLayout
      photos={loginPhotos}
      wordmark="7AM Run Club"
      subline="Organisers only."
      topRight={
        <Link to="/" className="text-sm text-muted transition-colors hover:text-ink">
          ← Back to site
        </Link>
      }
    >
      <FormIntro eyebrow="Admin access · Staff only" title="Admin sign in" sub="For 7AM Run Club organisers." />
      {banner && params.get('via') !== 'google' && !submitted && <FormBanner>{banner}</FormBanner>}
      <GoogleButton returnTo="/admin/login?via=google" />
      <OrDivider />
      <form noValidate onSubmit={onSubmit}>
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus
          placeholder="admin@7amrunclub.in"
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
        <div className="mt-8">
          {banner && submitted && <FormBanner>{banner}</FormBanner>}
          <Button type="submit" arrow={!busy} disabled={busy} className="w-full">
            {busy ? 'Signing in…' : 'Sign in to admin'}
          </Button>
        </div>
        <p className="mt-6 text-center text-[13px] text-faint">Admin access is managed by the club owner.</p>
      </form>
    </AuthLayout>
  )
}
