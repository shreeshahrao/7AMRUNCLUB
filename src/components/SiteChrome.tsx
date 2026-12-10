import { useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { signOut } from '../lib/auth'
import { useScrollDirection } from '../lib/hooks'
import { useSession } from '../lib/session'
import { setTheme, useTheme } from '../lib/theme'
import { instagramUrl, tagline } from '../data/site'
import { cx } from './ui'

export function Logo({ size = 46, light = false }: { size?: number; light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-3" aria-label="7AM Run Club home">
      <img src="/brand/logo-badge.svg" width={size} height={size} alt="" />
      <span
        className={cx(
          'font-display text-[16px] font-semibold tracking-[0.08em] transition-colors md:text-[17px]',
          light ? 'text-chalk drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]' : 'text-ink',
        )}
      >
        7AMRUNCLUB
      </span>
    </Link>
  )
}

const publicLinks = [
  { to: '/', label: 'Home' },
  { to: '/register', label: 'Register' },
  { to: '/gallery', label: 'Gallery' },
]

/** Three-line / X button that opens the menu on phones (hidden from md up). */
function MenuButton({ open, onClick, light = false }: { open: boolean; onClick: () => void; light?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={open ? 'Close menu' : 'Open menu'}
      className={cx('-mr-2 flex h-11 w-11 items-center justify-center rounded-full md:hidden', light ? 'text-chalk' : 'text-ink')}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
      </svg>
    </button>
  )
}

/**
 * Light / dark switch: a pill with a sliding knob (sun in light, moon in dark). Shown in the nav
 * once signed in; the choice is remembered on this device (src/lib/theme.ts).
 */
export function ThemeSwitch({ light = false }: { light?: boolean }) {
  const dark = useTheme() === 'dark'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      // 44px tall tap area around the 28px pill.
      className="flex h-11 items-center"
    >
      <span
        className={cx(
          'relative inline-flex h-7 w-[52px] items-center rounded-full border transition-colors duration-300',
          light ? 'border-chalk/60 bg-chalk/15' : 'border-line bg-pill',
        )}
      >
        <span
          className={cx(
            'absolute left-[3px] flex h-[22px] w-[22px] items-center justify-center rounded-full shadow-sm transition-transform duration-300 ease-out-soft',
            light ? 'bg-chalk text-night' : 'bg-ink text-page',
            dark && 'translate-x-6',
          )}
        >
          {dark ? (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
            </svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
              <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
            </svg>
          )}
        </span>
      </span>
    </button>
  )
}

const mobileLinkClass = (active: boolean) =>
  cx('block border-b border-line py-4 text-[19px] font-light last:border-b-0', active ? 'text-ink' : 'text-muted')

