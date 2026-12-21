import { repo } from '@/lib/repo'
import { uuidv7 } from '@/lib/id'
import type { AccentTone, World } from '@/lib/types'
import { problemRows, worldColumns, type DraftDay } from './worlds'

const CHUNK = 200

/**
 * Creates a world and everything it ties together: a problem tracker with one
 * row per planned problem, a goal counting the solved ones, and the plan.
 *
 * The tracker and goal are ordinary ones on purpose, so the Trackers and Goals
 * pages, insights and backups all see them without knowing worlds exist.
 */
export async function createWorld(input: {
  name: string
  tone: AccentTone
  days: DraftDay[]
  onProgress?: (done: number, total: number) => void
}): Promise<World> {
  const { name, tone, days } = input
  if (days.length === 0) throw new Error('The plan has no days.')
  const start = days[0].date
  const end = days[days.length - 1].date

  const cols = worldColumns(uuidv7)
  const tracker = await repo.trackers.create({
    name: `${name} · problems`,
    color: tone === 'neutral' || tone === 'pink' ? 'primary' : tone,
    columns: cols.columns,
  })

  const rows = problemRows(days, cols.problemColumnId, cols.solvedColumnId)
  for (let i = 0; i < rows.length; i += CHUNK) {
    await repo.trackerEntries.createMany(
      rows.slice(i, i + CHUNK).map((r) => ({ ...r, trackerId: tracker.id })),
    )
    input.onProgress?.(Math.min(i + CHUNK, rows.length), rows.length)
  }

  const goal =
    rows.length > 0
      ? await repo.goals.create({
          title: `${name}: solve ${rows.length} problems`,
          start,
          end,
          metric: {
            kind: 'tracker-column-sum',
            target: rows.length,
            trackerId: tracker.id,
            columnId: cols.solvedColumnId,
          },
          status: 'active',
        })
      : null

  return repo.worlds.create({
    name,
    tone,
    start,
    end,
    trackerId: tracker.id,
    problemColumnId: cols.problemColumnId,
    solvedColumnId: cols.solvedColumnId,
    goalId: goal?.id ?? null,
    days: days.map(({ problems: _problems, ...d }) => ({ ...d, id: uuidv7() })),
    archived: false,
  })
}

/**
 * Removes a world. Its tracker and goal go with it unless asked to stay,
 * since without the world they are a list of problems nobody planned.
 */
export async function deleteWorld(world: World, keepData: boolean): Promise<void> {
  await repo.worlds.remove(world.id)
  if (keepData) return
  await repo.trackers.remove(world.trackerId)
  if (world.goalId) await repo.goals.remove(world.goalId)
}
