import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router'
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

/**
 * On SketchXFlow hosting the app's router is swapped for an in-memory one that starts on the
 * page first loaded (window.__SXF_ROUTE), so moving around never changes the address bar: after
 * Google sign-in the bar stayed on /login, and a refresh reloaded /login and sent runners to
 * Profile again. This keeps the bar in step with the page showing (so refresh, links and
 * "refresh goes Home" work) and makes the browser's Back/Forward move the app. Locally the normal
 * BrowserRouter already does this, so it does nothing there.
 */
const onSketchXFlow = typeof window !== 'undefined' && typeof (window as { __SXF_ROUTE?: unknown }).__SXF_ROUTE === 'string'
function SyncAddressBar() {
  const { pathname, search, hash } = useLocation()
  const type = useNavigationType()
  const navigate = useNavigate()
  useEffect(() => {
    if (!onSketchXFlow) return
    const url = pathname + search + hash
    if (url === window.location.pathname + window.location.search + window.location.hash) return
    try {
      if (type === 'PUSH') window.history.pushState(null, '', url)
      else window.history.replaceState(null, '', url)
    } catch {
      // SketchXFlow's import preview runs the app in a sandboxed srcdoc/blob frame, where
      // rewriting the URL throws a SecurityError. The bar just doesn't follow there.
    }
  }, [pathname, search, hash, type])
  useEffect(() => {
    if (!onSketchXFlow) return
    // Back/Forward changes only the bar; move the app to match.
    const onPop = () => navigate(window.location.pathname + window.location.search + window.location.hash, { replace: true })
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [navigate])
  return null
}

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

// Was this page load the visitor pressing Refresh (not a link, back/forward, or the return
// from Google sign-in)? Checked once, for the first page of the load.
const loadedByRefresh = (() => {
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    return nav?.type === 'reload'
  } catch {
    return false
  }
})()
let refreshHandled = false

/**
 * Refreshing takes visitors and runners (signed in or not) back to Home; admins stay on the
 * page they refreshed. Register is the exception: a runner refreshing mid-form (or on their
 * invite, ?invite=…) stays there and the form refills itself. Waits for sign-in to know who's
 * an admin; runs once per page load.
 */
const STAYS_ON_REFRESH = ['/', '/register']
function RefreshGoesHome() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const ready = useAuthReady()
  const isAdmin = useSession()?.role === 'admin'
  useEffect(() => {
    if (!loadedByRefresh || refreshHandled || !ready) return
    refreshHandled = true
    if (!isAdmin && !STAYS_ON_REFRESH.includes(pathname)) navigate('/', { replace: true })
  }, [ready, isAdmin, pathname, navigate])
  return null
}

/** One page view per page opened, for Admin → Analytics. Waits for sign-in so admins aren't counted. */
function PageViewTracker() {
  const { pathname } = useLocation()
  const ready = useAuthReady()
  const isAdmin = useSession()?.role === 'admin'
  useEffect(() => {
    if (!ready) return
    // A refreshed page that RefreshGoesHome is about to leave for Home counts as Home only.
    if (loadedByRefresh && !isAdmin && !STAYS_ON_REFRESH.includes(pathname) && !refreshHandled) return
    trackPageView(pathname, isAdmin)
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

/** The runner Profile page; admins opening it (an old link, a refresh) go to their dashboard instead. */
function RunnerProfile() {
  if (useSession()?.role === 'admin') return <Navigate to="/admin" replace />
  return <Profile />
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
      <SyncAddressBar />
      <ScrollToTop />
      {/* Order matters: the tracker must see a refreshed page before RefreshGoesHome leaves it. */}
      <PageViewTracker />
      <RefreshGoesHome />
      <CompleteProfileGate />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/register" element={<RequireRunner><Registration /></RequireRunner>} />
        <Route path="/gallery" element={<Gallery />} />
        <Route path="/profile" element={<RequireRunner><RunnerProfile /></RequireRunner>} />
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
