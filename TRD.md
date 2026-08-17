# Trackr — Technical Requirements Document

**Version:** 1.0 · **Date:** 2026-08-16 · **Owner:** Manasvi
**Status:** Approved feature set (see §2); ready for implementation.

---

## 1. Product overview

Trackr is a personal study & schedule tracking web app. One place to:

- Plan **tasks** on daily / weekly / monthly horizons
- Keep **spreadsheet-style trackers** (LeetCode, Take U Forward, courses, …) with charts
- Run a **focus timer** that logs every session
- Log **distractions** during sessions
- Set **goals** with a time period and watch progress
- Keep a **library** of resources and notes

Single-user, local-first, private. No login required. Modern UI with light (lavender / light green / sky blue) and dark themes.

---

## 2. Scope

### In scope (v1)

| Area | Features |
|---|---|
| Core | Tasks (type, status, priority, recurrence), trackers, focus timer + session log, distraction log, goals, library |
| Motivation | Streak heatmap (GitHub-style), gamification (XP, levels, badges) |
| Planning | Calendar/timeline view (day + week), spaced revision queue, routine templates |
| Utilities | JSON/CSV export & import, browser notifications |
| UX | Landing page, dashboard, light/dark themes, responsive layout, keyboard-friendly |

### Explicitly out of scope (v1 — revisit later)

- Cloud sync backend & accounts (architecture is sync-ready; see §4)
- Weekly auto-review report, personal records/milestones
- Pomodoro cycles (plain start/stop timer in v1; timer model leaves room for it)
- Mood/energy check-ins, ambient sounds
- Mobile native app, collaboration/sharing

---

## 3. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **React 18 + Vite + TypeScript** | Fast dev loop, no server needed for a local-first app |
| Routing | React Router | Simple SPA routes |
| State | **Zustand** (UI state) + repository layer (persistent data) | Minimal boilerplate; keeps persistence concerns out of components |
| Persistence | **IndexedDB via Dexie.js** | Structured queries, indexes, large data OK; localStorage only for theme/settings |
| Styling | **Tailwind CSS** + CSS custom properties for theme tokens | Token-driven light/dark theming |
| Charts | **Recharts** | Line/bar/area/pie cover all v1 charts; theme-aware via tokens |
| Dates | date-fns | Recurrence math, week/month grouping |
| Icons | lucide-react | Consistent modern icon set |
| PWA | vite-plugin-pwa | Installable, offline, enables notifications |
| Testing | Vitest + React Testing Library | Unit tests for recurrence, streaks, XP, spaced-revision scheduling |

No backend in v1. Deployable as a static site (Vercel/Netlify/GitHub Pages).

---

## 4. Architecture (local-first, sync-ready)

**Rule: components never touch Dexie directly.** All reads/writes go through a repository interface so a sync backend can be added later without rewriting features.

```
UI (React components)
   ↓ hooks (useTasks, useSessions, …)
Domain services (recurrence, streaks, XP, revision scheduler)
   ↓
Repository interface  ←— the swap point for future sync
   ↓
LocalRepository (Dexie/IndexedDB)      [v1]
SyncedRepository (local + remote)      [future]
```

Sync-readiness requirements baked into v1:

1. **IDs:** UUIDv7 everywhere (globally unique, time-sortable — safe to merge later).
2. **Timestamps:** every entity carries `createdAt` / `updatedAt` (ISO 8601 UTC).
3. **Soft deletes:** `deletedAt` instead of hard delete; purge on export/compaction.
4. **Mutations funnel through repository methods** (no ad-hoc writes), so a change-log/outbox can be added later.
5. **Schema versioning:** Dexie migrations + a `schemaVersion` stamp in exports.

---

## 5. Data model

All entities: `id`, `createdAt`, `updatedAt`, `deletedAt?`.

### TaskCategory
```
name, tone: primary|success|info|warn|pink|danger|neutral, builtIn, order
```
Seeded on first run with DSA, Reading, Homework, Essay, Exam prep, Project and Other. **Users can add their own categories** from the Tasks page, and rename or recolour any of them; built-ins can be edited but not deleted (tasks would be orphaned). The tone drives the category's chip colour and its row tint in lists.

### Task
```
title, notes?
categoryId → TaskCategory
status: 'todo' | 'in-progress' | 'done' | 'skipped'
priority: 'low' | 'medium' | 'high' | 'urgent'
horizon: 'daily' | 'weekly' | 'monthly'
dueDate?, scheduledDate?, scheduledTime?      // drives calendar placement
recurrence?: { freq: daily|weekly|monthly, interval, byWeekday?, until? }
routineTemplateId?                             // set when spawned by a template
goalId?, estimatedMinutes?, completedAt?
```
Recurring tasks are stored as one template task; concrete **occurrences** are materialized per day with completion state kept in a `TaskCompletion` table (`taskId + date → status`), so "done today" doesn't touch other days.

