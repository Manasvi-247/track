# Trackr — guide for AI agents

You have been given a **base URL** and a **personal API token** for one
person's Trackr account, and asked to read or change their data. This guide is
the whole contract: endpoints, every table and its fields, and the rules the
app relies on. Follow it exactly. A wrong field name is silently dropped, and a
wrong value can break the app's views.

Throughout: `BASE` is the base URL (e.g. `https://example.app`, no trailing
slash) and `TOKEN` is the token (`trk_` + 43 characters).

```sh
export BASE=https://<their-app> TOKEN=trk_…
AUTH=(-H "Authorization: Bearer $TOKEN")
JSON=(-H 'content-type: application/json')
```

---

## 1. Quick start

1. **Check the token** before touching anything:

   ```sh
   curl -s "${AUTH[@]}" "$BASE/api/session"
   # {"signedIn":true,"id":"<userId>","via":"token"}
   ```

   `401 {"error":"Invalid or expired API token"}` means the token is wrong,
   revoked or expired. Stop and ask the person for a new one (Settings → API
   tokens).

2. **Read before you write.** `GET /api/data/<table>` returns every row,
   including soft-deleted ones. Ignore rows whose `deletedAt` is not `null`.

3. **Write with ids you choose.** The server never generates ids. Use a
   UUIDv7 (what the app uses) or any unique string (`crypto.randomUUID()` is
   fine). Choosing ids up front lets you reference a row (e.g. a tracker
   column) before it exists, and makes re-running a script safe.

### Formats

| what | format | example |
|---|---|---|
| calendar date (`date`, `start`, `end`, `dueDate`, `scheduledDate`, `nextDueDate`, …) | `YYYY-MM-DD`, the person's local day | `2027-01-04` |
| instant (`createdAt`, `updatedAt`, `deletedAt`, `completedAt`, `startedAt`, `endedAt`, `at`, `earnedAt`, `editedAt`) | ISO-8601 with time zone, UTC preferred | `2027-01-04T09:30:00.000Z` |
| time of day (`scheduledTime`, `dueTime`, routine `time`) | `HH:mm`, 24-hour | `18:30` |
| weekday numbers | `0` = Sunday … `6` = Saturday | |

All field names are **camelCase**, exactly as written in this guide. Unknown
fields are dropped without an error. `userId` is always taken from the token;
never send it.

Every table row has these common fields:

| field | type | notes |
|---|---|---|
| `id` | string | **required**, client-chosen, unique |
| `createdAt` | instant | defaults to now on insert |
| `updatedAt` | instant | defaults to now on insert; PATCH sets it to now |
| `deletedAt` | instant \| null | `null` = live. Set = soft-deleted (hidden by the app) |

---

## 2. Endpoints

### List — `GET /api/data/<table>`

Every row of the table for this account, **soft-deleted rows included**.
There is no filtering, paging or get-by-id: fetch the table and filter
client-side.

```sh
curl -s "${AUTH[@]}" "$BASE/api/data/trackers"
```

### Create / upsert — `POST /api/data/<table>`

Body: `{"rows": [ …rows… ], "mode"?: "seed"}`. Batch freely; chunks of up to a
few hundred rows are comfortable.

- **Default mode = upsert by id.** A new id is inserted; an id that already
  exists in this account is **overwritten** with the values sent. Response:
  `{"inserted": n, "skipped": m}`.
  - Always send **complete rows** to POST — every required field of the table
    must be present even when overwriting. For partial changes use PATCH.
  - A row that collides on a *secondary* unique rule (one `taskCompletions`
    row per task + date, one `dayMarks` row per date, one `badges` row per
    key, unique task `ref`) is skipped and counted in `skipped`, not an error.
  - An id that belongs to another account is never touched (counted as
    skipped).
  - Any other error (e.g. a missing required field) rolls back the **whole
    batch** and returns `409`/`500`.
- **`"mode": "seed"`** inserts only ids that are not already present and
  leaves existing rows untouched. Response: `{"inserted": n}`. Use it for
  "create if missing" runs.

```sh
curl -s "${AUTH[@]}" "${JSON[@]}" \
  -d '{"rows":[{"id":"…","name":"Reading log","color":"info","columns":[]}]}' \
  "$BASE/api/data/trackers"
```

### Update — `PATCH /api/data/<table>/<id>`

