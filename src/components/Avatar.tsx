'use client'

/**
 * Initials avatar.
 *
 * The gradient is derived from the name, so the same person keeps the same
 * colours across sessions without anything being stored.
 */
const PAIRS: [string, string][] = [
  ['var(--primary)', 'var(--info)'],
  ['var(--pink)', 'var(--warn)'],
  ['var(--success)', 'var(--primary)'],
  ['var(--warn)', 'var(--pink)'],
  ['var(--info)', 'var(--success)'],
]

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '🙂'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

export function Avatar({
  name,
  size = 44,
  ring = false,
}: {
  name: string
  size?: number
  ring?: boolean
}) {
  const [from, to] = PAIRS[hash(name) % PAIRS.length]
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold tracking-tight ${
        ring ? 'ring-2 ring-surface' : ''
      }`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: `linear-gradient(135deg, ${from}, ${to})`,
        color: 'var(--text)',
      }}
    >
      {initials(name)}
    </span>
  )
}