/** 80px public nav. Over the Home hero it starts transparent; it hides on scroll down. */
export function Nav({ overHero = false }: { overHero?: boolean }) {
  const { hidden, scrolled } = useScrollDirection()
  const session = useSession()
  const signedIn = !!session
  const [open, setOpen] = useState(false)
  const solid = !overHero || scrolled || open
  // Admins get their dashboard here; the runner Profile page isn't theirs.
  const account = !session
    ? { to: '/login', label: 'Login' }
    : session.role === 'admin'
      ? { to: '/admin', label: 'Admin' }
      : { to: '/profile', label: 'Profile' }
  const links = [...publicLinks, account]
  return (
    <header
      className={cx(
        'fixed inset-x-0 top-0 z-50 transition-[transform,background-color,backdrop-filter] duration-300',
        hidden && !open ? '-translate-y-full' : 'translate-y-0',
        solid ? 'bg-page/95 backdrop-blur-md' : 'bg-transparent',
      )}
    >
      <nav aria-label="Main" className="container-site flex h-16 items-center justify-between md:h-20">
        {/* Over the Home photo (before scrolling) everything is white and semibold so it reads on the image. */}
        <Logo light={!solid} />
        {/* Right side: links (desktop) or menu button (phones), with the dark-mode switch at the far
            right once signed in (left of the menu button on phones). */}
        <div className="flex items-center gap-2 sm:gap-4 md:gap-10">
          <ul className="hidden items-center gap-12 md:flex">
            {links.map((l) => (
              <li key={l.to}>
                <NavLink
                  to={l.to}
                  end={l.to === '/'}
                  className={({ isActive }) =>
                    cx(
                      'relative py-2 text-[17px] transition-colors',
                      'after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:origin-left after:transition-transform after:duration-300',
                      solid
                        ? cx('font-light after:bg-ink', isActive ? 'text-ink' : 'text-muted hover:text-ink')
                        : 'font-semibold text-chalk drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] after:bg-chalk',
                      isActive ? 'after:scale-x-100' : 'after:scale-x-0 hover:after:scale-x-100',
                    )
                  }
                >
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
          {signedIn && <ThemeSwitch light={!solid} />}
          <MenuButton open={open} onClick={() => setOpen((o) => !o)} light={!solid} />
        </div>
      </nav>
      {open && (
        <ul className="container-site border-t border-line bg-page pb-4 shadow-[0_12px_24px_rgba(0,0,0,0.08)] md:hidden">
          {links.map((l) => (
            <li key={l.to}>
              <NavLink to={l.to} end={l.to === '/'} onClick={() => setOpen(false)} className={({ isActive }) => mobileLinkClass(isActive)}>
                {l.label}
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </header>
  )
}

/** The same dark footer on every one of the 10 pages (night stays dark in dark mode too). */
export function Footer() {
  return (
    <footer className="bg-night text-chalk dark:border-t dark:border-line">
      <div className="container-site py-12">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between md:gap-8">
          <div>
            <p className="text-lg">7AM Run Club</p>
            <p className="mt-1 text-sm text-chalk/60">{tagline}</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-7 gap-y-3 text-[15px]">
            {publicLinks.map((l) => (
              <Link key={l.to} to={l.to} className="text-chalk/80 transition-colors hover:text-chalk">
                {l.label}
              </Link>
            ))}
            <a
              href={instagramUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="7AM Run Club on Instagram"
              className="text-chalk/80 transition-colors hover:text-chalk"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
              </svg>
            </a>
          </nav>
        </div>
        <div className="mt-10 border-t border-chalk/12 pt-6 text-xs text-chalk/40">© 2026 7AM Run Club</div>
      </div>
    </footer>
  )
}

const adminTabs = [
  { to: '/admin?tab=event', label: 'Event', match: (p: string, t: string | null) => p === '/admin' && t !== 'registrations' },
  { to: '/admin?tab=registrations', label: 'Registrations', match: (p: string, t: string | null) => p === '/admin' && t === 'registrations' },
  { to: '/admin/runners', label: 'Runners', match: (p: string) => p === '/admin/runners' },
  { to: '/admin/media', label: 'Media', match: (p: string) => p === '/admin/media' },
  { to: '/admin/analytics', label: 'Analytics', match: (p: string) => p === '/admin/analytics' },
]

/** Same 80px white bar as the public nav, with an ADMIN chip and the admin tabs. */
export function AdminNav() {
  const navigate = useNavigate()
  const { pathname: path, search } = useLocation()
  const tab = new URLSearchParams(search).get('tab')
  const [open, setOpen] = useState(false)
  const logOut = () => {
    signOut()
    navigate('/')
  }
  return (
    <header className="fixed inset-x-0 top-0 z-50 bg-page/95 backdrop-blur-md">
      <nav aria-label="Admin" className="container-site flex h-16 items-center justify-between md:h-20">
        <div className="flex items-center gap-3">
          <Logo />
          {/* Hidden on the narrowest phones (under 400px) so the menu button still fits. */}
          <span className="hidden rounded-full border border-line px-2.5 py-0.5 text-[11px] font-normal tracking-[0.15em] min-[400px]:inline-block">ADMIN</span>
        </div>
        <ul className="hidden items-center gap-12 md:flex">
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
        {/* Far right: Log out (desktop), the dark-mode switch, and the menu button (phones). */}
        <div className="flex items-center gap-2 sm:gap-4 md:gap-8">
          <button type="button" onClick={logOut} className="hidden text-[15px] text-muted transition-colors hover:text-ink md:block">
            Log out
          </button>
          <ThemeSwitch />
          <MenuButton open={open} onClick={() => setOpen((o) => !o)} />
        </div>
      </nav>
      {open && (
        <ul className="container-site border-t border-line bg-page pb-4 shadow-[0_12px_24px_rgba(0,0,0,0.08)] md:hidden">
          {adminTabs.map((t) => (
            <li key={t.label}>
              <Link to={t.to} onClick={() => setOpen(false)} className={mobileLinkClass(t.match(path, tab))}>
                {t.label}
              </Link>
            </li>
          ))}
          <li>
            <button type="button" onClick={logOut} className={cx(mobileLinkClass(false), 'w-full text-left')}>
              Log out
            </button>
          </li>
        </ul>
      )}
    </header>
  )
}
