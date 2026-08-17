import { repo } from '@/lib/repo'
import { BUILTIN_CATEGORIES, type AccentTone, type ID, type TaskCategory } from '@/lib/types'

/** Stable id for a built-in, so seeding twice is a no-op rather than a duplicate. */
const builtinId = (name: string) => `builtin:${name.toLowerCase().replace(/\s+/g, '-')}`

/**
 * Categories are ordinary rows seeded on first run, so the built-in set is a
 * starting point rather than a ceiling — users add their own from the Tasks
 * page and recolour or rename any of them.
 *
 * Seeding is idempotent in two independent ways: the ids are derived from the
 * names rather than generated, and the insert happens inside a transaction
 * that first checks what is already there. Either alone would be enough for
 * the common case; together they also survive two tabs starting at once.
 */
export async function ensureCategories(): Promise<void> {
  await repo.taskCategories.seedMissing(
    BUILTIN_CATEGORIES.map((c, i) => ({
      id: builtinId(c.name),
      name: c.name,
      tone: c.tone,
      builtIn: true,
      order: i,
      archived: false,
    })),
  )
  await dedupeCategories()
}

/**
 * Removes duplicate categories left by an earlier non-atomic seed.
 *
 * Keeps the oldest of each name and re-points nothing — tasks referencing a
 * removed twin fall back to "Uncategorised" via resolveCategory, and the user
 * can re-assign them. Cheap enough to run at every startup and a no-op once
 * the data is clean.
 */
async function dedupeCategories(): Promise<void> {
  const all = await repo.taskCategories.all()
  const byName = new Map<string, TaskCategory[]>()
  for (const c of all) {
    const key = c.name.trim().toLowerCase()
    byName.set(key, [...(byName.get(key) ?? []), c])
  }

  const doomed: TaskCategory[] = []
  for (const group of byName.values()) {
    if (group.length < 2) continue
    // Prefer the stable built-in id, then the oldest row.
    const keep =
      group.find((c) => c.id.startsWith('builtin:')) ??
      [...group].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
    doomed.push(...group.filter((c) => c.id !== keep.id))
  }

  await Promise.all(doomed.map((c) => repo.taskCategories.remove(c.id)))
}

/** Chip classes per tone — background tint plus ink that reads on it. */
export const TONE_CHIP: Record<AccentTone, string> = {
  primary: 'bg-primary-soft text-primary-soft-fg',
  success: 'bg-success-soft text-success-soft-fg',
  info: 'bg-info-soft text-info-soft-fg',
  warn: 'bg-warn-soft text-warn-soft-fg',
  pink: 'bg-pink-soft text-pink-soft-fg',
  danger: 'bg-danger-soft text-danger-soft-fg',
  neutral: 'bg-surface-2 text-muted',
}

/** The raw accent, for row tints and swatches. */
export const TONE_VAR: Record<AccentTone, string> = {
  primary: 'var(--primary)',
  success: 'var(--success)',
  info: 'var(--info)',
  warn: 'var(--warn)',
  pink: 'var(--pink)',
  danger: 'var(--danger)',
  neutral: 'var(--muted)',
}

export type CategoryMap = Map<ID, TaskCategory>

export function categoryMap(categories: TaskCategory[]): CategoryMap {
  return new Map(categories.map((c) => [c.id, c]))
}

/**
 * A category that always resolves.
 *
 * A task whose category was archived or removed still has to render, so
 * lookups fall back to a neutral placeholder rather than crashing the row.
 */
export function resolveCategory(map: CategoryMap, id: ID | undefined): TaskCategory {
  const found = id ? map.get(id) : undefined
  if (found) return found
  return {
    id: id ?? 'unknown',
    createdAt: '',
    updatedAt: '',
    name: 'Uncategorised',
    tone: 'neutral',
    builtIn: false,
    order: 999,
    archived: false,
  }
}

export function sortCategories(categories: TaskCategory[]): TaskCategory[] {
  return [...categories].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
}

/** Next free slot at the end of the list. */
export function nextOrder(categories: TaskCategory[]): number {
  return categories.reduce((max, c) => Math.max(max, c.order), -1) + 1
}
