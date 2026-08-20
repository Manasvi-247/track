import { describe, expect, it } from 'vitest'
import {
  filterNotes,
  filterResources,
  linkHost,
  matchesNote,
  noteExcerpt,
  parseTags,
  tagCloud,
} from './library'
import type { Note, Resource } from '@/lib/types'

const resource = (over: Partial<Resource> = {}): Resource => ({
  id: Math.random().toString(36).slice(2),
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
  title: 'Graph algorithms',
  kind: 'article',
  tags: ['dsa'],
  status: 'to-consume',
  ...over,
})

const note = (over: Partial<Note> = {}): Note => ({
  id: Math.random().toString(36).slice(2),
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
  title: 'Dijkstra',
  body: 'Relax every edge, greedily, using a priority queue.',
  tags: ['graphs'],
  pinned: false,
  ...over,
})

describe('resource filtering', () => {
  it('searches titles, tags, urls and notes together', () => {
    const rs = [
      resource({ title: 'Graph algorithms' }),
      resource({ title: 'SQL joins', tags: ['databases'] }),
      resource({ title: 'Random', notes: 'covers priority queues' }),
      resource({ title: 'Video', url: 'https://youtube.com/watch?v=heaps' }),
    ]
    expect(filterResources(rs, { search: 'graph' })).toHaveLength(1)
    expect(filterResources(rs, { search: 'databases' })).toHaveLength(1)
    expect(filterResources(rs, { search: 'priority' })).toHaveLength(1)
    expect(filterResources(rs, { search: 'youtube' })).toHaveLength(1)
  })

  it('narrows by kind, status and tag', () => {
    const rs = [
      resource({ kind: 'video', status: 'done', tags: ['dsa'] }),
      resource({ kind: 'book', status: 'to-consume', tags: ['os'] }),
    ]
    expect(filterResources(rs, { kind: 'video' })).toHaveLength(1)
    expect(filterResources(rs, { status: 'to-consume' })).toHaveLength(1)
    expect(filterResources(rs, { tag: 'OS' })).toHaveLength(1)
  })

  it('puts unfinished work first', () => {
    const rs = [
      resource({ title: 'finished', status: 'done' }),
      resource({ title: 'started', status: 'in-progress' }),
      resource({ title: 'queued', status: 'to-consume' }),
    ]
    expect(filterResources(rs, {}).map((r) => r.title)).toEqual(['started', 'queued', 'finished'])
  })

  it('hides soft-deleted rows', () => {
    expect(filterResources([resource({ deletedAt: '2026-08-02' })], {})).toHaveLength(0)
  })
})

describe('note filtering', () => {
  it('searches the body, not just the title', () => {
    expect(matchesNote(note(), { search: 'priority queue' })).toBe(true)
    expect(matchesNote(note(), { search: 'quicksort' })).toBe(false)
  })

  it('floats pinned notes above recent ones', () => {
    const ns = [
      note({ title: 'recent', updatedAt: '2026-09-01T00:00:00.000Z' }),
      note({ title: 'pinned', pinned: true, updatedAt: '2026-01-01T00:00:00.000Z' }),
    ]
    expect(filterNotes(ns, {}).map((n) => n.title)).toEqual(['pinned', 'recent'])
  })
})

describe('tags', () => {
  it('counts usage across both kinds and ranks by frequency', () => {
    const cloud = tagCloud(
      [resource({ tags: ['dsa', 'graphs'] }), resource({ tags: ['dsa'] })],
      [note({ tags: ['dsa'] })],
    )
    expect(cloud[0]).toEqual({ tag: 'dsa', count: 3 })
  })

  it('parses a messy tag input', () => {
    expect(parseTags(' dsa, #graphs ,, dsa\nos ')).toEqual(['dsa', 'graphs', 'os'])
  })
})

describe('presentation helpers', () => {
  it('takes the first meaningful line, stripping its markdown marks', () => {
    expect(noteExcerpt('# Heading\n\nthen the body')).toBe('Heading')
    expect(noteExcerpt('- a bullet first')).toBe('a bullet first')
    expect(noteExcerpt('> a quote')).toBe('a quote')
    expect(noteExcerpt('\n\n   \nafter some blank lines')).toBe('after some blank lines')
    expect(noteExcerpt('')).toBe('')
  })

  it('strips inline marks, not just the leading ones', () => {
    // A bold run starting inside a numbered item used to leave "NF** — ..."
    expect(noteExcerpt('1. **1NF** — atomic values only')).toBe('1NF — atomic values only')
    expect(noteExcerpt('use a `priority queue` here')).toBe('use a priority queue here')
    expect(noteExcerpt('see [the docs](https://x.com) now')).toBe('see the docs now')
    expect(noteExcerpt('*emphasис* kept plain')).toBe('emphasис kept plain')
  })

  it('truncates a long excerpt', () => {
    expect(noteExcerpt('x'.repeat(200), 20).endsWith('…')).toBe(true)
  })

  it('shows a bare hostname, and copes with a broken url', () => {
    expect(linkHost('https://www.youtube.com/watch?v=1')).toBe('youtube.com')
    expect(linkHost('not a url')).toBeNull()
    expect(linkHost(undefined)).toBeNull()
  })
})
