import { useSyncExternalStore } from 'react'

/**
 * Light / dark theme. Light is the default; a choice made with the nav switch is remembered on
 * this device. index.html applies the saved theme before first paint (same key), so there's no
 * light flash on reload; this keeps <html data-theme> and the browser bar colour in step after that.
 */
export type Theme = 'light' | 'dark'

const KEY = '7am-theme'
// The page colour of each theme (index.css), for <meta name="theme-color">.
const BAR = { light: '#ffffff', dark: '#121212' } as const

const listeners = new Set<() => void>()

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme])
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // Private mode or blocked storage: the theme still applies until the page is closed.
  }
  listeners.forEach((l) => l())
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    getTheme,
    () => 'light',
  )
}
