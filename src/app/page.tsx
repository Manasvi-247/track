'use client'

import { useSmoothScroll } from '@/hooks/useSmoothScroll'
import { Nav } from '@/components/landing/Nav'
import { Hero } from '@/components/landing/Hero'
import { PinnedShowcase } from '@/components/landing/PinnedShowcase'
import { Analytics } from '@/components/landing/Analytics'
import {
  BigWord,
  FinalCta,
  Footer,
  NumberedSteps,
  StatRows,
} from '@/components/landing/Sections'

/**
 * The front door.
 *
 * Reads as a sequence rather than a stack of blocks: the hero states the
 * promise, the showcase grows to full bleed under the scroll, then a panel
 * slides up over it and the rest of the page proves the claim. Inertial
 * scrolling ties the whole thing to the wheel.
 */
export default function LandingPage() {
  useSmoothScroll()

  return (
    <div className="relative min-h-dvh bg-background">
      <Nav />

      {/* Hero sits on a plain ground — the colour arrives with the showcase. */}
      <Hero />

      <PinnedShowcase />

      {/* Slides up over the full-bleed showcase. */}
      <div className="stack-panel -mt-[30px]">
        <Analytics />
        <NumberedSteps />
        <BigWord />
        <StatRows />
        <FinalCta />
        <Footer />
      </div>
    </div>
  )
}

