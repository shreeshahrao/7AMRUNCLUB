import { useEffect, useRef, useState } from 'react'

/** True while the media query matches (e.g. "(max-width: 767px)" for phones); follows resizes. */
export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const update = () => setMatches(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [query])
  return matches
}

/** The shapes an event image may be shown at: a 9:16 story poster through to a 4:3 photo. */
export const RATIO_MIN = 9 / 16
export const RATIO_MAX = 4 / 3

/**
 * An image's own width/height once it has loaded, so a frame can take the shape of the poster
 * inside it instead of boxing a 9:16 or 3:4 image into a landscape one. Clamped to the shapes
 * above: anything wider than 4:3 still sits in a 4:3 frame. RATIO_MAX until it loads.
 */
export function useImageRatio(src: string | null | undefined) {
  const [ratio, setRatio] = useState(RATIO_MAX)
  useEffect(() => {
    if (!src) {
      setRatio(RATIO_MAX)
      return
    }
    let live = true
    loadImageRatio(src).then((r) => {
      if (live && r !== null) setRatio(Math.min(RATIO_MAX, Math.max(RATIO_MIN, r)))
    })
    return () => {
      live = false
    }
  }, [src])
  return ratio
}

/** An image's own width/height, unclamped; null if it can't be loaded. */
export function loadImageRatio(src: string): Promise<number | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : null)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** Ticks every second until `target`; returns the remaining time split into parts. */
export function useCountdown(target: Date) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const ms = Math.max(0, target.getTime() - now)
  const days = Math.floor(ms / 86_400_000)
  const hours = Math.floor((ms % 86_400_000) / 3_600_000)
  const minutes = Math.floor((ms % 3_600_000) / 60_000)
  return { days, hours, minutes, done: ms === 0, label: `${days}d ${hours}h ${minutes}m` }
}

/** True once the element has scrolled 15% into view (used for the "rise" reveal). */
export function useInView<T extends Element>() {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || inView) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          io.disconnect()
        }
      },
      { threshold: 0.15 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [inView])
  return { ref, inView }
}

/** Nav behaviour from the reference site: hide on scroll down, show on scroll up. */
export function useScrollDirection() {
  const [hidden, setHidden] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      setScrolled(y > 24)
      setHidden(y > last && y > 120)
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return { hidden, scrolled }
}

/** Counts from 0 to `value` over `duration` ms once `start` is true. */
export function useCountUp(value: number, start: boolean, duration = 1200) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!start) return
    let raf = 0
    const t0 = performance.now()
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / duration)
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, start, duration])
  return n
}