Body: any subset of fields. `id`, `userId` and `createdAt` are ignored;
`updatedAt` is set to now. Response `{"ok":true}`, or `404` if the id is not
in this account.

**JSON fields are replaced whole, not merged.** `values`, `columns`, `days`,
`metric`, `recurrence`, `history`, `tags`, `labels`, `items` — to change one
key inside them, GET the row, change the key locally, and PATCH the entire
object back.

```sh
curl -s -X PATCH "${AUTH[@]}" "${JSON[@]}" -d '{"name":"Renamed"}' \
  "$BASE/api/data/trackers/$ID"
```

Restore a soft-deleted row with `{"deletedAt": null}`.

### Delete — `DELETE /api/data/<table>/<id>`

Soft delete by default: sets `deletedAt`, the app hides the row, and it can be
restored. `?hard=1` removes the row permanently — **never use it unless the
person explicitly asked for a permanent delete.** Response `{"ok":true}`
(also when nothing matched).

### Settings — `GET` / `PATCH /api/settings`

One object per account, not a table. `GET` returns it, or `null` if nothing
was ever saved (the app then uses the defaults below). `PATCH` accepts any of:

| field | type | default | meaning |
|---|---|---|---|
| `displayName` | string | `""` | name in the greeting |
| `theme` | `light` \| `dark` \| `system` | `system` | |
| `dayStartHour` | 0–23 | `4` | hour a new day begins (late-night study still counts as "today") |
| `streakMinMinutes` | number | `25` | focus minutes that alone keep a streak alive |
| `revisionIntervals` | number[] | `[1,3,7,21]` | spaced-revision ladder, in days |
| `revisionDailyLimit` | number | `20` | max revision cards per day |
| `notifications` | object | see below | **replaced whole** |
| `lastExportAt` | instant \| null | `null` | |

`notifications`: `{"taskReminders":true,"deadlineLeadMinutes":120,"revisionDigest":true,"revisionDigestTime":"09:00","longSessionNudge":false,"longSessionMinutes":90}`.

Only change settings when asked to.

### Task reference counter — `/api/counter/taskRef`

Every task needs a `ref` like `TRK-42`, unique per account.

- `POST` → `{"value": n}`: reserves the next number; use `TRK-<n>`.
- `POST {"count": k}` → `{"value": n, "first": f}`: reserves `k` numbers at
  once (`TRK-<f>` … `TRK-<n>`). Use this when creating many tasks, then send
  them in one `POST /api/data/tasks` — far faster than one request per task.
- `PUT {"value": n}` → raises the counter to at least `n` (never lowers it).
  If you invent your own `TRK-<n>` refs, `PUT` the highest `n` afterwards.

### Status codes

| code | meaning |
|---|---|
| `200` | ok |
| `401` | missing, invalid, revoked or expired token |
| `404` | unknown table or counter; row not found (PATCH) |
| `409` | constraint violation — a required field missing (`code` `23502`), a duplicate (`23505`). Body: `{"error","code"}` |
| `500` | anything else; body `{"error"}` |

The allowed tables are exactly those in section 3. Anything else is `404`.

---

## 3. Tables

Required fields are marked **req**. Everything else may be omitted or `null`.

### `tasks` — to-dos, one-off or recurring

| field | type | notes |
|---|---|---|
| `ref` | string **req** | `TRK-<n>`, unique per account — get `n` from `POST /api/counter/taskRef` |
| `title` | string **req** | |
| `categoryId` | string **req** | id of a `taskCategories` row |
| `status` | **req** `todo` \| `in-progress` \| `done` \| `skipped` | for one-off tasks only; see completions |
| `priority` | **req** `low` \| `medium` \| `high` \| `urgent` | |
| `horizon` | **req** `daily` \| `weekly` \| `monthly` | which planning list it belongs to |
| `description` | string | Markdown |
| `notes` | string | |
| `parentTaskId` | string | makes this a sub-task of that task |
| `labels` | string[] | |
| `dueDate` | date | |
| `scheduledDate` | date | the day it appears on Today/Calendar; for recurring tasks, the series start |
| `scheduledTime` | `HH:mm` | places it in the calendar's time grid |
| `estimatedMinutes` | number | |
| `recurrence` | object \| null | see below |
| `routineTemplateId` | string | set by routines; leave null |
| `goalId` | string | optional link to a goal |
| `completedAt` | instant | set when a one-off task is marked done |

