import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { AuthLayout, FormIntro } from '../../components/AuthLayout'
import { GoogleButton } from '../../components/GoogleAuth'
import { useSitePhotos } from '../../lib/content'
import { useSession } from '../../lib/session'

// Runners sign in with Google only. New Google accounts are asked for their details
// once, by CompleteProfileGate. Email sign-in, sign-up and password reset are hidden.
export default function Login() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const session = useSession()
  const next = params.get('next')
  const loginPhotos = useSitePhotos('login') // edited in Admin → Media

  // The one sign-in page for everyone. Google sends people back here, then admins go to
  // the admin page they asked for (else the dashboard) and runners to where they were
  // headed (else Profile). Only same-site paths are followed.
  useEffect(() => {
    if (!session) return
    const safe = next && next.startsWith('/') && !next.startsWith('//') ? next : null
    const toAdmin = !!safe && safe.startsWith('/admin')
    const target = session.role === 'admin' ? (toAdmin ? safe : '/admin') : safe && !toAdmin ? safe : '/profile'
    navigate(target, { replace: true })
  }, [session, next, navigate])

  return (
    <AuthLayout photos={loginPhotos} wordmark="7AM Run Club" subline="Every run starts at 7.">
      <div className="mt-6 text-center md:mt-12">
        <FormIntro
          eyebrow="Run · Meet · Connect"
          title="Welcome back"
          sub="Sign in, grab your spot and be at the start line by 7."
        />
      </div>
      <GoogleButton returnTo={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} />
      <PoweredBySketchXFlow />
    </AuthLayout>
  )
}

/** Credit for the site's builder and host. The mark is SketchXFlow's own (from sketchxflow.com), so it keeps its orange. */
function PoweredBySketchXFlow() {
  return (
    <a
      href="https://sketchxflow.com"
      target="_blank"
      rel="noopener"
      // Wraps when narrow, so the button drops under the name instead of spilling out.
      className="group mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-3 rounded-xl border border-line px-4 py-3.5 transition-colors hover:bg-band md:mt-10 md:gap-x-4 md:px-5 md:py-4"
    >
      <span className="flex items-center gap-3">
        <svg width="26" height="28" viewBox="9 2 52 56" fill="none" aria-hidden="true" className="shrink-0">
          <path
            d="M26 5 L40 25 L26 39 L12 25 Z M24.9 23.79 A3 3 0 1 1 27.1 23.79 L27.1 37.9 L24.9 37.9 Z"
            fill="#0A0A0B"
            fillRule="evenodd"
          />
          <path d="M26 43 C 30 53, 40 55, 44 49 C 48 43, 54 45, 58 51" stroke="#BF3A1B" strokeWidth="5.5" strokeLinecap="round" />
        </svg>
        <span className="text-left leading-tight">
          <span className="block text-[11px] uppercase tracking-[0.18em] text-faint">Powered by</span>
          <span className="block text-[16px] font-semibold tracking-tight text-ink">SketchXFlow</span>
        </span>
      </span>
      {/* Looks like a button so it reads as something to tap; the whole card is the link. */}
      <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-ink px-4 text-[13px] font-medium text-page transition-transform group-hover:-translate-y-0.5">
        {/* Shorter on phones keeps the card one row, so it fits on the first screen. */}
        <span className="sm:hidden">Build yours</span>
        <span className="hidden sm:inline">Build your website</span>
        <span aria-hidden="true">→</span>
      </span>
    </a>
  )
}
