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

  // Google sends everyone back here; admins go to the dashboard, runners to where they were headed.
  useEffect(() => {
    if (!session) return
    navigate(session.role === 'admin' ? '/admin' : (next ?? '/profile'), { replace: true })
  }, [session, next, navigate])

  return (
    <AuthLayout photos={loginPhotos} wordmark="7AM Run Club" subline="Every run starts at 7.">
      <div className="mt-12 text-center">
        <FormIntro
          eyebrow="Run · Meet · Connect"
          title="Welcome back"
          sub="Sign in, grab your spot and be at the start line by 7."
        />
      </div>
      <GoogleButton returnTo={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} />
    </AuthLayout>
  )
}