`recurrence`: `{"freq":"daily"|"weekly"|"monthly","interval":1,"byWeekday":[1,3],"byMonthDay":15,"until":"2027-03-01"}`

- `interval`: every N days/weeks/months (≥ 1).
- `byWeekday` (weekly only): weekdays, 0 = Sunday. Defaults to the start
  date's weekday.
- `byMonthDay` (monthly only): day of month. Defaults to the start date's day.
- `until`: last date (inclusive), or null for no end.
- The series starts at `scheduledDate` (or the creation day if unset).

A task **without** `recurrence` appears only on its `scheduledDate`.

### `taskCompletions` — what happened to a task on a given day

| field | type | notes |
|---|---|---|
| `taskId` | string **req** | |
| `date` | date **req** | the occurrence date |
| `status` | **req** task status | |
| `completedAt` | instant | when status is `done` |

Unique per (`taskId`, `date`) — a second row for the same pair is skipped. To
change an existing occurrence, PATCH its row (find it with GET).

Completions are the source of truth for streaks and for `tasks-completed`
goals. **To mark a task done on a date:**

1. If a completion row for (`taskId`, `date`) exists — live or soft-deleted —
   PATCH it to `{"status":"done","completedAt":"<now>","deletedAt":null}`;
   otherwise POST a new one.
2. If the task has **no** `recurrence`, also PATCH the task:
   `{"status":"done","completedAt":"<now>"}`. (Recurring tasks keep their
   own `status` unchanged; only the occurrence changes.)

To un-mark, set `status` back to `todo` and `completedAt` to `null` in both
places. Use the task's `scheduledDate` as the date for one-off tasks.

### `taskCategories`

| field | type | notes |
|---|---|---|
| `name` | string **req** | |
| `tone` | **req** `primary` \| `success` \| `info` \| `warn` \| `pink` \| `danger` \| `neutral` | colour |
| `builtIn` | boolean | default `false`; never set to `true` |
| `order` | integer | sort order |
| `archived` | boolean | default `false` |

The app creates the built-ins (DSA, Reading, Homework, Essay, Exam prep,
Project, Other) on first sign-in. On the server their ids are per account
(`builtin:<userId>:dsa`, …), so **always look a category up by name** — never
hard-code an id. Never delete a built-in (archive it). Before creating a category, check by name
(case-insensitive) — the app removes duplicate names.

### `taskComments`, `taskAttachments`, `taskActivity` — task detail

- `taskComments`: `taskId` **req**, `body` **req** (Markdown), `editedAt`.
- `taskActivity`: the task's history — `taskId` **req**, `kind` **req**
  (`created` \| `status` \| `priority` \| `category` \| `scheduled` \|
  `commented` \| `attached` \| `renamed`), `at` instant **req**, `from`, `to`
  (display strings), `detail`. Optional for agents; adding a `created` line
  when you create a task is a nice touch.
- `taskAttachments`: metadata only (`taskId`, `name`, `mimeType`, `size`,
  `storageKey`); the bytes live in the browser. **Do not create attachments.**

### `trackers` — a spreadsheet-like log with typed columns

| field | type | notes |
|---|---|---|
| `name` | string **req** | |
| `color` | **req** `primary` \| `info` \| `success` \| `warn` \| `danger` | |
| `icon` | string | optional |
| `columns` | **req** `TrackerColumn[]` | may be `[]` |

`TrackerColumn`: `{"id":"<unique>","name":"Minutes","kind":"duration","aggregate":"sum","options":["…"]}`

| `kind` | cell value stored in `values` |
|---|---|
| `text` | string, or `null` |
| `number` | number, or `null` (null = not filled in; `0` is a real zero) |
| `checkbox` | `true` / `false` (blank = `false`) |
| `select` | one of the column's `options` strings, or `null` |
| `date` | `YYYY-MM-DD`, or `null` |
| `duration` | **minutes** as a number (`90` = 1h 30m), or `null` |
| `url` | string, or `null` |

`aggregate` (optional): `sum` \| `avg` \| `count` \| `max` — the summary shown
for that column. Use `count` for checkboxes, `sum` for number/duration.

Column ids must be unique within the tracker and must never change once
entries use them. To add a column, PATCH the full `columns` array with the new
column appended. To rename one, change only its `name`.

### `trackerEntries` — rows of a tracker

| field | type | notes |
|---|---|---|
| `trackerId` | string **req** | |
| `date` | date **req** | |
| `values` | object **req** | `{ "<columnId>": <cell value> }` |

