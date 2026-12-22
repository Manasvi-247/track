'use client'

import { useSmoothScroll } from '@/hooks/useSmoothScroll'
import { Nav } from '@/components/landing/Nav'
import { Hero } from '@/components/landing/Hero'
import { Showcase } from '@/components/landing/Showcase'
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
 * The hero states the promise, a bento grid of working cards shows the app,
 * and the rest of the page proves the claim. Light inertial scrolling smooths
 * the wheel without taking the page away from you.
 */
export default function LandingPage() {
  useSmoothScroll()

  return (
    <div className="relative min-h-dvh bg-background">
      <Nav />

      <Hero />
      <Showcase />
      <Analytics />
      <NumberedSteps />
      <BigWord />
      <StatRows />
      <FinalCta />
      <Footer />
    </div>
  )
}

