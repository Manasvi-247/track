'use client'

import { useEffect, useRef } from 'react'
import { Check } from 'lucide-react'
import { PriorityIcon } from '@/components/PriorityIcon'

/*
 * Pieces of the real app floating around the closing card: a ticked task, a
 * running focus timer, a plan day, the revision queue and an XP pop. They use
 * the app's own surfaces, chips and icons, so they read as the product rather
 * than as decoration, and they follow light and dark like the app does.
 */

const piece = 'pointer-events-none absolute hidden text-left rounded-[14px] border border-border bg-surface shadow-lift'

/** One floating piece: placed, tilted, and bobbing on its own offset. */
function Float({
  className,
  tilt,
  delay,
  wide = false,
  children,
}: {
  className: string
  tilt: number
  delay: number
  /** Only on wide screens: up top, the heading wraps and needs the room below 1024px. */
  wide?: boolean
  children: React.ReactNode
}) {
  return (
    <div
      aria-hidden
      className={`${piece} ${wide ? 'lg:block' : 'md:block'} animate-bob motion-reduce:animate-none ${className}`}
      style={{ ['--tilt' as string]: `${tilt}deg`, animationDelay: `${delay}s`, transform: `rotate(${tilt}deg)` }}
    >
      {children}
    </div>
  )
}

export function FloatingAppPieces() {
  return (
    <>
      {/* A task, ticked, as it looks in Tasks. */}
      <Float className="left-8 top-8 w-[230px] px-3 py-2.5" tilt={-4} delay={0} wide>
        <div className="flex items-center gap-2 text-[12px]">
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] bg-success">
            <Check size={10} strokeWidth={3} color="var(--success-fg)" />
          </span>
          <span className="tnum text-[10.5px] font-medium text-muted">TRK-14</span>
          <span className="flex-1 truncate text-muted line-through">Two Sum</span>
          <span className="chip bg-primary-soft text-primary-soft-fg">DSA</span>
          <PriorityIcon priority="high" size={13} />
        </div>
      </Float>

      {/* A plan day from a world. */}
      <Float className="right-8 top-10 w-[210px] p-3" tilt={3} delay={1.2} wide>
        <div className="flex items-center gap-2">
          <span className="chip bg-warn-soft text-warn-soft-fg">Heavy</span>
          <span className="text-[11px] text-muted">Day 5 of 52</span>
        </div>
        <div className="mt-1.5 text-[12.5px] font-semibold text-foreground">Binary search on answers</div>
        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full w-[30%] rounded-full bg-primary" />
          </div>
          <span className="tnum text-[10.5px] text-muted">3/10</span>
        </div>
      </Float>

      {/* The focus timer, running. */}
      <Float className="bottom-10 left-12 px-3.5 py-2" tilt={2} delay={2.1}>
        <div className="flex items-center gap-2 text-[12px] font-semibold text-foreground">
          <span className="h-2 w-2 animate-softPulse rounded-full bg-info motion-reduce:animate-none" />
          Focus
          <span className="tnum font-normal text-muted">18:42</span>
        </div>
      </Float>

      {/* The revision queue. */}
      <Float className="bottom-8 right-10 w-[190px] px-3 py-2.5" tilt={-3} delay={0.6}>
        <div className="card-label">Revision</div>
        <div className="mt-1 flex items-center justify-between text-[12.5px] text-foreground">
          3 due today
          <span className="chip bg-info-soft text-info-soft-fg">1·3·7</span>
        </div>
      </Float>

      {/* The XP a finished task earns. */}
      <Float className="left-[30%] top-[18%] border-0 bg-transparent shadow-none" tilt={-8} delay={1.7} wide>
        <span className="chip bg-success text-success-fg shadow-lift">+10 XP</span>
      </Float>
    </>
  )
}

/**
 * A heading whose letters lift and grow as the cursor passes over them, and
 * settle back when it leaves.
 *
 * The letters are moved by writing their transforms directly, once per frame,
 * so hovering never re-renders React. Words stay unbroken (each is a
 * no-wrap group) so the line still wraps where it did. Touch screens have no
 * hover, and reduced motion turns the effect off.
 */
export function PopHeading({ text, className = '' }: { text: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const letters = Array.from(el.querySelectorAll<HTMLSpanElement>('[data-letter]'))
    let frame = 0
    let pointer: { x: number; y: number } | null = null

    const paint = () => {
      frame = 0
      for (const letter of letters) {
        if (!pointer) {
          letter.style.transform = ''
          continue
        }
        const r = letter.getBoundingClientRect()
        const dx = pointer.x - (r.left + r.width / 2)
        const dy = pointer.y - (r.top + r.height / 2)
        // Full lift right under the cursor, fading out over ~110px.
        const pull = Math.max(0, 1 - Math.hypot(dx, dy * 1.4) / 110)
        const ease = pull * pull * (3 - 2 * pull)
        letter.style.transform = ease
          ? `translateY(${(-12 * ease).toFixed(2)}px) scale(${(1 + 0.22 * ease).toFixed(3)})`
          : ''
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint)
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointer = { x: e.clientX, y: e.clientY }
      schedule()
    }
    const onLeave = () => {
      pointer = null
      schedule()
    }

    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    return () => {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
      cancelAnimationFrame(frame)
    }
  }, [])

  const words = text.split(' ')
  return (
    <h2 ref={ref} className={className} aria-label={text}>
      {words.map((word, w) => (
        <span key={w} aria-hidden>
          <span className="inline-block whitespace-nowrap">
            {Array.from(word).map((ch, i) => (
              <span
                key={i}
                data-letter
                className="inline-block transition-transform duration-200 ease-out will-change-transform"
              >
                {ch}
              </span>
            ))}
          </span>
          {w < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </h2>
  )
}