`values` is keyed by **column id**, not column name. Missing keys read as
empty. PATCH replaces `values` whole — always send every key back.

### `goals`

| field | type | notes |
|---|---|---|
| `title` | string **req** | |
| `start`, `end` | date **req** | the window; only activity inside it counts |
| `metric` | object **req** | `{"kind","target","trackerId"?,"columnId"?}` |
| `status` | **req** `active` \| `achieved` \| `missed` \| `archived` | |
| `manualValue` | number | only for `manual` goals |
| `description` | string | |

Metric kinds — the value is **computed by the app** from other tables for
every kind except `manual`; never try to store progress for them:

| `metric.kind` | counts | needs |
|---|---|---|
| `tasks-completed` | `taskCompletions` with `status:"done"` dated in the window | |
| `focus-minutes` | minutes of finished `focusSessions` started in the window | |
| `tracker-entries` | live entries of one tracker dated in the window | `trackerId` |
| `tracker-column-sum` | sum of one column over those entries; a ticked checkbox counts 1 | `trackerId`, `columnId` |
| `manual` | `manualValue`, which you set directly | |

`target` is the number to reach. The app *suggests* `achieved`/`missed` but
never changes `status` on its own; only change it when asked.

### `revisionItems` — spaced repetition

| field | type | notes |
|---|---|---|
| `title` | string **req** | |
| `stage` | integer **req** | index into `settings.revisionIntervals`; new items start at `0` |
| `nextDueDate` | date **req** | when it is next due |
| `history` | **req** `{date, result}[]` | `result`: `again` \| `ok` \| `easy`; new items `[]` |
| `sourceUrl` | string | |
| `trackerEntryId`, `resourceId`, `noteId` | string | what it came from |

Ladder (default `[1,3,7,21]` days):

- **New item:** `stage: 0`, `nextDueDate = today + intervals[0]`, `history: []`.
- **Recording a review** on date D with result R: `again` → stage 0; `ok` →
  stage + 1; `easy` → stage + 2; capped at `intervals.length - 1`. Then
  `nextDueDate = D + intervals[newStage]`, and append `{date: D, result: R}`
  to `history` (PATCH the whole array).

An item is due when `nextDueDate <= today`.

### `notices` — deadlines

| field | type | notes |
|---|---|---|
| `title` | string **req** | |
| `kind` | **req** `test` \| `assignment` \| `form` \| `exam` \| `other` | |
| `category` | **req** `BITS` \| `SST` \| `Other` | which programme it belongs to |
| `dueDate` | date **req** | |
| `dueTime` | `HH:mm` | optional cut-off time |
| `notes` | string | |
| `done` | boolean | default `false` |
| `completedAt` | instant | set with `done: true`, null when undone |

### `focusSessions` and `distractions`

- `focusSessions`: `startedAt` instant **req**, `endedAt` instant (null while
  running), `durationSec` integer (default 0), `label`, `taskId`,
  `trackerId`, `goalId`. Only sessions with `endedAt` count.
- `distractions`: `at` instant **req**, `reason` **req** (`phone` \|
  `social` \| `people` \| `snack` \| `daydream` \| `other`), `note`,
  `sessionId`.

These are history from the focus timer. Only create them when asked to log
past study time.

### `resources` and `notes` — library

- `resources`: `title` **req**, `kind` **req** (`video` \| `article` \|
  `book` \| `course` \| `playlist` \| `pdf` \| `other`), `tags` string[]
  **req** (may be `[]`), `status` **req** (`to-consume` \| `in-progress` \|
  `done`), `url`, `rating` (1–5 or null), `notes`.
- `notes`: `title` **req**, `body` **req** (Markdown), `tags` string[]
  **req**, `pinned` boolean, `linkedResourceId`.

### `dayMarks` — excused days

`date` **req**, `kind` **req** (`office` \| `off` \| `sick` \| `travel`),
`note`. Streaks step over marked days instead of breaking.

One row per date, **including soft-deleted rows**. To mark a date: if any row
(live or deleted) exists for it, PATCH that row with
`{"kind":…, "deletedAt":null}`; only POST when none exists. To unmark, DELETE
(soft).

### `routineTemplates`

`name` **req**, `isActive` boolean, `items` **req**: `[{id, title,
categoryId, priority, estimatedMinutes?, time?, weekdays: number[]}]`. Not
currently shown in the app — leave alone unless asked.

