'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Reveal-on-scroll.
 *
 * Fires once and then stops observing — content that re-animates every time it
 * re-enters the viewport reads as a gimmick rather than an entrance.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(threshold = 0.18) {
  const ref = useRef<T | null>(null)
  // Anyone who asked for reduced motion gets the content immediately.
  const [shown, setShown] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  useEffect(() => {
    const el = ref.current
    if (!el || shown) return

    if (!('IntersectionObserver' in window)) {
      setShown(true)
      return
    }

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true)
          io.disconnect()
        }
      },
      { threshold, rootMargin: '0px 0px -8% 0px' },
    )
    io.observe(el)

    /*
     * Fail open. An entrance animation must never be the reason content is
     * unreadable: if the observer hasn't fired by now — background tab,
     * throttled callbacks, a browser quirk — just show it.
     */
    const failsafe = window.setTimeout(() => setShown(true), 2500)

    return () => {
      window.clearTimeout(failsafe)
      io.disconnect()
    }
  }, [threshold, shown])

  return { ref, shown }
}

/**
 * Progress of an element through the viewport, 0 → 1.
 *
 * 0 when the element's top hits the bottom of the screen, 1 once it has been
 * scrolled fully past. Drives the pinned zoom.
 */
export function useScrollProgress<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    /*
     * Updated straight from the scroll event rather than inside rAF. One rect
     * read per event is cheap, and it keeps the visual locked to the wheel in
     * environments where rAF is throttled or paused (background tabs, some
     * embedded webviews) — where an rAF-driven version simply freezes.
     */
    const update = () => {
      const rect = el.getBoundingClientRect()
      const total = rect.height - window.innerHeight
      if (total <= 0) {
        setProgress(rect.top <= 0 ? 1 : 0)
        return
      }
      setProgress(Math.min(1, Math.max(0, -rect.top / total)))
    }

    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  return { ref, progress }
}
