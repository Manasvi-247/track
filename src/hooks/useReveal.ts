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
