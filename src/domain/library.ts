import type { Note, Resource, ResourceKind, ResourceStatus } from '@/lib/types'

/**
 * Library search and ordering.
 *
 * One search box covers titles, tags and note bodies, because a half-remembered
 * phrase from inside a note is usually all you have to go on.
 */

export interface LibraryFilter {
  search?: string
  kind?: ResourceKind
  status?: ResourceStatus
  tag?: string
}

const norm = (s: string) => s.toLowerCase().trim()

export function matchesResource(resource: Resource, filter: LibraryFilter): boolean {
  if (resource.deletedAt) return false
  if (filter.kind && resource.kind !== filter.kind) return false
  if (filter.status && resource.status !== filter.status) return false
  if (filter.tag && !resource.tags.some((t) => norm(t) === norm(filter.tag!))) return false

  const needle = filter.search ? norm(filter.search) : ''
  if (!needle) return true
  const hay = [resource.title, resource.notes ?? '', resource.url ?? '', ...resource.tags]
    .join(' ')
    .toLowerCase()
  return hay.includes(needle)
}

export function matchesNote(note: Note, filter: LibraryFilter): boolean {
  if (note.deletedAt) return false
  if (filter.tag && !note.tags.some((t) => norm(t) === norm(filter.tag!))) return false

  const needle = filter.search ? norm(filter.search) : ''
  if (!needle) return true
  // The body is searched too — a phrase from inside a note is often the only
  // thing you remember about it.
  return [note.title, note.body, ...note.tags].join(' ').toLowerCase().includes(needle)
}

export function filterResources(resources: Resource[], filter: LibraryFilter): Resource[] {
  return resources
    .filter((r) => matchesResource(r, filter))
    .sort((a, b) => {
      // Unfinished work first — the library is a queue, not an archive.
      const rank = { 'in-progress': 0, 'to-consume': 1, done: 2 } as const
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status]
      return b.createdAt.localeCompare(a.createdAt)
    })
}

export function filterNotes(notes: Note[], filter: LibraryFilter): Note[] {
  return notes
    .filter((n) => matchesNote(n, filter))
    .sort((a, b) => {
      // Pinned notes lead, then most recently touched.
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return b.updatedAt.localeCompare(a.updatedAt)
    })
}

/** Every tag in use, with counts, most used first. */
export function tagCloud(resources: Resource[], notes: Note[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>()
  const add = (tags: string[]) => {
    for (const raw of tags) {
      const tag = raw.trim()
      if (!tag) continue
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }
  resources.filter((r) => !r.deletedAt).forEach((r) => add(r.tags))
  notes.filter((n) => !n.deletedAt).forEach((n) => add(n.tags))

  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

/**
 * First meaningful line of a note body, as plain text.
 *
 * Strips inline marks as well as the leading ones — dropping only the prefix
 * left previews like "NF** — atomic values" where a bold run had started
 * inside a numbered item.
 */
export function noteExcerpt(body: string, max = 140): string {
  const plain = (line: string) =>
    line
      // leading list markers, heading hashes and quote carets
      .replace(/^[#>\s]*/, '')
      .replace(/^(?:[-*+]|\d+\.)\s+/, '')
      // inline emphasis, code and link syntax
      .replace(/\*\*([^*]*)\*\*/g, '$1')
      .replace(/\*([^*]*)\*/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      // any stray marks left over from an unbalanced run
      .replace(/[*`_]/g, '')
      .trim()

  const line = body.split('\n').map(plain).find((l) => l.length > 0)
  if (!line) return ''
  return line.length > max ? `${line.slice(0, max).trimEnd()}…` : line
}

export const RESOURCE_KIND_LABELS: Record<ResourceKind, string> = {
  video: 'Video',
  article: 'Article',
  book: 'Book',
  course: 'Course',
  playlist: 'Playlist',
  pdf: 'PDF',
  other: 'Other',
}

export const RESOURCE_STATUS_LABELS: Record<ResourceStatus, string> = {
  'to-consume': 'To read',
  'in-progress': 'In progress',
  done: 'Done',
}

export const KIND_TONE: Record<ResourceKind, string> = {
  video: 'bg-pink-soft text-pink-soft-fg',
  article: 'bg-primary-soft text-primary-soft-fg',
  book: 'bg-success-soft text-success-soft-fg',
  course: 'bg-info-soft text-info-soft-fg',
  playlist: 'bg-warn-soft text-warn-soft-fg',
  pdf: 'bg-danger-soft text-danger-soft-fg',
  other: 'bg-surface-2 text-muted',
}

export const STATUS_TONE: Record<ResourceStatus, string> = {
  'to-consume': 'bg-surface-2 text-muted',
  'in-progress': 'bg-warn-soft text-warn-soft-fg',
  done: 'bg-success-soft text-success-soft-fg',
}

/** Splits a comma or space separated tag input into clean tags. */
export function parseTags(input: string): string[] {
  return [
    ...new Set(
      input
        .split(/[,\n]/)
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean),
    ),
  ]
}

/** A hostname, for showing where a link goes without the full URL. */
export function linkHost(url: string | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}
