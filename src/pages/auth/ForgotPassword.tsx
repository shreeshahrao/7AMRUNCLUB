import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthLayout, FormIntro } from '../../components/AuthLayout'
import { FormBanner, PasswordField, TextField, isEmail } from '../../components/forms'
import { Button } from '../../components/ui'
import { loginPhotos } from '../../data/site'
import { sendResetLink, updatePassword } from '../../lib/auth'
import { useAuthReady, useRecovering, useSession } from '../../lib/session'

type View = 'enter' | 'sent' | 'reset' | 'expired'

function BackToLogin({ email }: { email?: string }) {
  return (
    <p className="mt-6 text-center text-sm">
      <Link to={`/login${email ? `?email=${encodeURIComponent(email)}` : ''}`} className="font-normal underline-offset-4 hover:underline">
        ← Back to log in
      </Link>
    </p>
  )
}

export default function ForgotPassword() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  // Supabase's reset email links here with ?step=reset and a recovery token in the URL hash;
  // an expired or used link arrives with #error=…&error_code=otp_expired instead.
  const fromEmail = params.get('step') === 'reset'
  const linkError = window.location.hash.includes('error')
  const recovering = useRecovering()
  const session = useSession()
  const ready = useAuthReady()
  const [view, setView] = useState<View | 'checking'>(fromEmail ? (linkError ? 'expired' : 'checking') : 'enter')
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [banner, setBanner] = useState('')
  const [password, setPassword] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [sentAgain, setSentAgain] = useState(false)

  useEffect(() => {
    if (view !== 'checking') return
    if (recovering || session) return setView('reset')
    if (!ready) return
    // No recovery session appeared: the link is invalid or already used.
    const id = window.setTimeout(() => setView('expired'), 2500)
    return () => window.clearTimeout(id)
  }, [view, recovering, session, ready])

  useEffect(() => {
    if (cooldown <= 0) return
    const id = window.setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => window.clearTimeout(id)
  }, [cooldown])

  async function send(e?: FormEvent) {
    e?.preventDefault()
    setSubmitted(true)
    if (!isEmail(email)) return
    setBusy(true)
    setBanner('')
    const res = await sendResetLink(email.trim().toLowerCase())
    setBusy(false)
    if (!res.ok) return setBanner("Couldn't connect. Check your internet and try again.")
    setView('sent')
    setCooldown(60)
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (password.length < 8) return
    setBusy(true)
    const res = await updatePassword(password)
    setBusy(false)
    if (!res.ok) return setView('expired')
    navigate('/profile')
  }

  const emailError = !submitted ? '' : !email.trim() ? 'Enter your email' : !isEmail(email) ? 'Enter a valid email' : ''

  return (
    <AuthLayout photos={loginPhotos} wordmark="7AM Run Club" subline="Every run starts at 7.">
      <div key={view} className="animate-rise [animation-duration:250ms]">
        {view === 'checking' && <p className="text-[15px] text-muted">Checking your reset link…</p>}

        {view === 'enter' && (
          <form noValidate onSubmit={send}>
            <FormIntro title="Reset your password" sub="Enter the email on your account and we'll send you a link to set a new password." />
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
            <div className="mt-8">{banner && <FormBanner>{banner}</FormBanner>}</div>
            <Button type="submit" arrow={!busy} disabled={busy} className="w-full">
              {busy ? 'Sending…' : 'Send reset link'}
            </Button>
            <BackToLogin email={email} />
          </form>
        )}

        {view === 'sent' && (
          <div>
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true" className="mb-6">
              <circle cx="24" cy="24" r="23" stroke="#2b2b2b" strokeWidth="1.5" />
              <path d="M15 24.5l6 6 12-13" stroke="#2b2b2b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="30" className="[animation:write_400ms_ease-out_both]" />
            </svg>
            <FormIntro title="Check your email" />
            <p className="-mt-8 text-[15px] leading-6 text-muted">
              If an account exists for {email.trim()}, we've sent a link to it. The link works for 1 hour.
            </p>
            <p className="mt-3 text-sm text-faint">Didn't get it? Check your spam folder.</p>
            <Button
              variant="outline"
              disabled={cooldown > 0}
              onClick={async () => {
                await sendResetLink(email)
                setSentAgain(true)
                setCooldown(60)
              }}
              className="mt-8 w-full disabled:border-line disabled:text-faint disabled:opacity-100"
            >
              {cooldown > 0 ? (
                <>
                  Resend in <span className="font-display">0:{String(cooldown).padStart(2, '0')}</span>
                </>
              ) : (
                'Resend link'
              )}
            </Button>
            {sentAgain && cooldown > 55 && <p className="mt-2 text-center text-[13px]">Sent again.</p>}
            <BackToLogin email={email} />
          </div>
        )}

        {view === 'reset' && (
          <form noValidate onSubmit={save}>
            <FormIntro title="Set a new password" sub="Choose a new password for your account." />
            <PasswordField
              label="New password"
              autoComplete="new-password"
              autoFocus
              placeholder="At least 8 characters"
              showStrength
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={submitted && password.length < 8 ? 'Use at least 8 characters' : ''}
            />
            <Button type="submit" arrow={!busy} disabled={busy} className="mt-8 w-full">
              {busy ? 'Saving…' : 'Save & log in'}
            </Button>
          </form>
        )}

        {view === 'expired' && (
          <div>
            <FormIntro title="This link has expired" sub="Reset links work for 1 hour and can be used once." />
            <FormBanner>Ask for a new link below.</FormBanner>
            <Button arrow onClick={() => setView('enter')} className="w-full">
              Send a new link
            </Button>
            <BackToLogin />
          </div>
        )}
      </div>
    </AuthLayout>
  )
}