### `worlds` — study plans

See section 4. Fields:

| field | type | notes |
|---|---|---|
| `name` | string **req** | |
| `tone` | **req** `primary` \| `success` \| `info` \| `warn` \| `pink` \| `danger` \| `neutral` | |
| `start`, `end` | date **req** | first and last plan day |
| `trackerId` | string **req** | the problems tracker |
| `problemColumnId` | string **req** | that tracker's text column holding the problem name |
| `solvedColumnId` | string **req** | that tracker's checkbox column |
| `goalId` | string | the "solve N problems" goal |
| `days` | **req** `WorldDay[]` | sorted by date, one per date |
| `archived` | boolean | default `false` |

`WorldDay`: `{"id","date","load","topic","learn"?,"classTopics"?,"practiceNote"?,"notes"?,"taskId"?}`

- `id` (unique), `date`, `load` (`light` \| `heavy` \| `revision`) and
  `topic` are required.
- `learn`: what to read or watch first. `classTopics`: which classes it
  follows up on. `practiceNote`: practice that is an instruction ("redo every
  unsolved problem") rather than a list. `notes`: anything else.
- `taskId`: the task that stands for this day in Tasks (see section 4).

### `xpEvents` and `badges` — gamification. **Do not write.**

`xpEvents` (`at`, `amount`, `reason`, `refId`) is a ledger the app appends to
when the person completes things; `badges` (`key`, `earnedAt`) are awarded by
the app. Read them if useful; never create, edit or delete them.

---

## 4. Worlds, end to end

A **world** is one study plan (e.g. "DSA", "Physics"). It stores only its plan
`days`. Everything else is ordinary data that also appears on other pages:

- **Problems** are rows of an ordinary **tracker** (`world.trackerId`). A
  day's problems are that tracker's live entries whose `date` equals the
  day's `date`. Name in `values[problemColumnId]`, solved in
  `values[solvedColumnId]` (`true`/`false`).
- **Progress** is an ordinary **goal** (`world.goalId`), kind
  `tracker-column-sum` over the solved column, with
  `target` = number of live problems.
- **Day tasks**: each day can point at one ordinary **task** (`day.taskId`)
  so the plan shows in Tasks and the dashboard's Today list. The app ticks
  that task done when every problem that day is solved, and reopens it when
  one is unticked — you only tick problems, never the day task.
- **Revision**: ticking a problem in the world page also creates a
  `revisionItems` row for it (`trackerEntryId` = the entry). Ticking through
  the API does not; add the revision item yourself if the person wants it.
- The **calendar** and **dashboard** read worlds, trackers and goals directly
  — once the rows exist, every view is up to date. There is nothing else to
  refresh.

### Create a world

Check first that no live world (and no live tracker named `<name> · problems`)
with that name exists. Then, in this order:

1. **Tracker** `<name> · problems`, `color` = the world's tone (use `primary`
   for `pink` or `neutral`), with these columns (new ids each):
   `Problem` (text) → `problemColumnId`, `Solved` (checkbox, aggregate
   `count`) → `solvedColumnId`, `Time taken` (duration, `sum`), `Difficulty`
   (select, options `Easy`,`Medium`,`Hard`), `Link` (url), `Notes` (text).
   Only `Problem` and `Solved` are required by the world; the rest are what
   the app adds.
2. **Entries**: one per problem, `date` = its plan day, `values` =
   `{problemColumnId: "<name>", solvedColumnId: false}`.
3. **Goal** (only if there is at least one problem): title
   `<name>: solve <N> problems`, `start`/`end` = first/last day, `status`
   `active`, `metric` `{"kind":"tracker-column-sum","target":N,"trackerId":…,"columnId":solvedColumnId}`.
4. **Day tasks** (the app does this by default): one task per day —
   `title` `<name>: <topic> (<n> problems)` (no count when 0), `categoryId`
   = the "DSA" category looked up by name, `status` `todo`, `priority`
   `high` for heavy days else `medium`, `horizon` `daily`, `scheduledDate`
   and `dueDate` = the day's date, `labels` `[<name>]`, a fresh `ref` from
   the counter. Put each task's id in that day's `taskId`.
5. **World** with `start`/`end` = first/last day, the ids above, `days`
   sorted by date (one per date), `archived: false`.

### Tick a problem solved

