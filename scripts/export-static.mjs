// Static HTML snapshot of the public pages, for SketchXFlow's "Import code"
// (it reads plain HTML + CSS + pictures and cannot run the React app).
//
//   npm run export:static
//
// Builds the site, serves it with `vite preview`, renders every public route in
// headless Chromium and writes sketchxflow-export/: one .html per page, styles.css,
// images/. Pages are captured logged out, exactly as a visitor sees them.
//
// Static HTML cannot check a login, so the pages behind one (Registration, Profile,
// Admin event, Admin media) are NOT exported: links to them point at the login page
// the live site would redirect to, so the preview never shows them to a visitor.
//
// Chromium: set CHROME_PATH, or it uses the newest browser Playwright has cached.

import { execSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const ROOT = new URL('..', import.meta.url).pathname
const DIST = join(ROOT, 'dist')
const OUT = join(ROOT, 'sketchxflow-export')
const PORT = 4179
const BASE = `http://localhost:${PORT}`

// route → output file. Names are flat so every link is a sibling file.
const PAGES = [
  ['/', 'index.html'],
  ['/gallery', 'gallery.html'],
  ['/login', 'login.html'],
  ['/forgot-password', 'forgot-password.html'],
  ['/signup', 'signup.html'],
  ['/admin/login', 'admin-login.html'],
]
// Guarded routes → where App.tsx's RequireRunner / RequireAdmin send a logged-out visitor.
const GUARDED = [
  ['/register', 'login.html'],
  ['/profile', 'login.html'],
  ['/admin', 'admin-login.html'],
  ['/admin/media', 'admin-login.html'],
]
const FILE_FOR = new Map([...PAGES, ...GUARDED])

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const cache = join(homedir(), 'Library/Caches/ms-playwright')
  const dirs = existsSync(cache) ? readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : []
  for (const d of dirs) {
    for (const app of ['chrome-mac-arm64/Google Chrome for Testing.app', 'chrome-mac/Chromium.app']) {
      const bin = join(cache, d, app, 'Contents/MacOS', app.endsWith('Chromium.app') ? 'Chromium' : 'Google Chrome for Testing')
      if (existsSync(bin)) return bin
    }
  }
  throw new Error('No Chromium found. Set CHROME_PATH or run `npx playwright install chromium`.')
}

/** "/gallery" → "gallery.html", "/#upcoming" → "index.html#upcoming", "/register" → "login.html". */
function localHref(href) {
  if (!href.startsWith('/') || href.startsWith('//')) return href
  const [pathAndQuery, hash] = href.split('#')
  const path = pathAndQuery.split('?')[0]
  if (FILE_FOR.has(path)) return FILE_FOR.get(path) + (hash ? `#${hash}` : '')
  return href.slice(1) // a file such as /images/x.jpg or /favicon.svg
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(BASE)).ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error('vite preview did not start')
}

execSync('npm run build', { cwd: ROOT, stdio: 'inherit' })

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

// Everything Vite copied from public/ (images, favicon) goes across as-is.
for (const entry of readdirSync(DIST)) {
  if (entry !== 'assets' && entry !== 'index.html') cpSync(join(DIST, entry), join(OUT, entry), { recursive: true })
}
const cssFiles = readdirSync(join(DIST, 'assets')).filter((f) => f.endsWith('.css'))
const css = cssFiles.map((f) => readFileSync(join(DIST, 'assets', f), 'utf8')).join('\n')
writeFileSync(join(OUT, 'styles.css'), css.replace(/url\((['"]?)\/(?!\/)/g, 'url($1'))

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' })
const browser = await chromium.launch({ executablePath: chromePath() })

try {
  await waitForServer()
  // A fresh context has no stored Supabase session, so every page renders logged out.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })

  for (const [route, file] of PAGES) {
    const page = await context.newPage()
    await page.goto(BASE + route, { waitUntil: 'networkidle' })
    await page.waitForTimeout(600) // carousels and fetched event data settle
    const landed = new URL(page.url()).pathname
    if (landed !== route) throw new Error(`${route} redirected to ${landed}`)

    // Bring every <Reveal> into view so its count-ups (e.g. "60 runners") start, then
    // wait out their 1.2s animation; otherwise they are captured at 0 or mid-count.
    // 'instant' because index.css sets scroll-behavior: smooth.
    await page.evaluate(async () => {
      for (const el of document.querySelectorAll('[style*="animation-delay"]')) {
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
        await new Promise((r) => setTimeout(r, 250)) // shorter and the observers miss it
      }
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
    await page.waitForTimeout(1600)

    const html = await page.evaluate(() => {
      // A static file should show the settled state, not replay entrance animations.
      // <Reveal> is the only thing with an inline animation-delay; it sits at opacity-0
      // until scrolled into view. Carousel slides and hover controls stay as they are.
      document.querySelectorAll('[style*="animation-delay"], .animate-rise, .animate-kenburns').forEach((el) => {
        el.classList.remove('animate-rise', 'animate-kenburns')
        if (el.style.animationDelay) el.classList.remove('opacity-0')
        el.style.removeProperty('animation-delay')
        if (!el.getAttribute('style')) el.removeAttribute('style')
      })
      document.querySelectorAll('script').forEach((s) => s.remove())
      document.querySelectorAll('link[rel="stylesheet"][href^="/assets/"]').forEach((l) => l.remove())
      document.querySelectorAll('link[rel="modulepreload"]').forEach((l) => l.remove())
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = 'styles.css'
      document.head.appendChild(link)
      return '<!doctype html>\n' + document.documentElement.outerHTML
    })

    const out = html
      .replace(/(href|src|poster)="([^"]*)"/g, (_, attr, v) => `${attr}="${localHref(v)}"`)
      .replace(/srcset="([^"]*)"/g, (_, v) => `srcset="${v.replace(/(^|,\s*)\/(?!\/)/g, '$1')}"`)
      .replace(/url\((&quot;|['"])?\/(?!\/)/g, (_, q) => `url(${q ?? ''}`)
    writeFileSync(join(OUT, file), out)
    console.log(`✓ ${route.padEnd(17)} → ${file}`)
    await page.close()
  }
} finally {
  await browser.close()
  server.kill()
}

console.log(`\nWrote ${PAGES.length} pages to sketchxflow-export/`)
