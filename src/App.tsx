import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Placeholder } from '@/components/Placeholder'
import { Landing } from '@/pages/Landing'
import { useTimer } from '@/store/timer'
import { watchSystemTheme } from '@/store/theme'
import { requestPersistence } from '@/lib/db'

export default function App() {
  const hydrate = useTimer((s) => s.hydrate)

  useEffect(() => {
    // Pick up a session that was still running when the tab last closed.
    void hydrate()
    // Ask the browser not to evict our only copy of the data.
    void requestPersistence()
    return watchSystemTheme()
  }, [hydrate])

  return (
    <Routes>
      <Route path="/" element={<Landing />} />

      <Route path="/app" element={<AppShell />}>
        <Route
          index
          element={<Placeholder title="Dashboard" note="Today's tasks, the timer, your streak heatmap, level and goal progress all land here." />}
        />
        <Route
          path="tasks"
          element={<Placeholder title="Tasks" note="Daily, weekly and monthly task lists with types, priorities and recurrence." />}
        />
        <Route
          path="calendar"
          element={<Placeholder title="Calendar" note="Day and week views showing planned tasks against the focus sessions you actually logged." />}
        />
        <Route
          path="trackers"
          element={<Placeholder title="Trackers" note="Spreadsheet-style grids for LeetCode, Take U Forward and anything else you want to count." />}
        />
        <Route
          path="goals"
          element={<Placeholder title="Goals" note="Targets over a time period, with progress computed straight from your trackers and sessions." />}
        />
        <Route
          path="revision"
          element={<Placeholder title="Revision" note="A spaced-repetition queue that resurfaces problems and notes on a 1 / 3 / 7 / 21-day ladder." />}
        />
        <Route
          path="library"
          element={<Placeholder title="Library" note="Resources and markdown notes, tagged and searchable." />}
        />
        <Route
          path="insights"
          element={<Placeholder title="Insights" note="Charts for focus time, completion rates, distraction patterns and your golden hours." />}
        />
        <Route
          path="settings"
          element={<Placeholder title="Settings" note="Theme, day-start hour, revision ladder, notifications and data export/import." />}
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