### Task detail (issue-tracker style)

Clicking a task opens a detail panel. The task itself gains `ref` (`TRK-42`, allocated from a counter inside a transaction and never reused), `description` (markdown), `parentTaskId` and `labels[]`. Three tables hang off it:

```
TaskComment    taskId, body (markdown), editedAt?
TaskAttachment taskId, name, mimeType, size, storageKey
TaskActivity   taskId, kind, at, from?, to?   // created | status | priority |
                                              // category | scheduled |
                                              // commented | attached | renamed
```

Every property edit writes immediately and appends a `TaskActivity` row, so the feed is a true account rather than a summary.

**Attachment bytes sit behind an `AttachmentStore` interface.** The local implementation keeps Blobs in their own IndexedDB table keyed by `storageKey`; a remote implementation would upload to object storage and return a key, with no calling code changing. This is the seam for multi-device sync — chosen over building a backend now because comments, files and refs need no server for a single user, and every free hosting tier has caveats (projects that pause when idle, cold starts, egress caps) that a local store simply doesn't.

### Tracker & TrackerEntry (spreadsheet-style)
```
Tracker:  name, icon, color,
          columns: [{ id, name, kind: number|text|checkbox|select|date|duration|url,
                      options?, aggregate?: sum|avg|count|max }]
TrackerEntry: trackerId, date, values: { [columnId]: value }
```
Presets offered at creation: **LeetCode** (problem, difficulty, topic, time taken, solved ✓, link), **Take U Forward** (step/section, lecture, done ✓, notes), **Custom** (blank). Rendered as an editable grid: inline edit, tab between cells, add-row at bottom, sort/filter by column.

### FocusSession
```
startedAt, endedAt?, durationSec (computed on stop)
label?           // what was studied
taskId?, trackerId?, goalId?     // optional links
```
One active session max. Active session survives reload (persisted on start, finalized on stop).

### Distraction
```
sessionId?       // null = logged outside a session
at, reason: phone|social|people|snack|daydream|other, note?
```
Logged via a one-tap panel visible while the timer runs, and from a global quick-add.

### Goal
```
title, description?
period: { start, end }           // any time period
metric: { kind: 'tasks-completed' | 'focus-minutes' | 'tracker-column-sum' | 'manual',
          target: number, trackerId?, columnId? }
currentValue                     // computed for auto metrics, editable for manual
status: active | achieved | missed | archived
```
Example: "300 LeetCode problems by Dec 31" → tracker-column-sum over the LeetCode tracker's solved column.

### RoutineTemplate
```
name, isActive
items: [{ title, type, priority, estimatedMinutes?, time?, weekdays: [0-6] }]
```
An idempotent daily job materializes today's tasks from active templates (marked with `routineTemplateId + date` to prevent duplicates).

### RevisionItem (spaced repetition)
```
title, sourceUrl?, trackerEntryId?, resourceId?
intervals: [1, 3, 7, 21] (days, configurable)
stage, nextDueDate, history: [{ date, result: 'easy'|'ok'|'again' }]
```
Review outcomes: `easy` → skip a stage, `ok` → next stage, `again` → back to stage 0. Anything can be sent to revision: a tracker row (e.g. a hard LeetCode problem), a library resource, or free text.

### Resource & Note (Library)
```
Resource: title, url?, kind: video|article|book|course|playlist|pdf|other,
          tags[], status: to-consume|in-progress|done, rating?, notes?
Note:     title, body (markdown), tags[], pinned, linkedResourceId?
```

### Gamification
```
XpEvent:  at, amount, reason, refId?          // append-only ledger
Badge:    key, earnedAt                        // definitions live in code
Settings: theme, xp config, revision intervals, notification prefs, dayStartHour
```

---

## 6. Features — behavior specs

### 6.1 Dashboard (home)
- **Today panel:** today's tasks (from schedule + routines), check off inline.
- **Timer card:** start/stop + live elapsed; today's total focus time.
- **Revision queue:** count due today, one-click start reviewing.
- **Streak heatmap** (last 12 months) + current/longest streak.
- **Level card:** level, XP progress bar, latest badge.
- **Goal snapshots:** progress bars for active goals.

