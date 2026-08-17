'use client'

import { useReveal } from '@/hooks/useReveal'

/** Fades and lifts its children in the first time they reach the viewport. */
export function Reveal({
  children,
  delay = 0,
  className = '',
  as: Tag = 'div',
}: {
  children: React.ReactNode
  /** Seconds. Stagger siblings by passing increasing values. */
  delay?: number
  className?: string
  as?: 'div' | 'section' | 'header' | 'li' | 'p' | 'h2'
}) {
  const { ref, shown } = useReveal<HTMLDivElement>()
  return (
    <Tag
      ref={ref as never}
      className={`reveal ${shown ? 'is-visible' : ''} ${className}`}
      style={{ transitionDelay: `${delay}s` }}
    >
      {children}
    </Tag>
  )
}

/**
 * Reveals a word one character at a time, left to right.
 *
 * Each glyph is its own inline-block so the stagger reads as the word writing
 * itself rather than a block of text fading in. Spaces are preserved with a
 * non-breaking space so the layout doesn't collapse.
 */
export function SplitText({
  text,
  className = '',
  /** Seconds between consecutive characters. */
  stagger = 0.035,
  delay = 0,
}: {
  text: string
  className?: string
  stagger?: number
  delay?: number
}) {
  const { ref, shown } = useReveal<HTMLSpanElement>(0.3)
  return (
    <span ref={ref} className={className} aria-label={text}>
      {Array.from(text).map((ch, i) => (
        <span
          key={`${ch}-${i}`}
          aria-hidden
          className={`char ${shown ? 'is-visible' : ''}`}
          style={{ transitionDelay: `${delay + i * stagger}s` }}
        >
          {ch === ' ' ? ' ' : ch}
        </span>
      ))}
    </span>
  )
}

/** A label that drops in from above and settles with a slight overshoot. */
export function DropIn({
  children,
  delay = 0,
  rotate = 0,
  className = '',
  style,
}: {
  children: React.ReactNode
  delay?: number
  rotate?: number
  className?: string
  style?: React.CSSProperties
}) {
  const { ref, shown } = useReveal<HTMLSpanElement>(0.3)
  return (
    <span
      ref={ref}
      className={`drop-in ${shown ? 'is-visible' : ''} ${className}`}
      style={{ ...style, transitionDelay: `${delay}s`, ['--pop-rot' as string]: `${rotate}deg` }}
    >
      {children}
    </span>
  )
}

/** A decorative object that springs in — used to punctuate the big words. */
export function Popper({
  children,
  delay = 0,
  rotate = -12,
  className = '',
  style,
}: {
  children: React.ReactNode
  delay?: number
  rotate?: number
  className?: string
  style?: React.CSSProperties
}) {
  const { ref, shown } = useReveal<HTMLSpanElement>(0.4)
  return (
    <span
      ref={ref}
      aria-hidden
      className={`popper ${shown ? 'is-visible' : ''} ${className}`}
      style={{ ...style, transitionDelay: `${delay}s`, ['--pop-rot' as string]: `${rotate}deg` }}
    >
      {children}
    </span>
  )
}
