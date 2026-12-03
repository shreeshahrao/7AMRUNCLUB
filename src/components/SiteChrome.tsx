import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { signOut } from '../lib/auth'
import { useScrollDirection } from '../lib/hooks'
import { useSession } from '../lib/session'
import { instagramUrl, tagline } from '../data/site'
import { cx } from './ui'

export function Logo({ size = 36, light = false }: { size?: number; light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-3" aria-label="7AM Run Club home">
      <img src="/brand/logo-badge.svg" width={size} height={size} alt="" />
      <span
        className={cx(
          'font-display text-[15px] font-semibold tracking-[0.08em]',
          light ? 'text-page' : 'text-ink',
        )}
      >
        7AM
      </span>
    </Link>
  )
}

const publicLinks = [
  { to: '/', label: 'Home' },
  { to: '/register', label: 'Register' },
  { to: '/gallery', label: 'Gallery' },
]

/** 80px public nav. Over the Home hero it starts transparent; it hides on scroll down. */
export function Nav({ overHero = false }: { overHero?: boolean }) {
  const { hidden, scrolled } = useScrollDirection()
  const signedIn = !!useSession()
  const solid = !overHero || scrolled
  const links = [...publicLinks, signedIn ? { to: '/profile', label: 'Profile' } : { to: '/login', label: 'Login' }]
  return (
    <header
      className={cx(
        'fixed inset-x-0 top-0 z-50 transition-[transform,background-color,backdrop-filter] duration-300',
        hidden ? '-translate-y-full' : 'translate-y-0',
        solid ? 'bg-page/85 backdrop-blur-md' : 'bg-transparent',
      )}
    >
      <nav aria-label="Main" className="container-site flex h-20 items-center justify-between">
        <Logo />
        <ul className="flex items-center gap-12">
          {links.map((l) => (
            <li key={l.to}>
              <NavLink
                to={l.to}
                end={l.to === '/'}
                className={({ isActive }) =>
                  cx(
                    'relative py-2 text-[17px] font-light transition-colors',
                    "after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:origin-left after:bg-ink after:transition-transform after:duration-300",
                    isActive ? 'text-ink after:scale-x-100' : 'text-muted after:scale-x-0 hover:text-ink hover:after:scale-x-100',
                  )
                }
              >
                {l.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}

/** The same dark footer on every one of the 10 pages. */
export function Footer() {
  return (
    <footer className="bg-ink text-page">
      <div className="container-site py-12">
        <div className="flex items-start justify-between gap-8">
          <div>
            <p className="text-lg">7AM Run Club</p>
            <p className="mt-1 text-sm text-page/60">{tagline}</p>
          </div>
          <nav aria-label="Footer" className="flex items-center gap-7 text-[15px]">
            {publicLinks.map((l) => (
              <Link key={l.to} to={l.to} className="text-page/80 transition-colors hover:text-page">
                {l.label}
              </Link>
            ))}
            <a
              href={instagramUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="7AM Run Club on Instagram"
              className="text-page/80 transition-colors hover:text-page"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
              </svg>
            </a>
          </nav>
        </div>
        <div className="mt-10 border-t border-page/12 pt-6 text-xs text-page/40">© 2026 7AM Run Club</div>
      </div>
    </footer>
  )
}

const adminTabs = [
  { to: '/admin?tab=event', label: 'Event', match: (p: string, t: string | null) => p === '/admin' && t !== 'registrations' },
  { to: '/admin?tab=registrations', label: 'Registrations', match: (p: string, t: string | null) => p === '/admin' && t === 'registrations' },
  { to: '/admin/runners', label: 'Runners', match: (p: string) => p === '/admin/runners' },
  { to: '/admin/media', label: 'Media', match: (p: string) => p === '/admin/media' },
]

/** Same 80px white bar as the public nav, with an ADMIN chip and the admin tabs. */
export function AdminNav() {
  const navigate = useNavigate()
  const { pathname: path, search } = useLocation()
  const tab = new URLSearchParams(search).get('tab')
  return (
    <header className="fixed inset-x-0 top-0 z-50 bg-page/85 backdrop-blur-md">
      <nav aria-label="Admin" className="container-site flex h-20 items-center justify-between">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="rounded-full border border-line px-2.5 py-0.5 text-[11px] font-normal tracking-[0.15em]">ADMIN</span>
        </div>
        <ul className="flex items-center gap-12">
          {adminTabs.map((t) => {
            const active = t.match(path, tab)
            return (
              <li key={t.label}>
                <Link
                  to={t.to}
                  className={cx(
                    'relative py-2 text-[17px] font-light transition-colors',
                    "after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:origin-left after:bg-ink after:transition-transform after:duration-300",
                    active ? 'text-ink after:scale-x-100' : 'text-muted after:scale-x-0 hover:text-ink hover:after:scale-x-100',
                  )}
                >
                  {t.label}
                </Link>
              </li>
            )
          })}
        </ul>
        <button
          type="button"
          onClick={() => {
            signOut()
            navigate('/admin/login')
          }}
          className="text-[15px] text-muted transition-colors hover:text-ink"
        >
          Log out
        </button>
      </nav>
    </header>
  )
}