### 6.2 Tasks
- List view grouped by horizon (Today / This Week / This Month) with filters: type, status, priority, goal.
- Quick-add bar with natural defaults (today, medium priority, todo).
- Recurrence editor (daily / weekly with weekday picker / monthly).
- Bulk actions: complete, reschedule, delete (soft).

### 6.3 Calendar
- **Day and week views** (v1; month = stretch). Hour grid.
- Shows scheduled tasks and completed focus sessions (as filled blocks — a visual record of where time actually went vs planned).
- Drag to reschedule a task; drag-create a scheduled task on an empty slot.

### 6.4 Focus timer
- Global timer accessible from every page (persistent bottom-right widget).
- Start with optional label / task / tracker link → stop → session saved to log.
- Distraction quick-log while running (adds to log without stopping timer).
- Sessions page: filterable log table + charts (see 6.8).
- Notification when a session crosses user-set target lengths (optional).

### 6.5 Trackers
- Create from preset or custom columns; rename/reorder/add columns later.
- Grid entry UX (spreadsheet feel): inline edit, keyboard navigation, add row.
- Per-tracker charts auto-derived from column kinds: entries over time, sum/avg of numeric columns, breakdown by select columns (e.g. LeetCode by difficulty).
- "Send row to revision" action on any tracker row.

### 6.6 Goals
- Create with period + metric (auto-computed kinds update live).
- Progress bar with pace indicator: on-track / behind, based on time elapsed vs progress.
- End-of-period: mark achieved/missed (auto-suggested), archive.

### 6.7 Library
- Two tabs: **Resources** (link cards with kind, tags, status, rating) and **Notes** (markdown editor with preview, tags, pin).
- Full-text search across titles, tags, note bodies.
- "Send to revision" on any resource.

### 6.8 Charts & insights (Insights page + embedded charts)
- Focus minutes per day/week (bar), rolling 7-day average (line).
- Focus time by hour-of-day (find your golden hours).
- Task completion rate by week; breakdown by type and priority.
- Distraction frequency by reason and by hour (pie + bar).
- Per-tracker charts (6.5). All charts respect the active theme.

### 6.9 Streaks & heatmap
- A day counts toward the streak if it has ≥1 completed task **or** ≥N focus minutes (N configurable, default 25).
- Heatmap intensity = focus minutes + completions, bucketed into 5 levels.
- Day boundary respects `dayStartHour` (default 4 AM — late-night study counts as "today").

### 6.10 Gamification
- XP: task completed (by priority: 5/10/15/25), focus time (1 XP / 5 min), revision review (5), tracker entry (2), daily streak bonus (10).
- Level curve: `xpForLevel(n) = 100 · n^1.5` (rounded). Level-up toast + confetti.
- Badges (defined in code, evaluated on relevant events): first session, 7/30/100-day streak, 100 LeetCode rows, 10 h in a week, night owl / early bird, revision × 50, all-routine-done day, …
- All XP in an append-only ledger → totals are auditable and recomputable.

### 6.11 Spaced revision
- Daily queue sorted by due date; review UI shows the item + link back to source.
- Buttons: **Again / OK / Easy** (see §5 RevisionItem).
- Overdue items don't pile into guilt: queue caps at a soft daily limit (default 20), oldest first.

### 6.12 Notifications (Web Notifications API)
- Opt-in per category: task reminders (at scheduled time), revision queue (daily digest at chosen hour), timer running > X min ("still focused?").
- Delivered via the PWA service worker where supported; graceful no-op if permission denied.

### 6.13 Export / import
- **Export:** single JSON file (all tables + schemaVersion) — the canonical backup; plus per-tracker CSV for spreadsheet analysis.
- **Import:** JSON restore with schema-version check and merge-or-replace choice.
- Reminder nudge if no backup exported in 30 days (data lives in the browser).