GET `trackerEntries`, find the entry, then PATCH it with its **full** `values`
and the solved key flipped:

```sh
curl -s -X PATCH "${AUTH[@]}" "${JSON[@]}" \
  -d '{"values":{"<problemColumnId>":"Two Sum","<solvedColumnId>":true,"<timeCol>":25}}' \
  "$BASE/api/data/trackerEntries/$ENTRY"
```

The goal updates by itself (it is computed).

### Add or change a day

1. Add/remove/rename the day's problems as tracker entries (new entries need
   `solvedColumnId: false`; removing = soft DELETE of the entry).
2. PATCH the world with the full `days` array (new day with a new `id`,
   sorted by date, no duplicate dates) and `start`/`end` = first/last day.
3. **Keep the goal in step:** count the tracker's live entries (N) and PATCH
   the goal with `start`/`end` (same as the world), the full `metric` with
   `target: N`, and — only if its title still matches
   `<name>: solve <n> problems` — the title with the new N (`problem`
   singular when N = 1).

4. **Keep the day task in step:** PATCH the day's task (`day.taskId`) with
   the new `title`, `scheduledDate`/`dueDate` and `priority`; a new day gets
   a new task if the world's other days have them; a deleted day's task is
   soft-DELETEd.

Moving a day to a new date = change the day's `date` **and** the `date` of
each of its entries **and** its task's dates.

### Delete a world

Soft-DELETE the world; then, unless asked to keep them, soft-DELETE its
tracker, its goal and each day's task. Never hard-delete.

---

## 5. Recipes

Helpers used below:

```sh
uid() { node -e 'console.log(crypto.randomUUID())'; }   # or uuidgen | tr A-Z a-z
post() { curl -sf "${AUTH[@]}" "${JSON[@]}" -d "$2" "$BASE/api/data/$1"; echo; }
patch() { curl -sf -X PATCH "${AUTH[@]}" "${JSON[@]}" -d "$3" "$BASE/api/data/$1/$2"; echo; }
live() { curl -sf "${AUTH[@]}" "$BASE/api/data/$1" | jq '[.[] | select(.deletedAt == null)]'; }
```

### Seed a world from a plan

```sh
live worlds | jq -r '.[].name'        # make sure "DSA" is not there yet
TRACKER=$(uid) PROBLEM=$(uid) SOLVED=$(uid) GOAL=$(uid) WORLD=$(uid)

post trackers '{"rows":[{"id":"'$TRACKER'","name":"DSA · problems","color":"primary","columns":[
  {"id":"'$PROBLEM'","name":"Problem","kind":"text"},
  {"id":"'$SOLVED'","name":"Solved","kind":"checkbox","aggregate":"count"},
  {"id":"'$(uid)'","name":"Time taken","kind":"duration","aggregate":"sum"},
  {"id":"'$(uid)'","name":"Difficulty","kind":"select","options":["Easy","Medium","Hard"]},
  {"id":"'$(uid)'","name":"Link","kind":"url"},
  {"id":"'$(uid)'","name":"Notes","kind":"text"}]}]}'

post trackerEntries '{"rows":[
  {"id":"'$(uid)'","trackerId":"'$TRACKER'","date":"2027-01-04","values":{"'$PROBLEM'":"Two Sum","'$SOLVED'":false}},
  {"id":"'$(uid)'","trackerId":"'$TRACKER'","date":"2027-01-04","values":{"'$PROBLEM'":"Valid Anagram","'$SOLVED'":false}},
  {"id":"'$(uid)'","trackerId":"'$TRACKER'","date":"2027-01-05","values":{"'$PROBLEM'":"Reverse Linked List","'$SOLVED'":false}}]}'

post goals '{"rows":[{"id":"'$GOAL'","title":"DSA: solve 3 problems",
  "start":"2027-01-04","end":"2027-01-05","status":"active",
  "metric":{"kind":"tracker-column-sum","target":3,"trackerId":"'$TRACKER'","columnId":"'$SOLVED'"}}]}'

post worlds '{"rows":[{"id":"'$WORLD'","name":"DSA","tone":"primary",
  "start":"2027-01-04","end":"2027-01-05",
  "trackerId":"'$TRACKER'","problemColumnId":"'$PROBLEM'","solvedColumnId":"'$SOLVED'",
  "goalId":"'$GOAL'","archived":false,"days":[
   {"id":"'$(uid)'","date":"2027-01-04","load":"light","topic":"Arrays & hashing","learn":"NeetCode arrays video"},
   {"id":"'$(uid)'","date":"2027-01-05","load":"heavy","topic":"Linked lists",
    "practiceNote":"Redo every unsolved problem from yesterday first"}]}]}'
```

