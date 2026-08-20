'use client'

import { Fragment, type ReactNode } from 'react'

/**
 * A small markdown renderer.
 *
 * Builds React elements rather than an HTML string, so a note can never inject
 * markup — no dangerouslySetInnerHTML, and therefore no sanitiser to keep
 * correct. Covers the subset that actually gets used when taking study notes;
 * anything else falls through as plain text rather than breaking the page.
 */

/** Inline: `code`, **bold**, *italic*, [links](url). */
function inline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = []
  // Ordered so that code wins over emphasis — backticks should be literal.
  const pattern = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\[[^\]]+\]\([^)]+\))/g

  let last = 0
  let match: RegExpExecArray | null
  let i = 0

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) out.push(text.slice(last, match.index))
    const token = match[0]
    const key = `${keyPrefix}-i${i++}`

    if (token.startsWith('`')) {
      out.push(
        <code key={key} className="rounded bg-surface-2 px-1 py-px font-mono text-[0.9em]">
          {token.slice(1, -1)}
        </code>,
      )
    } else if (token.startsWith('**')) {
      out.push(
        <strong key={key} className="font-semibold">
          {token.slice(2, -2)}
        </strong>,
      )
    } else if (token.startsWith('*')) {
      out.push(<em key={key}>{token.slice(1, -1)}</em>)
    } else {
      const label = token.slice(1, token.indexOf(']'))
      const href = token.slice(token.indexOf('(') + 1, -1)
      const safe = /^(https?:|mailto:)/i.test(href)
      out.push(
        safe ? (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-soft-fg underline decoration-dotted"
          >
            {label}
          </a>
        ) : (
          // Anything that isn't clearly a web link stays inert — a note is not
          // a place to be running javascript: urls from.
          <span key={key}>{label}</span>
        ),
      )
    }
    last = match.index + token.length
  }

  if (last < text.length) out.push(text.slice(last))
  return out
}

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (!line.trim()) {
      i++
      continue
    }

    // Fenced code
    if (line.trimStart().startsWith('```')) {
      const body: string[] = []
      i++
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) body.push(lines[i++])
      i++ // closing fence
      blocks.push(
        <pre
          key={`c${i}`}
          className="overflow-x-auto rounded-[10px] bg-surface-2 p-3 font-mono text-[12px] leading-relaxed"
        >
          <code>{body.join('\n')}</code>
        </pre>,
      )
      continue
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(line)
    if (heading) {
      const depth = heading[1].length
      const size = ['text-[19px]', 'text-[16.5px]', 'text-[14.5px]', 'text-[13px]'][depth - 1]
      blocks.push(
        <p key={`h${i}`} className={`${size} mt-1 font-semibold tracking-[-0.01em]`}>
          {inline(heading[2], `h${i}`)}
        </p>,
      )
      i++
      continue
    }

    if (/^>\s?/.test(line)) {
      const body: string[] = []
      while (i < lines.length && /^>\s?/.test(lines[i])) body.push(lines[i++].replace(/^>\s?/, ''))
      blocks.push(
        <blockquote
          key={`q${i}`}
          className="border-l-2 border-primary pl-3 text-muted"
        >
          {inline(body.join(' '), `q${i}`)}
        </blockquote>,
      )
      continue
    }

    const bullet = /^\s*[-*]\s+/
    const numbered = /^\s*\d+\.\s+/
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line)
      const items: string[] = []
      const test = ordered ? numbered : bullet
      while (i < lines.length && test.test(lines[i])) items.push(lines[i++].replace(test, ''))
      const List = ordered ? 'ol' : 'ul'
      blocks.push(
        <List
          key={`l${i}`}
          className={`ml-4 space-y-1 ${ordered ? 'list-decimal' : 'list-disc'}`}
        >
          {items.map((item, n) => (
            <li key={n}>{inline(item, `l${i}-${n}`)}</li>
          ))}
        </List>,
      )
      continue
    }

    // Everything else is a paragraph, joining soft-wrapped lines.
    const para: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4})\s/.test(lines[i]) &&
      !bullet.test(lines[i]) &&
      !numbered.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !lines[i].trimStart().startsWith('```')
    ) {
      para.push(lines[i++])
    }
    blocks.push(<p key={`p${i}`}>{inline(para.join(' '), `p${i}`)}</p>)
  }

  if (blocks.length === 0) {
    return <p className="text-[13px] italic text-muted">Nothing written yet.</p>
  }

  return (
    <div className="space-y-2.5 text-[13px] leading-relaxed">
      {blocks.map((b, n) => (
        <Fragment key={n}>{b}</Fragment>
      ))}
    </div>
  )
}
