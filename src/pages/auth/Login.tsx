import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { AuthLayout, FormIntro } from '../../components/AuthLayout'
import { GoogleButton } from '../../components/GoogleAuth'
import { SketchXFlowCard } from '../../components/SketchXFlowCredit'
import { useSitePhotos } from '../../lib/content'
import { needsDetails, useSession } from '../../lib/session'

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
  // headed (else Home, or Profile for a brand-new account). Only same-site paths are followed.
  useEffect(() => {
    if (!session) return
    const safe = next && next.startsWith('/') && !next.startsWith('//') ? next : null
    const toAdmin = !!safe && safe.startsWith('/admin')
    // Runners with nothing to finish land on Home; a brand-new account (no phone yet) goes to
    // Profile, where the "Complete your profile" popup is waiting.
    const runnerHome = needsDetails(session) ? '/profile' : '/'
    const target = session.role === 'admin' ? (toAdmin ? safe : '/admin') : safe && !toAdmin ? safe : runnerHome
    navigate(target, { replace: true })
  }, [session, next, navigate])

  return (
    <AuthLayout photos={loginPhotos} wordmark="7AM Run Club">
      <div className="mt-3 text-center md:mt-12">
        <FormIntro
          eyebrow="Run · Meet · Connect"
          title="Welcome back"
          sub="Sign in to grab your spot for the next run."
        />
      </div>
      <GoogleButton returnTo={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} />
      <SketchXFlowCard className="mt-4 md:mt-10" />
    </AuthLayout>
  )
}
