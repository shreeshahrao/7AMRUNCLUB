import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { CompleteProfileGate } from './components/GoogleAuth'
import Gallery from './pages/Gallery'
import Home from './pages/Home'
import Profile from './pages/Profile'
import Registration from './pages/Registration'
import AdminEvents from './pages/admin/AdminEvents'
import AdminMedia from './pages/admin/AdminMedia'
import AdminAnalytics from './pages/admin/AdminAnalytics'
import AdminRunners from './pages/admin/AdminRunners'
import Login from './pages/auth/Login'
import { trackPageView } from './lib/analytics'
import { useAuthReady, useSession } from './lib/session'

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  // Block bodies on purpose: newer Chrome returns a Promise from scrollTo, and an
  // effect must not return anything except a cleanup function.
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0)
      return
    }
    // Links like /#upcoming: wait for the page to render, then jump to the section.
    const id = window.setTimeout(() => {
      document.getElementById(hash.slice(1))?.scrollIntoView()
    }, 50)
    return () => window.clearTimeout(id)
  }, [pathname, hash])
  return null
}

/** One page view per page opened, for Admin → Analytics. Waits for sign-in so admins aren't counted. */
function PageViewTracker() {
  const { pathname } = useLocation()
  const ready = useAuthReady()
  const isAdmin = useSession()?.role === 'admin'
  useEffect(() => {
    if (ready) trackPageView(pathname, isAdmin)
  }, [pathname, ready, isAdmin])
  return null
}

/** Registration and Profile need a signed-in runner; others go to Login and come back. */
function RequireRunner({ children }: { children: ReactNode }) {
  const session = useSession()
  const ready = useAuthReady()
  const { pathname, search } = useLocation()
  if (!ready) return null
  // Keep the query too, so where they were headed survives signing in.
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />
  return children
}

/** Admin pages. The real protection is Supabase Row Level Security (supabase/migrations); this only routes. */
function RequireAdmin({ children }: { children: ReactNode }) {
  const session = useSession()
  const ready = useAuthReady()
  const { pathname, search } = useLocation()
  if (!ready) return null
  // One sign-in page for everyone; Login sends admins back here afterwards.
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />
  if (session.role !== 'admin') return <Navigate to="/profile" replace />
  return children
}

// Home, Register, Gallery, Profile, Login (Google, for everyone) and the admin pages.
export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <PageViewTracker />
      <CompleteProfileGate />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/register" element={<RequireRunner><Registration /></RequireRunner>} />
        <Route path="/gallery" element={<Gallery />} />
        <Route path="/profile" element={<RequireRunner><Profile /></RequireRunner>} />
        {/* The only sign-in screen (Google), for runners and admins alike. */}
        <Route path="/login" element={<Login />} />
        <Route path="/admin" element={<RequireAdmin><AdminEvents /></RequireAdmin>} />
        <Route path="/admin/runners" element={<RequireAdmin><AdminRunners /></RequireAdmin>} />
        <Route path="/admin/media" element={<RequireAdmin><AdminMedia /></RequireAdmin>} />
        <Route path="/admin/analytics" element={<RequireAdmin><AdminAnalytics /></RequireAdmin>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
