import { useSearchParams } from 'react-router'
import { AuthLayout, FormIntro } from '../../components/AuthLayout'
import { GoogleButton } from '../../components/GoogleAuth'
import { loginPhotos } from '../../data/site'

// Runners sign in with Google only. New Google accounts are asked for age and phone
// once, by CompleteProfileGate. Email sign-in, sign-up and password reset are hidden.
export default function Login() {
  const [params] = useSearchParams()
  return (
    <AuthLayout photos={loginPhotos} wordmark="7AM Run Club" subline="Every run starts at 7.">
      <div className="mt-12 text-center">
        <FormIntro title="Welcome back" sub="Log in to register for runs and see your km." />
      </div>
      <GoogleButton returnTo={params.get('next') ?? '/profile'} />
    </AuthLayout>
  )
}
