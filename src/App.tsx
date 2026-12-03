import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { CompleteProfileGate } from './components/GoogleAuth'
import Gallery from './pages/Gallery'
import Home from './pages/Home'
import Profile from './pages/Profile'
import Registration from './pages/Registration'
import AdminEvents from './pages/admin/AdminEvents'
import AdminMedia from './pages/admin/AdminMedia'
import AdminRunners from './pages/admin/AdminRunners'
import Login from './pages/auth/Login'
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

/** Admin pages. The real protection is firestore.rules / storage.rules; this only routes. */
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

// The 10 screens = 10 pages.
export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <CompleteProfileGate />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/register" element={<RequireRunner><Registration /></RequireRunner>} />
        <Route path="/gallery" element={<Gallery />} />
        <Route path="/profile" element={<RequireRunner><Profile /></RequireRunner>} />
        <Route path="/login" element={<Login />} />
        {/* Hidden: runners use Google only. The pages are kept in src/pages/auth. */}
        <Route path="/forgot-password" element={<Navigate to="/login" replace />} />
        <Route path="/signup" element={<Navigate to="/login" replace />} />
        {/* Admins use the same Google sign-in as runners; the old admin page is kept, unrouted. */}
        <Route path="/admin/login" element={<Navigate to="/login?next=%2Fadmin" replace />} />
        <Route path="/admin" element={<RequireAdmin><AdminEvents /></RequireAdmin>} />
        <Route path="/admin/runners" element={<RequireAdmin><AdminRunners /></RequireAdmin>} />
        <Route path="/admin/media" element={<RequireAdmin><AdminMedia /></RequireAdmin>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