### 6.14 Landing page
Route `/` for first-time visitors (app lives at `/app/*`; returning users with data skip straight to the dashboard):
- Hero: name + one-liner ("Plan it. Track it. Actually do it.") with an animated lavender→blue→green gradient on the key phrase; CTA **Open the app** — no signup.
- Ambient animated color blobs (lavender / sky blue / green, blurred) drifting behind the hero; staggered fade-up reveal of hero content on load. All motion respects `prefers-reduced-motion`.
- **Live demo column** in the hero: a working focus timer (really counts) and a checkable 3-task list that awards +10 XP per task with a floating XP animation and progress bar — the product demos itself before the visitor ever opens the app.
- Feature strip: timer, trackers, streaks/goals cards with hover lift + per-color glow.
- Privacy note: "Your data never leaves your device."
- Theme toggle in the nav is functional on the landing page itself (animated knob, flips the whole page's palette).

---

## 7. Design system

### 7.1 Personality
Modern, soft, calm. Rounded corners (12–16 px), generous whitespace, subtle shadows in light / subtle borders in dark. Micro-interactions: checkbox spring, timer pulse, level-up confetti. No visual noise — data is the hero.

### 7.2 Color tokens

Implemented as CSS custom properties on `:root` / `[data-theme="dark"]`; Tailwind consumes tokens. Theme choice: system default + manual toggle, persisted.

**Light — lavender / light green / sky blue**

| Token | Value | Use |
|---|---|---|
| `--bg` | `#FAF9FE` (lavender-tinted white) | App background |
| `--surface` | `#FFFFFF` | Cards |
| `--surface-2` | `#F3F1FB` (soft lavender) | Hovers, wells, table stripes |
| `--primary` | `#8B7FD4` (lavender) | Buttons, links, active nav, focus ring |
| `--accent-green` | `#A8DDB5` / text `#3E7C51` | Success, done states, streak/heatmap scale |
| `--accent-blue` | `#A5D8F3` / text `#2C6E93` | Info, timer, calendar blocks |
| `--warn` | `#F1C878` | Behind-pace, medium priority |
| `--danger` | `#E58A8A` | Urgent, destructive |
| `--text` / `--text-muted` | `#2A2438` / `#6E6787` | Copy |
| `--border` | `#E6E2F4` | Hairlines |

**Dark**

| Token | Value | Use |
|---|---|---|
| `--bg` | `#131120` (deep indigo-charcoal) | App background |
| `--surface` / `--surface-2` | `#1C1930` / `#262239` | Cards / wells |
| `--primary` | `#A99BF0` (brightened lavender) | Same roles |
| `--accent-green` | `#7FC38F` | Success/heatmap |
| `--accent-blue` | `#7CBEE8` | Info/timer |
| `--warn` / `--danger` | `#E0B15E` / `#E07C7C` | Same roles |
| `--text` / `--text-muted` | `#EDEAF7` / `#9A93B5` | Copy |
| `--border` | `#322D4A` | Hairlines |

Heatmap scale: 5 steps of the green accent per theme. Charts pull series colors from tokens (primary, blue, green, warn) so both themes stay coherent. All text/background pairs must pass WCAG AA (4.5:1).

### 7.3 Typography & layout
- Font: **Inter** (self-hosted); tabular numerals for timer and grids.
- Scale: 13 / 14 / 16 / 20 / 28 / 36. Base 14–16.
- Desktop: fixed left sidebar nav (Dashboard, Tasks, Calendar, Trackers, Goals, Revision, Library, Insights, Settings) + main column, max-width ~1200 px.
- Mobile: bottom tab bar (Dashboard, Tasks, Timer, Trackers, More).
- Timer widget floats bottom-right on all app pages.

---

## 8. Non-functional requirements

- **Performance:** initial JS < 250 KB gz (charts lazy-loaded per route); grid smooth at 5k+ tracker rows (virtualized).
- **Offline:** full functionality offline (PWA); no network calls in v1.
- **Data safety:** soft deletes, export reminder, import validation. IndexedDB persisted-storage request to reduce eviction risk.
- **Accessibility:** keyboard operable throughout, visible focus states, AA contrast, reduced-motion respect.
- **Correctness:** unit tests for recurrence materialization, streak math (incl. `dayStartHour`), XP ledger, revision scheduling, import/export round-trip.

---

## 9. Build plan

| Phase | Deliverable |
|---|---|
| **1. Foundation** | Vite + TS + Tailwind + tokens/theming, routing, Dexie schema, repository layer, app shell (sidebar, theme toggle), landing page |
| **2. Tasks & timer** | Task CRUD + recurrence + horizons, focus timer + session log, distraction log |
| **3. Trackers** | Tracker builder, presets, grid entry UX, per-tracker charts |
| **4. Planning** | Calendar day/week view + drag, routine templates, goals |
| **5. Motivation** | Streak heatmap, XP/levels/badges, Insights page |
| **6. Utilities & polish** | Revision queue, notifications, export/import, PWA, empty states, a11y pass, mobile layout |

Each phase ends with the app in a usable state.

---

## 10. Key risks

| Risk | Mitigation |
|---|---|
| Browser data loss (site data cleared) | Persisted-storage request, export reminders, one-click JSON backup |
| Recurrence/occurrence edge cases | Materialize-per-day model + unit tests, no in-place mutation of series |
| Timer left running / tab killed | Session persisted at start; on reload offer "still going / stop at last activity" |
| Scope creep | §2 out-of-scope list is binding for v1 |