To mirror the days into Tasks as the app does, create the day tasks first
(section 4, step 4) and put each one's id in its day's `taskId` before
posting the world.

The plan can come from any spreadsheet or subject — map its columns onto
`date`, `load`, `topic`, `learn`, `classTopics`, `notes`, and a list of
problems per day. A practice cell that is an instruction rather than a list
goes in `practiceNote` with no problems.

### Mark problems solved

```sh
W=$(live worlds | jq '.[] | select(.name=="DSA")')
T=$(jq -r .trackerId <<<"$W"); P=$(jq -r .problemColumnId <<<"$W"); S=$(jq -r .solvedColumnId <<<"$W")
live trackerEntries | jq -c --arg t "$T" --arg p "$P" '.[] | select(.trackerId==$t and .values[$p]=="Two Sum")' |
while read -r e; do
  patch trackerEntries "$(jq -r .id <<<"$e")" "$(jq -c --arg s "$S" '{values: (.values + {($s): true})}' <<<"$e")"
done
```

### Add tasks for a week

```sh
CAT=$(live taskCategories | jq -r '.[] | select(.name|ascii_downcase=="dsa") | .id')
for d in 2027-01-04 2027-01-05 2027-01-06; do
  N=$(curl -sf -X POST "${AUTH[@]}" "$BASE/api/counter/taskRef" | jq .value)
  post tasks '{"rows":[{"id":"'$(uid)'","ref":"TRK-'$N'","title":"Revise graphs","categoryId":"'$CAT'",
    "status":"todo","priority":"medium","horizon":"daily","scheduledDate":"'$d'","scheduledTime":"19:00",
    "estimatedMinutes":45}]}'
done
```

Or one recurring task instead: `"scheduledDate":"2027-01-04","recurrence":{"freq":"weekly","interval":1,"byWeekday":[1,3,5],"until":"2027-02-28"}`.

### Add revision items

With the default ladder, a new item is due `intervals[0]` = 1 day later:

```sh
post revisionItems '{"rows":[
  {"id":"'$(uid)'","title":"Dijkstra","stage":0,"nextDueDate":"2027-01-05","history":[]},
  {"id":"'$(uid)'","title":"Two Sum","stage":0,"nextDueDate":"2027-01-05","history":[],"trackerEntryId":"<entry id>"}]}'
```

### Bulk import tracker rows

GET the tracker, map each source column to a column id (add missing columns
first by PATCHing the full `columns` array), convert cells to the kind's
encoding (durations in minutes, checkboxes `true`/`false`, dates
`YYYY-MM-DD`), then POST entries in chunks of ~200. Give every row a fresh id;
re-running with the same ids overwrites instead of duplicating.

### Delete safely

```sh
curl -s -X DELETE "${AUTH[@]}" "$BASE/api/data/notices/$ID"        # soft delete
patch notices "$ID" '{"deletedAt":null}'                              # undo
```

---

## 6. Rules for agents

1. **Never hard-delete** (`?hard=1`) unless the person explicitly asked for a
   permanent delete. Soft delete is reversible.
2. **Touch only the tables the task needs.** Never write `xpEvents`,
   `badges` or `taskAttachments`; change settings only when asked.
3. **Re-GET before you PATCH**, and PATCH JSON fields (`values`, `days`,
   `columns`, `metric`, `history`, …) whole, built from the fresh row.
4. **Keep ids stable.** Never change a row's id or a tracker column's id.
   Reuse your ids on retries so a re-run overwrites instead of duplicating.
5. **No duplicates.** Before creating a world, tracker, goal or category,
   look for a live row with the same name and use it instead. For
   `dayMarks` and `taskCompletions`, update the existing row for that date.
6. **Respect links.** A world's tracker, columns and goal must exist and stay
   consistent; keep a world's goal `target` equal to its live problem count.
7. **Filter out soft-deleted rows** (`deletedAt != null`) when reading.
8. **Batch, but not huge**: ≤ a few hundred rows per POST. A failed batch is
   rolled back whole — fix the cause and resend the same rows.
9. When unsure what the person wants changed, ask before writing.
