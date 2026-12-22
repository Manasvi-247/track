'use client'

import { useEffect } from 'react'
import Lenis from 'lenis'

/**
 * Weighted, inertial scrolling.
 *
 * The wheel eases towards its target rather than snapping to a new offset,
 * which takes the steps out of mouse-wheel scrolling without the page
 * drifting on after you stop. Disabled outright when the OS asks for reduced motion,
 * since smooth-scroll hijacking is a common motion-sickness trigger.
 */
export function useSmoothScroll(enabled = true) {
  useEffect(() => {
    if (!enabled) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const lenis = new Lenis({
      // Each frame closes about an eighth of the gap to the target: responsive
      // on the first tick of the wheel, then a short glide, rather than a
      // fixed-length ease that keeps moving after you have stopped.
      lerp: 0.12,
      smoothWheel: true,
      wheelMultiplier: 1,
      // Touch keeps the device's own momentum, which already feels native.
      syncTouch: false,
    })

    let frame = requestAnimationFrame(function raf(time: number) {
      lenis.raf(time)
      frame = requestAnimationFrame(raf)
    })

    // Let in-page anchors ride the same easing.
    const onAnchorClick = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest('a[href^="#"]')
      if (!link) return
      const id = link.getAttribute('href')
      if (!id || id === '#') return
      const target = document.querySelector(id)
      if (!target) return
      e.preventDefault()
      lenis.scrollTo(target as HTMLElement, { offset: -80 })
    }
    document.addEventListener('click', onAnchorClick)

    return () => {
      document.removeEventListener('click', onAnchorClick)
      cancelAnimationFrame(frame)
      lenis.destroy()
    }
  }, [enabled])
}
