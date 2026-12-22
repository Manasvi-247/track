# Data API

The data API (bearer-token auth, `/api/data/<table>`, settings, counters) and
the rules for changing data safely are documented in one place:
[`public/agent-guide.md`](../public/agent-guide.md). The app serves it at
`/agent-guide.md`, so an AI agent can be pointed at
`https://<your-app>/agent-guide.md` together with a personal API token from
**Settings → API tokens** (the **AI agents** section in Settings has a copy
link). Keep that file in sync when tables or endpoints change.
